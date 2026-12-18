#!/usr/bin/env python3
"""Serve a candidate preview only to this computer. No production sync."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import webbrowser

HERE=Path(__file__).resolve().parent
ROOT=HERE/'site' if (HERE/'site').is_dir() else HERE.parents[1]/'site'
def respond(req, value, status=200, write=True):
    raw = json.dumps(value, ensure_ascii=False).encode('utf-8')
    req.send_response(status)
    req.send_header('Content-Type', 'application/json; charset=utf-8')
    req.send_header('Cache-Control', 'no-store')
    req.send_header('Content-Length', str(len(raw)))
    req.end_headers()
    if write:
        req.wfile.write(raw)

class Preview(SimpleHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path).path
        if not url.startswith('/api/'):
            return super().do_GET()
        if url == '/api/session':
            return respond(self, {'account': None, 'localPreview': True})
        return respond(self, {'error': 'offline-preview', 'message': '本地候选试玩不连接服务器。'}, 503)

    def do_HEAD(self):
        if urlsplit(self.path).path.startswith('/api/'):
            return respond(self, {'error': 'offline-preview'}, 503, write=False)
        return super().do_HEAD()

    def no_mutations(self):
        return respond(self, {'error': 'offline-preview', 'message': '试玩不会注册账号、上传存档或修改正式数据。'}, 405)

    do_POST = do_PUT = do_PATCH = do_DELETE = no_mutations

if __name__ == '__main__':
    if not (ROOT / 'index.html').is_file():
        raise SystemExit('请先完整解压 ZIP，让 site 目录与本文件处于同一级。')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Preview, directory=ROOT))
    url = f'http://127.0.0.1:{server.server_port}/'
    print('本地候选玩法试玩：'+url+'（仅游客，请勿输入正式账号。Ctrl+C 关闭）', flush=True)
    if '--no-browser' not in __import__('sys').argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
