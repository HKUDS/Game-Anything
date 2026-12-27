# Reproduce the task

Use Node 22+, and Python 3.10+. For events mode install the exact Godot build in task.json and set GA_GODOT to its executable. Review native scripts before running them. They run with local user permissions.

Run `node run.mjs replay`, `node verify.mjs` and `python3 verify.py`. See task.json for the observation, action, seat, clock and verifier contract. cases.json lists input IDs or joint moves and an illegal example. trace.json records resets, seed, effective budget, frames and outcomes. A shortened reset budget tests cutoff even for games without a wait action. Game over takes precedence. For native runs only position coordinates have tolerance. No browser parity claim.

This package is for a trusted local host. The host can inspect every seat. Give players only their seat projection. Do not distribute hidden evaluation scenarios. Any change to actions, objectives or visibility requires a new major task version and new recordings.
