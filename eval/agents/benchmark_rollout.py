"""Replay policies and train masked PPO on public Game-Anything decision views."""

from collections import defaultdict
from contextlib import ExitStack
from importlib.metadata import version
import json
import random
import sys
from tempfile import TemporaryDirectory
import time
from types import SimpleNamespace

from eval.harness_ab.io import REPO, hash_file, write
from .benchmark import (BASELINES, BRIDGE, ModelPolicy, PolicyTimeout, ProcessPolicy, PublicSearch,
                        digest, episodes_summary, freeze_checkpoints, legal_move, paired_summary, require)

from ga_env import Env

POLICY_RUNNER = REPO / "harness/agent-api/js/policy-runner.mjs"


def reference(package, declaration):
    """Run the shipped reference using only the configured public policy protocol."""
    return ProcessPolicy(["node", str(POLICY_RUNNER), str(package / declaration["baselines"]["informed"])], package)


def policy_seed(task):
    """Share nuisance RNG seeds across the arms for a matched task."""
    return int(digest([task["seed"], task.get("scenario"), task["difficulty"]])[:8], 16)


class LegalRandom:
    """Select uniformly from legal action IDs."""

    def reset(self, seed):
        """Reset the task-matched random stream."""
        self.rng = random.Random(seed)

    def __call__(self, observation, legal):
        return self.rng.choice(legal)["id"]


class Episode:
    """Expose a focal seat and advance other seats with a frozen legal-random rival."""

    def __init__(self, client, task, max_steps, seconds, deadline, trace=True):
        self.client = client
        self.max_steps = max_steps
        self.started = time.monotonic()
        self.deadline = min(deadline, self.started + seconds)
        self.seed = policy_seed(task)
        self.rival = random.Random(self.seed ^ 0xEF2C170B)
        self.task = task
        self.steps = 0
        self.total = 0.0
        self.trace = [] if trace else None
        self.outcome = None
        self.view = client.request("reset", **task)
        self.seat = client.request("seats")[0]
        self.advance()

    @property
    def done(self):
        return not self.view["active"]

    @property
    def over_budget(self):
        return self.steps >= self.max_steps or time.monotonic() >= self.deadline

    def respond(self, action):
        """Commit a checked joint or turn-based envelope and account for the focal reward."""
        view = self.view
        moves = {}
        for seat in view["active"]:
            if seat == self.seat:
                moves[seat] = action
            else:
                legal = view["legal"] if seat == view["seat"] else self.client.request("legal", seat=seat)
                moves[seat] = self.rival.choice(legal)["id"]
        if self.client.description.get("seats", {}).get("mode") == "simultaneous":
            envelope = {"moves": moves}
        else:
            seat = view["active"][0]
            envelope = {"seat": seat, "action": moves[seat]}
        if "tick" in view:
            envelope["tick"] = view["tick"]
        self.view = self.client.request("step", **envelope)
        self.total += self.view["rewards"][self.seat]
        self.steps += 1
        if self.trace is not None:
            self.trace.append(envelope)

    def advance(self):
        """Finish rival turns before yielding the next focal observation."""
        while not self.done and not self.over_budget and self.seat not in self.view["active"]:
            self.respond(None)
        if self.done and not self.view.get("truncated"):
            self.outcome = self.client.request("verify", seat=self.seat)
            require(self.outcome is not None and self.outcome == self.view["outcomes"][self.seat],
                    "Terminal verifier did not match the final observation")

    def public(self):
        """Return the focal public observation and legal action objects."""
        if self.view["seat"] == self.seat:
            return self.view["observation"], self.view["legal"]
        return tuple(self.client.request(op, seat=self.seat) for op in ("observe", "legal"))

    def step(self, action):
        """Play a focal action and all following rival actions before the next decision."""
        before = self.total
        self.respond(action)
        self.advance()
        return self.total - before

    def result(self, status=None):
        """Record every scheduled attempt, including failures and timeouts."""
        if status is None:
            status = ("terminal" if self.outcome is not None else
                      "timeout" if time.monotonic() >= self.deadline else "truncated")
        return {"task": self.task, "evaluationSeed": self.seed, "seat": self.seat,
                "status": status, "success": bool(self.outcome and self.outcome["success"]),
                "score": self.outcome["score"] if self.outcome is not None else None, "verifier": self.outcome,
                "steps": self.steps, "return": self.total, "seconds": time.monotonic() - self.started,
                **({"actions": self.trace, "replayId": digest([self.client.description["digest"], self.task, self.trace])}
                   if self.trace is not None else {})}


