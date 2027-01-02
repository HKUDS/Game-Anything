"""Run with the GA venv: `python -B -m unittest discover -s harness/agent-api/python -v`."""

import asyncio
import json
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import gymnasium as gym
import numpy as np
from gymnasium.utils.env_checker import check_env
from pettingzoo.test import api_test, parallel_api_test

from ga_env import Env, GymEnv, VecEnv, aec_env, parallel_env, register_game
from ga_gymnasium import _schema_codec

ROOT = Path(__file__).resolve().parents[3]
MARKET = ROOT / "harness/cli/test/fixtures/env-market"


def seat_fixture(package, simultaneous):
    """Write a small two-seat package with changing legal IDs and unequal rewards."""
    game = package / "game"
    game.mkdir()
    shutil.copy(MARKET / "game/ga-kernel.js", game)
    integer = {"type": "integer", "minimum": 0, "maximum": 5}
    (package / "ga.json").write_text(json.dumps({
        "id": "seats-fixture", "version": "1", "env": {
            "version": 1, "capabilities": [{"id": "bid"}],
            "observationSpace": {"type": "object", "properties": {
                "score": integer,
                "note": {"type": "string"},
                "cards": {"type": "array", "maxItems": 3, "items": {"enum": ["A", "B"]}},
            }},
            "actionSpace": {
                "bid": {"params": {"type": "object", "properties": {"amount": integer}}},
                "pass": {},
            },
            "seats": {"mode": "simultaneous" if simultaneous else "turn", "ids": ["left", "right"]},
        },
    }))
    (game / "rules.js").write_text("""
window.GAME_RULES = {
  init: () => ({ score: { left: 0, right: 0 } }),
  actions: (s) => (s.turn % 2 ? [{ id: 'pass' }] : [{ id: 'bid' }]),
  apply() { throw new Error('expected env.apply'); },
  status: (s) => s.turn >= 4 ? 'won' : 'playing',
  progress: (s) => s.turn / 4,
  env: {
    observe: (s, seat) => ({ score: s.score[seat], note: '报价', cards: ['B'] }),
    apply(s, moves) {
      for (const [seat, action] of Object.entries(moves)) s.score[seat] = action.params?.amount ?? 2;
    },
    reward: (s, seat) => s.score[seat],
    verify: (s, seat) => ({ score: s.score[seat], success: true, outcome: 'won' }),
  },
};
""")


def limit_fixture(package, simultaneous, *, solo=False, limit=2):
    """Add a runner time limit and a seat that finishes before the game ends."""
    seat_fixture(package, simultaneous)
    metadata = package / "ga.json"
    declaration = json.loads(metadata.read_text())
    declaration["env"].update(version=2, maxSteps=limit)
    if solo:
        declaration["env"]["seats"]["ids"] = ["left"]
    metadata.write_text(json.dumps(declaration))
    if not solo:
        rules = package / "game/rules.js"
        rules.write_text(rules.read_text().replace(
            "    observe:", "    seatStatus: (s, seat) => seat === 'left' && s.turn > 0 ? 'lost' : window.GAME_RULES.status(s),\n"
            "    observe:",
        ).replace("success: true, outcome: 'won'", "success: seat === 'right', outcome: seat === 'left' ? 'lost' : 'won'"))


class EnvTests(unittest.TestCase):
    def test_restore_returns_the_outcome_for_the_configured_seat(self):
        with Env(MARKET, seat="rival") as client:
            options = {"split": "train", "difficulty": 6, "scenario": "rival"}
            opening, _ = client.reset(seed=100001, options=options)
            client.request("step", seat="player", action="crate-full")
            for _ in range(opening["days"]):
                client.request("step", seat="player", action="open")
                observation, _, terminated, _, info = client.step("open")
            self.assertTrue(terminated)
            self.assertIsNotNone(info["outcome"])
            self.assertNotEqual(info["outcome"], client.request("verify", seat="player"))
            saved = client.snapshot()
            client.reset(seed=100002, options=options)
            self.assertEqual(client.restore(saved), (observation, info))

    def test_restore_distinguishes_early_termination_from_truncation(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp)
            limit_fixture(package, simultaneous=False)
            with Env(package, seat="left") as left, Env(package, seat="right") as right:
                left.reset(seed=17)
                observation, _, terminated, _, info = left.step({"id": "bid", "params": {"amount": 3}})
                self.assertTrue(terminated)
                self.assertEqual(info["outcome"]["score"], 3)
                self.assertEqual(info["active"], ["right"])
                saved = left.snapshot()
                self.assertEqual(left.restore(saved), (observation, info))

                _, playing = right.restore(saved)
                self.assertIsNone(playing["outcome"])
                observation, _, _, truncated, info = right.step("pass")
                self.assertTrue(truncated)
                self.assertIsNone(info["outcome"])
                self.assertEqual(right.restore(right.snapshot()), (observation, info))


