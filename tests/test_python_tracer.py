"""python-tracer.js 의 settrace 추적기(run_trace)를 CPython 으로 직접 돌려 기록 범위 옵션을 검사한다.

브라우저에서는 Pyodide 가 같은 소스를 실행한다. 여기서는 String.raw`...` 안의 파이썬 코드만 꺼내 쓴다.
"""
import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
SOURCE = re.search(r'String\.raw`(.*?)`;', (ROOT / 'python-tracer.js').read_text(encoding='utf-8'), re.S).group(1)
NS = {}
exec(SOURCE, NS)


def run(code, max_steps=1000, *extra, stdin=''):
    return json.loads(NS['run_trace'](code, stdin, max_steps, *extra))


CODE = '''def f(n):
    s = 0
    for i in range(n):
        s += i
    return s

x = f(50)
y = f(3)
print(x, y)
'''

CLASS_CODE = '''class Box:
    def grow(self, n):
        return n + 1

def grow(n):
    return n

grow(1)
b = Box()
print(b.grow(2))
'''


class PythonRecordRangeTests(unittest.TestCase):
    def test_no_options_is_unchanged(self):
        for max_steps in (1000, 20):
            base = NS['run_trace'](CODE, '', max_steps)
            self.assertEqual(NS['run_trace'](CODE, '', max_steps, None, 1), base)
            result = json.loads(base)
            for key in ('skipped', 'sampled'):
                self.assertNotIn(key, result)
            self.assertTrue(all('seq' not in step for step in result['steps']))
        self.assertEqual(json.loads(base)['truncated'], {'recorded': 20, 'executed': len(run(CODE)['steps'])})
        self.assertEqual(len(json.loads(base)['steps']), 21)

    def test_record_from_line(self):
        full = run(CODE)['steps']
        first = next(i for i, step in enumerate(full) if step['line'] == 8 and step['event'] == 'line')
        result = run(CODE, 1000, 8)
        self.assertTrue(result['ok'])
        self.assertEqual(result['skipped'], {'recordFrom': '8', 'hit': True, 'executed': first})
        self.assertEqual(result['steps'][0]['line'], 8)
        self.assertEqual(len(result['steps']), len(full) - first)
        self.assertEqual(result['out'], '1225 3\n')
        # 같은 줄 번호를 문자열로 줘도 같다 (Pyodide 는 JS number 를 int 로 넘긴다)
        self.assertEqual(run(CODE, 1000, '8'), result)

    def test_record_from_function(self):
        result = run(CODE, 1000, 'f')
        self.assertTrue(result['skipped']['hit'])
        self.assertEqual(result['skipped']['executed'], 2)
        self.assertEqual([f['name'] for f in result['steps'][0]['frames']][-1], 'f')
        self.assertEqual(result['steps'][0]['line'], 2)

    def test_record_from_qualified_method(self):
        result = run(CLASS_CODE, 1000, 'Box.grow')
        self.assertTrue(result['skipped']['hit'])
        self.assertEqual(result['steps'][0]['line'], 3)
        self.assertEqual(result['steps'][0]['frames'][-1]['name'], 'grow')
        # 점 없는 이름은 처음 만나는 같은 이름 함수부터
        self.assertEqual(run(CLASS_CODE, 1000, 'grow')['steps'][0]['line'], 6)

    def test_record_from_never_reached(self):
        result = run(CODE, 1000, 'nothere')
        self.assertTrue(result['ok'])
        self.assertFalse(result['skipped']['hit'])
        self.assertEqual(len(result['steps']), 1)
        self.assertEqual(result['steps'][0]['event'], 'return')
        self.assertEqual(result['skipped']['executed'], len(run(CODE)['steps']) - 1)
        self.assertEqual(result['out'], '1225 3\n')

    def test_sample_every_and_max_steps(self):
        result = run(CODE, 5, None, 7)
        self.assertEqual([s.get('seq') for s in result['steps']], [1, 8, 15, 22, 29, None])
        self.assertEqual(result['sampled'], {'every': 7, 'seen': 29})
        self.assertEqual(result['truncated']['recorded'], 5)
        self.assertEqual(result['steps'][-1]['event'], 'return')

        whole = run(CODE, 1000, 'f', 10)
        self.assertIsNone(whole['truncated'])
        # 표본 기록이어도 프로그램이 끝나는 순간은 남는다
        self.assertEqual(whole['steps'][-1]['event'], 'return')
        self.assertEqual(whole['steps'][-1]['seq'], whole['sampled']['seen'])

    def test_max_steps_after_record_from(self):
        result = run(CODE, 4, 'f')
        self.assertEqual(result['truncated']['recorded'], 4)
        self.assertEqual(len(result['steps']), 5)
        self.assertEqual(result['steps'][0]['frames'][-1]['name'], 'f')

    def test_errors_before_the_start_are_reported(self):
        result = run('x = 1\nraise ValueError("boom")\ny = 2\n', 1000, 3)
        self.assertFalse(result['ok'])
        self.assertFalse(result['skipped']['hit'])
        self.assertIn('ValueError', result['error']['msg'])


if __name__ == '__main__':
    unittest.main()