def is_timeout(exc):
    """Match the environment runner's finite-budget errors."""
    return any(message in str(exc).lower() for message in ("timeout", "timed out", "time or memory budget"))


def play(client, task, choose, protocol, deadline, search=None):
    """Run a policy on one task with no fallback after invalid or timed-out decisions."""
    require(time.monotonic() < deadline, "Suite time budget exhausted")
    seconds = protocol["episodeSeconds"]
    try:
        ep = Episode(client, task, protocol["maxSteps"], seconds, deadline)
    except ValueError as exc:
        if not is_timeout(exc):
            raise
        return {"task": task, "status": "timeout", "success": False, "score": None,
                "steps": 0, "return": 0.0, "seconds": seconds, "error": str(exc)}
    transitions = []
    if isinstance(choose, (ProcessPolicy, ModelPolicy)):
        choose.deadline = ep.deadline
    try:
        choose.reset(ep.seed)
    except PolicyTimeout as exc:
        return {**ep.result("timeout"), "error": str(exc)}
    while not ep.done and not ep.over_budget:
        obs, legal = ep.public()
        try:
            move = choose(obs, legal)
        except PolicyTimeout as exc:
            return {**ep.result("timeout"), "error": str(exc)}
        except RuntimeError as exc:
            return {**ep.result("policy-error"), "error": str(exc)}
        if time.monotonic() >= ep.deadline:
            return ep.result("timeout")
        if not legal_move(legal, move):
            return {**ep.result("invalid"), "invalidAction": move}
        try:
            reward = ep.step(move)
        except ValueError as exc:
            message = str(exc)
            if not is_timeout(exc):
                raise
            return {**ep.result("timeout"), "error": str(exc)}
        if search is not None:
            next_obs = None if ep.done else digest(ep.public()[0])
            success = ep.outcome["success"] if ep.outcome is not None else None
            transitions.append((digest(obs), move, reward, next_obs, success))
    if search is not None and ep.outcome is not None:
        search.fit(transitions)
    return ep.result()


def append(path, row):
    """Append durable episode evidence immediately after producing it."""
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(row, ensure_ascii=False) + "\n")


def report_group(output, arm, rows, protocol, **extra):
    """Write per-arm aggregate statistics and the replay ledger."""
    by_tier = defaultdict(list)
    for row in rows:
        by_tier[row["task"]["difficulty"]].append(row)
    n = protocol["bootstrapReplicates"]
    return {"arm": arm, **extra, "summary": episodes_summary(rows, n),
            "byTier": {tier: episodes_summary(group, n) for tier, group in by_tier.items()},
            "ledger": output.name, "ledgerSha256": hash_file(output)}


def evaluate_arm(client, tasks, choose, protocol, deadline, ledger, arm, **extra):
    """Evaluate a frozen policy on the complete ordered test catalogue."""
    rows = []
    for task in tasks:
        if isinstance(choose, ModelPolicy):
            # Environment setup can time out before the policy's per-episode reset.
            calls_before = choose.total_calls
        row = {"arm": arm, **extra, **play(client, task, choose, protocol, deadline)}
        if isinstance(choose, ModelPolicy):
            row["modelCalls"] = choose.total_calls - calls_before
        append(ledger, row)
        rows.append(row)
    return rows


def verify_replay(client, row):
    """Execute a saved terminal trajectory and match its exact reward and verifier."""
    view = client.request("reset", **row["task"])
    total = 0.0
    for envelope in row["actions"]:
        require(view["active"], "Replay ended before the saved action sequence")
        view = client.request("step", **envelope)
        total += view["rewards"][row["seat"]]
    require(not view["active"] and not view.get("truncated") and total == row["return"],
            "Replay did not reach the recorded natural ending and return")
    verdict = client.request("verify", seat=row["seat"])
    require(verdict == row["verifier"], "Replay verifier changed")
    return {"replayId": row["replayId"], "steps": len(row["actions"]), "verifier": verdict}