class VecEnvTests(unittest.TestCase):
    def test_reset_selected_restarts_only_the_finished_worker(self):
        with VecEnv(MARKET, 2) as env:
            options = {"split": "train", "difficulty": 6}
            observations, infos = env.reset(seeds=[100001, 100012], options=options)
            env.step(["crate-half", "open"])
            for _ in range(3):
                _, _, terminated, truncated, _ = env.step_selected({-1: "open"})[-1].result()
            self.assertEqual((terminated, truncated), (True, False))
            ongoing = env.workers[0].snapshot()

            pending = env.reset_selected({-1: {"seed": 100001, "options": options}})
            self.assertEqual(list(pending), [-1])
            self.assertEqual(pending[-1].result(), (observations[0], infos[0]))
            self.assertEqual(env.workers[0].snapshot(), ongoing)
            self.assertEqual(env.step(["open", "crate-half"])[1], [6.0, -30.0])

    def test_reset_selected_snapshots_seed_and_options_before_submission(self):
        with VecEnv(MARKET, 1) as env:
            reset = {"seed": 100012, "options": {"split": "train", "difficulty": 3}}
            ready = threading.Event()
            blocker = env._pool.submit(ready.wait, 10)
            try:
                pending = env.reset_selected({0: reset})[0]
                reset["seed"] = 100013
                reset["options"]["difficulty"] = 6
            finally:
                ready.set()
            self.assertTrue(blocker.result())
            pending.result()
            task = env.workers[0].snapshot()["task"]
            self.assertEqual((task["seed"], task["difficulty"]), (100012, 3))

    def test_reset_selected_checks_the_whole_batch_before_submission(self):
        with VecEnv(MARKET, 2) as env:
            with patch.object(env._pool, "submit", wraps=env._pool.submit) as submit:
                self.assertEqual(env.reset_selected({}), {})
                for error, resets in [
                    (IndexError, {0: {}, 2: {}}),
                    (ValueError, {0: {}, 1: {}, -1: {}}),
                    (ValueError, {0: {}, 1: 100012}),
                    (ValueError, {0: {}, 1: {"difficulty": 3}}),
                    (ValueError, {0: {}, 1: {"options": "train"}}),
                ]:
                    with self.subTest(resets=resets), self.assertRaises(error):
                        env.reset_selected(resets)
                submit.assert_not_called()

    def test_reset_selected_reports_task_errors_on_the_matching_future(self):
        with VecEnv(MARKET, 2) as env:
            pending = env.reset_selected({
                0: {"seed": 100012, "options": {"split": "train", "difficulty": 3}},
                1: {"seed": 100012, "options": {"split": "heldout", "difficulty": 0}},
            })
            self.assertEqual(pending[0].result()[1]["status"], "playing")
            with self.assertRaisesRegex(ValueError, "outside split"):
                pending[1].result()
            self.assertEqual(env.reset_selected({1: {}})[1].result()[1]["status"], "playing")

    def test_step_selected_snapshots_actions_before_the_worker_runs(self):
        with VecEnv(MARKET, 1) as env:
            env.reset(seeds=[100001], options={"split": "train", "difficulty": 3})
            action = {"id": "crate-half"}
            # Keep the only thread busy until the caller has reused its action.
            ready = threading.Event()
            blocker = env._pool.submit(ready.wait, 10)
            try:
                pending = env.step_selected({0: action})[0]
                action["id"] = "crate-full"
            finally:
                ready.set()
            self.assertTrue(blocker.result())
            self.assertEqual(pending.result()[1], -30.0)

    def test_step_selected_rejects_two_indices_for_one_worker(self):
        with VecEnv(MARKET, 2) as env:
            env.reset(seeds=[100001, 100002], options={"split": "train", "difficulty": 3})
            before = [worker.snapshot() for worker in env.workers]
            with patch.object(env._pool, "submit", wraps=env._pool.submit) as submit:
                with self.assertRaisesRegex(ValueError, "same worker"):
                    env.step_selected({0: "crate-half", 1: "crate-half", -1: "crate-half"})
                submit.assert_not_called()
            self.assertEqual([worker.snapshot() for worker in env.workers], before)

            # A negative index on its own still addresses the last worker.
            futures = env.step_selected({-1: "crate-half"})
            self.assertEqual(list(futures), [-1])
            self.assertEqual(futures[-1].result()[1], -30.0)
            self.assertEqual(env.workers[0].snapshot(), before[0])

    def test_step_selected_rejects_out_of_range_index_before_stepping(self):
        with VecEnv(MARKET, 2) as env:
            env.reset(seeds=[100001, 100002], options={"split": "train", "difficulty": 3})
            before = [worker.snapshot() for worker in env.workers]

            submit = env._pool.submit

            def submit_and_wait(step, action):
                # Let any accidentally submitted step finish before comparing snapshots.
                future = submit(step, action)
                future.result()
                return future

            with patch.object(env._pool, "submit", side_effect=submit_and_wait):
                with self.assertRaises(IndexError):
                    env.step_selected({0: "crate-half", 2: "crate-half"})
            self.assertEqual([worker.snapshot() for worker in env.workers], before)

            futures = env.step_selected({0: "crate-half"})
            self.assertEqual(list(futures), [0])
            self.assertEqual(futures[0].result()[1], -30.0)
            self.assertNotEqual(env.workers[0].snapshot(), before[0])
            self.assertEqual(env.workers[1].snapshot(), before[1])

    def test_close_is_idempotent(self):
        with VecEnv(MARKET, 2) as env:
            env.reset(seeds=[100001, 100002], options={"split": "train", "difficulty": 3})
            env.close()
            # The context manager closes again on exit; neither call may raise.
            env.close()
        self.assertTrue(all(worker._closed for worker in env.workers))

    def test_close_after_a_worker_exits_does_not_raise(self):
        env = VecEnv(MARKET, 2)
        env.reset(seeds=[100001, 100002], options={"split": "train", "difficulty": 3})
        env.workers[0]._process.kill()
        env.workers[0]._process.wait()
        env.close()
        self.assertTrue(all(worker._closed for worker in env.workers))
        with self.assertRaisesRegex(RuntimeError, "VecEnv is closed"):
            env.step(["open", "open"])
        with self.assertRaisesRegex(RuntimeError, "VecEnv is closed"):
            env.step_selected({})
        with self.assertRaisesRegex(RuntimeError, "VecEnv is closed"):
            env.reset_selected({})


