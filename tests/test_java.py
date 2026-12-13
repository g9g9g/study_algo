import json
from pathlib import Path
import re
import time
import unittest
from unittest.mock import patch

import server


ROOT = Path(__file__).resolve().parents[1]
HAS_JDK = bool(server.find_tool('java') and server.find_tool('javac'))
LARGE_INPUT = 'x' * (300 * 1024)


@unittest.skipUnless(HAS_JDK, 'JDK (java and javac) is required')
class JavaTraceTests(unittest.TestCase):
    def assert_success(self, result):
        self.assertTrue(result['ok'], result.get('fatal') or result.get('error'))
        self.assertIsNone(result['error'])
        self.assertTrue(result['steps'])

    def assert_missing_main(self, result):
        self.assertFalse(result['ok'])
        self.assertIn('main(String[] args)', result['error']['msg'])
        self.assertEqual(result['steps'], [])
        self.assertEqual(result['out'], '')

    def test_main_after_nested_class(self):
        result = server.trace_java("""
public class Main {
    static class Node {}
    public static void main(String[] args) {
        System.out.println("outer");
    }
}
""", '')
        self.assert_success(result)
        self.assertEqual(result['out'], 'outer\n')

    def test_main_inside_nested_class(self):
        result = server.trace_java("""
public class Main {
    static class Node {
        public static void main(String[] args) {
            System.out.println("nested");
        }
    }
}
""", '')
        self.assert_success(result)
        self.assertEqual(result['out'], 'nested\n')

    def test_large_stdin_can_be_ignored(self):
        result = server.trace_java("""
public class Main {
    public static void main(String[] args) {
        System.out.println("ignored");
    }
}
""", LARGE_INPUT)
        self.assert_success(result)
        self.assertEqual(result['out'], 'ignored\n')

    def test_large_stdin_can_be_read_through_eof(self):
        result = server.trace_java("""
public class Main {
    public static void main(String[] args) throws Exception {
        System.out.println(System.in.readAllBytes().length);
    }
}
""", LARGE_INPUT)
        self.assert_success(result)
        self.assertEqual(result['out'], f'{len(LARGE_INPUT)}\n')

    def test_large_stdout_between_step_events(self):
        result = server.trace_java("""
public class Main {
    public static void main(String[] args) {
        System.out.print("출력 ".repeat(150_000));
    }
}
""", '')
        self.assert_success(result)
        self.assertEqual(result['out'], '출력 ' * 150_000)
        offsets = [step['out'] for step in result['steps']]
        self.assertEqual(offsets[0], 0)
        self.assertEqual(offsets, sorted(offsets))
        self.assertLessEqual(offsets[-1], len(result['out']))

    def test_missing_main_returns_error(self):
        self.assert_missing_main(server.trace_java('class Main {}', ''))

    def test_javaclient_examples(self):
        source = (ROOT / 'javaclient.js').read_text(encoding='utf-8')
        _, separator, declaration = source.partition('const JAVA_EXAMPLES = [')
        self.assertTrue(separator)
        example_list, separator, _ = declaration.partition('\n];')
        self.assertTrue(separator)
        # The examples use plain template literals and single-quoted JSON-compatible text.
        example = re.compile(r"\s*\{ name: '([^']*)', stdin: '([^']*)', code:\s*`([^`\\]*)`\s*\},")
        rows = example.findall(example_list)
        self.assertFalse(example.sub('', example_list).strip(), 'Unrecognized Java example format')
        expected = {
            '배열 합계와 최댓값': '합계: 66, 최댓값: 23\n',
            '버블 정렬': '[1, 2, 5, 6, 9]\n',
            '재귀 — 팩토리얼 (호출 스택)': '24\n',
            '클래스와 객체 (생성자, this)': 'Kim: 1500\n',
            '상속과 오버라이딩 (정처기 단골)': 'Child 20\n10\n',
            'static 변수 (모든 객체가 공유)': '2 1 3\n',
            'ArrayList / HashMap': None,
            '2차원 배열': '11\n',
            '이진 탐색 트리 (재귀 삽입)': '4\n',
            'BFS — 인접 리스트 그래프': '0 1 2 3 4 5 ',
            '재귀 — 피보나치 (호출 트리)': '3\n',
            'DFS — 재귀 그래프 탐색': '0 1 3 4 2 ',
            '입력 받기 (Scanner)': '합계: 14\n',
            '프로그래머스 스타일 — solution 메서드': None,
        }
        self.assertCountEqual([name for name, _, _ in rows], expected.keys())
        for name, stdin, code in rows:
            with self.subTest(example=name):
                result = server.trace_java(code, json.loads(f'"{stdin}"'))
                if name == '프로그래머스 스타일 — solution 메서드':
                    self.assert_missing_main(result)
                    continue
                self.assert_success(result)
                if name == 'ArrayList / HashMap':
                    prefix = '[Lee, Park] {'
                    self.assertTrue(result['out'].startswith(prefix), result['out'])
                    self.assertTrue(result['out'].endswith('}\n'), result['out'])
                    entries = result['out'][len(prefix):-2].split(', ')
                    self.assertCountEqual(entries, ['Kim=3', 'Lee=3', 'Park=4'])
                else:
                    self.assertEqual(result['out'], expected[name])


