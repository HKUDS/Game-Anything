"""Play a blind submission live for a motion and sound review."""

import argparse
from contextlib import closing
import os
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from uuid import UUID

from playwright.sync_api import sync_playwright

from ..harness_ab.io import inside, inventory, read, require
from ..harness_ab.replay import DESKTOP, PHONE, FONTS, READY, act, read_replay, serve


def watch(run, cell, *, muted=False, phone=False, headless=False):
    """Replay both paths without reading the arm mapping or altering machine scores."""
    entry = run / "entries" / str(UUID(cell))
    root = entry / "submission"
    require(inventory(root) == read(entry / "generation.json")["files"], "Submission changed")
    meta = read(root / "submission.json")
    replay = read_replay(root, meta["replay"])
    require(replay.get("alternate"), "Missing counterfactual replay")
    document = quote(inside(root, meta["entry"]).relative_to(root).as_posix())
    query = urlencode(dict(seed=replay["seed"], lang="en"))
    launch = dict(headless=headless, args=["--mute-audio"] if muted else [])
    if channel := os.environ.get("GA_CHROMIUM_CHANNEL"):
        launch["channel"] = channel
    profile = dict(viewport=PHONE, is_mobile=True, has_touch=True) if phone else dict(viewport=DESKTOP)
    endings = {}
    with serve(root) as server, sync_playwright() as pw, closing(pw.chromium.launch(**launch)) as browser:
        def local(route):
            url = urlsplit(route.request.url)
            if f"{url.scheme}://{url.netloc}" == server.base:
                route.continue_()
            else:
                route.abort()

        for path in ("actions", "alternate"):
            with closing(browser.new_context(**profile, locale="en", service_workers="block")) as ctx:
                ctx.route("**/*", local)
                ctx.route_web_socket("**/*", lambda ws: ws.close())
                page = ctx.new_page()
                response = page.goto(f"{server.base}/{document}?{query}", timeout=9000)
                require(response and response.ok, "Game did not open")
                page.wait_for_function(READY, timeout=5000)
                page.evaluate(FONTS)
                page.wait_for_timeout(160)
                for action in replay[path]:
                    endings[path] = act(page, action)
                if not headless:
                    page.wait_for_timeout(2000)
                if path == "actions" and endings[path]["status"] != "playing":
                    endings["retry"] = act(page, replay["retry"])
                    if not headless:
                        page.wait_for_timeout(1000)
    return endings


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path, required=True)
    parser.add_argument("--cell", required=True, help="Opaque folder name from blind/")
    parser.add_argument("--muted", action="store_true")
    parser.add_argument("--phone", action="store_true")
    print(watch(**vars(parser.parse_args())))
