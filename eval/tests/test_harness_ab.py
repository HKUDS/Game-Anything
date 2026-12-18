"""Preserve the A/B benchmark's artifact, scoring and replay checks."""

from contextlib import suppress
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

import pytest

from eval.harness_ab.environment import measure
from eval.harness_ab.io import REPO, inside, inventory, read, write
from eval.harness_ab.replay import capture, read_replay
from eval.harness_ab.scoring import paired_summary, score_cell, score_range
from eval.harness_ab.study import PILOT_ROSTER, validate_roster

FIXTURES = Path(__file__).parent
PLAYING = dict(status="playing", progress=0)
WON = dict(status="won", progress=1)
LOST = dict(status="lost", progress=0)
CHECKS = ("opens", "newcomer", "looks", "fun", "domain", "trains")


def click(moves=()):
    return dict(type="click", x=0.2, y=0.8, moves=list(moves) if not isinstance(moves, str) else moves)


def test_artifact_and_replay_validation(tmp_path):
    for path in ("../rubric.py", "x\\y", "/index.html"):
        with pytest.raises(ValueError, match="package-relative"):
            inside(tmp_path, path)
    replay = tmp_path / "replay.json"
    write(replay, dict(seed=42, actions=[click("move")] * 3, retry=click()))
    assert len(read_replay(tmp_path, "replay.json")["actions"]) == 3
    write(replay, dict(seed=42, actions=[dict(type="evaluate")] * 3, retry=click()))
    with pytest.raises(ValueError, match="Invalid replay input"):
        read_replay(tmp_path, "replay.json")
    (tmp_path / "dir").mkdir()
    (tmp_path / "dir/file").symlink_to(replay)
    with pytest.raises(ValueError, match="link or special"):
        inventory(tmp_path)


def test_failed_artifact_write_preserves_previous_json(tmp_path):
    target = tmp_path / "commands.json"
    previous = [{"status": 0}]
    write(target, previous)
    code = """\
import errno
import resource
import signal
import sys
from eval.harness_ab.io import write

signal.signal(signal.SIGXFSZ, signal.SIG_IGN)
resource.setrlimit(resource.RLIMIT_FSIZE, (1024, 1024))
try:
    write(sys.argv[1], [{"command": "x" * 8192}])
except OSError as error:
    assert error.errno == errno.EFBIG
else:
    raise AssertionError("Expected the write to hit the file size limit")
"""
    subprocess.run([sys.executable, "-c", code, target], cwd=REPO, check=True, timeout=10)
    assert read(target) == previous
    assert list(tmp_path.iterdir()) == [target]
    write(target, [{"status": 1}])
    assert read(target) == [{"status": 1}]


@pytest.mark.parametrize("during_grace", [False, True])
def test_interrupt_stops_detached_evaluation_worker(tmp_path, during_grace):
    ready = tmp_path / "worker.pid"
    terminating = ready.with_suffix(".term")
    worker = """\
import os
from pathlib import Path
import signal
import sys

ready = Path(sys.argv[1])
signal.signal(signal.SIGTERM, lambda *_: ready.with_suffix(".term").touch())
scratch = ready.with_suffix(".tmp")
scratch.write_text(str(os.getpid()))
scratch.replace(ready)
while True:
    signal.pause()
"""
    parent = """\
from eval.harness_ab.io import communicate
import sys

communicate([sys.executable, "-c", *sys.argv[2:]], timeout=float(sys.argv[1]), grace=20)
"""
    timeout = "2" if during_grace else "30"
    with subprocess.Popen([sys.executable, "-c", parent, timeout, worker, ready], cwd=REPO,
                          stderr=subprocess.PIPE, text=True) as process:
        try:
            deadline = time.monotonic() + 10
            witness = terminating if during_grace else ready
            while not witness.exists():
                assert process.poll() is None and time.monotonic() < deadline, "Worker did not start"
                time.sleep(0.02)
            child = int(ready.read_text())
            process.send_signal(signal.SIGINT)
            _, error = process.communicate(timeout=10)
            assert process.returncode == -signal.SIGINT
            assert "KeyboardInterrupt" in error
            with pytest.raises(ProcessLookupError):
                os.kill(child, 0)
        finally:
            if process.poll() is None:
                process.kill()
            if ready.exists():
                with suppress(ProcessLookupError):
                    os.killpg(int(ready.read_text()), signal.SIGKILL)


def test_score_requires_parity_and_separates_unavailable_evidence():
    main = dict(before=PLAYING, after=[WON], end=WON, retry=PLAYING)
    alternate = dict(before=PLAYING, after=[LOST], end=LOST)
    openings = {f"{device}-{lang}": dict(state=PLAYING, lang=lang)
                for device in ("desktop", "phone") for lang in ("en", "zh-CN")}
    browser = dict(openings=openings, main=main, alternate=alternate, deterministic=True, errors=[])
    rows = [dict(deterministic=True, leak=False, differences=2, trainedStates=7, held=[dict(random=random, trained=WON)])
            for random in (WON, LOST)]
    environment = dict(traces=dict(main=main, alternate=alternate), rows=rows)
    review = {key: dict(status="pass") for key in ("newcomer", "looks", "fun", "domain")}
    assert score_range(score_cell(browser=browser, environment=environment, review=review)["checks"]) == [1, 1]
    assert score_range(score_cell(browser=browser, environment=environment)["checks"]) == [2 / 6, 1]
    no_alternate = dict(environment, traces=dict(main=main))
    assert score_cell(browser=browser, environment=no_alternate, review=review)["checks"]["domain"] == "pending"
    mismatch = dict(environment, traces=dict(main=main, alternate=main))
    assert score_cell(browser=browser, environment=mismatch, review=review)["checks"]["domain"] == "fail"
    no_retry = dict(browser, main=dict(main, retry=None))
    assert score_cell(browser=no_retry, environment=environment, review=review)["checks"]["opens"] == "fail"
    unavailable = score_cell(browser=browser, review=review, environmentUnavailable=True)["checks"]
    assert [unavailable[key] for key in ("domain", "trains", "fun")] == ["pending"] * 3
    assert score_range(score_cell(status="host_error")["checks"]) == [0, 1]