def replay_witnesses(client, rows):
    """Replay the first available terminal win and loss on an independent session."""
    witnesses = {}
    for row in rows:
        success = row["success"]
        if row["status"] == "terminal" and success not in witnesses:
            witnesses[success] = verify_replay(client, row)
    return list(witnesses.values())


class FrozenPPO:
    """Score masked PPO checkpoints against a compatible public action and observation space."""

    def __init__(self, description):
        import gymnasium as gym
        from ga_gymnasium import _Spaces
        import torch
        sys.path.insert(0, str(BASELINES))
        from ppo import ActorCritic, encode, feature_size

        self.spaces = _Spaces(description)
        require(isinstance(self.spaces.action_space, gym.spaces.Discrete), "Suite PPO requires discrete action IDs")
        self.model = ActorCritic(feature_size(self.spaces.observation.space), self.spaces.action_space.n)
        self.torch, self.encode = torch, encode

    def load(self, file, sha):
        """Check the saved identity before loading weights for inference."""
        require(hash_file(file) == sha, "Checkpoint bytes changed before evaluation")
        self.model.load_state_dict(self.torch.load(file, weights_only=True, map_location="cpu"))
        self.model.eval()

    def reset(self, _seed):
        """Keep the frozen greedy chooser stateless across episodes."""

    def __call__(self, observation, legal):
        state = self.encode(self.spaces.observation.space, self.spaces.observation.encode(observation))
        mask = self.spaces.info(legal)["action_mask"] > 0
        with self.torch.inference_mode():
            policy, _ = self.model(self.torch.from_numpy(state), self.torch.from_numpy(mask))
        return self.spaces.action_ids[int(policy.logits.argmax())]