READ_LINES = 60_000
LINES_INPUT = ''.join(f'{i}\n' for i in range(READ_LINES))
LINES_SUM = sum(len(str(i)) for i in range(READ_LINES))

LOOP_THEN_PRINT = """
public class Main {
    public static void main(String[] args) {
        long sum = 0;
        for (int i = 0; i < 5000; i++) {
            sum += i;
        }
        System.out.println(sum);
    }
}
"""  # 첫 줄이 빈 줄이라 8번째 줄 = System.out.println(sum);

SOLVE_AFTER_LOOP = """
public class Main {
    static int solve(int n) {
        int r = n * 2;
        return r;
    }
    public static void main(String[] args) {
        int t = 0;
        for (int i = 0; i < 3000; i++) t += i % 7;
        int a = solve(t);
        System.out.println(a);
    }
}
"""


@unittest.skipUnless(HAS_JDK, 'JDK (java and javac) is required')
class JavaLongRunTests(unittest.TestCase):
    """B9: 이벤트 없이 오래 걸리는 정상 코드와 진짜 무한 루프 구분"""

    def test_read_60000_lines(self):
        programs = {
            'BufferedReader 한 줄 while': """
import java.io.*;
public class Main {
    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        long sum = 0; String s;
        while ((s = br.readLine()) != null) sum += s.length();
        System.out.println(sum);
    }
}
""",
            'Scanner.nextLine 여러 줄 for': """
import java.util.*;
public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        long sum = 0;
        for (int i = 0; i < %d; i++) {
            sum += sc.nextLine().length();
        }
        System.out.println(sum);
    }
}
""" % READ_LINES,
        }
        for name, code in programs.items():
            with self.subTest(program=name):
                result = server.trace_java(code, LINES_INPUT)
                self.assertTrue(result['ok'], result.get('error') or result.get('fatal'))
                self.assertEqual(result['out'], f'{LINES_SUM}\n')
                self.assertTrue(result['steps'])
                self.assertEqual(result['steps'][-1]['event'], 'return', '마지막 단계는 main 이 끝나는 순간')

    def test_true_infinite_loops_still_stop_with_error(self):
        programs = {
            '한 줄': """
public class Main {
    public static void main(String[] args) {
        int x = 0;
        while (true) { x++; }
    }
}
""",
            '여러 줄': """
public class Main {
    public static void main(String[] args) {
        int x = 0;
        while (true) {
            x++;
            if (x == -1) break;
        }
        System.out.println(x);
    }
}
""",
        }
        for name, code in programs.items():
            with self.subTest(loop=name):
                started = time.monotonic()
                result = server.trace_java(code, '')
                elapsed = time.monotonic() - started
                self.assertFalse(result['ok'])
                self.assertIn('멈췄어요', result['error']['msg'])
                self.assertIn(result['error']['line'], (4, 5, 6))
                self.assertLess(elapsed, server.TRACE_WALL_SECONDS + 10)

    def test_wall_clock_limit(self):
        # 라이브러리 호출로 스택 위치가 계속 바뀌는 무한 루프는 전체 시간 상한으로 멈춘다
        code = """
import java.util.*;
public class Main {
    public static void main(String[] args) {
        Map<Integer, Integer> m = new HashMap<>();
        int x = 0;
        while (true) {
            m.put(x % 1000, x);
            x++;
        }
    }
}
"""
        with patch.object(server, 'TRACE_WALL_SECONDS', 4):
            started = time.monotonic()
            result = server.trace_java(code, '')
            elapsed = time.monotonic() - started
        self.assertFalse(result['ok'])
        self.assertIn('멈췄어요', result['error']['msg'])
        self.assertLess(elapsed, 4 + 10)


