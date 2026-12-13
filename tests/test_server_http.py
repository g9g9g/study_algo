from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import json
import threading
import unittest
from unittest.mock import patch

import server


CODE = 'class Main { public static void main(String[] args) { System.out.println(42); } }'
BODY = json.dumps({'code': CODE, 'stdin': ''}).encode('utf-8')


class QuietHandler(server.Handler):
    def log_message(self, *args):
        pass


class JavaHTTPTests(unittest.TestCase):
    def setUp(self):
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), QuietHandler)
        self.addCleanup(self.httpd.server_close)
        thread = threading.Thread(target=self.httpd.serve_forever, kwargs={'poll_interval': 0.05})
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.httpd.shutdown)
        self.port = self.httpd.server_port
        self.host = f'localhost:{self.port}'

    def post(self, body=BODY, headers=None):
        request_headers = {'Host': self.host, 'Content-Type': 'application/json'}
        request_headers.update(headers or {})
        connection = HTTPConnection('127.0.0.1', self.port, timeout=10)
        try:
            connection.request('POST', '/api/java', body=body, headers=request_headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def assert_rejected(self, expected, **kwargs):
        with patch.object(server, 'trace_java') as trace:
            status, payload = self.post(**kwargs)
        trace.assert_not_called()
        self.assertEqual(status, expected)
        self.assertFalse(payload['ok'])
        self.assertTrue(payload['fatal'])

    def test_rejects_disallowed_host_or_origin(self):
        for headers in (
            {'Host': f'external.test:{self.port}'},
            {'Host': 'localhost:0'},
            {'Origin': f'http://external.test:{self.port}'},
            {'Origin': f'http://127.0.0.1:{self.port}'},
        ):
            with self.subTest(headers=headers):
                self.assert_rejected(403, headers=headers)

    def test_requires_json_content_type(self):
        self.assert_rejected(415, headers={'Content-Type': 'text/plain'})

    def test_rejects_oversized_request_before_reading_body(self):
        self.assert_rejected(
            413, body=b'', headers={'Content-Length': str(server.MAX_REQUEST_BYTES + 1)}
        )

    def test_accepts_same_origin_and_missing_origin(self):
        expected = {'ok': True, 'steps': [], 'out': '42\n'}
        with patch.object(server, 'trace_java', return_value=expected) as trace:
            for headers in (
                {},
                {'Origin': f'http://{self.host}'},
                {'Host': f'127.0.0.1:{self.port}', 'Origin': f'http://127.0.0.1:{self.port}'},
            ):
                with self.subTest(headers=headers):
                    self.assertEqual(self.post(headers=headers), (200, expected))
                    trace.assert_called_once_with(CODE, '')
                    trace.reset_mock()

    @unittest.skipUnless(server.find_tool('java') and server.find_tool('javac'), 'JDK is required')
    def test_traces_java_over_http(self):
        status, result = self.post(headers={'Origin': f'http://{self.host}'})
        self.assertEqual(status, 200)
        self.assertTrue(result['ok'], result.get('fatal') or result.get('error'))
        self.assertTrue(result['steps'])
        self.assertEqual(result['out'], '42\n')

    def test_forwards_record_range_options(self):
        expected = {'ok': True, 'steps': [], 'out': ''}
        cases = (
            ({'recordFrom': 12}, {'record_from': '12'}),
            ({'recordFrom': '12'}, {'record_from': '12'}),
            ({'recordFrom': 'Main.solve'}, {'record_from': 'Main.solve'}),
            ({'maxSteps': server.MAX_STEPS_LIMIT, 'sampleEvery': 3},
             {'max_steps': server.MAX_STEPS_LIMIT, 'sample_every': 3}),
            ({'recordFrom': None, 'maxSteps': None}, None),     # null 은 없는 것과 같음
        )
        with patch.object(server, 'trace_java', return_value=expected) as trace:
            for extra, kwargs in cases:
                with self.subTest(extra=extra):
                    body = json.dumps({'code': CODE, 'stdin': '', **extra}).encode('utf-8')
                    self.assertEqual(self.post(body=body), (200, expected))
                    if kwargs is None:
                        trace.assert_called_once_with(CODE, '')
                    else:
                        trace.assert_called_once_with(CODE, '', **kwargs)
                    trace.reset_mock()

    def test_rejects_invalid_record_range_options(self):
        for extra in (
            {'recordFrom': 0}, {'recordFrom': -3}, {'recordFrom': True}, {'recordFrom': ''},
            {'recordFrom': 'a b'}, {'recordFrom': 'x;y'}, {'recordFrom': ['main']}, {'recordFrom': 1.5},
            {'maxSteps': 0}, {'maxSteps': server.MAX_STEPS_LIMIT + 1}, {'maxSteps': '10'}, {'maxSteps': False},
            {'sampleEvery': 0}, {'sampleEvery': server.SAMPLE_EVERY_LIMIT + 1}, {'sampleEvery': 2.0},
        ):
            with self.subTest(extra=extra):
                body = json.dumps({'code': CODE, 'stdin': '', **extra}).encode('utf-8')
                self.assert_rejected(400, body=body)

    @unittest.skipUnless(server.find_tool('java') and server.find_tool('javac'), 'JDK is required')
    def test_record_from_over_http(self):
        code = 'class Main {\n  public static void main(String[] args) {\n    int a = 1;\n    int b = a + 1;\n    System.out.println(b);\n  }\n}'
        body = json.dumps({'code': code, 'stdin': '', 'recordFrom': 4, 'maxSteps': 50}).encode('utf-8')
        status, result = self.post(body=body)
        self.assertEqual(status, 200)
        self.assertTrue(result['ok'], result.get('fatal') or result.get('error'))
        self.assertEqual(result['steps'][0]['line'], 4)
        self.assertEqual(result['skipped'], {'recordFrom': '4', 'hit': True, 'executed': -1})
        self.assertEqual(result['out'], '2\n')

    def test_rejects_concurrent_execution_and_reuses_slot(self):
        entered = threading.Event()
        release = threading.Event()
        expected = {'ok': True, 'steps': [], 'out': '42\n'}

        def gated_trace(code, stdin):
            entered.set()
            if not release.wait(15):
                raise TimeoutError('Test did not release the first Java request')
            return expected

        with patch.object(server, 'trace_java', side_effect=gated_trace) as trace:
            with ThreadPoolExecutor(max_workers=1) as pool:
                first = pool.submit(self.post)
                try:
                    self.assertTrue(entered.wait(5), 'First request did not reach trace_java')
                    status, payload = self.post()
                    self.assertEqual(status, 429)
                    self.assertFalse(payload['ok'])
                    self.assertTrue(payload['fatal'])
                    trace.assert_called_once_with(CODE, '')
                finally:
                    release.set()
                self.assertEqual(first.result(timeout=10), (200, expected))
            self.assertEqual(self.post(), (200, expected))
            self.assertEqual(trace.call_count, 2)