def run_ppo(directory, package, dataset, protocol, deadline):
    """Train each predeclared seed, freeze every step, and re-load it for scoring."""
    import gymnasium as gym
    from gymnasium.vector import AutoresetMode, SyncVectorEnv
    import torch
    from ga_gymnasium import _Spaces

    sys.path.insert(0, str(BASELINES))
    from ppo import ActorCritic, feature_size, train

    fit_log, test_log = directory / "fit.jsonl", directory / "ppo.jsonl"
    torch.set_num_threads(1)
    curves = defaultdict(list)
    weights = []

    class StudyEnv(gym.Env):
        def __init__(self, lane, seed, fit_seeds):
            self.client = Env(package)
            self.description = self.client.description
            self.spaces = _Spaces(self.description)
            self.action_space = self.spaces.action_space
            self.observation_space = self.spaces.observation.space
            self.tasks = random.Random(fit_seeds[lane])
            self.lane, self.seed, self.index = lane, seed, 0
            self.ep = None

        def view(self):
            obs, legal = self.ep.public()
            return self.spaces.observation.encode(obs), {"action_mask": self.spaces.info(legal)["action_mask"]}

        def reset(self, *, seed=None, options=None):
            super().reset(seed=seed)
            self.index += 1
            self.task = self.tasks.choice(dataset["fit"])
            append(fit_log, {"purpose": "fit", "arm": "ppo", "event": "reset", "trainingSeed": self.seed,
                             "lane": self.lane, "episode": self.index, "task": self.task})
            self.ep = Episode(self.client, self.task, protocol["maxSteps"], protocol["episodeSeconds"], deadline, trace=False)
            return self.view()

        def step(self, action):
            move = self.spaces.action_ids[int(action)]
            require(legal_move(self.ep.public()[1], move), "Masked learner selected an invalid action")
            reward = self.ep.step(move)
            outcome = self.ep.outcome is not None
            truncated = (self.ep.over_budget or self.ep.done) and not outcome
            if outcome or truncated:
                append(fit_log, {"purpose": "fit", "arm": "ppo", "event": "end", "trainingSeed": self.seed,
                                 "lane": self.lane, "episode": self.index, **self.ep.result()})
            obs, info = self.view()
            return obs, reward, outcome, truncated, info

        def close(self):
            if self.ep is not None and not self.ep.done and not self.ep.over_budget:
                append(fit_log, {"purpose": "fit", "arm": "ppo", "event": "stop", "trainingSeed": self.seed,
                                 "lane": self.lane, "episode": self.index, **self.ep.result("fit-checkpoint-stop")})
            self.client.close()

    with Env(package) as scored:
        spaces = _Spaces(scored.description)
        require(isinstance(spaces.action_space, gym.spaces.Discrete), "Suite PPO requires discrete action IDs")
        for seed in protocol["trainingSeeds"]:
            torch.manual_seed(seed)
            model = ActorCritic(feature_size(spaces.observation.space), spaces.action_space.n)
            optimizer = torch.optim.Adam(model.parameters(), lr=3e-4, eps=1e-5)
            seed_dir = directory / f"ppo-seed-{seed}"
            seed_dir.mkdir()
            checkpoints = protocol["checkpoints"]
            args = SimpleNamespace(seed=seed, rollout=protocol["rollout"], steps=checkpoints[-1],
                                   checkpoints=checkpoints, max_steps=protocol["maxSteps"], discount=0.99,
                                   text_scale=1.0, reward_scale=1.0)
            actual = {}

            def freeze(step):
                file = seed_dir / f"ppo-{step}.pt"
                torch.save(model.state_dict(), file)
                actual[step] = hash_file(file)
                weights.append({"trainingSeed": seed, "step": step, "file": str(file.relative_to(directory)),
                                "sha256": actual[step]})
                print(f"{directory.name} PPO seed {seed}, {step} decisions", flush=True)

            freeze(0)
            fit_seeds = random.Random(seed).sample(range(1 << 32), protocol["workers"])
            if args.steps:
                with ExitStack() as stack:
                    lanes = [StudyEnv(i, seed, fit_seeds) for i in range(protocol["workers"])]
                    for lane in lanes:
                        stack.callback(lane.close)
                    vector = SyncVectorEnv([lambda lane=lane: lane for lane in lanes],
                                           autoreset_mode=AutoresetMode.SAME_STEP)
                    train(args, vector, model, optimizer, freeze, initial_seeds=fit_seeds)
            freeze_checkpoints(seed_dir, checkpoints, actual)

        frozen = FrozenPPO(scored.description)
        for weight in weights:
            frozen.load(directory / weight["file"], weight["sha256"])
            step = weight["step"]
            curves[step].extend(evaluate_arm(scored, dataset["test"], frozen, protocol, deadline,
                                              test_log, "ppo", step=step, trainingSeed=weight["trainingSeed"],
                                              checkpointSha256=weight["sha256"]))
    return curves, weights, test_log, {name: version(name) for name in ("torch", "gymnasium", "numpy")}


