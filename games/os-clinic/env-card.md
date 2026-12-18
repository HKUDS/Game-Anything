# Environment Card — Clinic Scheduler (`os-clinic`)

## Overview
- **Package**: `games/os-clinic` (`version: 0.1.0`)
- **Capability**: `seven-state-process-scheduling` — manage operating system job admission (PCB creation), 1-CPU concurrency vs. 2-CPU parallelism, urgent preemption with PCB context saving, lab I/O blocking, and suspend/activate memory swapping under finite resident clinic memory and patient patience deadlines.
- **Rules & Parity**: Browser (`window.__GA__`) and headless runner execute the exact same pure deterministic kernel (`game/ga-kernel.js`) and rules (`game/rules.js`).

A shift ends immediately if an urgent patient leaves. Moving an urgent patient between waiting areas consumes patience. Each ordinary walkout adds one strike, an urgent walkout adds two. Two strikes end the shift. The patient count remains separate.

## Observation & Action Spaces
- **Public observation (`rules.env.observe`)**: Current `tick`, `beat` (`concurrency` | `parallelism` | `suspend` | `seven-state`), active `cpus` (`1..2`), resident memory (`resident`, `memCap`), urgent queue flag (`urgentWaiting`), cured/walkout counts (`good`, `bad`, `maxBad`, `total`), `rooms` occupancy/progress, and public queues (`jobs`, `ready`, `blocked`, `suspBlocked`, `suspReady`). Unarrived `'future'` patients and kernel RNG are strictly excluded (verified by `rules.env.counterfactual`).
- **Discrete actions (`ga.json.env.actionSpace`)**:
  - `admit` — enter New state to allocate a PCB and admit the frontmost job into memory (`Job -> New -> Active Ready`, requires `resident < memCap`).
  - `admit-susp` — enter New state to allocate a PCB directly into outdoor suspension when clinic memory is full (`Job -> New -> Ready Suspended`, requires `resident >= memCap`).
  - `dispatch-0`, `dispatch-1` — schedule an Active Ready patient onto Clinic Room 1 / Room 2 (`Active Ready -> Running`).
  - `preempt` — preempt a routine Running patient (preserving PCB `prog`) so an urgent Active Ready patient runs immediately.
  - `suspend-blocked` — swap an Active Blocked lab patient outdoors (`Active Blocked -> Blocked Suspended`, frees 1 memory slot).
  - `suspend-ready` — swap an Active Ready patient outdoors (`Active Ready -> Ready Suspended`, frees 1 memory slot).
  - `activate-ready` — bring a Ready Suspended patient back into clinic memory (`Ready Suspended -> Active Ready`, requires `resident < memCap`).
  - `activate-blocked` — bring a Blocked Suspended patient back into the indoor lab (`Blocked Suspended -> Active Blocked`, requires `resident < memCap`).
  - `tick` (`idle: true`) — advance the clinic clock by one time slice without a manual scheduling move.

## Tasks, Splits & Difficulty Tiers
- **Difficulties**: `1` (guided, default), `2` (standard), `3` (busy shift), `4` (expert rush).
- **Seed splits** (disjoint inclusive ranges):
  - `train`: `100000`–`199999`
  - `heldout`: `400000`–`499999`
  - `showcase`: `700000`–`709999`
- **Terminal verifier (`rules.env.verify`)**: Returns `{ success, outcome, score, metrics: { good, bad, parallelTicks, swaps } }` when all shift patients resolve or `bad >= maxBad` / `tick >= maxTicks`.

## Baselines & Commands
- **Baseline policies**:
  - `random` (built-in legal-random policy)
  - `idle` (built-in idle `tick` policy)
  - `informed`: `agents/informed.mjs` (public-observation OS scheduler following K1–K6)
- **Headless JSON Lines environment**:
  ```sh
  node harness/cli/ga.mjs env games/os-clinic
  node harness/cli/ga.mjs env games/os-clinic --http 0
  ```
- **Held-out arena evaluation**:
  ```sh
  node harness/cli/ga.mjs arena games/os-clinic --split heldout --difficulty 3 --n 64 --policies informed,random
  node harness/cli/ga.mjs window games/os-clinic --n 64
  ```
- **Full verification**:
  ```sh
  node harness/cli/ga.mjs verify games/os-clinic --trusted-package
  ```