class GymnasiumTests(unittest.TestCase):
    def test_registration_checker_and_vector_batch(self):
        identifier = register_game(MARKET)
        with gym.make(identifier, package=MARKET, render_mode="ansi") as env:
            check_env(env.unwrapped)
            env.reset(seed=123)
            self.assertIn('"forecast"', env.unwrapped.observe(view="text"))
            self.assertEqual(env.render(), env.unwrapped.observe(view="text"))
        vector = gym.vector.SyncVectorEnv([lambda: GymEnv(MARKET), lambda: GymEnv(MARKET)])
        try:
            observation, info = vector.reset(seed=[100001, 100002],
                                             options={"split": "train", "difficulty": 3})
            self.assertTrue(vector.observation_space.contains(observation))
            self.assertEqual(info["action_mask"].shape, (2, 5))
            idx = vector.envs[0].action_ids.index("crate-half")
            obs, reward, done, truncated, info = vector.step(np.array([idx, idx]))
            self.assertTrue(vector.observation_space.contains(obs))
            self.assertEqual(reward.tolist(), [-30.0, -30.0])
            self.assertFalse(np.any(done | truncated))
        finally:
            vector.close()

    def test_client_and_gym_distinguish_cutoff_from_natural_terminal(self):
        for limit, terminal in [(2, False), (4, True)]:
            with self.subTest(limit=limit), tempfile.TemporaryDirectory() as tmp:
                package = Path(tmp)
                limit_fixture(package, False, solo=True, limit=limit)
                with Env(package, seat="left") as client, GymEnv(package) as gym_env:
                    client.reset(seed=17)
                    gym_env.reset(seed=17)
                    for i in range(limit):
                        move = {"id": "bid", "params": {"amount": 1}} if i % 2 == 0 else "pass"
                        _, reward, terminated, truncated, info = client.step(move)
                        picked = gym_env.action_space.sample()
                        picked["id"] = gym_env.action_ids.index(move if isinstance(move, str) else move["id"])
                        picked["params"]["bid"]["amount"] = 1
                        _, gym_reward, gym_terminated, gym_truncated, gym_info = gym_env.step(picked)
                        self.assertEqual((reward, terminated, truncated), (gym_reward, gym_terminated, gym_truncated))
                        self.assertEqual(info["reason"], gym_info["reason"])
                    self.assertEqual((terminated, truncated), (terminal, not terminal))
                    self.assertEqual(info["reason"], "game_over" if terminal else "step_limit")

    def test_schema_values_roundtrip(self):
        spec = {"type": "object", "required": ["cards", "children", "unicode", "amount", "choice"], "properties": {
            "cards": {"type": "array", "maxItems": 3, "items": {"enum": ["A", "B"]}},
            "children": {"type": "array", "items": {"type": "string"}},
            "unicode": {"type": "string"},
            "amount": {"type": "number", "minimum": -1},
            "choice": {"enum": [True, 1, None]},
            "optional": {"type": "integer"},
        }}
        codec = _schema_codec(spec)
        original = {"cards": ["B", "A"], "children": ["测试", "🔍"], "unicode": "市场" * 100,
                    "amount": 1.25, "choice": True}
        obs = codec.encode(original)
        self.assertTrue(codec.space.contains(obs))
        self.assertEqual(obs["cards"].tolist(), [2, 1, 0])
        self.assertEqual(codec.decode(obs), original)
        self.assertEqual(codec.decode(codec.encode({**original, "optional": -100}))["optional"], -100)

    def test_missing_optional_fields_do_not_share_observation_buffers(self):
        codec = _schema_codec({"type": "object", "required": [], "properties": {
            "hand": {"type": "object", "properties": {
                "cards": {"type": "array", "maxItems": 2, "items": {"enum": ["A", "B"]}},
            }},
        }})
        first = codec.encode({})
        second = codec.encode({})
        first["hand"][1]["cards"][0] = 1
        for observation in (second, codec.encode({})):
            present, hand = observation["hand"]
            self.assertEqual(present, 0)
            self.assertEqual(hand["cards"].tolist(), [0, 0])
            self.assertTrue(codec.space.contains(observation))
            self.assertEqual(codec.decode(observation), {})

    def test_async_workers_use_independent_game_sessions(self):
        vector = gym.vector.AsyncVectorEnv([lambda: GymEnv(MARKET), lambda: GymEnv(MARKET)],
                                           shared_memory=False)
        try:
            obs, info = vector.reset(seed=[100001, 100002],
                                     options={"split": "train", "difficulty": 3})
            self.assertTrue(vector.observation_space.contains(obs))
            obs, rewards, _, _, _ = vector.step(np.array([0, 1]))
            self.assertTrue(vector.observation_space.contains(obs))
            self.assertEqual(rewards.tolist(), [-60.0, -30.0])
        finally:
            vector.close()


