"""Measure fixed regions in two local clips without feeding frames into rendering."""

import argparse
import csv
import os
from pathlib import Path
import subprocess

import numpy as np


# Fixed screen-space crops of the oblique view, after scaling to 480 x 270.
REGIONS = {
    "frame": (0, 270, 0, 480),
    "far": (75, 125, 0, 155),
    "glass": (48, 161, 285, 435),
    "bank": (141, 196, 116, 213),
    "water": (207, 269, 111, 354),
}
FIELDS = ["p05", "p50", "p95", "p99", "horizontal_difference", "temporal_difference"]


def measure(path):
    """Decode each frame and return descriptive statistics for every crop."""
    cmd = [os.environ.get("FFMPEG", "ffmpeg"), "-v", "error", "-xerror",
           "-i", str(path), "-an", "-vf", "scale=480:270", "-pix_fmt",
           "rgb24", "-vsync", "0", "-f", "rawvideo", "-"]
    result = {name: [] for name in REGIONS}
    previous = {}
    size = 480 * 270 * 3
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as process:
        while True:
            raw = process.stdout.read(size)
            if not raw:
                break
            if len(raw) != size:
                raise ValueError(f"Incomplete frame in {path}")
            frame = np.frombuffer(raw, np.uint8).reshape(270, 480, 3)
            y = frame.astype(np.float32) @ np.array([.2126, .7152, .0722], dtype=np.float32)
            for name, (top, bottom, left, right) in REGIONS.items():
                roi = y[top:bottom, left:right]
                levels = np.percentile(roi, [5, 50, 95, 99])
                edge = np.abs(np.diff(roi, axis=1)).mean()
                change = np.abs(roi - previous.get(name, roi)).mean()
                result[name].append([*levels, edge, change])
                previous[name] = roi
        if process.wait() != 0:
            raise RuntimeError(f"Video decode failed for {path}")
    if not result["frame"]:
        raise ValueError(f"No video frames in {path}")
    return {name: np.asarray(rows) for name, rows in result.items()}


def main():
    """Compare clips by normalized shot progress and preserve both frame indices."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("render", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    reference = measure(args.reference)
    render = measure(args.render)
    n, m = len(reference["frame"]), len(render["frame"])
    print(f"Reference {n} frames, render {m} frames")
    # Use the longer sequence as the timeline so no frame is omitted.
    indices = np.rint(np.linspace([0, 0], [n - 1, m - 1], max(n, m))).astype(int)
    with args.output.open("x", newline="", encoding="utf8") as target:
        writer = csv.writer(target)
        writer.writerow(["region", "ref_frame", "render_frame"] +
                        [f"{clip}_{field}" for clip in ("ref", "render") for field in FIELDS])
        for name in REGIONS:
            a, b = reference[name], render[name]
            print(name, a.mean(0).round(2), b.mean(0).round(2))
            for i, j in indices:
                writer.writerow([name, i, j, *a[i].round(4), *b[j].round(4)])


if __name__ == "__main__":
    main()
