import os, mimetypes
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse
from api.navigate import handler as NavHandler
from api.report import handler as ReportHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        p = urlparse(self.path).path
        if p.startswith("/api/"):
            return ReportHandler.do_GET(self) if "/report" in p else NavHandler.do_GET(self)
        if p == "/favicon.ico":
            self.send_response(204); self.end_headers(); return
        full = os.path.normpath(os.path.join(ROOT, "index.html" if p == "/" else p.lstrip("/")))
        if not full.startswith(ROOT) or not os.path.isfile(full):
            self.send_response(404); self.end_headers(); return
        ctype, _ = mimetypes.guess_type(full)
        body = open(full, "rb").read()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        p = urlparse(self.path).path
        return ReportHandler.do_POST(self) if "/report" in p else NavHandler.do_POST(self)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