def test_complete_pairs_have_exact_point_bounds_even_with_reordered_repeats():
    def cell(arm, passes):
        return dict(brief="one", arm=arm, checks={
            key: "pass" if i < passes else "fail" for i, key in enumerate(CHECKS)})

    for passes in range(len(CHECKS) + 1):
        score = passes / len(CHECKS)
        assert score_range(cell("on", passes)["checks"]) == [score, score]

    for off in ([4, 1, 1], [2, 2, 2]):
        data = [cell("on", n) for n in [1, 1, 4]] + [cell("off", n) for n in off]
        result = paired_summary(data, draws=100)
        assert result["pairs"][0]["difference"] == [0, 0]
        assert result["meanDifferenceBounds"] == [0, 0]
        assert result["interval"]["bounds"] == [0, 0]


def test_intervals_pair_at_brief_level():
    def pair(brief, on, off):
        return [dict(brief=brief, arm=arm, checks=dict.fromkeys(CHECKS, status))
                for arm, status in (("on", on), ("off", off))]
    data = pair("one", "pass", "fail") + pair("one", "fail", "fail") + pair("two", "pass", "pass")
    result = paired_summary(data, 1000)
    assert result["n"] == 2
    assert result["meanDifference"] == 0.25
    assert result["interval"]["bounds"] == [0, 0.5]
    missing = paired_summary(data + pair("three", "pending", "pass"), 1000)
    assert missing["interval"] is None
    assert missing["meanDifferenceBounds"] == [-1 / 6, 1 / 6]
    with pytest.raises(ValueError, match="Unbalanced pair"):
        paired_summary(data[1:])
    with pytest.raises(ValueError, match="unique"):
        validate_roster([PILOT_ROSTER[0]] * 2)


@pytest.mark.parametrize("exports", ["declarations", "aliases"])
def test_ga_env_replays_rules_and_refuses_host_imports(tmp_path, exports):
    write(tmp_path / "submission.json", dict(entry="index.html", replay="replay.json", environment="rules.mjs"))
    write(tmp_path / "replay.json", dict(seed=42, actions=[click(), click(), click("good")],
                                       retry=click(), alternate=[click("bad")]))
    rules = tmp_path / "rules.mjs"
    source = (FIXTURES / "benchmark-rules.js").read_text(encoding="utf-8")
    if exports == "aliases":
        source = source.replace("export const describe", "const describeGame")
        source = source.replace("export function create", "function createGame")
        source += "\nexport { describeGame as describe, createGame as create };\nexport const rules = null;\n"
    rules.write_text(source, encoding="utf-8")
    evidence = measure(tmp_path)
    assert evidence["traces"]["main"]["end"] == WON
    assert evidence["traces"]["alternate"]["end"] == LOST
    assert len(evidence["rows"][0]["held"]) == evidence["rows"][0]["differences"] == 24
    rules.write_text('import "node:fs";\n', encoding="utf-8")
    with pytest.raises(ValueError, match="self-contained ES module"):
        measure(tmp_path)


def test_browser_capture_replays_bilingual_ui(tmp_path):
    shutil.copyfile(FIXTURES / "browser-replay.html", tmp_path / "index.html")

    def button(name):
        return dict(type="click", selector=f"#{name}", waitMs=0)

    frames = tmp_path / "frames"
    evidence = capture(tmp_path, dict(entry="index.html"), dict(
        seed=42, actions=list(map(button, ("stage", "move", "commit"))),
        alternate=[button("bad")], retry=button("retry")), frames)
    assert evidence["errors"] == []
    assert evidence["deterministic"]
    assert evidence["main"]["end"] == WON
    assert evidence["main"]["retry"] == PLAYING
    assert evidence["alternate"]["end"] == LOST
    assert evidence["openings"]["phone-zh-CN"]["lang"] == "zh-CN"
    for name in ("opening-desktop-en", "opening-phone-zh-CN", "mid-play", "result", "retry"):
        assert (frames / f"{name}.png").exists()


def test_blind_live_replay_needs_no_arm_mapping(tmp_path):
    from eval.comparative.watch import watch

    def button(name):
        return dict(type="click", selector=f"#{name}", waitMs=0)

    cell = "00000000-0000-4000-8000-000000000001"
    entry = tmp_path / "entries" / cell
    root = entry / "submission"
    root.mkdir(parents=True)
    shutil.copyfile(FIXTURES / "browser-replay.html", root / "index.html")
    write(root / "submission.json", dict(entry="index.html", replay="replay.json"))
    write(root / "replay.json", dict(seed=42, actions=[button(name) for name in ("stage", "move", "commit")],
                                      alternate=[button("bad")], retry=button("retry")))
    write(entry / "generation.json", dict(files=inventory(root)))
    assert watch(tmp_path, cell, muted=True, headless=True) == dict(actions=WON, alternate=LOST, retry=PLAYING)
    (root / "index.html").write_text("changed")
    with pytest.raises(ValueError, match="Submission changed"):
        watch(tmp_path, cell, headless=True)
