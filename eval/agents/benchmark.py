"""Matched task-family benchmark on frozen game exports."""

from collections import Counter, defaultdict
from hashlib import sha256
from itertools import combinations
import json
import platform
from pathlib import Path
import random
import statistics
from select import select
import subprocess
import sys
import time

from eval.harness_ab.io import REPO, hash_file, inside, read, write

CLI = REPO / "harness/cli/ga.mjs"
BRIDGE = REPO / "harness/agent-api/baselines/study-policy.mjs"
BASELINES = BRIDGE.parent
sys.path.insert(0, str(REPO / "harness/agent-api/python"))


def digest(value):
    """Bind a JSON value with canonical key ordering and compact separators."""
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def node(*args, input=None, timeout=120):
    """Invoke a versioned Node entry point and read its JSON response."""
    result = subprocess.run(["node", *map(str, args)], input=input, text=True, check=True,
                            capture_output=True, cwd=REPO, timeout=timeout)
    return json.loads(result.stdout)


def require(condition, message):
    """Reject evidence that cannot substantiate this run."""
    if not condition:
        raise ValueError(message)


def task_grid(declaration, entry, protocol):
    """Build the predeclared ordered task catalogue, independently of outcomes."""
    tasks = declaration["env"]["tasks"]
    families = declaration["env"].get("benchmark", {}).get("familyFolds") or {}
    train, test = families.get("train", ["train"]), families.get("heldout", ["heldout"])
    names = train + test
    require(all(names) and len(set(names)) == len(names), "Shared or missing family fold")
    require(not families or (train and test and not set(names) & {"train", "heldout", "showcase", "validation"}),
            "Family fold names must be separate from legacy splits")
    ranges = {name: tasks["splits"][name] for name in names}
    for a, b in combinations(names, 2):
        left, right = ranges[a], ranges[b]
        require(left["to"] < right["from"] or right["to"] < left["from"], "Family seed ranges overlap")
    tiers = entry["tiers"]
    scenario = entry.get("scenario")
    require(tiers and len(tiers) == len(set(tiers)) and set(tiers) <= set(tasks["difficulties"]),
            "Study tiers must be declared and distinct")
    require(scenario in tasks.get("scenarios", [None]), "Study scenario is undeclared")

    def sample(folds, count):
        rows = []
        for family in folds:
            bounds = ranges[family]
            pool = range(bounds["from"], bounds["to"] + 1)
            require(len(pool) >= count, f"Family {family} has fewer seeds than the benchmark requires")
            seeds = random.Random(protocol["datasetSeed"]).sample(pool, count)
            for tier in tiers:
                rows.extend({"seed": seed, "split": family, "difficulty": tier,
                             **({"scenario": scenario} if scenario is not None else {})} for seed in seeds)
        return rows

    return {"fit": sample(train, protocol["fitEpisodesPerCell"]),
            "test": sample(test, protocol["testEpisodesPerCell"])}, bool(families)


def lock(package, entry, protocol):
    """Read the live build and bind the rule sources and exact task catalogue."""
    declaration = read(package / "ga.json")
    dataset, named = task_grid(declaration, entry, protocol)
    reference = declaration["baselines"]["informed"]
    files = list(dict.fromkeys(["ga.json", "game/rules.js", "game/ga-kernel.js", reference, *entry["ruleFiles"]]))
    return {"buildDigest": node(CLI, "build-id", package)["digest"],
            "ruleBindings": {file: hash_file(inside(package, file)) for file in files},
            "datasetSha256": digest(dataset)}, declaration, dataset, named


