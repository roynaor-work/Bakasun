"""Read-only static server with one controlled transport fault and a release fixture."""
from collections import Counter
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import socket
import threading
from urllib.parse import urlsplit


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, root):
        self.root = Path(root).resolve()
        self.cut_path = None
        self.cut_started = threading.Event()
        self.cut_release = threading.Event()
        self.cut_bytes = 0
        self.requests = Counter()
        self.lock = threading.Lock()
        self.release = None
        super().__init__(("127.0.0.1", 0), partial(Handler, directory=str(self.root)))

    @property
    def origin(self):
        return f"http://127.0.0.1:{self.server_port}"

    def arm_cut(self, path):
        self.cut_path = path
        self.cut_started.clear()
        self.cut_release.clear()
        self.cut_bytes = 0


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)

    def do_GET(self):
        path = urlsplit(self.path).path
        server = self.server
        file = Path(self.translate_path(path)).resolve()
        if not file.is_relative_to(server.root):
            self.send_error(403)
            return
        with server.lock:
            server.requests[path] += 1
        if path.endswith((".wasm", "/draco_wasm_wrapper.js")):
            self.send_error(403, "WASM disabled in this run")
            return
        if path == "/workout/island/release.json" and server.release:
            data = json.dumps({"version": server.release}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path == server.cut_path and file.is_file():
            total = file.stat().st_size
            with file.open("rb") as asset:
                prefix = asset.read(min(16384, total // 2))
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(str(file)))
            self.send_header("Content-Length", str(total))
            self.end_headers()
            try:
                self.wfile.write(prefix)
                self.wfile.flush()
                server.cut_bytes = len(prefix)
                server.cut_started.set()
                server.cut_release.wait(20)
                self.connection.shutdown(socket.SHUT_WR)
            except OSError:
                pass
            self.close_connection = True
            return
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass


@contextmanager
def local_server(root):
    with Server(root) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.cut_release.set()
            server.shutdown()
            thread.join()
