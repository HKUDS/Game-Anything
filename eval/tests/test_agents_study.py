"""Check promotion recovery and frozen candidate replay."""

from argparse import Namespace
import json
import subprocess
import sys

import pytest

from eval.agents.policies.reviser import revise
from eval.agents.study import Study
from eval.harness_ab.io import REPO, read


def test_promotion_resumes_after_two_interrupted_attempts(tmp_path, monkeypatch):
    directory = tmp_path / "results" / "glider"
    args = Namespace(output=tmp_path, staged=None, resume=True)
    attempts = []

    def evolve(package, attempt, *args):
        attempts.append(attempt)
        with (attempt / "selection.jsonl").open("x", encoding="utf-8") as log:
            log.write(attempt.name + "\n")
        if len(attempts) < 3:
            raise KeyboardInterrupt
        return {"champion": "candidate"}

    monkeypatch.setattr(Study, "evolve", staticmethod(evolve))
    directory.mkdir(parents=True)
    for _ in range(2):
        with pytest.raises(KeyboardInterrupt):
            Study(args).promote(tmp_path, directory)
    assert Study(args).promote(tmp_path, directory) == {"champion": "candidate"}
    assert [attempt.name for attempt in attempts] == ["evolution", "evolution-retry", "evolution-retry-2"]
    for attempt in attempts:
        assert (attempt / "selection.jsonl").read_text(encoding="utf-8") == attempt.name + "\n"


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_generated_candidate_validates_and_replays_trained_slots(tmp_path, version):
    action_space = read(REPO / "harness/cli/test/fixtures/env-v2/ga.json")["env"]["actionSpace"]
    policy = tmp_path / "candidate.py"
    model = {
        "format": f"ga.baselines.{version}", "features": [],
        "qLearning": {"states": {"[]": {"1:send": 10, "0:wait": 1}}, "prior": {}},
    }
    revise(policy, 1, model, [])
    requests = [
        {"op": "reset", "policySeed": 7},
        {"op": "act", "observation": {}, "legal": [{"id": "send", **action_space["send"]}, {"id": "wait"}]},
    ]
    run = subprocess.run([sys.executable, "-B", policy], input="\n".join(map(json.dumps, requests)) + "\n",
                         capture_output=True, text=True, timeout=10)
    if version == "v1":
        assert run.returncode != 0
        assert run.stdout == ""
        assert "ga.baselines.v1: action slots are ambiguous" in run.stderr
    else:
        assert run.returncode == 0, run.stderr
        assert [json.loads(line) for line in run.stdout.splitlines()] == [
            None, {"id": "send", "params": {"chips": [2, 2, 2], "word": "aa"}},
        ]


def test_frozen_tasks_distinguish_mechanics_and_seeds():
    from eval.agents.benchmark import audit_families, task_grid

    manifest = {"env": {
        "tasks": {"difficulties": [0, 1], "scenarios": ["solo"],
                  "splits": {"source": {"from": 10, "to": 20}, "target": {"from": 110, "to": 120}}},
        "benchmark": {"familyFolds": {"train": ["source"], "heldout": ["target"]}},
    }}
    protocol = {"datasetSeed": 7, "fitEpisodesPerCell": 2, "testEpisodesPerCell": 3}
    dataset, named = task_grid(manifest, {"scenario": "solo", "tiers": [0, 1]}, protocol)
    assert named
    rows = [{"task": task, "familyId": task["split"], "fingerprint": str(i),
             "familySignature": task["split"] + str(task["difficulty"])}
            for i, task in enumerate(dataset["fit"] + dataset["test"])]
    audit_families(named, dataset, rows)
    rows[-1]["familySignature"] = rows[-2]["familySignature"] = rows[-3]["familySignature"] = "source0"
    with pytest.raises(ValueError, match="Shared family mechanics"):
        audit_families(named, dataset, rows)
    manifest["env"]["tasks"]["splits"]["target"]["from"] = 20
    with pytest.raises(ValueError, match="seed ranges overlap"):
        task_grid(manifest, {"scenario": "solo", "tiers": [0, 1]}, protocol)