def execute(directory, package, declaration, dataset, observed, protocol, deadline, model_config=None):
    """Run fixed comparators and PPO, separating fit and test evidence."""
    directory.mkdir()
    write(directory / "dataset.json", dataset)
    write(directory / "task-audit.json", observed)
    search = PublicSearch(protocol["searchBudget"])
    fit_log = directory / "fit.jsonl"
    witnesses = {}
    with (Env(package) as client, Env(package) as replay, reference(package, declaration) as informed,
          ExitStack() as model_resources):
        for arm, choose in [("reference", informed), ("legal-random", LegalRandom())]:
            for task in dataset["fit"]:
                row = play(client, task, choose, protocol, deadline, search=search)
                append(fit_log, {"purpose": "fit", "arm": "public-search", "collector": arm, **row})

        agents = [("legal-random", LegalRandom()), ("reference", informed), ("public-search", search)]
        if model_config:
            model_cwd = model_resources.enter_context(TemporaryDirectory(prefix="ga-study-model-"))
            agents.append(("fixed-budget-model", ModelPolicy(model_config, model_cwd)))
        leaderboard, baseline = [], None
        for arm, choose in agents:
            log = directory / f"{arm}.jsonl"
            rows = evaluate_arm(client, dataset["test"], choose, protocol, deadline, log, arm)
            witnesses[arm] = replay_witnesses(replay, rows)
            if baseline is None:
                baseline = rows
            leaderboard.append(report_group(log, arm, rows, protocol,
                               pairedVsLegalRandom=paired_summary(rows, baseline, protocol["bootstrapReplicates"])))
    curves, weights, ppo_log, versions = run_ppo(directory, package, dataset, protocol, deadline)
    with Env(package) as replay:
        for step, rows in sorted(curves.items()):
            witnesses[f"ppo-{step}"] = replay_witnesses(replay, rows)
            leaderboard.append(report_group(ppo_log, "ppo", rows, protocol, step=step,
                               pairedVsLegalRandom=paired_summary(rows, baseline, protocol["bootstrapReplicates"])))
    proof = directory / "replay-checks.json"
    write(proof, witnesses)
    return {"replayChecks": {"file": proof.name, "sha256": hash_file(proof)}, "versions": versions, "arms": leaderboard, "checkpoints": weights,
            "fit": {"file": fit_log.name, "sha256": hash_file(fit_log)}, "selection": [],
            "dataset": {"file": "dataset.json", "sha256": hash_file(directory / "dataset.json")},
            "taskAudit": {"file": "task-audit.json", "sha256": hash_file(directory / "task-audit.json")}}


def transfer(pair, admitted, completed, output, protocol, deadline):
    """Compare frozen source, public rule-conditioned source and target-native policies."""
    results = []
    for source, target in [pair, list(reversed(pair))]:
        source_entry, source_path, source_decl, _, _, _ = admitted[source]
        target_entry, target_path, target_decl, target_data, _, target_named = admitted[target]
        rule_file = target_path / "game/data/rule-description.json"
        command = ["node", str(BRIDGE), "conditioned", str(source_path), str(rule_file)]
        rows = {}
        with (Env(target_path) as env, reference(source_path, source_decl) as frozen,
              reference(target_path, target_decl) as native, ProcessPolicy(command, source_path) as conditioned):
            for arm, choose in [("frozen", frozen), ("rule-conditioned", conditioned), ("target-native", native)]:
                ledger = output / f"transfer-{source}-to-{target}-{arm}.jsonl"
                rows[arm] = evaluate_arm(env, target_data["test"], choose, protocol, deadline, ledger, arm)
                group = report_group(ledger, arm, rows[arm], protocol, source=source, target=target,
                                     sourceBuildDigest=source_entry["lock"]["buildDigest"],
                                     targetBuildDigest=target_entry["lock"]["buildDigest"],
                                     evidenceLevel="named-family" if target_named else "evaluation-only")
                if arm == "rule-conditioned":
                    group["ruleDescriptionSha256"] = hash_file(rule_file)
                    group["pairedVsFrozen"] = paired_summary(rows[arm], rows["frozen"],
                                                             protocol["bootstrapReplicates"])
                results.append(group)

            require(all(source_decl["env"][key] == target_decl["env"][key]
                        for key in ("observationSpace", "actionSpace")), "Transfer public spaces differ")
            model = FrozenPPO(env.description)
            arm = "ppo-zero-shot"
            ledger = output / f"transfer-{source}-to-{target}-{arm}.jsonl"
            curves = defaultdict(list)
            for weight in completed[source]["checkpoints"]:
                model.load(output / source / weight["file"], weight["sha256"])
                step = weight["step"]
                curves[step].extend(evaluate_arm(env, target_data["test"], model, protocol, deadline, ledger, arm,
                                                step=step, trainingSeed=weight["trainingSeed"],
                                                checkpointSha256=weight["sha256"]))
            for step, group in sorted(curves.items()):
                results.append(report_group(ledger, arm, group, protocol, step=step, source=source, target=target,
                                            sourceBuildDigest=source_entry["lock"]["buildDigest"],
                                            targetBuildDigest=target_entry["lock"]["buildDigest"],
                                            evidenceLevel="named-family" if target_named else "evaluation-only"))
    return results