def audit_families(named, dataset, observed):
    """Reject shared mechanics or canonical tasks across the named study folds."""
    require(len(observed) == len(dataset["fit"]) + len(dataset["test"]), "Incomplete task audit")
    require([row["task"] for row in observed] == dataset["fit"] + dataset["test"],
            "Task audit did not match the sealed dataset")
    if not named:
        return
    cells = defaultdict(set)
    signatures = defaultdict(set)
    fingerprints = defaultdict(set)
    for row in observed:
        task = row["task"]
        name = task["split"]
        require(row["familyId"] == name and row["familySignature"], "Missing observed family identity")
        cells[name, task.get("scenario"), task["difficulty"]].add(row["familySignature"])
        signatures[name].add(row["familySignature"])
        fingerprints[name].add(row["fingerprint"])
    require(all(len(values) == 1 for values in cells.values()), "Unstable within-cell family mechanics")
    for left, right in combinations(signatures, 2):
        require(not (signatures[left] & signatures[right] or fingerprints[left] & fingerprints[right]),
                f"Shared family mechanics or canonical tasks: {left} and {right}")


def check_gate(report, build_digest):
    """Require current env PASS evidence with executed browser parity."""
    require(report.get("buildDigest") == build_digest, "Verification belongs to a changed build")
    env = report.get("suites", {}).get("env", {})
    require(env.get("status") == "PASS", f"Environment gate {env.get('status', 'missing')}: {env.get('summary', '')}")
    parity = env["details"].get("equivalence") or {}
    require(parity.get("mismatchAt") == -1 and parity.get("steps", 0) > 0,
            "Environment gate lacks browser replay evidence")


def check_generated_acceptance(acceptance, build_digest):
    """Use the package's versioned play-first acceptance record."""
    require(acceptance.get("version") == 1 and acceptance.get("buildDigest") == build_digest,
            "Generated package lacks build-bound play-first acceptance")
    grades = acceptance.get("grades", {})
    require(all(grades.get(key) in ("S", "A", "B")
                for key in ("stability", "playability", "visuals", "interactionFeedback")),
            "Generated package has a missing or below-B acceptance grade")
    for key, role in (("ownerAcceptance", "owner"), ("visualReview", "reviewer")):
        approval = acceptance.get(key, {})
        person = approval.get(role)
        require(approval.get("verdict") == "pass" and isinstance(person, str) and person.strip(),
                f"Generated package lacks passing {key}")


def validate_protocol(protocol):
    """Require known finite budgets and a frozen set of learner checkpoints."""
    for name in ("fitEpisodesPerCell", "testEpisodesPerCell", "workers", "rollout", "searchBudget",
                 "maxSteps", "bootstrapReplicates", "episodeSeconds", "suiteSeconds"):
        require(type(protocol.get(name)) is int and protocol[name] > 0, f"Invalid study budget {name}")
    seeds = protocol["trainingSeeds"]
    require(len(set(seeds)) == len(seeds) >= 3 and all(type(x) is int and x >= 0 for x in seeds),
            "At least three distinct PPO training seeds are required")
    checkpoints = protocol["checkpoints"]
    stride = protocol["workers"] * protocol["rollout"]
    require(len(checkpoints) >= 2 and checkpoints[0] == 0 and sorted(set(checkpoints)) == checkpoints
            and all(type(step) is int and step % stride == 0 for step in checkpoints),
            "Missing, duplicate or unaligned frozen PPO checkpoint")


class PolicyTimeout(Exception):
    """A bounded policy did not supply a decision in time."""