def test_gate_and_checkpoint_evidence_must_match_frozen_bytes(tmp_path):
    from eval.agents.benchmark import check_gate, freeze_checkpoints
    from eval.harness_ab.io import hash_file

    gate = {"buildDigest": "build-1", "suites": {"env": {"status": "PASS", "details": {
        "equivalence": {"mismatchAt": -1, "steps": 14},
    }}}}
    check_gate(gate, "build-1")
    with pytest.raises(ValueError, match="changed build"):
        check_gate(gate, "build-2")
    gate["suites"]["env"]["status"] = "FAIL"
    with pytest.raises(ValueError, match="Environment gate FAIL"):
        check_gate(gate, "build-1")
    first = tmp_path / "ppo-0.pt"
    last = tmp_path / "ppo-8.pt"
    first.write_bytes(b"initial")
    last.write_bytes(b"final")
    frozen = {0: hash_file(first), 8: hash_file(last)}
    freeze_checkpoints(tmp_path, [0, 8], frozen)
    with pytest.raises(ValueError, match="Missing frozen PPO checkpoint"):
        freeze_checkpoints(tmp_path, [0, 4, 8], frozen)
    last.write_bytes(b"replaced")
    with pytest.raises(ValueError, match="Changed PPO checkpoint"):
        freeze_checkpoints(tmp_path, [0, 8], frozen)


def test_matched_uncertainty_includes_timeout_and_clusters_training_seeds():
    from eval.agents.benchmark import episodes_summary, paired_summary

    tasks = [{"seed": 1, "split": "a"}, {"seed": 2, "split": "b"}]
    rows = [{"task": task, "trainingSeed": seed, "status": "timeout" if seed == 2 else "terminal",
             "success": seed != 2, "score": None if seed == 2 else 1, "return": 0.0, "steps": 1, "seconds": 1.0}
            for task in tasks for seed in range(3)]
    baseline = [{**rows[i], "trainingSeed": None, "success": False} for i in (0, 3)]
    summary = episodes_summary(rows, 1000)
    assert summary["counts"] == {"terminal": 4, "timeout": 2}
    assert summary["families"] == 2
    assert summary["trainingSeeds"] == 3
    assert summary["episodes"] == 6
    assert summary["meanTerminalScore"] == 1
    paired = paired_summary(rows, baseline, 1000)
    assert paired["deltaSuccessRate"] == pytest.approx(2 / 3)
    assert paired["clusterBootstrap95"][0] < paired["deltaSuccessRate"] < paired["clusterBootstrap95"][1]
    with pytest.raises(ValueError, match="unpaired"):
        paired_summary(rows, baseline[:1], 1000)


def test_public_search_uses_only_seen_public_edges_and_never_returns_illegal():
    from eval.agents.benchmark import PublicSearch, digest

    search = PublicSearch(8)
    search.reset(671)
    opening, next_view = {"signal": 0}, {"signal": 1}
    search.fit([
        (digest(opening), "a", 0, digest(next_view), None),
        (digest(next_view), "b", 1, None, True),
        (digest(opening), "c", 0, None, False),
    ])
    assert search(opening, [{"id": "a"}, {"id": "c"}]) == "a"
    assert search(opening, [{"id": "c"}]) == "c"
    assert search({"signal": -1}, [{"id": "a"}, {"id": "c"}]) in {"a", "c"}


