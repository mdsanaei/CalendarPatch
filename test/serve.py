"""Serves the mock Google Calendar for testing CalendarPatch: every /calendar/... address returns test/mock.html, everything else is a file under the project folder.
Run: python test/serve.py  (port 8792, bound to 127.0.0.1 only)."""
import http.server, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8792


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def do_GET(self):
        if self.path == '/' or self.path.startswith('/calendar'):
            self.path = '/test/mock.html'
        return super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
