'use strict';

globalThis.CodeVisualizer ??= {};
CodeVisualizer.python = (() => {
const PY_TRACER = String.raw`
import sys, io, json, builtins, types, time

class _StepLimit(BaseException):
    pass

_PRIM = (int, float, bool, complex, type(None))

def run_trace(code, stdin_text, max_steps, record_from=None, sample_every=1):
    # record_from : 이 줄 번호(숫자) 또는 함수 이름("solve", "Cls.solve")에 처음 닿을 때부터 기록 (그 전은 스냅샷 없이 세기만)
    # sample_every: 기록 중 N 단계마다 1개만 남긴다 (기본 1 = 모두, 1보다 크면 단계마다 seq = 기록 시작 후 몇 번째)
    rec_line = rec_name = None
    if record_from is not None:
        record_from = str(record_from).strip()
        if record_from.isdigit():
            rec_line = int(record_from)
        else:
            rec_name = record_from
    sample_every = max(1, int(sample_every or 1))
    steps = []
    ids = {}
    keep = []
    out = io.StringIO()
    inp = io.StringIO(stdin_text)
    LIMIT = 60

    def small_id(o):
        k = id(o)
        if k not in ids:
            ids[k] = len(ids) + 1
            keep.append(o)
        return ids[k]

    def short(s, n=80):
        return s if len(s) <= n else s[:n - 1] + '…'

    def enc(v, heap):
        if isinstance(v, _PRIM):
            return {'t': 'p', 'v': short(repr(v)), 'k': type(v).__name__}
        if isinstance(v, str):
            return {'t': 'p', 'v': short(repr(v)), 'k': 'str'}
        if isinstance(v, (types.FunctionType, types.BuiltinFunctionType, types.MethodType, types.BuiltinMethodType)):
            return {'t': 'p', 'v': '함수 ' + getattr(v, '__name__', '?'), 'k': 'func'}
        if isinstance(v, type):
            return {'t': 'p', 'v': '클래스 ' + v.__name__, 'k': 'func'}
        if isinstance(v, types.ModuleType):
            return {'t': 'p', 'v': '모듈 ' + v.__name__, 'k': 'func'}
        if isinstance(v, tuple) and len(v) <= 6 and all(isinstance(x, _PRIM + (str,)) for x in v):
            return {'t': 'p', 'v': short(repr(v)), 'k': 'tuple'}
        oid = small_id(v)
        if oid not in heap:
            heap[oid] = None
            heap[oid] = build(v, heap)
        return {'t': 'r', 'id': oid}

    def build(v, heap):
        tn = type(v).__name__
        if isinstance(v, dict):
            pairs = []
            for i, (k, x) in enumerate(v.items()):
                if i >= LIMIT:
                    break
                pairs.append([enc(k, heap), enc(x, heap)])
            return {'k': 'dict', 'tn': tn, 'pairs': pairs, 'len': len(v)}
        if isinstance(v, (list, tuple, set, frozenset)) or tn == 'deque':
            seq = v
            if isinstance(v, (set, frozenset)):
                try:
                    seq = sorted(v)
                except Exception:
                    seq = list(v)
            items = []
            for i, x in enumerate(seq):
                if i >= LIMIT:
                    break
                items.append(enc(x, heap))
            kind = 'set' if isinstance(v, (set, frozenset)) else ('tuple' if isinstance(v, tuple) else 'list')
            return {'k': kind, 'tn': tn, 'items': items, 'len': len(v)}
        d = getattr(v, '__dict__', None)
        if isinstance(d, dict):
            attrs = [[k, enc(x, heap)] for k, x in list(d.items())[:LIMIT]]
            return {'k': 'obj', 'tn': tn, 'attrs': attrs, 'len': len(attrs)}
        try:
            r = repr(v)
        except Exception:
            r = '<' + tn + '>'
        return {'k': 'other', 'tn': tn, 'repr': short(r, 120)}

    def snapshot(frame, event, arg):
        heap = {}
        chain = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == '<user>':
                chain.append(f)
            f = f.f_back
        chain.reverse()
        frames = []
        for f in chain:
            is_mod = f.f_code.co_name == '<module>'
            loc = f.f_globals if is_mod else f.f_locals
            vs = []
            for k, x in list(loc.items()):
                if k.startswith('__') and k.endswith('__'):
                    continue
                if isinstance(x, types.ModuleType):
                    continue
                vs.append([k, enc(x, heap)])
            frames.append({'name': '전역' if is_mod else f.f_code.co_name, 'fid': small_id(f), 'vars': vs})
        rec = {'line': frame.f_lineno, 'event': event, 'frames': frames, 'out': out.tell()}
        if event == 'return':
            rec['ret'] = enc(arg, heap)
        elif event == 'exception':
            rec['exc'] = arg[0].__name__ + ': ' + str(arg[1])
        rec['heap'] = [[k, heap[k]] for k in heap]
        return rec

    count = [0]
    t0 = time.time()
    # st: 기록 전(pre) 이면 아직 시작 위치에 못 닿음 · pre_n 기록 전에 지나간 단계 수 · seen 기록 중 지나간 단계 수
    st = {'pre': record_from is not None, 'hit': False, 'pre_n': 0, 'seen': 0, 'trunc': None}

    def name_hit(co):
        if '.' in rec_name:
            q = getattr(co, 'co_qualname', co.co_name)
            return q == rec_name or q.endswith('.' + rec_name)
        return co.co_name == rec_name

    def tracer(frame, event, arg):
        if frame.f_code.co_filename != '<user>':
            return None
        if event == 'call':
            if st['pre'] and rec_name is not None and name_hit(frame.f_code):
                st['pre'] = False
                st['hit'] = True
            return tracer
        if event in ('line', 'return', 'exception'):
            count[0] += 1
            if st['pre']:
                if rec_line is not None and event == 'line' and frame.f_lineno == rec_line:
                    st['pre'] = False
                    st['hit'] = True
                else:
                    # 기록 전: 스냅샷 없이 세기만. 시작 위치에 끝내 못 닿으면 프로그램이 끝나는 순간만 남긴다
                    if event == 'return' and frame.f_code.co_name == '<module>':
                        steps.append(snapshot(frame, event, arg))
                        return tracer
                    st['pre_n'] += 1
                    if (count[0] & 1023) == 0 and time.time() - t0 > 8:
                        raise _StepLimit()
                    return tracer
            if st['trunc'] is not None or len(steps) >= max_steps:
                # 기록은 멈추고 끝까지 실행 (시간 제한 8초). 프로그램이 끝나는 순간의 상태만 하나 더 남긴다
                if st['trunc'] is None:
                    st['trunc'] = len(steps)
                if (count[0] & 1023) == 0 and time.time() - t0 > 8:
                    raise _StepLimit()
                if event == 'return' and frame.f_code.co_name == '<module>':
                    steps.append(snapshot(frame, event, arg))
                return tracer
            st['seen'] += 1
            if sample_every > 1:
                # 표본 기록이어도 프로그램이 끝나는 순간은 항상 남긴다
                if (st['seen'] - 1) % sample_every != 0 and not (event == 'return' and frame.f_code.co_name == '<module>'):
                    if (count[0] & 1023) == 0 and time.time() - t0 > 8:
                        raise _StepLimit()
                    return tracer
                rec = snapshot(frame, event, arg)
                rec['seq'] = st['seen']
                steps.append(rec)
            else:
                steps.append(snapshot(frame, event, arg))
        return tracer

    try:
        compiled = compile(code, '<user>', 'exec')
    except SyntaxError as e:
        return json.dumps({'ok': False, 'syntax': True, 'error': {'line': e.lineno or 0, 'msg': 'SyntaxError: ' + str(e.msg)}, 'steps': [], 'out': ''}, ensure_ascii=False)

    def _input(prompt=''):
        out.write(str(prompt))
        line = inp.readline()
        if not line:
            raise EOFError('입력값(stdin)이 더 이상 없어요')
        return line.rstrip('\n')

    g = {'__name__': '__main__', '__builtins__': builtins}
    old_in, old_out, old_input = sys.stdin, sys.stdout, builtins.input
    error = None
    sys.stdin, sys.stdout = inp, out
    builtins.input = _input
    sys.settrace(tracer)
    try:
        exec(compiled, g)
    except _StepLimit:
        if st['pre']:
            msg = '실행 시간이 8초를 넘어서 멈췄어요. 기록 시작 위치(' + record_from + ')에 닿기 전이라 기록된 단계가 없어요.'
        else:
            msg = '실행 시간이 8초를 넘어서 멈췄어요. 무한 루프이거나 반복 횟수가 너무 많아요 (처음 ' + str(len(steps) if record_from is not None or sample_every > 1 else max_steps) + '단계까지는 기록돼 있어요).'
        error = {'msg': msg, 'line': steps[-1]['line'] if steps else 0}
    except SystemExit:
        pass
    except BaseException as e:
        tb = e.__traceback__
        line = 0
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == '<user>':
                line = tb.tb_lineno
            tb = tb.tb_next
        error = {'msg': type(e).__name__ + ': ' + str(e), 'line': line}
    finally:
        sys.settrace(None)
        sys.stdin, sys.stdout, builtins.input = old_in, old_out, old_input
    trunc = {'recorded': st['trunc'], 'executed': count[0]} if st['trunc'] is not None else None
    res = {'ok': error is None, 'error': error, 'steps': steps, 'out': out.getvalue(), 'truncated': trunc}
    # Java(/api/java) 와 같은 모양. executed = 기록 전에 지나간 단계 수 (Python 은 정확히 센다)
    if record_from is not None:
        res['skipped'] = {'recordFrom': record_from, 'hit': st['hit'], 'executed': st['pre_n']}
    if sample_every > 1:
        res['sampled'] = {'every': sample_every, 'seen': st['seen']}
    return json.dumps(res, ensure_ascii=False)
`;

const PY_EXAMPLES = [
  { name: '버블 정렬', stdin: '', code:
`arr = [5, 2, 9, 1, 6]
n = len(arr)
for i in range(n - 1):
    for j in range(n - 1 - i):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]
print(arr)
` },
  { name: '이진 탐색', stdin: '', code:
`def binary_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

nums = [1, 3, 5, 7, 9, 11, 13]
print(binary_search(nums, 11))
` },
  { name: '재귀 — 팩토리얼 (호출 스택)', stdin: '', code:
`def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)

result = fact(4)
print(result)
` },
  { name: '재귀 — 피보나치 (호출 트리)', stdin: '', code:
`def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)

print(fib(4))
` },
  { name: 'DFS — 재귀 그래프 탐색', stdin: '', code:
`graph = [[1, 2], [0, 3, 4], [0, 4], [1], [1, 2]]
visited = [False] * 5
order = []

def dfs(u):
    visited[u] = True
    order.append(u)
    for v in graph[u]:
        if not visited[v]:
            dfs(v)

dfs(0)
print(order)
` },
  { name: 'BFS — 그래프 탐색 (deque)', stdin: '', code:
`from collections import deque

graph = {1: [2, 3], 2: [4], 3: [4, 5], 4: [6], 5: [6], 6: []}
visited = {1}
q = deque([1])
order = []
while q:
    node = q.popleft()
    order.append(node)
    for nxt in graph[node]:
        if nxt not in visited:
            visited.add(nxt)
            q.append(nxt)
print(order)
` },
  { name: 'DP — 격자 경로의 수 (2차원 리스트)', stdin: '', code:
`R, C = 3, 4
dp = [[0] * C for _ in range(R)]
for r in range(R):
    for c in range(C):
        if r == 0 or c == 0:
            dp[r][c] = 1
        else:
            dp[r][c] = dp[r - 1][c] + dp[r][c - 1]
print(dp[R - 1][C - 1])
` },
  { name: '선택 정렬', stdin: '', code:
`arr = [29, 10, 14, 37, 13]
for i in range(len(arr)):
    min_idx = i
    for j in range(i + 1, len(arr)):
        if arr[j] < arr[min_idx]:
            min_idx = j
    arr[i], arr[min_idx] = arr[min_idx], arr[i]
print(arr)
` },
  { name: '입력 받기 (백준 스타일)', stdin: '5\n3 1 4 1 5', code:
`import sys
input = sys.stdin.readline

n = int(input())
nums = list(map(int, input().split()))
total = 0
for x in nums:
    total += x
print("합계:", total)
print("평균:", total / n)
` },
  { name: '연결 리스트 (클래스/객체)', stdin: '', code:
`class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

head = Node(1)
head.next = Node(2)
head.next.next = Node(3)

cur = head
total = 0
while cur:
    total += cur.val
    cur = cur.next
print(total)
` },
  { name: '이진 탐색 트리 (재귀 삽입)', stdin: '', code:
`class Node:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None

def insert(node, val):
    if node is None:
        return Node(val)
    if val < node.val:
        node.left = insert(node.left, val)
    else:
        node.right = insert(node.right, val)
    return node

root = None
for x in [5, 3, 8, 1, 4, 9]:
    root = insert(root, x)
print(root.left.right.val)
` },
  { name: '정처기 스타일 — 리스트 얕은 복사 함정', stdin: '', code:
`a = [1, 2, 3]
b = a
c = a[:]
b.append(4)
c[0] = 100
print(a, b, c)
` },
  { name: '프로그래머스 스타일 — solution 함수', stdin: '[1, 5, 2, 6, 3, 7, 4], [[2, 5, 3], [4, 4, 1], [1, 7, 3]]', code:
`def solution(array, commands):
    answer = []
    for i, j, k in commands:
        part = sorted(array[i - 1:j])
        answer.append(part[k - 1])
    return answer
` },
];
return { source: PY_TRACER, examples: PY_EXAMPLES, maxSteps: 1000 };
})();