def test_model_ledger_counts_only_calls_started_for_each_task(tmp_path):
    from eval.agents.benchmark import ModelPolicy, PolicyTimeout
    from eval.agents.benchmark_rollout import evaluate_arm

    class Client:
        description = {"digest": "fixture"}

        def request(self, op, **params):
            if op == "reset":
                if params["seed"] == 2:
                    raise ValueError("environment timed out")
                return {"active": ["player"], "seat": "player", "observation": {}, "legal": [{"id": "go"}]}
            assert op == "seats"
            return ["player"]

    model = ModelPolicy({"argv": [sys.executable, "-c", "print('null')"],
                         "callsPerEpisode": 1, "secondsPerCall": 5}, tmp_path)
    tasks = [{"seed": seed, "difficulty": 1} for seed in (1, 2, 3)]
    ledger = tmp_path / "model.jsonl"
    rows = evaluate_arm(Client(), tasks, model, {"episodeSeconds": 10, "maxSteps": 1},
                        float("inf"), ledger, "fixed-budget-model")
    assert [row["status"] for row in rows] == ["invalid", "timeout", "invalid"]
    assert [json.loads(line)["modelCalls"] for line in ledger.read_text().splitlines()] == [1, 0, 1]

    model.reset(4)
    model.deadline = 0
    with pytest.raises(PolicyTimeout, match="episode deadline"):
        model({}, [{"id": "go"}])
    assert model.calls == 0


def test_model_timeout_has_no_policy_fallback(tmp_path):
    from eval.agents.benchmark import ModelPolicy, PolicyTimeout

    model = ModelPolicy({"argv": [sys.executable, "-c", "import time; time.sleep(3)"],
                         "callsPerEpisode": 1, "secondsPerCall": 1}, tmp_path)
    model.reset(9)
    with pytest.raises(PolicyTimeout, match="timed out"):
        model({}, [{"id": "a"}])
    with pytest.raises(PolicyTimeout, match="budget exhausted"):
        model({}, [{"id": "a"}])


def test_generated_acceptance_requires_real_approval_and_grades():
    from eval.agents.benchmark import check_generated_acceptance

    acceptance = {"version": 1, "buildDigest": "frozen",
                  "grades": dict.fromkeys(("stability", "playability", "visuals", "interactionFeedback"), "B"),
                  "ownerAcceptance": {"verdict": "pass", "owner": "owner"},
                  "visualReview": {"verdict": "pass", "reviewer": "reviewer"}}
    check_generated_acceptance(acceptance, "frozen")
    with pytest.raises(ValueError, match="build-bound"):
        check_generated_acceptance(acceptance, "a new build")
    acceptance["ownerAcceptance"]["verdict"] = "pending"
    with pytest.raises(ValueError, match="ownerAcceptance"):
        check_generated_acceptance(acceptance, "frozen")


def test_replay_checks_both_reward_and_terminal_verifier():
    from eval.agents.benchmark_rollout import verify_replay

    class Replay:
        def request(self, op, **params):
            if op == "reset":
                assert params["seed"] == 17
                return {"active": ["player"]}
            if op == "step":
                assert params["action"] == "go"
                return {"active": [], "rewards": {"player": 1}}
            assert op == "verify"
            return {"success": True, "outcome": "won", "score": 10}

    row = {"task": {"seed": 17}, "seat": "player", "actions": [{"seat": "player", "action": "go"}],
           "return": 1, "verifier": {"success": True, "outcome": "won", "score": 10}, "replayId": "replay"}
    assert verify_replay(Replay(), row)["replayId"] == "replay"
    with pytest.raises(ValueError, match="natural ending and return"):
        verify_replay(Replay(), {**row, "return": 3})
    with pytest.raises(ValueError, match="verifier changed"):
        verify_replay(Replay(), {**row, "verifier": None})


def test_diagnostic_exit_requires_a_completed_diagnostic(monkeypatch, tmp_path):
    from eval.agents import benchmark

    result = {"status": "no-admitted-builds", "diagnosticBuilds": []}
    monkeypatch.setattr(benchmark, "run_suite", lambda *_args: result)
    flags = Namespace(suite=tmp_path / "suite.json", out=tmp_path / "out",
                      exports=tmp_path, gate_dir=tmp_path, diagnostic=True, model_config=None)
    assert benchmark.main(flags) == 1
    result["diagnosticBuilds"].append("diagnostic-1")
    assert benchmark.main(flags) == 0
    flags.diagnostic = False
    assert benchmark.main(flags) == 1
