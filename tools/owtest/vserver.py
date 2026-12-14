# Valhalla（pyvalhalla）を http で：POST /route。みんなびの worker と同じ形で呼べるように
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from valhalla import Actor
A = Actor(sys.argv[1])
class H(BaseHTTPRequestHandler):
    def do_POST(self):
        q = self.rfile.read(int(self.headers['content-length'] or 0)).decode()
        try:
            body, code = json.dumps(A.route(json.loads(q))), 200
        except Exception as e:
            body, code = json.dumps({'error': str(e)}), 400
        self.send_response(code); self.send_header('content-type', 'application/json'); self.end_headers(); self.wfile.write(body.encode())
    def log_message(self, *a): pass
HTTPServer(('127.0.0.1', 8002), H).serve_forever()