@unittest.skipUnless(HAS_JDK, 'JDK (java and javac) is required')
class JavaRecordRangeTests(unittest.TestCase):
    """recordFrom / maxSteps / sampleEvery"""

    def test_default_is_unchanged(self):
        result = server.trace_java(LOOP_THEN_PRINT, '')
        self.assertTrue(result['ok'])
        self.assertEqual(result['truncated'], {'recorded': server.MAX_STEPS, 'executed': -1})
        self.assertEqual(len(result['steps']), server.MAX_STEPS + 1)
        self.assertEqual([s['line'] for s in result['steps'][:3]], [4, 5, 6])
        self.assertEqual(result['steps'][-1]['event'], 'return')
        for key in ('skipped', 'sampled'):
            self.assertNotIn(key, result)
        self.assertNotIn('seq', result['steps'][0])

    def test_record_from_line_after_loop(self):
        result = server.trace_java(LOOP_THEN_PRINT, '', record_from='8')
        self.assertTrue(result['ok'], result.get('error'))
        self.assertEqual(result['out'], '12497500\n')
        self.assertEqual(result['skipped'], {'recordFrom': '8', 'hit': True, 'executed': -1})
        self.assertNotIn('truncated', result)
        self.assertEqual(result['steps'][0]['line'], 8)
        self.assertEqual(result['steps'][0]['out'], 0)
        main = next(f for f in result['steps'][0]['frames'] if f['name'] == 'Main.main')
        self.assertEqual(dict(main['vars'])['sum'], {'t': 'p', 'v': '12497500L', 'k': 'int'})
        self.assertEqual(result['steps'][-1]['event'], 'return')

    def test_record_from_method(self):
        for spec in ('solve', 'Main.solve'):
            with self.subTest(recordFrom=spec):
                result = server.trace_java(SOLVE_AFTER_LOOP, '', record_from=spec)
                self.assertTrue(result['ok'], result.get('error'))
                self.assertTrue(result['skipped']['hit'])
                first = result['steps'][0]
                self.assertEqual(first['line'], 4)
                self.assertEqual([f['name'] for f in first['frames']], ['Main.main', 'Main.solve'])
                self.assertEqual(result['out'], '17988\n')

    def test_record_from_never_reached(self):
        result = server.trace_java(SOLVE_AFTER_LOOP, '', record_from='nothere')
        self.assertTrue(result['ok'])
        self.assertFalse(result['skipped']['hit'])
        # 기록할 곳에 못 닿아도 main 이 끝나는 순간의 상태는 남는다
        self.assertEqual(len(result['steps']), 1)
        self.assertEqual(result['steps'][0]['event'], 'return')
        self.assertEqual(result['out'], '17988\n')

    def test_sample_every_and_max_steps(self):
        result = server.trace_java(LOOP_THEN_PRINT, '', sample_every=5, max_steps=20)
        self.assertTrue(result['ok'])
        self.assertEqual(result['truncated'], {'recorded': 20, 'executed': -1})
        self.assertEqual(len(result['steps']), 21)
        self.assertEqual([s['seq'] for s in result['steps'][:20]], list(range(1, 100, 5)))
        self.assertEqual(result['sampled']['every'], 5)
        self.assertEqual(result['steps'][-1]['event'], 'return')

        full = server.trace_java(SOLVE_AFTER_LOOP, '', sample_every=4, record_from='solve')
        self.assertTrue(full['ok'])
        self.assertNotIn('truncated', full)
        # 표본 기록이어도 main 이 끝나는 순간은 남는다
        self.assertEqual(full['steps'][-1]['event'], 'return')
        self.assertEqual(full['steps'][-1]['frames'][-1]['name'], 'Main.main')

    def test_snapshot_limits(self):
        code = """
import java.util.*;
public class Main {
    static class Node { int v; Node(int v) { this.v = v; } }
    public static void main(String[] args) {
        List<Node> nodes = new ArrayList<>();
        Map<Integer, String> map = new HashMap<>();
        int[] big = new int[1000];
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 400; i++) {
            nodes.add(new Node(i));
            map.put(i, "v" + i);
            sb.append("abcdefghij");
        }
        String s = sb.toString();
        System.out.println(nodes.size() + map.size() + big.length + s.length());
    }
}
"""
        result = server.trace_java(code, '', record_from='16', max_steps=5)
        self.assertTrue(result['ok'], result.get('error'))
        self.assertTrue(result['skipped']['hit'])
        for step in result['steps']:
            heap = dict(step['heap'])
            self.assertLessEqual(len(heap), 150)                              # MAX_OBJECTS
            for obj in heap.values():
                for key in ('items', 'pairs', 'attrs'):
                    self.assertLessEqual(len(obj.get(key, [])), 60)           # LIMIT
                if obj.get('repr'):
                    self.assertLessEqual(len(obj['repr']), 84)
            for frame in step['frames']:
                for _, value in frame['vars']:
                    if value['t'] == 'p':
                        self.assertLessEqual(len(value['v']), 84)
        lens = [o['len'] for o in dict(result['steps'][0]['heap']).values() if 'len' in o]
        self.assertIn(400, lens)
        self.assertIn(1000, lens)
