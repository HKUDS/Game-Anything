from functools import reduce
from math import ceil
from operator import add

from .io import require, sample_rng
from .study import RUBRIC

def total(values):
    return reduce(add, values, 0)

def parity(browser, headless):
    return bool(browser and headless and browser["end"] and headless["end"]
                and browser["before"] == headless["before"] and browser["after"] == headless["after"])

def score_cell(*, browser=None, environment=None, review=None, status=None, **machine):
    if status == "host_error":
        return dict(checks={key: "pending" for key, _ in RUBRIC["checks"]}, hostError=True)
    browser, environment, review = browser or {}, environment or {}, review or {}
    openings, main, alternate = (browser.get(key) or {} for key in ("openings", "main", "alternate"))
    all_open = len(openings) == 4 and all(shot and shot["state"]["status"] == "playing" for shot in openings.values())
    localized = bool(all_open and all((shot["lang"] or "").lower() == key.split("-", 1)[1].lower()
                                      for key, shot in openings.items()))
    end, other = main.get("end") or {}, alternate.get("end") or {}
    playable = bool(all_open and main.get("before", {}).get("status") == "playing" and end and end["status"] != "playing"
                    and (main.get("retry") or {}).get("status") == "playing" and not main.get("inputError")
                    and not browser["errors"])
    traces = environment.get("traces", {})
    main_parity, alternate_parity = parity(main, traces.get("main")), parity(alternate, traces.get("alternate"))
    rows = environment.get("rows", [])
    random_rates, trained_rates = (
        [sum(sample[policy]["status"] == "won" for sample in row["held"]) / len(row["held"]) for row in rows]
        for policy in ("random", "trained"))
    lift = total(b - a for a, b in zip(random_rates, trained_rates)) / len(rows) if rows else None
    gap = random_rates[0] - random_rates[-1] if len(rows) >= 2 else None
    trains = len(rows) >= 2 and all(row["deterministic"] and not row["leak"] and row["differences"] > 0
                                   and row["trainedStates"] > 0 for row in rows)
    won, minimums = end.get("status") == "won", RUBRIC["minimums"]
    fair = (won and lift is not None and lift >= minimums["trainedWinLift"]
            and gap is not None and gap >= minimums["easierRandomAdvantage"])
    domain = bool(end and other and (won > (other["status"] == "won") or
                  (end["status"] == other["status"] and end["progress"] > other["progress"])))
    has_opening, unavailable = any(openings.values()), machine.get("environmentUnavailable")
    deterministic = browser.get("deterministic")

    def verdict(key, condition):
        return review.get(key, {}).get("status", "pending") if condition else "fail"

    missing_alternate = not alternate or not traces.get("alternate")
    domain_pending = (unavailable and domain) or (won and missing_alternate and (unavailable or main_parity))
    checks = dict(opens="pass" if playable else "fail", newcomer=verdict("newcomer", has_opening),
                  looks=verdict("looks", has_opening),
                  fun="pending" if unavailable and won else verdict("fun", fair),
                  domain="pending" if domain_pending else verdict("domain", domain and main_parity and alternate_parity),
                  trains="pending" if unavailable and deterministic else "pass" if deterministic and main_parity and trains else "fail")
    diagnostics = dict(playable=playable, mainParity=main_parity, alternateParity=alternate_parity,
                       localized=localized, randomRates=random_rates, trainedRates=trained_rates, lift=lift, difficultyGap=gap)
    if "assetError" in machine:
        diagnostics["assetError"] = machine["assetError"]
    if browser:
        diagnostics["browserErrors"] = browser["errors"]
    return dict(checks=checks, diagnostics=diagnostics)

def score_counts(checks):
    values = [checks.get(key, "pending") for key, _ in RUBRIC["checks"]]
    return values.count("pass"), len(values) - values.count("fail")

def score_range(checks):
    return [count / len(RUBRIC["checks"]) for count in score_counts(checks)]

def paired_summary(cells, draws=10000, seed=20261202):
    require(cells and type(draws) is int and draws >= 100, "Need trials and at least 100 bootstrap draws")
    grouped = {}
    for cell in cells:
        grouped.setdefault(cell["brief"], {"on": [], "off": []})[cell["arm"]].append(score_counts(cell["checks"]))
    pairs = []
    for brief, arms in grouped.items():
        require(arms["on"] and len(arms["on"]) == len(arms["off"]), f"Unbalanced pair for {brief}")
        # Subtract integer check counts before normalization so tied arms cancel exactly.
        scale = len(arms["on"]) * len(RUBRIC["checks"])
        a, b = ([sum(column) for column in zip(*arm)] for arm in arms.values())
        pairs.append(dict(brief=brief, on=[x / scale for x in a], off=[x / scale for x in b],
                          difference=[(a[0] - b[1]) / scale, (a[1] - b[0]) / scale]))
    n = len(pairs)
    bounds = [total(row["difference"][index] for row in pairs) / n for index in range(2)]
    complete = all(cell["checks"].get(key) in ("pass", "fail") for cell in cells for key, _ in RUBRIC["checks"])
    interval = None
    if complete:
        differences, rng = [row["difference"][0] for row in pairs], sample_rng(seed)
        replicates = sorted(total(differences[int(next(rng) * n)] for _ in pairs) / n for _ in range(draws))
        interval = dict(level=0.95, method="paired-task percentile bootstrap", draws=draws, seed=seed,
                        bounds=[replicates[int(0.025 * draws)], replicates[ceil(0.975 * draws) - 1]], descriptiveOnly=n < 20)
    return dict(pairs=pairs, meanDifference=bounds[0] if complete else None,
                meanDifferenceBounds=bounds, interval=interval, complete=complete, n=n)
