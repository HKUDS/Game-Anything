"""Serve an exported comparison folder on loopback only."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys

class Handler(SimpleHTTPRequestHandler):
    """Allow sandboxed game frames to load their own JS modules."""

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        if self.headers.get('Origin') == 'null':
            self.send_header('Access-Control-Allow-Origin', 'null')
        self.send_header('Content-Security-Policy',
                         "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' blob:; "
                         "style-src 'self' 'unsafe-inline'; object-src 'none'; form-action 'none'; base-uri 'none'")
        super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv)>1 else 41875
    root = Path(__file__).resolve().parent
    if not (root / 'games.json').exists():
        raise SystemExit('Run this from an exported comparison folder')
    ThreadingHTTPServer(('127.0.0.1', port),
                        lambda *a: Handler(*a,directory=str(root))).serve_forever()
