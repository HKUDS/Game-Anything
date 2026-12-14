"""Build the paired study submissions using one frozen harness archive."""

import argparse
from contextlib import suppress
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from uuid import uuid4

from .io import REPO, command_output, compact, communicate, hash_file, inventory, read, require, sha, write
from .study import PILOT_ROSTER, prompt_for, scoring_version, validate_roster

MODEL, EFFORT = "gpt-6.2-sol", "medium"

def codex(*, cwd, prompt, model, effort, timeout, output, images=(), schema=None, deny=()):
    with TemporaryDirectory(prefix="ga-ab-profile-") as scratch:
        profile = Path(scratch)
        home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
        Path(shutil.copyfile(home / "auth.json", profile / "auth.json")).chmod(0o600)
        denied = dict.fromkeys(Path(root).resolve() for root in (profile, home, Path.home() / ".agents", *deny))
        config = [
            'default_permissions = "trial"', 'approval_policy = "never"', 'cli_auth_credentials_store = "file"',
            f'model_reasoning_effort = {compact(effort)}', 'web_search = "disabled"', 'allow_login_shell = false',
            '[features]', 'multi_agent = false', 'memories = false',
            '[permissions.trial.filesystem]', '":minimal" = "read"',
            '":workspace_roots" = "read"' if schema else '":workspace_roots" = "write"',
            *(f'{compact(str(root))} = "deny"' for root in denied), '[permissions.trial.network]', 'enabled = false',
        ]
        conf = profile / "config.toml"
        conf.write_text("\n".join(config) + "\n", encoding="utf-8")
        conf.chmod(0o600)
        args = ["codex", "exec", "--ephemeral", "--strict-config", "--json", "--color", "never",
                "--skip-git-repo-check", "--model", model]
        args += ["--output-schema", str(schema)] if schema else []
        args.extend(arg for image in images for arg in ("--image", str(image)))
        env = {key: os.environ[key] for key in ("PATH", "HOME", "USER", "LOGNAME", "TMPDIR", "SHELL", "LANG") if key in os.environ}
        events = output / "events.jsonl"
        start, timed_out = time.monotonic(), False
        with events.open("wb") as stdout, (output / "stderr.log").open("wb") as stderr:
            for log in (stdout, stderr):
                os.fchmod(log.fileno(), 0o600)
            try:
                code, _, _ = communicate([*args, "-"], cwd=cwd, input=prompt.encode(), timeout=timeout / 1000,
                                            grace=1.5, stdout=stdout, stderr=stderr, env=dict(env, CODEX_HOME=scratch))
            except subprocess.TimeoutExpired as error:
                code, timed_out = error.returncode, True
        records = []
        for line in events.read_text(encoding="utf-8", errors="replace").splitlines():
            with suppress(ValueError):
                records.append(json.loads(line))
        completed = next((r for r in reversed(records) if r.get("type") == "turn.completed"), None)
        message = next((r["item"]["text"] for r in reversed(records)
                        if r.get("type") == "item.completed" and r["item"]["type"] == "agent_message"), None)
        return dict(exitCode=code if code >= 0 else None, signal=None if code >= 0 else signal.Signals(-code).name,
                    timedOut=timed_out, elapsedMs=round((time.monotonic() - start) * 1000),
                    usage=completed.get("usage") if completed else None, completed=completed is not None, message=message,
                    errors=[r.get("message") or (r.get("error") or {}).get("message")
                            for r in records if r.get("type") in ("error", "turn.failed")])

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--roster", type=Path)
    parser.add_argument("--mode", choices=("guided", "native"), default="guided")
    parser.add_argument("--control", choices=("guided", "bare"), default="bare")
    parser.add_argument("--prepare-only", action="store_true", help="Test workspace installation without calling a model")
    for flag, value in dict(model=MODEL, effort=EFFORT, seconds=300, seed="paired-pilot-v1", repeats=1).items():
        parser.add_argument(f"--{flag}", type=type(value), default=value)
    args = parser.parse_args()
    if not 0 < args.seconds < 2**53 or not 0 < args.repeats < 2**53 or (not args.roster and args.repeats != 1):
        parser.error("Specify positive seconds and repeats, and supply a roster for repeated builds")
    if args.mode == args.control:
        parser.error("Select distinct arms")
    run = args.out.resolve()
    run.mkdir(mode=0o700)
    briefs = validate_roster(read(args.roster) if args.roster else PILOT_ROSTER)
    registration = run / "evaluator-config.json"
    write(registration, dict(scoringVersion=scoring_version(), roster=briefs))
    offset = int(sha(args.seed)[:2], 16)
    cells = [dict(id=str(uuid4()), brief=brief["id"], arm=arm, replicate=replicate)
             for index, brief in enumerate(briefs) for replicate in range(args.repeats)
             for arm in (("off", "on") if (offset + index + replicate) % 2 else ("on", "off"))]
    pack, = json.loads(command_output("npm", "pack", "--ignore-scripts", "--json", "--pack-destination", run))
    archive = run / pack["filename"]
    require(not any(row["path"].startswith(("games/", "eval/harness-ab/", "eval/harness_ab/")) for row in pack["files"]),
            "Harness archive includes games or benchmark material")
    prompts = {brief["id"]: prompt_for(brief) for brief in briefs}
    plan = dict(version=1, scope="study" if args.roster else "pilot", evaluatorConfig=hash_file(registration),
                seed=args.seed, model=args.model, effort=args.effort, timeoutMs=args.seconds * 1000,
                arms=dict(on=args.mode, off=args.control), prepareOnly=args.prepare_only,
                codex=None if args.prepare_only else command_output("codex", "--version"), node=command_output("node", "--version"), cells=cells,
                harness=dict(commit=command_output("git", "rev-parse", "HEAD"), archive=archive.name, sha256=hash_file(archive)),
                inputs={key: sha(prompt) for key, prompt in prompts.items()})
    write(run / "plan.json", plan)
    with TemporaryDirectory(prefix="ga-ab-generation-") as scratch:
        roots = [Path(scratch) / cell["id"] for cell in cells]
        for index, (root, cell) in enumerate(zip(roots, cells)):
            workspace, dest = root / "workspace", run / "entries" / cell["id"]
            for directory in (workspace, dest):
                directory.mkdir(parents=True)
            (workspace / "package.json").write_text('{"private":true,"type":"module"}\n', encoding="utf-8")
            mode = args.mode if cell["arm"] == "on" else args.control
            if mode != "bare":
                install = command_output("npm", "install", "--offline", "--no-audit", "--no-fund", archive, cwd=workspace)
                package = workspace / "node_modules/game-anything"
                install += "\n" + command_output("node", package / "scripts/install-skills.mjs", workspace, mode, cwd=workspace)
                require((workspace / "AGENTS.md").is_file(), "Missing installed host instructions")
                (dest / "install.log").write_text(install + "\n", encoding="utf-8")
                shutil.copyfile(workspace / "package-lock.json", dest / "toolchain-lock.json")
            prompt = prompts[cell["brief"]]
            (dest / "prompt.txt").write_text(prompt, encoding="utf-8")
            if args.prepare_only:
                write(dest / "prepared.json", dict(mode=mode, prompt=sha(prompt)))
                continue
            print(f"Starting {cell['brief']} {cell['arm']} {cell['id']}", flush=True)
            result = codex(cwd=workspace, prompt=prompt, model=args.model, effort=args.effort, timeout=plan["timeoutMs"],
                           output=dest, deny=[REPO, run, *(other for other in roots if other != root)])
            source = workspace / "submission"
            status = "timeout" if result["timedOut"] else "completed" if result["completed"] else "host_error"
            evidence = dict(result, status=status)
            try:
                evidence["files"] = inventory(source)
                shutil.copytree(source, dest / "submission")
                if "submission.json" not in evidence["files"]:
                    evidence["artifactError"] = "submission/submission.json is missing"
            except (ValueError, OSError) as error:
                evidence["artifactError"] = "Missing submission" if isinstance(error, FileNotFoundError) else str(error)
            write(dest / "generation.json", evidence)
            summary = {key: evidence[key] for key in ("status", "usage", "elapsedMs", "artifactError") if key in evidence}
            print(compact(dict(summary, brief=cell["brief"], arm=cell["arm"], files=len(evidence.get("files", {})))), flush=True)
            if evidence["status"] == "host_error" and index == 0 and "files" not in evidence:
                print("\n".join((dest / "stderr.log").read_text(encoding="utf-8").splitlines()[-8:]), file=sys.stderr)
                raise RuntimeError("First trial could not contact or start the shared generation host; inspect the logs")
