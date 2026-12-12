import json
from pathlib import Path
import re
import unittest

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
