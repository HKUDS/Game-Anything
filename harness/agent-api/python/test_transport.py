"""Exercise the raw client against the local JSON-Lines and HTTP servers."""

import io
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

from ga_env import Env

CLI = Path(__file__).resolve().parents[2] / "cli"
MARKET = CLI / "test/fixtures/env-market"


class TransportTests(unittest.TestCase):
    def test_unrelated_http_error_keeps_its_status(self):
        error = HTTPError("http://localhost/", 413, "Too large", {}, io.BytesIO(b"not JSON"))
        with patch("ga_env.urlopen", side_effect=error), self.assertRaises(HTTPError) as caught:
            Env(url=error.url)
        self.assertIs(caught.exception, error)

    def test_wrong_response_id_still_fails(self):
        reply = io.BytesIO(b'{"id":42,"error":{"message":"wrong request"}}')
        with patch("ga_env.urlopen", return_value=reply), self.assertRaisesRegex(RuntimeError, "id mismatch"):
            Env(url="http://localhost/")

    def check_request_limit(self, env):
        with self.assertRaisesRegex(ValueError, "Request exceeds 4 MiB"):
            env.reset(options={"padding": "x" * (4 * 1024 * 1024)})
        _, info = env.reset(seed=100004, options={"split": "train", "difficulty": 3})
        self.assertEqual([action["id"] for action in info["legal"]], ["crate-half", "crate-full", "open"])

    def test_stdio_request_limit(self):
        with Env(MARKET) as env:
            self.check_request_limit(env)

    def test_http_request_limit(self):
        command = ["node", str(CLI / "lib/commands-env.mjs"), "env", str(MARKET), "--http", "0"]
        with subprocess.Popen(command, stdout=subprocess.PIPE, text=True) as server:
            try:
                with Env(url=server.stdout.readline().strip()) as env:
                    self.check_request_limit(env)
            finally:
                if server.poll() is None:
                    server.terminate()