class PettingZooTests(unittest.TestCase):
    def test_turn_and_parallel_api(self):
        for simultaneous in (False, True):
            with self.subTest(simultaneous=simultaneous), tempfile.TemporaryDirectory() as tmp:
                package = Path(tmp)
                seat_fixture(package, simultaneous)
                env = aec_env(package)
                try:
                    api_test(env, num_cycles=16)
                finally:
                    env.close()
                if simultaneous:
                    env = parallel_env(package)
                    try:
                        parallel_api_test(env, num_cycles=16)
                    finally:
                        env.close()

    def test_aec_unmasked_samples_follow_the_active_seat(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp)
            seat_fixture(package, simultaneous=False)
            env = aec_env(package)
            try:
                env.reset(seed=0)
                for name in ("bid", "pass", "bid", "pass"):
                    seat = env.agent_selection
                    expected = env.action_ids.index(name)
                    mask = env.infos[seat]["action_mask"]
                    np.testing.assert_array_equal(np.flatnonzero(mask), [expected])
                    mask.fill(0)
                    space = env.action_space(seat)
                    space.seed(0)
                    samples = [space.sample() for _ in range(8)]
                    self.assertEqual({sample["id"] for sample in samples}, {expected})
                    env.step(samples[0])
            finally:
                env.close()

    def test_parallel_unmasked_samples_follow_current_legal_actions(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp)
            seat_fixture(package, simultaneous=True)
            env = parallel_env(package)
            try:
                _, infos = env.reset(seed=0)
                for name in ("bid", "pass", "bid", "pass"):
                    expected = env.action_ids.index(name)
                    actions = {}
                    for seat in env.agents:
                        np.testing.assert_array_equal(np.flatnonzero(infos[seat]["action_mask"]), [expected])
                        infos[seat]["action_mask"].fill(0)
                        space = env.action_space(seat)
                        space.seed(0)
                        samples = [space.sample() for _ in range(8)]
                        self.assertEqual({sample["id"] for sample in samples}, {expected})
                        actions[seat] = samples[0]
                    _, _, _, _, infos = env.step(actions)
                self.assertEqual(env.agents, [])
            finally:
                env.close()

    def test_simultaneous_reset_skips_seats_already_finished(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp)
            limit_fixture(package, simultaneous=True)
            with (package / "game/rules.js").open("a") as rules:
                rules.write("""
window.GAME_RULES.env.seatStatus = (s, seat) =>
  seat === 'left' && s.seed === 17 ? 'lost' : window.GAME_RULES.status(s);
""")

            for adapter in (parallel_env, aec_env):
                with self.subTest(adapter=adapter.__name__):
                    env = adapter(package)
                    try:
                        result = env.reset(seed=17)
                        self.assertEqual(env.agents, ["right"])
                        move = env.action_space("right").sample()
                        if adapter is parallel_env:
                            observations, infos = result
                            self.assertEqual(set(observations), {"right"})
                            self.assertEqual(set(infos), {"right"})
                            _, rewards, _, _, _ = env.step({"right": move})
                            self.assertEqual(set(rewards), {"right"})
                        else:
                            self.assertEqual(env.agent_selection, "right")
                            env.step(move)

                        env.reset(seed=18)
                        self.assertEqual(env.agents, ["left", "right"])
                    finally:
                        env.close()

    def test_pettingzoo_keeps_surviving_seat_until_cutoff(self):
        for simultaneous in (False, True):
            with self.subTest(simultaneous=simultaneous), tempfile.TemporaryDirectory() as tmp:
                package = Path(tmp)
                limit_fixture(package, simultaneous)
                env = parallel_env(package) if simultaneous else aec_env(package)
                try:
                    env.reset(seed=17)

                    def action(seat, action_id):
                        selected = env.action_space(seat).sample()
                        selected["id"] = env.action_ids.index(action_id)
                        selected["params"]["bid"]["amount"] = 1
                        return selected

                    if simultaneous:
                        _, rewards, ended, truncated, _ = env.step({
                            seat: action(seat, "bid") for seat in env.agents
                        })
                        self.assertEqual(rewards, {"left": 1, "right": 1})
                        self.assertEqual(ended, {"left": True, "right": False})
                        self.assertEqual(truncated, {"left": False, "right": False})
                        self.assertEqual(env.agents, ["right"])
                        _, _, ended, truncated, infos = env.step({"right": action("right", "pass")})
                        self.assertEqual(ended, {"right": False})
                        self.assertEqual(truncated, {"right": True})
                        self.assertEqual(infos["right"]["reason"], "step_limit")
                        self.assertEqual(env.agents, [])
                    else:
                        env.step(action("left", "bid"))
                        self.assertEqual(env.last()[2:4], (True, False))
                        env.step(None)
                        self.assertEqual(env.agent_selection, "right")
                        env.step(action("right", "pass"))
                        self.assertEqual(env.last()[2:4], (False, True))
                        self.assertEqual(env.last()[4]["reason"], "step_limit")
                finally:
                    env.close()

    def test_real_rival_mode_and_terminal_rewards_match(self):
        scratch = tempfile.TemporaryDirectory(prefix="ga-market-duo-")
        self.addCleanup(scratch.cleanup)
        duo = Path(scratch.name) / "env-market-duo"
        subprocess.run(["node", str(ROOT / "harness/cli/test/fixtures/materialize.mjs"),
                        "env-market-duo", str(duo)], cwd=ROOT, check=True)
        env = aec_env(duo)
        try:
            with Env(duo) as direct:
                options = {"split": "heldout", "scenario": "rival", "difficulty": 3}
                direct.reset(seed=400001, options=options)
                env.reset(seed=400001, options=options)
                self.assertCountEqual(env.agents, ["player", "rival"])
                while env.agents and not any(env.terminations.values()):
                    seat = env.agent_selection
                    _, _, _, _, info = env.last()
                    name = info["legal"][0]["id"]
                    result = direct.request("step", seat=seat, action=name)
                    env.step(env.action_ids.index(name))
                    self.assertEqual(env.rewards, result["rewards"])
                    self.assertEqual(env.infos[seat]["outcome"], result["outcomes"][seat])
                self.assertTrue(all(env.terminations.values()))
        finally:
            env.close()


