"""Deterministic Q-table revisions for the arena's Python policy protocol."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "harness/agent-api/baselines"))
from policy import candidates, model_table, random_move as random_move, state_key

def seeded_random(seed):
    """Return the Mulberry32 generator used for the study's seed streams."""
    mask = (1 << 32) - 1
    while True:
        seed = (seed + 0x6D2B79F5) & mask
        mixed = ((seed ^ (seed >> 15)) * (seed | 1)) & mask
        mixed ^= (mixed + (mixed ^ (mixed >> 7)) * (mixed | 61)) & mask
        yield (mixed ^ (mixed >> 14)) / (1 << 32)

def serve_policy(act, reset=lambda seed: None):
    for line in sys.stdin:
        request = json.loads(line)
        if request["op"] == "reset":
            reset(request["policySeed"])
            print("null", flush=True)
        elif request["op"] == "act":
            print(json.dumps(act(request["observation"], request["legal"])), flush=True)
        else:
            raise ValueError("Unknown policy operation")

def run_policy(model, correction):
    table, random = model_table(model, "qLearning"), None

    def reset(seed):
        nonlocal random
        random = seeded_random(seed)

    def act(observation, legal):
        scores = table["states"].get(state_key(observation, model["features"]), {})
        ranked = []
        for key, move in candidates(legal):
            action_id = move if isinstance(move, str) else move["id"]
            total, count = correction.get(action_id, (0, 1))
            ranked.append((scores.get(key, table["prior"].get(key, 0)) + 0.15 * total / count, move))
        best = max(score for score, _ in ranked)
        tied = [move for score, move in ranked if score == best]
        return tied[int(next(random) * len(tied))]

    serve_policy(act, reset)

def revise(path, generation, model, episodes):
    """Freeze a candidate using up to six incumbent training examples."""
    correction = {}
    for episode in episodes[:6] if generation == 2 else ():
        for frame in episode["trace"]["frames"]:
            for seat, decision in frame["decisions"].items():
                move = decision["move"]
                row = correction.setdefault(move if isinstance(move, str) else move["id"], [0, 0])
                row[0] += 2 * episode["outcomes"][seat]["success"] - 1
                row[1] += 1
    with path.open("x", encoding="utf-8") as out:
        out.write(f"import sys\nsys.path.insert(0, {str(ROOT)!r})\n"
                  f"from eval.agents.policies.reviser import run_policy\nrun_policy({model!r}, {correction!r})\n")
