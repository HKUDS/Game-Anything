"""Run the seeded agent study and render its outcome table."""

import argparse
from contextlib import redirect_stdout
from itertools import count
import json
from math import log, sqrt
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import sys
from tempfile import mkdtemp

if __name__ == "__main__" and __package__ is None:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = "eval.agents"

from eval.harness_ab.io import REPO, compact, hash_file, read, require, write
from .render_results import render
from .policies.reviser import model_table, random_move, revise, seeded_random

sys.path.insert(0, str(REPO / "harness/py"))
from ga_harness.core.env import open_env

CLI = "harness/cli/ga.mjs"
BASELINE, HERE = Path("harness/agent-api/baselines"), Path("eval/agents")
EVAL_N, BATCH, HELDOUT_OFFSET = 128, 32, 1024
GENERATIONS, SELECTION_N, EVIDENCE_N, CURRICULUM_N = 2, 128, 16, 32
FEATURES = {
    "env-market": "forecast:2,aged:2,fresh:3,price:3,day:7",
    "starter-plain": "day:3,harvests:2,waterLeft:1",
    "starter-realtime": "lane:1,turn:8,sparks:2",
    "starter-3d": "z:2,turn:12,armor:2",
}
TRANSIENT = re.compile(r"Policy exceeded \d+ ms|Environment worker exceeded its time or memory budget|timed out|TimeoutError", re.I)

def save(directory, name, value):
    write(directory / f"{name}.json", value)
    return value

def sample_tasks(declaration, difficulty, scenario, split, n, offset=0, sample_seed=349129):
    bounds = declaration["splits"][split]
    size = bounds["to"] - bounds["from"] + 1
    require(n > 0 and offset >= 0 and n + offset <= size, "Invalid task split or sample size")
    require(difficulty in declaration["difficulties"], "Unknown difficulty")
    rng, swapped = seeded_random(sample_seed), {}
    descriptor = dict(split=split, difficulty=difficulty, **({} if scenario is None else {"scenario": scenario}))
    for index in range(offset + n):
        other = index + int(next(rng) * (size - index))
        pick = swapped.get(other, other)
        swapped[other] = swapped.pop(index, index)
        if index >= offset:
            yield dict(descriptor, seed=bounds["from"] + pick)

def win_interval(wins, n):
    p, z = wins / n, 1.959963984540054
    w = z * z / n
    middle = (p + w / 2) / (1 + w)
    radius = z * sqrt((p * (1 - p) + w / 4) / n) / (1 + w)
    return [0 if not wins else max(0, middle - radius), 1 if wins == n else min(1, middle + radius)]

def paired(a, b, alpha=0.05):
    require(len(a) == len(b) and all(x["task"] == y["task"] for x, y in zip(a, b)), "Unpaired arena tasks")
    n = len(a)
    delta = sum(x["outcome"]["success"] - y["outcome"]["success"] for x, y in zip(a, b)) / n
    width = sqrt(2 * log(2 / alpha) / n)
    return dict(n=n, delta=delta, interval=[max(-1, delta - width), min(1, delta + width)], confidence=1 - alpha)

def outcomes(episodes):
    return [dict(task=e["task"], steps=e["steps"], returns=e["returns"], truncated=e["truncated"],
                 outcome=next(iter(e["outcomes"].values()))) for e in episodes]

