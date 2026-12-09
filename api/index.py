from http.server import BaseHTTPRequestHandler
from api.navigate import handler as NavHandler
from api.report import handler as ReportHandler

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if "/report" in self.path:
            ReportHandler.do_GET(self)
        else:
            NavHandler.do_GET(self)

    def do_POST(self):
        if "/report" in self.path:
            ReportHandler.do_POST(self)
        else:
            NavHandler.do_POST(self)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