class ProcessPolicy:
    """Send a public-only JSON Lines view to a bundled scripted policy."""

    def __init__(self, command, cwd):
        self.child = subprocess.Popen(command, cwd=cwd, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.deadline = None
        self.timed_out = False

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.child.stdin.close()
        try:
            self.child.wait(timeout=2)
        except subprocess.TimeoutExpired:
            self.child.kill()
            self.child.wait()
        self.child.stdout.close()

    def request(self, op, **fields):
        """Exchange a request with a trusted packaged policy."""
        if self.timed_out:
            raise PolicyTimeout("Policy worker timed out earlier in this arm")
        self.child.stdin.write(json.dumps({"op": op, **fields}) + "\n")
        self.child.stdin.flush()
        if sys.platform != "win32" and self.deadline is not None:
            if not select([self.child.stdout], [], [], max(0, self.deadline - time.monotonic()))[0]:
                self.timed_out = True
                raise PolicyTimeout("Scripted policy exceeded the episode deadline")
        response = self.child.stdout.readline()
        if not response:
            raise RuntimeError("Policy worker returned no response")
        return json.loads(response)

    def reset(self, seed):
        """Reset stochastic policy state for a matched episode."""
        self.request("reset", policySeed=seed)

    def __call__(self, observation, legal):
        return self.request("act", observation=observation, legal=legal)


class ModelPolicy:
    """Evaluate one already-provisioned command with no retries or implicit fallback."""

    def __init__(self, config, cwd):
        self.config, self.cwd = config, cwd
        self.total_calls = 0
        self.deadline = None

    def reset(self, seed):
        """Start the fixed per-episode call budget."""
        self.calls = 0

    def __call__(self, observation, legal):
        if self.calls >= self.config["callsPerEpisode"]:
            raise PolicyTimeout("model call budget exhausted")
        prompt = ("Choose one legal action ID using the public observation. Reply with a JSON string only.\n"
                  + json.dumps({"observation": observation, "legal": legal}, ensure_ascii=False))
        timeout = self.config["secondsPerCall"]
        if self.deadline is not None:
            timeout = min(timeout, self.deadline - time.monotonic())
        if timeout <= 0:
            raise PolicyTimeout("episode deadline reached")
        self.calls += 1
        self.total_calls += 1
        try:
            result = subprocess.run(self.config["argv"], input=prompt, text=True, capture_output=True,
                                    timeout=timeout, cwd=self.cwd)
        except subprocess.TimeoutExpired as exc:
            raise PolicyTimeout("model call timed out") from exc
        if result.returncode:
            raise RuntimeError("Model command failed")
        try:
            return json.loads(result.stdout)
        except json.JSONDecodeError:
            return None


def legal_move(legal, move):
    """Check the discrete action ID against the public mask before stepping."""
    return isinstance(move, str) and any(action["id"] == move for action in legal)


class PublicSearch:
    """Plan over public observation transitions collected on fitting tasks only."""

    def __init__(self, budget):
        self.budget = budget
        self.graph = defaultdict(lambda: defaultdict(Counter))

    def fit(self, transitions):
        """Add empirical edges supplied by the fit-only replay ledger."""
        for obs, action, reward, next_obs, success in transitions:
            self.graph[obs][action][reward, next_obs, success] += 1

    def reset(self, seed):
        """Use the matched policy seed for ties and unseen states."""
        self.rng = random.Random(seed)

    def __call__(self, observation, legal):
        ids = [action["id"] for action in legal]
        self.rng.shuffle(ids)
        remaining = self.budget

        def value(state, action, depth):
            nonlocal remaining
            edges = self.graph.get(state, {}).get(action)
            if not edges or remaining <= 0:
                return -0.01
            remaining -= 1
            total, support = 0.0, 0
            for (reward, target, terminal), count in edges.most_common(4):
                if terminal is not None:
                    future = float(terminal)
                elif depth > 1 and remaining > 0:
                    future = max((value(target, move, depth - 1)
                                  for move in sorted(self.graph.get(target, {}))[:4]), default=0)
                else:
                    future = 0
                total += count * (reward + 0.99 * future)
                support += count
            return total / support

        state = digest(observation)
        return max(ids, key=lambda move: value(state, move, 3))


def episodes_summary(rows, replicates):
    """Resample independent families and learner seeds, keeping tasks paired within cells."""
    if not rows:
        return {}
    counts = Counter(row["status"] for row in rows)
    groups = defaultdict(lambda: defaultdict(list))
    for row in rows:
        task = row["task"]
        groups[task["split"]][row.get("trainingSeed")].append(row["success"])
    families = list(groups)
    seeds = list(groups[families[0]])
    require(all(set(group) == set(seeds) for group in groups.values()), "Missing frozen training seed in a family")
    means = {family: {seed: statistics.mean(values) for seed, values in group.items()}
             for family, group in groups.items()}

    def average(fs, ss):
        return statistics.mean(means[family][seed] for family in fs for seed in ss)

    interval = None
    axes = (["family"] if len(families) >= 2 else []) + (["trainingSeed"] if len(seeds) >= 2 else [])
    if axes:
        rng = random.Random(61749)
        boot = sorted(average(rng.choices(families, k=len(families)), rng.choices(seeds, k=len(seeds)))
                      for _ in range(replicates))
        interval = [boot[int((len(boot) - 1) * q)] for q in (0.025, 0.975)]
    scores = [row["score"] for row in rows if row["score"] is not None]
    return {"episodes": len(rows), "wins": sum(row["success"] for row in rows), "counts": dict(counts),
            "successRate": average(families, seeds), "clusterBootstrap95": interval,
            "bootstrapAxes": axes, "families": len(families), "trainingSeeds": len(seeds) if seeds != [None] else 0,
            "meanReturn": statistics.mean(row["return"] for row in rows),
            "meanTerminalScore": statistics.mean(scores) if scores else None,
            "meanDecisions": statistics.mean(row["steps"] for row in rows),
            "seconds": sum(row["seconds"] for row in rows)}


def paired_summary(left, right, replicates):
    """Compute matched differences before resampling families and learner seeds."""
    baseline = {digest(row["task"]): row for row in right}
    require({digest(row["task"]) for row in left} == set(baseline), "Baseline comparison is unpaired")
    assignments = defaultdict(list)
    for row in left:
        assignments[row.get("trainingSeed")].append(row["task"])
    require(all(sequence == [row["task"] for row in right] for sequence in assignments.values()),
            "Each frozen policy must cover the same ordered tasks")
    differences = [{**row, "success": int(row["success"]) - int(baseline[digest(row["task"])]["success"])}
                   for row in left]
    summary = episodes_summary(differences, replicates)
    return {"deltaSuccessRate": summary["successRate"], **{
        key: summary[key] for key in ("clusterBootstrap95", "bootstrapAxes", "families", "trainingSeeds")}}


def freeze_checkpoints(directory, expected, actual):
    """Require every predeclared checkpoint and verify the exact frozen bytes."""
    require(set(actual) == set(expected), "Missing frozen PPO checkpoint")
    for step, sha in actual.items():
        require(hash_file(directory / f"ppo-{step}.pt") == sha, f"Changed PPO checkpoint {step}")


def run_suite(manifest_path, output, exports, gate_dir, diagnostic=False, model_config=None):
    """Run all admitted builds and write a separate leaderboard and diagnostics."""
    from .benchmark_rollout import execute, transfer

    suite = read(manifest_path)
    require(suite["format"] == "ga.benchmark-suite.v1", "Unknown benchmark suite format")
    protocol = suite["protocol"]
    validate_protocol(protocol)
    if model_config:
        require(model_config.get("argv") and model_config.get("id"), "Model command and stable model ID required")
        for key in ("callsPerEpisode", "secondsPerCall"):
            require(type(model_config.get(key)) is int and model_config[key] > 0, f"Invalid model budget {key}")
        require(type(model_config.get("maxCalls")) is int and model_config["maxCalls"] > 0,
                "Provide a finite suite-wide model call budget")
    output.mkdir()
    start = time.monotonic()
    deadline = start + protocol["suiteSeconds"]
    write(output / "suite.json", suite)
    leaderboard = {"format": "ga.benchmark-leaderboard.v1", "suiteSha256": hash_file(manifest_path),
                   "protocol": protocol, "admissions": [], "builds": {}, "status": "no-admitted-builds",
                   "host": {"platform": platform.platform(), "python": platform.python_version(),
                            "node": subprocess.check_output(["node", "--version"], text=True).strip()},
                   "model": {"status": "configured", "id": model_config["id"],
                             "configSha256": digest(model_config)} if model_config else
                            {"status": "unavailable", "reason": "No model command configured for this run"},
                   "runnerFiles": {str(file.relative_to(REPO)): hash_file(file) for file in [
                       Path(__file__), Path(__file__).with_name("benchmark_rollout.py"),
                       BASELINES / "ppo.py", BRIDGE]}}
    diagnostics = {}
    admitted = {}
    completed = {}
    ids = [entry["id"] for entry in suite["exports"]]
    require(len(set(ids)) == len(ids), "Duplicate export ID")
    for entry in suite["exports"]:
        package = inside(exports, entry["path"])
        record = {"id": entry["id"], "status": "rejected"}
        leaderboard["admissions"].append(record)
        try:
            current, declaration, dataset, named = lock(package, entry, protocol)
            require(current == entry["lock"], "Build, rule binding or dataset changed since sealing")
            gate_file = inside(gate_dir, entry["id"] + ".json")
            report = read(gate_file)
            record["gateSha256"] = hash_file(gate_file)
            check_gate(report, current["buildDigest"])
            if entry["provenance"] == "generated":
                accept = package / "qa/acceptance.json"
                check_generated_acceptance(read(accept), current["buildDigest"])
                record["acceptanceSha256"] = hash_file(accept)
            require(named or diagnostic, "No declared named family folds")
            action_space = declaration["env"].get("actionSpace")
            require(action_space and not any("params" in action for action in action_space.values()),
                    "Suite requires discrete action IDs")
            observed = node(BRIDGE, "audit", package, input=json.dumps(dataset["fit"] + dataset["test"]))
            audit_families(named, dataset, observed)
            record["status"] = "benchmark" if named else "evaluation-only"
            if not named:
                record["reason"] = "Ordinary seed splits only"
            admitted[entry["id"]] = (entry, package, declaration, dataset, observed, named)
        except (KeyError, OSError, ValueError, subprocess.SubprocessError) as exc:
            record["reason"] = str(exc)
        print(json.dumps(record), flush=True)
    if model_config:
        upper = sum(len(value[3]["test"]) for value in admitted.values() if value[-1]) * model_config["callsPerEpisode"]
        require(upper <= model_config["maxCalls"], "Model budget cannot cover all matched benchmark cells")

    for entry, package, declaration, dataset, observed, named in admitted.values():
        key = entry["id"]
        print(f"Running {key}", flush=True)
        result = execute(output / key, package, declaration, dataset, observed, protocol, deadline,
                         model_config=model_config if named else None)
        require(lock(package, entry, protocol)[0] == entry["lock"], f"Build changed during run: {key}")
        (leaderboard["builds"] if named else diagnostics)[key] = result
        completed[key] = result
        write(output / "leaderboard.json", leaderboard)
        write(output / "diagnostics.json", diagnostics)
    pairs = []
    for pair in suite.get("transferPairs", []):
        if not all(key in admitted for key in pair):
            continue
        rows = transfer(pair, admitted, completed, output, protocol, deadline)
        for key in pair:
            entry, package = admitted[key][:2]
            require(lock(package, entry, protocol)[0] == entry["lock"], "Transfer build changed during run")
        pairs.extend(rows)
    leaderboard["status"] = ("complete" if len(leaderboard["builds"]) == len(ids) else
                             "partial" if leaderboard["builds"] else "no-admitted-builds")
    leaderboard["diagnosticBuilds"] = sorted(diagnostics)
    leaderboard["wallSeconds"] = time.monotonic() - start
    write(output / "leaderboard.json", leaderboard)
    write(output / "diagnostics.json", diagnostics)
    write(output / "transfer.json", pairs)
    return leaderboard


def main(args):
    """Run the suite branch of the legacy study entry point."""
    config = read(args.model_config) if args.model_config else None
    result = run_suite(args.suite.resolve(), args.out.resolve(), args.exports.resolve(), args.gate_dir.resolve(),
                       args.diagnostic, config)
    print(f"{result['status']}: {args.out / 'leaderboard.json'}", flush=True)
    succeeded = result["status"] == "complete" or (args.diagnostic and result["diagnosticBuilds"])
    return 0 if succeeded else 1
