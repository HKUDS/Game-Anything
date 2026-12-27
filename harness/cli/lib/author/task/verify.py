"""Replay each locked trace via the Python client."""
import json
from pathlib import Path
from ga_env import Env


def compare(actual, expected, tolerance, path="frame"):
    """Compare events exactly and native coordinates within tolerance."""
    if isinstance(expected, dict):
        assert actual.keys() == expected.keys(), path
        for key, value in expected.items():
            compare(actual[key], value, tolerance, f"{path}.{key}")
    elif isinstance(expected, list):
        assert len(actual) == len(expected), path
        for index, item in enumerate(expected):
            compare(actual[index], item, tolerance, f"{path}.{index}")
    elif tolerance and path.endswith((".x", ".y", ".z")):
        assert abs(actual - expected) <= tolerance, path
    else:
        assert actual == expected, path


root = Path(__file__).resolve().parent
trace = json.loads((root / "trace.json").read_text())
tolerance = trace["task"]["tolerance"]
with Env(command=["node", str(root / "run.mjs"), "serve"]) as client:
    for name, case in trace["traces"].items():
        frame = client.request("reset", **case["options"])
        compare(frame, case["frames"][0], tolerance)
        for index, action in enumerate(case["inputs"], 1):
            params = action if isinstance(action, dict) and "moves" in action else {"action": action}
            frame = client.request("step", **params)
            compare(frame, case["frames"][index], tolerance)
        print(name, len(case["inputs"]))
