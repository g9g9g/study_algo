"""tools/fetch_vendor.py · tools/launcher.py · server.py 의 vendor 정적 제공"""
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import io
import json
import os
import socket
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))

import fetch_vendor  # noqa: E402
import launcher  # noqa: E402
import server  # noqa: E402

VERSIONS = {'pyodide': '0.27.2', 'sqljs': '1.10.3'}


def fake_files(url):
    name = url.rsplit('/', 1)[1]
    return {
        'pyodide.js': b'var loadPyodide = function () {};',
        'pyodide.asm.js': b'var _createPyodideModule;',
        'pyodide.asm.wasm': b'\0asm\x01\0\0\0',
        'python_stdlib.zip': b'PK\x03\x04rest',
        'pyodide-lock.json': json.dumps({'info': {'version': VERSIONS['pyodide']}, 'packages': {}}).encode(),
        'sql-wasm.js': b'var initSqlJs = function () {};',
        'sql-wasm.wasm': b'\0asm\x01\0\0\0sql',
    }[name]


class FetchVendorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dest = os.path.join(self.tmp.name, 'vendor')
        self.urls = []

    def fetch(self, url):
        self.urls.append(url)
        return fake_files(url)

    def run_main(self, *args, fetch=None):
        out = io.StringIO()
        code = fetch_vendor.main(['--dest', self.dest, *args], fetch=fetch or self.fetch, log=lambda s: out.write(s + '\n'))
        return code, out.getvalue()

    def test_versions_and_urls_come_from_assets_js(self):
        with open(os.path.join(ROOT, 'assets.js'), encoding='utf-8') as f:
            specs = fetch_vendor.parse_assets(f.read())
        self.assertEqual(specs['pyodide']['url'], 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/')
        self.assertEqual(specs['sqljs']['url'], 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/')
        self.assertEqual({k: v['version'] for k, v in specs.items()}, VERSIONS)

    def test_downloads_minimal_files_and_writes_vendor_js_last(self):
        code, out = self.run_main()
        self.assertEqual(code, 0, out)
        names = sorted(u.rsplit('/', 1)[1] for u in self.urls)
        self.assertEqual(names, sorted(fetch_vendor.PYODIDE_FILES + fetch_vendor.SQLJS_FILES))
        self.assertTrue(all(u.startswith('https://cdn.jsdelivr.net/') for u in self.urls))
        with open(os.path.join(self.dest, 'vendor.js'), encoding='utf-8') as f:
            vjs = f.read()
        info = json.loads(vjs.split('window.CV_VENDOR = ', 1)[1].rstrip().rstrip(';'))
        self.assertEqual(info, {'pyodide': {'version': '0.27.2', 'dir': 'vendor/pyodide/'},
                                'sqljs': {'version': '1.10.3', 'dir': 'vendor/sqljs/'}})
        with open(os.path.join(self.dest, 'sqljs', fetch_vendor.SQL_B64_JS), encoding='utf-8') as f:
            self.assertIn('window.CV_SQL_WASM_B64 = "AGFzbQEAAABzcWw="', f.read())
        # 두 번째 실행은 받지 않는다
        self.urls.clear()
        code, out = self.run_main()
        self.assertEqual((code, self.urls), (0, []))

    def test_bad_download_is_not_kept_and_engine_not_advertised(self):
        def broken(url):
            if url.endswith('pyodide.asm.wasm'):
                return b'<html>404</html>'
            return fake_files(url)
        code, out = self.run_main(fetch=broken)
        self.assertEqual(code, 1)
        self.assertFalse(os.path.exists(os.path.join(self.dest, 'pyodide', 'pyodide.asm.wasm')))
        self.assertEqual(fetch_vendor.existing_engines(self.dest), {'sqljs': '1.10.3'})
        self.assertEqual([n for n in os.listdir(os.path.join(self.dest, 'pyodide')) if n.startswith('.part')], [])

    def test_only_keeps_other_engine_and_rejects_wrong_lock_version(self):
        self.run_main()
        code, _ = self.run_main('--only', 'sqljs', '--force')
        self.assertEqual(code, 0)
        self.assertEqual(fetch_vendor.existing_engines(self.dest), VERSIONS)
        with self.assertRaises(ValueError):
            fetch_vendor.check_file('pyodide-lock.json', b'{"info": {"version": "0.26.0"}}', '0.27.2')
        with self.assertRaises(ValueError):
            fetch_vendor.check_file('python_stdlib.zip', b'<!doctype html>', '0.27.2')


class QuietHandler(server.Handler):
    def log_message(self, *args):
        pass


class ServerAndLauncherTests(unittest.TestCase):
    def setUp(self):
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
        self.addCleanup(self.httpd.server_close)
        thread = threading.Thread(target=self.httpd.serve_forever, kwargs={'poll_interval': 0.05})
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.httpd.shutdown)
        self.port = self.httpd.server_port

    def get(self, path):
        c = HTTPConnection('127.0.0.1', self.port, timeout=10)
        try:
            c.request('GET', path)
            r = c.getresponse()
            r.read()
            return r.status, {k.lower(): v for k, v in r.getheaders()}
        finally:
            c.close()

    def test_vendor_files_are_served_with_wasm_mime_and_cache(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        os.makedirs(os.path.join(tmp.name, 'vendor', 'sqljs'))
        with open(os.path.join(tmp.name, 'vendor', 'sqljs', 'sql-wasm.wasm'), 'wb') as f:
            f.write(b'\0asm\x01\0\0\0')
        with open(os.path.join(tmp.name, 'vendor', 'vendor.js'), 'w') as f:
            f.write('window.CV_VENDOR = {};')
        with patch.object(server, 'ROOT', tmp.name):
            status, h = self.get('/vendor/sqljs/sql-wasm.wasm')
            self.assertEqual(status, 200)
            self.assertEqual(h['content-type'], 'application/wasm')
            self.assertEqual(h['cache-control'], 'max-age=86400')
            status, h = self.get('/vendor/vendor.js')
            self.assertEqual(status, 200)
            self.assertEqual(h['cache-control'], 'no-store')
            self.assertIn('javascript', h['content-type'])
        status, h = self.get('/api/health')
        self.assertEqual(h['cache-control'], 'no-store')

    def test_launcher_recognises_our_server_and_waits_before_opening(self):
        self.assertEqual(launcher.check(self.port), launcher.OURS)
        opened = []
        self.assertTrue(launcher.wait_and_open(self.port, limit=5, opener=opened.append))
        self.assertEqual(opened, [f'http://localhost:{self.port}'])

    def test_launcher_detects_other_program_and_free_port(self):
        other = socket.socket()
        other.bind(('127.0.0.1', 0))
        other.listen(1)
        port = other.getsockname()[1]
        stop = threading.Event()

        def answer():   # HTTP 가 아닌 프로그램: 연결을 받자마자 닫는다
            other.settimeout(0.1)
            while not stop.is_set():
                try:
                    conn, _ = other.accept()
                    conn.close()
                except OSError:
                    pass
        t = threading.Thread(target=answer)
        t.start()
        try:
            self.assertEqual(launcher.check(port), launcher.BUSY)
        finally:
            stop.set()
            t.join()
            other.close()
        self.assertEqual(launcher.check(port), launcher.FREE)
        now = [0.0]
        opened = []
        with patch('builtins.print'):
            ok = launcher.wait_and_open(port, limit=1, opener=opened.append,
                                        sleep=lambda s: now.__setitem__(0, now[0] + s), clock=lambda: now[0])
        self.assertFalse(ok)
        self.assertEqual(opened, [])


if __name__ == '__main__':
    unittest.main()