class Study:
    def __init__(self, args):
        self.args, self.results = args, args.output / "results"
        self.results.mkdir(parents=True, exist_ok=args.resume)
        self.work = args.staged or args.output / "work"
        self.commands = self.prior("commands", [])

    def prior(self, name, fallback=None, directory=None):
        path = (directory or self.results) / f"{name}.json"
        return read(path) if self.args.resume and path.exists() else fallback

    def command(self, executable, *args, env=None, allow_failure=False):
        args, env = list(map(str, args)), env or {}
        command = dict(executable=executable, args=args, env=env)
        retried = any(row["executable"] == executable and row["args"] == args and row["status"] for row in self.commands)
        while True:
            run = subprocess.run([executable, *args], env={**os.environ, **env}, capture_output=True, text=True)
            self.commands.append(dict(command, status=run.returncode, stderr=run.stderr))
            save(self.results, "commands", self.commands)
            require(max(len(run.stdout.encode()), len(run.stderr.encode())) <= 32 * 1024**2, "CLI output exceeded 32 MiB")
            if allow_failure or not run.returncode:
                return run
            if retried or not TRANSIENT.search(run.stderr):
                raise RuntimeError(f"{executable} {' '.join(args)} failed: {run.stderr or run.returncode}")
            retried = True
            print(f"  retrying {args[1]} after a timeout", flush=True)

    def ga(self, *args, **kwargs):
        return self.command("node", CLI, *args, **kwargs)

    def stage(self, package, game, source, engine):
        gates = self.work / "gates"
        gate = gates / f"{game}.json"
        if self.args.staged:
            return read(gate)
        if not (self.args.resume and package.exists()):
            if source is None:
                self.ga("init", package, "--id", f"y1-{engine}", "--title", f"Y1 {engine}", "--engine", engine)
            else:
                shutil.copytree(source, package, symlinks=True)
                overrides = HERE / "snapshots" / f"{game}.json"
                if not self.args.live and overrides.exists():
                    for file, content in read(overrides).items():
                        require(file == "ga.json" or re.fullmatch(
                            r"game/(?:[a-z0-9][a-z0-9_.-]*/)*[a-z0-9][a-z0-9_.-]*\.(?:js|mjs|html|css|json)", file, re.I),
                            f"Invalid override {file}")
                        target = package / file
                        target.parent.mkdir(parents=True, exist_ok=True)
                        target.write_text(content, encoding="utf-8")
        if self.args.resume and gate.exists():
            return read(gate)
        gates.mkdir(parents=True, exist_ok=True)
        args = ("verify", package, "--only", "env", "--json")
        result = self.ga(*args, allow_failure=True)
        if re.search(r"timeout|timed out|browser Game API did not start", result.stdout + result.stderr, re.I):
            save(gates, f"{game}.attempt1", dict(stdout=result.stdout, stderr=result.stderr, status=result.returncode))
            result = self.ga(*args, allow_failure=True)
        require(result.returncode in (0, 1), result.stderr or "env verification did not run")
        return save(gates, game, json.loads(result.stdout))

    def arena(self, package, file, tasks, policies, settings, env, sampling=None):
        if self.args.resume:
            file.unlink(missing_ok=True)
        sampling = sampling or ["--seeds", ",".join(str(task["seed"]) for task in tasks)]
        result = json.loads(self.ga("arena", package, "--split", tasks[0]["split"], "--policies",
                                   ",".join(dict.fromkeys(policies)), "--trace", file, *settings, *sampling, env=env).stdout)
        require(result["seats"] == 1 and result["tasks"] == tasks, "Arena changed study seats or tasks")
        table = {row["policy"]: row for row in read(file)["table"]}
        file.unlink()
        return result["game"], table

    def evolve(self, package, directory, folds, settings, model, env):
        current = str(BASELINE / "random-policy.py")
        train, selection = folds["train"][:EVIDENCE_N], folds["selection"]
        trace, split = directory / "trace.json", selection[0][0]["split"]
        records, league = [], []
        with (directory / "selection.jsonl").open("w", encoding="utf-8", buffering=1) as log_file:
            for index, tasks in enumerate(selection, 1):
                identity, training = self.arena(package, trace, train, [current], settings, env)
                if index == 1:
                    settings_record = {key: tasks[0][key] for key in ("difficulty", "scenario") if key in tasks[0]}
                    start = dict(settings_record, kind="start", game=identity, champion=current, generations=GENERATIONS,
                                 n=SELECTION_N, selectionOffset=len(folds["train"]) - EVIDENCE_N if split == "train" else 0,
                                 selectionSplit=split, sampleSeed=349129 if split == "train" else 907133,
                                 familywiseConfidence=0.95, modelTimeout=120000)
                    log_file.write(compact(start) + "\n")
                candidate = str(directory.resolve() / f"generation-{index}.py")
                revise(Path(candidate), index, model, training[current]["episodes"])
                _, table = self.arena(package, trace, tasks, [current, candidate], settings, env)
                baseline, challenger = table[current], table[candidate]
                comparison = paired(outcomes(challenger.pop("episodes")), outcomes(baseline.pop("episodes")), 0.05 / GENERATIONS)
                accepted = comparison["interval"][0] > 0
                reason = ("Paired interval lies above zero" if accepted
                          else "Paired interval includes zero or favors the champion")
                records.append(dict(generation=index, previous=current, proposal=candidate, split=split, accepted=accepted,
                                    champion=baseline, challenger=challenger, reason=reason, **comparison))
                log_file.write(compact(records[-1]) + "\n")
                if accepted:
                    league.append(current)
                    current = candidate
        return dict(game=identity, champion=current, league=league, records=records)

    def probe(self, directory, package, task, manifest):
        require(task["split"] == "train", "Transport probe uses training data only")
        rng, moves = random.Random(18791), []
        limit = int(manifest.get("playtest", {}).get("maxSteps", 600))
        with open_env(package) as session:
            view = session.request("reset", **task)
            seat = view["seat"]
            while view["active"] and len(moves) < limit:
                require(view["active"] == [seat], "Expected the study's solo scenario")
                moves.append(random_move(view["legal"], rng))
                view = session.request("step", seat=seat, action=moves[-1])
            outcome = session.request("verify", seat=seat)
            require(not view["active"] and outcome is not None, "Transport client did not reach a verified termination")
        with open_env(package) as session:
            session.request("reset", **task)
            require(len(session.request("seats")) == 1, "The study uses each package's first scenario")
            for move in moves:
                session.request("step", seat=seat, action=move)
            require(session.request("verify", seat=seat) == outcome, "Transport replay mismatch")
        save(directory, "python", dict(task=task, seat=seat, moves=moves, outcome=outcome))

    def promote(self, package, directory, *args):
        first = directory / "evolution"
        try:
            first.mkdir()
        except FileExistsError:
            if not self.args.resume:
                raise
        else:
            try:
                return self.evolve(package, first, *args)
            except (RuntimeError, ValueError) as error:
                if not TRANSIENT.search(str(error)):
                    raise
                print("  retrying evolve after a timeout", flush=True)

        retry = directory / "evolution-retry"
        for index in count(2):
            try:
                retry.mkdir()
            except FileExistsError:
                retry = directory / f"evolution-retry-{index}"
            else:
                return self.evolve(package, retry, *args)

    def heldout(self, package, directory, policies, tasks, settings, env):
        episodes = {name: [] for name in policies}
        for offset in range(0, EVAL_N, BATCH):
            name = f"arena-batch-{offset}"
            if (batch := self.prior(name, directory=directory)) is None:
                expected = tasks[offset:offset + BATCH]
                _, table = self.arena(package, directory / "local-trace.json", expected, policies.values(), settings, env,
                                      ["--n", BATCH, "--offset", HELDOUT_OFFSET + offset])
                batch = {key: outcomes(table[spec]["episodes"]) for key, spec in policies.items()}
                save(directory, name, batch)
            for key, rows in batch.items():
                episodes[key].extend(rows)
        rates = {}
        for name, rows in episodes.items():
            require([row["task"] for row in rows] == tasks and not any(row["truncated"] for row in rows),
                    "Unexpected held-out tasks or truncated episodes")
            wins = sum(row["outcome"]["success"] for row in rows)
            rates[name] = dict(n=EVAL_N, wins=wins, rate=wins / EVAL_N, interval=win_interval(wins, EVAL_N))
        pairs = [("q", "random"), ("q", "greedy"), ("q", "informed"), ("evolved", "random")]
        effects = {f"{a} vs {b}": paired(episodes[a], episodes[b]) for a, b in pairs}
        result = dict(policies=policies, tasks=tasks, rates=rates, effects=effects, episodes=episodes)
        save(directory, "arena", result)
        for offset in range(0, EVAL_N, BATCH):
            (directory / f"arena-batch-{offset}.json").unlink()
        return result

    def game(self, game, package, engine, details):
        directory = self.results / game
        directory.mkdir(exist_ok=self.args.resume)
        manifest = read(package / "ga.json")
        tasks, window = manifest["env"]["tasks"], details.get("window") or {}
        scenario, difficulty = next(iter(tasks.get("scenarios", ())), None), tasks["defaultDifficulty"]
        if self.args.window_tier:
            require(window.get("pass") and window.get("witnesses") and window.get("scenario") == scenario,
                    f"Missing qualifying env difficulty window for {game}")
            difficulty = min(row["difficulty"] for row in window["witnesses"])
        settings = ["--difficulty", difficulty] + (["--scenario", scenario] if scenario else [])
        train_n, split = (768 if game == "env-market" else 256), ("validation" if "validation" in tasks["splits"] else "train")
        def sample(*args):
            return list(sample_tasks(tasks, difficulty, scenario, *args))
        train, heldout = sample("train", train_n), sample("heldout", EVAL_N, HELDOUT_OFFSET)
        offset, seed = (train_n, 349129) if split == "train" else (0, 907133)
        selection = [sample(split, SELECTION_N, offset + i * SELECTION_N, seed) for i in range(GENERATIONS)]
        gated = {t["seed"] for t in details["tasks"] if t["split"] == "heldout"}
        if n := window.get("heldoutEpisodesPerPolicyPerTier"):
            gated.update(t["seed"] for t in sample("heldout", n))
        require(not gated.intersection(t["seed"] for t in heldout), "Final evaluation overlaps env gate probes")
        all_tasks = train + sum(selection, []) + heldout
        require(len({t["seed"] for t in all_tasks}) == len(all_tasks), "Study folds overlap")
        folds = dict(train=train, selection=selection, heldout=heldout, evidenceN=EVIDENCE_N,
                     heldoutOffset=HELDOUT_OFFSET, arenaBatchSize=BATCH)
        require(self.prior("folds", folds, directory) == folds, "Resumed study folds changed")
        save(directory, "folds", folds)
        informed = "informed" if manifest.get("baselines", {}).get("informed") else (
            str(HERE / "policies" / f"{engine}.py") if engine else None)
        require(informed, f"Missing public-observation informed baseline for {game}")
        env = {"GA_BASELINE_MODEL": str(directory / "model.json")}
        if (model := self.prior("model", directory=directory)) is None:
            self.command("python3", "-B", BASELINE / "train.py", package, "--out", env["GA_BASELINE_MODEL"],
                         "--n", train_n, "--features", FEATURES.get(game, ""), *settings)
            model = read(directory / "model.json")
        model_table(model, "qLearning")
        if self.prior("python", directory=directory) is None:
            self.probe(directory, package, train[0], manifest)
        evolved = self.prior("evolve", directory=directory) or save(
            directory, "evolve", self.promote(package, directory, folds, settings, model, env))
        policies = dict(random=str(BASELINE / "random-policy.py"), greedy=str(BASELINE / "greedy.py"),
                        informed=informed, q=str(BASELINE / "q-learning.py"), evolved=evolved["champion"])
        curve = self.prior("curriculum", {}, directory)
        for name in ("random", "q", "informed"):
            if name not in curve:
                curve[name] = json.loads(self.ga("window", package, "--split", "train", "--n", CURRICULUM_N,
                                                 "--serve-count", 0, "--policy", policies[name],
                                                 *(settings[2:]), env=env).stdout)
                save(directory, "curriculum", curve)
        arena = self.prior("arena", directory=directory) or self.heldout(package, directory, policies, heldout, settings, env)
        print("  heldout " + ", ".join(f"{name}={row['wins']}/{row['n']}" for name, row in arena["rates"].items()), flush=True)
        summary = dict(id=game, scenario=scenario or "(default)", difficulty=difficulty, trainN=train_n,
                       decisions=model["training"]["decisions"], selected=[row["accepted"] for row in evolved["records"]],
                       curriculum=curve, rates=arena["rates"], effects=arena["effects"],
                       fingerprints={file: hash_file(package / file)
                                     for file in ("ga.json", "game/rules.js", "game/ga-kernel.js")})
        if self.args.window_tier:
            summary["windowWitnesses"] = [row for row in window["witnesses"] if row["difficulty"] == difficulty]
        return summary

    def run(self, sources):
        if self.prior("provenance") is None:
            files = [Path(CLI), Path("harness/agent-api/python/ga_env.py"), Path("eval/harness_ab/io.py"),
                     *HERE.glob("*.py"), *HERE.glob("policies/*.py"), *BASELINE.glob("*.mjs"), *BASELINE.glob("*.py"),
                     *(Path(f"harness/cli/lib/{name}.mjs") for name in ("arena", "env", "envgate", "window", "commands-env"))]
            save(self.results, "provenance", dict(node=self.command("node", "--version").stdout.strip(),
                 python=sys.version.split()[0], sourceSha256={str(file): hash_file(file) for file in sorted(files)}))
        eligibility, summary, blocked = (self.prior(name, []) for name in ("eligibility", "summary", "blocked"))
        for name, rows in (("summary", summary), ("blocked", blocked)):
            save(self.results, name, rows)
        for game, source, engine in sources:
            if any(row["id"] == game for row in summary):
                continue
            package = self.work / "packages" / game
            gate = save(self.results, f"gate-{game}", self.stage(package, game, source, engine))
            env = gate["suites"]["env"]
            equivalence = env["details"].get("equivalence", {})
            steps = equivalence.get("steps")
            eligibility = [row for row in eligibility if row["id"] != game]
            row = dict(id=game, source=source or f"ga init --engine {engine}", status=env["status"], summary=env["summary"])
            eligibility.append(dict(row, paritySteps=steps) if steps is not None else row)
            save(self.results, "eligibility", eligibility)
            print(f"{game}: {env['status']} {env['summary']}", flush=True)
            if env["status"] != "PASS":
                continue
            require(steps and equivalence["mismatchAt"] == -1, "Missing browser parity coverage")
            blocked = [row for row in blocked if row["id"] != game]
            try:
                summary.append(self.game(game, package, engine, env["details"]))
                save(self.results, "summary", summary)
            except (OSError, ValueError, RuntimeError) as error:
                blocked.append(dict(id=game, reason=str(error)))
                print(f"  blocked {game}: {error}", file=sys.stderr)
            save(self.results, "blocked", blocked)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path)
    parser.add_argument("--suite", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--exports", type=Path)
    parser.add_argument("--gate-dir", type=Path)
    parser.add_argument("--diagnostic", action="store_true")
    parser.add_argument("--model-config", type=Path)
    parser.add_argument("--staged", type=Path)
    parser.add_argument("--only")
    for option in ("live", "resume", "window-tier"):
        parser.add_argument(f"--{option}", action="store_true")
    args = parser.parse_args()
    if args.suite:
        from .benchmark import main
        if args.output or args.staged or args.only or args.live or args.resume or args.window_tier:
            parser.error("Legacy study options cannot be combined with --suite")
        if args.out is None:
            parser.error("--suite requires --out")
        args.exports = args.exports or args.suite.parent / "exports"
        args.gate_dir = args.gate_dir or args.exports.parent / "gates"
        sys.exit(main(args))
    if args.out or args.exports or args.gate_dir or args.diagnostic or args.model_config:
        parser.error("These options require --suite")
    os.chdir(REPO)
    if args.output is None:
        Path(".ga-tmp").mkdir(exist_ok=True)
        args.output = Path(mkdtemp(prefix="agents.", dir=".ga-tmp"))
    sources = [("env-market", "harness/cli/test/fixtures/env-market", None),
               *((f"starter-{engine}", None, engine) for engine in ("plain", "realtime", "3d")),
               *((p.name, str(p), None) for p in sorted(Path("games").iterdir()) if (p / "ga.json").is_file())]
    selected = [row for row in sources if not args.only or row[0] in args.only.split(",")]
    require(selected, "No packages selected")
    Study(args).run(selected)
    with (args.output / "RESULTS_AGENTS.md").open("w", encoding="utf-8") as stream, redirect_stdout(stream):
        render(args.output / "results", args.output)
    print(f"Results written to {args.output}")