class VerifiersTests(unittest.TestCase):
    def test_exact_rules_verdict_and_duplicate_tool_call(self):
        try:
            import verifiers.v1 as vf
        except ModuleNotFoundError as error:
            if error.name != "verifiers":
                raise
            self.skipTest("Grading adapter extra is unavailable")
        from ga_verifiers import GameDatasetConfig, GameTaskset, GameTools, export_dataset

        dataset = export_dataset(MARKET, split="train", scenario="solo", difficulty=0, seeds=[100012])
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / "tasks.json"
            file.write_text(json.dumps(dataset))
            task, = GameTaskset(GameDatasetConfig(dataset=file, package=MARKET))
            toolset = GameTools(vf.ToolsetConfig())
            asyncio.run(toolset.setup_task(task.data))
            try:
                with Env(MARKET) as direct:
                    direct.reset(seed=100012, options={"split": "train", "scenario": "solo", "difficulty": 0})
                    result = toolset.observe()
                    self.assertNotIn("100012", result["observation"])
                    trace = type("Trace", (), {"state": toolset.state})
                    self.assertEqual(asyncio.run(task.verified_success(trace)), 0.0)
                    total = 0.0
                    while not result["done"]:
                        legal = direct.legal()
                        action = next((item["id"] for item in legal if item["id"] == "crate-half"), "open")
                        _, reward, terminated, _, info = direct.step(action)
                        total += reward
                        turn = result["turn"]
                        if terminated:
                            # The rules have committed the last move even if rendering its text fails.
                            with patch.object(toolset.client, "observe", side_effect=ValueError("text unavailable")):
                                with self.assertRaisesRegex(ValueError, "text unavailable"):
                                    toolset.act(turn, action)
                            self.assertEqual(asyncio.run(task.verified_success(trace)), 1.0)
                            self.assertEqual(toolset.state.verifier_score, info["outcome"]["score"])
                            self.assertEqual(toolset.state.episode_return, total)
                        result = toolset.act(turn, action)
                        self.assertEqual(toolset.act(turn, action), result)
                        if not result["done"]:
                            self.assertEqual(toolset.state.episode_return, total)
                    self.assertEqual(result["verdict"]["success"], info["outcome"]["success"])
                    self.assertTrue(info["outcome"]["success"])
                    self.assertEqual(toolset.state.episode_return, total)
                    self.assertEqual(toolset.state.verifier_score, info["outcome"]["score"])
                    self.assertEqual(asyncio.run(task.verified_success(trace)), 1.0)
            finally:
                toolset.close()
