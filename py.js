'use strict';
/* =====================================================================
 *  Python 알고리즘 시각화
 *  - Pyodide(브라우저 속 CPython)에서 sys.settrace 로 한 줄마다 상태를 기록
 *  - 기록된 단계를 프레임(변수) + 힙(리스트/딕셔너리/객체) 그림으로 재생
 * ===================================================================== */

const PY_MAX_STEPS = 1000;

const PY_TRACER = String.raw`
import sys, io, json, builtins, types, time

class _StepLimit(BaseException):
    pass

_PRIM = (int, float, bool, complex, type(None))

def run_trace(code, stdin_text, max_steps):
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

    def tracer(frame, event, arg):
        if frame.f_code.co_filename != '<user>':
            return None
        if event in ('line', 'return', 'exception'):
            count[0] += 1
            if count[0] > max_steps:
                # 기록은 멈추고 끝까지 실행 (시간 제한 8초). 프로그램이 끝나는 순간의 상태만 하나 더 남긴다
                if (count[0] & 1023) == 0 and time.time() - t0 > 8:
                    raise _StepLimit()
                if event == 'return' and frame.f_code.co_name == '<module>':
                    steps.append(snapshot(frame, event, arg))
                return tracer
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
        error = {'msg': '실행 시간이 8초를 넘어서 멈췄어요. 무한 루프이거나 반복 횟수가 너무 많아요 (처음 ' + str(max_steps) + '단계까지는 기록돼 있어요).', 'line': steps[-1]['line'] if steps else 0}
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
    trunc = {'recorded': min(count[0], max_steps), 'executed': count[0]} if count[0] > max_steps else None
    return json.dumps({'ok': error is None, 'error': error, 'steps': steps, 'out': out.getvalue(), 'truncated': trunc}, ensure_ascii=False)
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

const PY = { steps: [], out: '', idx: 0, timer: null, codeLines: [], viewing: false, lang: 'py', runLang: 'py', saved: {}, running: false, runner: null };

const C_KW = new Set('auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while NULL bool true false'.split(' '));
const JAVA_KW = new Set('abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws try void while true false var'.split(' '));
const CLIKE_BI = new Set('printf scanf puts putchar getchar malloc free strlen strcpy strcat strcmp sizeof System out println print String Math Scanner ArrayList HashMap List Map Arrays Integer'.split(' '));
function hlClike(line, kw) {
  const re = /(\/\/.*$)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\b\d+(?:\.\d+)?[fFlL]?\b)|(#\s*\w+)|([A-Za-z_]\w*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(line))) {
    out += esc(line.slice(last, m.index));
    const t = m[0];
    if (m[1]) out += `<span class="t-com">${esc(t)}</span>`;
    else if (m[2]) out += `<span class="t-str">${esc(t)}</span>`;
    else if (m[3]) out += `<span class="t-num">${t}</span>`;
    else if (m[4]) out += `<span class="t-kw">${esc(t)}</span>`;
    else if (kw.has(t)) out += `<span class="t-kw">${t}</span>`;
    else if (CLIKE_BI.has(t)) out += `<span class="t-bi">${t}</span>`;
    else out += t;
    last = re.lastIndex;
  }
  return out + esc(line.slice(last));
}

/* 단축어: 단어 입력 후 Tab → 펼쳐짐 ($0 = 커서 위치) */
const SNIPPETS = {
  java: {
    sout: { body: 'System.out.println($0);', d: 'System.out.println()' },
    souf: { body: 'System.out.printf("$0\\n");', d: 'System.out.printf()' },
    sop: { body: 'System.out.print($0);', d: 'System.out.print()' },
    psvm: { body: 'public static void main(String[] args) {\n    $0\n}', d: 'main 메서드' },
    main: { body: 'public static void main(String[] args) {\n    $0\n}', d: 'main 메서드' },
    fori: { body: 'for (int i = 0; i < $0; i++) {\n    \n}', d: 'for (int i = 0; i < n; i++)' },
    forj: { body: 'for (int j = 0; j < $0; j++) {\n    \n}', d: 'for (int j = 0; j < n; j++)' },
    iter: { body: 'for (int x : $0) {\n    \n}', d: '향상된 for (for-each)' },
    sc: { body: 'Scanner sc = new Scanner(System.in);$0', d: 'Scanner 생성' },
    nint: { body: 'int $0 = sc.nextInt();', d: 'int x = sc.nextInt()' },
    cls: { body: 'public class Main {\n    public static void main(String[] args) {\n        $0\n    }\n}', d: 'Main 클래스 뼈대' },
  },
  c: {
    pf: { body: 'printf("$0\\n");', d: 'printf()' },
    sf: { body: 'scanf("%d", &$0);', d: 'scanf("%d", &x)' },
    fori: { body: 'for (int i = 0; i < $0; i++) {\n    \n}', d: 'for (int i = 0; i < n; i++)' },
    forj: { body: 'for (int j = 0; j < $0; j++) {\n    \n}', d: 'for (int j = 0; j < n; j++)' },
    main: { body: '#include <stdio.h>\n\nint main() {\n    $0\n    return 0;\n}', d: 'main 함수 뼈대' },
    inc: { body: '#include <$0.h>', d: '#include <...>' },
    st: { body: 'struct $0 {\n    \n};', d: '구조체 선언' },
  },
  py: {
    pr: { body: 'print($0)', d: 'print()' },
    fori: { body: 'for i in range($0):\n    ', d: 'for i in range(n):' },
    inp: { body: 'n = int(input())$0', d: 'n = int(input())' },
    inl: { body: 'arr = list(map(int, input().split()))$0', d: '한 줄 숫자 리스트 입력' },
    defn: { body: 'def $0():\n    ', d: '함수 정의' },
    ifm: { body: "if __name__ == '__main__':\n    $0", d: "if __name__ == '__main__':" },
  },
};

const LANG = {
  py: { examples: PY_EXAMPLES, hl: l => hlPy(l), indentRe: /:\s*$/ },
  c: { examples: C_EXAMPLES, hl: l => hlClike(l, C_KW), indentRe: /\{\s*$/ },
  java: { examples: JAVA_EXAMPLES, hl: l => hlClike(l, JAVA_KW), indentRe: /\{\s*$/ },
};

/* ---------- 프로그래머스 모드: solution() 자동 호출 ---------- */
// solution 함수만 있고 직접 부르는 코드가 없으면 → 입력칸의 값을 인자로 해서 호출하는 코드를 끝에 붙인다
function progMode(lang, code) {
  if (lang === 'py') {
    if (!/^def\s+solution\s*\(/m.test(code)) return null;
    const topCall = code.split('\n').some(l => /^[^\s#]/.test(l) && !/^(def|class|import|from|@)\b/.test(l) && /\bsolution\s*\(/.test(l));
    return topCall ? null : { params: (/^def\s+solution\s*\(([^)]*)\)/m.exec(code)[1]).split(',').map(x => x.trim()).filter(Boolean) };
  }
  if (lang === 'java') {
    if (/\bstatic\s+(?:final\s+)?(?:public\s+)?void\s+main\s*\(/.test(code)) return null;
    const m = /(?:public\s+)?(static\s+)?([\w<>\[\]\s,]+?)\s+solution\s*\(([^)]*)\)/.exec(code);
    if (!m) return null;
    const cls = (/class\s+(\w+)[^{]*\{[^]*?\bsolution\s*\(/.exec(code) || [])[1] || 'Solution';
    const params = m[3].split(',').map(x => x.trim()).filter(Boolean).map(p => {
      const mm = /^(?:final\s+)?(.+?)\s+(\w+)$/.exec(p.replace(/\s+/g, ' '));
      return mm ? { type: mm[1].replace(/\s+/g, ''), name: mm[2] } : { type: p, name: '?' };
    });
    return { params, isStatic: !!m[1], cls };
  }
  return null;
}

/** "[1, 2], 'abc', true" 같은 인자 문자열 → JS 값 배열 */
function progParseArgs(text) {
  const t = text.trim().replace(/\n+/g, ', ');
  const tries = [t, t.replace(/'/g, '"'), t.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null').replace(/'/g, '"')];
  for (const x of tries) { try { return JSON.parse('[' + x + ']'); } catch (e) { /* 다음 */ } }
  return null;
}

function javaLit(type, v) {
  if (type.endsWith('[]')) {
    if (!Array.isArray(v)) throw new Error(`${type} 자리에 배열이 아닌 값이 왔어요`);
    return `new ${type}{${v.map(x => javaLit(type.slice(0, -2), x)).join(', ')}}`;
  }
  const lm = /^(?:List|ArrayList)<(\w+)>$/.exec(type);
  if (lm) return `new java.util.ArrayList<>(java.util.Arrays.asList(${v.map(x => javaLit(lm[1] === 'Integer' ? 'int' : lm[1], x)).join(', ')}))`;
  switch (type) {
    case 'int': case 'Integer': case 'short': case 'byte': return String(Math.trunc(v));
    case 'long': case 'Long': return Math.trunc(v) + 'L';
    case 'double': case 'Double': return String(v).includes('.') ? String(v) : v + '.0';
    case 'float': return v + 'f';
    case 'boolean': case 'Boolean': return v ? 'true' : 'false';
    case 'char': return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")[0] || ' '}'`;
    case 'String': return JSON.stringify(String(v));
  }
  throw new Error(`${type} 타입의 인자는 아직 자동으로 만들 수 없어요`);
}

function progWrap(lang, code, stdin, info) {
  const n = info.params.length;
  const names = info.params.map(p => p.name || p).join(', ');
  const example = lang === 'py' ? '[1, 2, 3], 5' : '[1, 2, 3], 5';
  if (!stdin.trim() && n > 0)
    return { error: `<code>solution(${esc(names)})</code> 을 실행하려면 <b>입력값 칸</b>에 인자를 적어 주세요.<br>프로그래머스 입출력 예시를 그대로 쉼표로 이어서 쓰면 돼요. 예) <code>${example}</code>` };
  const args = n ? progParseArgs(stdin) : [];
  if (!args) return { error: '입력값 칸의 인자를 읽지 못했어요. 예) <code>[1, 2, 3], "abc", 5</code> 처럼 적어 주세요.' };
  if (args.length !== n) return { error: `solution(${esc(names)}) 은 인자가 ${n}개인데 입력값 칸에는 ${args.length}개가 있어요.` };
  const body = code.replace(/\s+$/, '');
  if (lang === 'py') {
    const lit = args.map(a => JSON.stringify(a).replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None')).join(', ');
    return { code: `${body}\n\n# ↓ 프로그래머스 실행용으로 자동 추가된 코드\nprint(solution(${lit}))\n` };
  }
  let lits;
  try { lits = info.params.map((p, i) => javaLit(p.type, args[i])); } catch (e) { return { error: esc(e.message) }; }
  const call = info.isStatic ? `${info.cls}.solution(${lits.join(', ')})` : `new ${info.cls}().solution(${lits.join(', ')})`;
  return { code: `${body}

// ↓ 프로그래머스 실행용으로 자동 추가된 코드
class Main {
    public static void main(String[] args) {
        Object answer = ${call};
        System.out.println(show(answer));
    }
    static String show(Object o) {
        if (o instanceof int[]) return java.util.Arrays.toString((int[]) o);
        if (o instanceof long[]) return java.util.Arrays.toString((long[]) o);
        if (o instanceof double[]) return java.util.Arrays.toString((double[]) o);
        if (o instanceof boolean[]) return java.util.Arrays.toString((boolean[]) o);
        if (o instanceof char[]) return java.util.Arrays.toString((char[]) o);
        if (o instanceof Object[]) return java.util.Arrays.deepToString((Object[]) o);
        if (o instanceof String) return "\\"" + o + "\\"";
        return String.valueOf(o);
    }
}
` };
}

function progUpdateLabel() {
  const info = progMode(PY.lang, $('#py-code').value);
  const el = $('#py-stdin-title');
  if (info) {
    const names = info.params.map(p => p.name || p).join(', ');
    el.innerHTML = `solution 인자 <span class="progtag">프로그래머스 모드</span> <span class="muted">solution(${esc(names)}) 에 넘길 값을 쉼표로 · 예) [1, 2, 3], 5</span>`;
    $('#py-stdin').placeholder = '예) [1, 2, 3], 5';
  } else {
    el.innerHTML = '입력값 (stdin) <span class="muted">Python input() · C scanf · Java Scanner 로 읽혀요</span>';
    $('#py-stdin').placeholder = '예) 5\n3 1 4 1 5';
  }
}

/* ---------- 자동완성 후보 ---------- */
// 문자열 목록: 'name()' = 메서드/함수(괄호 붙여서 넣음), 'name' = 필드/키워드, '이름:설명' 가능
const AC_DATA = {
  java: {
    kw: 'public private protected static final void int long double float boolean char byte short String class interface extends implements new return if else for while do switch case default break continue this super null true false try catch finally throw throws import abstract instanceof var enum',
    global: 'System Math Arrays Integer Long Double Character String StringBuilder Scanner ArrayList LinkedList HashMap TreeMap LinkedHashMap HashSet TreeSet ArrayDeque PriorityQueue Collections List Map Set Queue Deque Stack Iterator Comparator Object',
    members: {
      'System': 'out err in currentTimeMillis() nanoTime() arraycopy() exit()',
      'System.out': 'println() print() printf()', 'System.err': 'println() print()',
      'Math': 'max() min() abs() pow() sqrt() floor() ceil() round() random() PI',
      'Arrays': 'sort() toString() fill() asList() copyOf() copyOfRange() equals() deepToString() stream()',
      'Integer': 'parseInt() valueOf() toString() toBinaryString() MAX_VALUE MIN_VALUE compare()',
      'Long': 'parseLong() valueOf() MAX_VALUE MIN_VALUE', 'Double': 'parseDouble() valueOf() MAX_VALUE',
      'Character': 'isDigit() isLetter() isUpperCase() isLowerCase() toUpperCase() toLowerCase() getNumericValue()',
      'String': 'valueOf() format() join()',
      'Collections': 'sort() reverse() max() min() swap() shuffle() unmodifiableList() emptyList() reverseOrder()',
    },
    types: {
      Scanner: 'nextInt() nextLine() next() nextDouble() nextLong() hasNext() hasNextInt() hasNextLine() close()',
      String: 'length() charAt() substring() equals() equalsIgnoreCase() indexOf() lastIndexOf() split() toCharArray() contains() startsWith() endsWith() toUpperCase() toLowerCase() trim() replace() compareTo() isEmpty() repeat()',
      StringBuilder: 'append() toString() reverse() length() insert() charAt() setCharAt() deleteCharAt() setLength() indexOf()',
      List: 'add() get() set() size() remove() contains() isEmpty() clear() indexOf() addAll() sort() forEach()',
      Map: 'put() get() getOrDefault() containsKey() containsValue() keySet() values() entrySet() remove() size() isEmpty() merge() putIfAbsent()',
      Set: 'add() contains() remove() size() isEmpty() clear() addAll()',
      Deque: 'offer() poll() peek() push() pop() addFirst() addLast() pollFirst() pollLast() peekFirst() peekLast() offerFirst() offerLast() isEmpty() size() add()',
      PriorityQueue: 'offer() poll() peek() add() size() isEmpty() clear()',
      TreeMap: 'firstKey() lastKey() floorKey() ceilingKey() higherKey() lowerKey() pollFirstEntry()',
      Array: 'length clone()',
    },
    typeAlias: { ArrayList: 'List', LinkedList: 'List Deque', Vector: 'List', Stack: 'List Deque', HashMap: 'Map', LinkedHashMap: 'Map', TreeMap: 'Map TreeMap', HashSet: 'Set', LinkedHashSet: 'Set', TreeSet: 'Set', ArrayDeque: 'Deque', Queue: 'Deque', StringBuffer: 'StringBuilder' },
  },
  c: {
    kw: 'int char long short float double void unsigned signed const static struct union enum typedef sizeof return if else for while do switch case default break continue NULL',
    global: 'printf() scanf() puts() putchar() getchar() fgets() sprintf() strlen() strcpy() strncpy() strcat() strcmp() strncmp() strchr() strstr() memset() memcpy() malloc() calloc() realloc() free() abs() rand() srand() sqrt() pow() fabs() floor() ceil() toupper() tolower() isdigit() isalpha() isupper() islower() isspace() atoi() exit() main',
    headers: 'stdio stdlib string math ctype stdbool limits',
  },
  py: {
    kw: 'def return if elif else for while in not and or is None True False class import from as with try except finally raise pass break continue lambda global nonlocal yield',
    global: 'print() input() len() range() int() str() float() list() dict() set() tuple() sorted() reversed() enumerate() zip() map() filter() sum() max() min() abs() round() isinstance() type() ord() chr() any() all() open() divmod() pow() bin() hex()',
    members: {
      sys: 'stdin setrecursionlimit() maxsize exit() argv', 'sys.stdin': 'readline() read() readlines()',
      math: 'sqrt() floor() ceil() gcd() lcm() inf pi log() factorial() comb() perm() isqrt()',
      collections: 'deque() defaultdict() Counter() OrderedDict()', heapq: 'heappush() heappop() heapify() nlargest() nsmallest()',
      itertools: 'permutations() combinations() product() accumulate() chain()', bisect: 'bisect_left() bisect_right() insort()',
    },
    types: {
      list: 'append() pop() insert() remove() sort() reverse() index() count() extend() copy() clear()',
      str: 'split() strip() join() replace() find() upper() lower() startswith() endswith() isdigit() isalpha() count() format() rstrip() lstrip()',
      dict: 'get() keys() values() items() setdefault() pop() update() copy()',
      set: 'add() remove() discard() union() intersection() difference() pop()',
      deque: 'append() appendleft() pop() popleft() extend() rotate() clear()',
    },
  },
};

const AC_NOARGS = new Set('size length isEmpty nextInt nextLine next nextDouble nextLong hasNext hasNextInt hasNextLine close toString reverse clear poll peek pop pollFirst pollLast peekFirst peekLast toCharArray trim toUpperCase toLowerCase keySet values entrySet strip upper lower popleft copy keys items getchar input firstKey lastKey random currentTimeMillis nanoTime clone isdigit isalpha readline read readlines rstrip lstrip pollFirstEntry'.split(' '));
function acParse(list, kind) {
  return (list || '').split(' ').filter(Boolean).map(s => {
    const call = s.endsWith('()');
    const label = call ? s.slice(0, -2) : s;
    return { label, kind: call ? (kind === 'fn' ? 'fn' : 'm') : kind, call, noArgs: call && AC_NOARGS.has(label) };
  });
}

/** 코드에 선언된 변수 → 타입 이름 (Java/C 는 선언, Python 은 대입 모양으로 추측) */
function acVarType(lang, code, name) {
  const n = name.replace(/[^\w]/g, '');
  if (lang === 'java') {
    const m = new RegExp(`([A-Z]\\w*|int|long|double|char|boolean|String)\\s*(<[^;=()]*>)?\\s*(\\[\\s*\\])*\\s+${n}\\b`).exec(code)
      || new RegExp(`\\b${n}\\s*=\\s*new\\s+([A-Z]\\w*)`).exec(code);
    if (!m) return null;
    if (m[3] || new RegExp(`\\b${n}\\s*(\\[\\s*\\])+\\s*[=;,)]`).test(code) || new RegExp(`\\[\\s*\\]\\s+${n}\\b`).test(code)) return 'Array';
    return m[1];
  }
  if (lang === 'py') {
    const m = new RegExp(`\\b${n}\\s*=\\s*(\\[|\\{\\}|\\{|'|"|deque\\(|set\\(|dict\\(|list\\(|str\\(|input\\(\\)|sorted\\(|defaultdict\\(|Counter\\()`).exec(code);
    if (!m) return null;
    const t = m[1];
    return t === '[' || t === 'list(' || t === 'sorted(' ? 'list' : t === '{}' || t === 'dict(' || t === 'defaultdict(' || t === 'Counter(' ? 'dict'
      : t === '{' || t === 'set(' ? 'set' : t === 'deque(' ? 'deque' : 'str';
  }
  return null;
}

function acProvider(ctx) {
  const lang = PY.lang, D = AC_DATA[lang];
  const out = [];
  const idsInCode = () => {
    const seen = new Set();
    const strip = ctx.code.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\/\/.*|#(?!include|define).*$/gm, ' ');
    for (const m of strip.matchAll(/\b[A-Za-z_]\w*\b/g)) {
      const w = m[0];
      if (w.length < 2 || w === ctx.word || seen.has(w)) continue;
      seen.add(w);
      out.push({ label: w, kind: 'id' });
    }
  };

  if (ctx.obj) {
    const obj = ctx.obj.replace(/\(\)/g, '');
    if (lang === 'c') {
      // 구조체 멤버: 코드 속 struct { ... } 안의 필드 이름
      for (const b of ctx.code.matchAll(/struct\s*\w*\s*\{([^}]*)\}/g))
        for (const f of b[1].matchAll(/([A-Za-z_]\w*)\s*(\[[^\]]*\])?\s*;/g)) out.push({ label: f[1], kind: 'f', detail: '구조체 필드' });
      return out;
    }
    if (D.members && D.members[obj]) return acParse(D.members[obj], 'f').map(c => ({ ...c, detail: obj }));
    let t = acVarType(lang, ctx.code, obj.split('.').pop());
    const add = (tn) => { if (D.types[tn]) out.push(...acParse(D.types[tn], 'f').map(c => ({ ...c, detail: tn === 'Array' ? '배열' : tn }))); };
    if (t) {
      add(t);
      ((D.typeAlias && D.typeAlias[t]) || '').split(' ').filter(Boolean).forEach(add);
    }
    if (lang === 'java' && t && /^[A-Z]/.test(t) && !D.types[t] && !(D.typeAlias || {})[t]) {
      // 내가 만든 클래스: 그 클래스 본문의 필드·메서드
      const cm = new RegExp(`class\\s+${t}\\b[^{]*\\{`).exec(ctx.code);
      if (cm) {
        let i = cm.index + cm[0].length, depth = 1, body = '';
        for (; i < ctx.code.length && depth; i++) { const ch = ctx.code[i]; if (ch === '{') depth++; else if (ch === '}') depth--; if (depth === 1 && ch !== '}') body += ch; }
        for (const m of body.matchAll(/(\w+)\s*\(([^)]*)\)\s*\{/g)) if (!/^(if|for|while|switch|catch)$/.test(m[1]) && m[1] !== t) out.push({ label: m[1], kind: 'm', call: true, noArgs: !m[2].trim(), detail: t });
        for (const m of body.matchAll(/(?:[\w<>\[\]]+)\s+(\w+)\s*(?:=[^;]*)?;/g)) out.push({ label: m[1], kind: 'f', detail: t });
      }
    }
    if (!out.length && lang === 'py') Object.entries(D.types).forEach(([k, v]) => out.push(...acParse(v, 'f').map(c => ({ ...c, detail: k }))));
    if (!out.length && lang === 'java') ['String', 'List', 'Map'].forEach(add);
    return out;
  }

  // 일반 단어: 단축어 → 내 코드 이름 → 함수/클래스 → 키워드
  for (const [k, s] of Object.entries(SNIPPETS[lang] || {})) out.push({ label: k, kind: 'snip', snip: s, detail: s.d });
  idsInCode();
  out.push(...acParse(D.global, 'fn').map(c => c.call ? c : { ...c, kind: lang === 'java' ? 'mod' : 'fn' }));
  if (lang === 'py') out.push(...Object.keys(D.members).filter(k => !k.includes('.')).map(k => ({ label: k, kind: 'mod', detail: '모듈' })));
  out.push(...acParse(D.kw, 'kw'));
  if (lang === 'c' && /#\s*include\s*<\w*$/.test(ctx.line)) return acParse(D.headers, 'mod').map(c => ({ ...c, insert: c.label + '.h>', detail: '헤더' }));
  return out;
}

function pySnipHint(hit) {
  const el = $('#py-sniphint');
  if (hit) {
    el.innerHTML = `<kbd>Tab</kbd> 누르면 <code>${esc(hit.word)}</code> → <b>${esc(hit.snip.d)}</b>`;
    el.classList.add('on');
    return;
  }
  el.classList.remove('on');
  const map = SNIPPETS[PY.lang];
  el.innerHTML = '⌨ 단축어 (입력 후 <kbd>Tab</kbd>): ' +
    Object.entries(map).filter(([k, v], i, a) => a.findIndex(x => x[1].d === v.d) === i)
      .map(([k, v]) => `<code title="${esc(v.d)}">${k}</code>`).join(' ');
}

function pyFillExamples() {
  $('#py-example').innerHTML = '<option value="">📂 예제 불러오기…</option>' +
    LANG[PY.lang].examples.map((e, i) => `<option value="${i}">${esc(e.name)}</option>`).join('');
}

function pySetLang(lang) {
  if (lang === PY.lang) return;
  try { localStorage.setItem('cv-lang', lang); } catch (e) {}
  PY.saved[PY.lang] = { code: $('#py-code').value, stdin: $('#py-stdin').value };
  PY.lang = lang;
  pyShowEditor();
  pyFillExamples();
  const s = PY.saved[lang] || { code: LANG[lang].examples[0].code, stdin: LANG[lang].examples[0].stdin };
  pyEditor.set(s.code);
  $('#py-stdin').value = s.stdin;
  $('#py-out').textContent = '';
  pySnipHint(null);
  progUpdateLabel();
  const hint = {
    py: 'Python 코드는 브라우저 속 Python 엔진(Pyodide)에서 실제로 실행돼요.',
    c: 'C 코드는 브라우저 안의 교육용 C 인터프리터로 실행돼요. 변수 주소와 포인터 화살표까지 보여줘요.',
    java: 'Java 코드는 이 PC의 JDK로 실제 실행하면서 디버거로 한 줄씩 읽어와요. (실행.bat 으로 열어야 동작)',
  }[lang];
  $('#py-viz').innerHTML = `<div class="placeholder"><div class="big">${lang === 'py' ? '🐍' : lang === 'c' ? '🅲' : '☕'}</div>${hint}<br><b>▶ 시각화 실행</b>을 눌러 보세요.</div>`;
  if (lang === 'py') pyPreload();
  if (typeof DOT !== 'undefined' && DOT.on) dotIdle();
}
let pyodideP = null;

function loadPy() {
  if (!pyodideP) {
    pyodideP = (async () => {
      if (typeof loadPyodide !== 'function') throw new Error('Pyodide 스크립트를 불러오지 못했어요 (인터넷 연결 확인)');
      setStatus('Python 엔진 내려받는 중… (처음 한 번만, 10초 정도)', 'busy');
      const py = await loadPyodide();
      py.runPython(PY_TRACER);
      setStatus('Python 준비 완료', 'ok');
      return py;
    })();
    pyodideP.catch(() => { pyodideP = null; });
  }
  return pyodideP;
}

let pyEditor;

function initPy() {
  pyEditor = makeEditor($('#py-code'), $('#py-gutter'), { onRun: pyRun, autoIndent: () => LANG[PY.lang].indentRe, snippets: () => SNIPPETS[PY.lang], onHint: pySnipHint, complete: acProvider,
    rainbow: { lang: () => PY.lang, kw: () => ({ py: PY_KW, c: C_KW, java: JAVA_KW })[PY.lang], bi: () => (PY.lang === 'py' ? PY_BI : CLIKE_BI) } });
  { const set0 = pyEditor.set; pyEditor.set = v => { set0(v); progUpdateLabel(); }; }
  $('#py-code').addEventListener('input', progUpdateLabel);
  pySnipHint(null);
  const sel = $('#py-example');
  pyFillExamples();
  $('#code-lang').addEventListener('change', e => pySetLang(e.target.value));
  sel.addEventListener('change', () => {
    if (sel.value === '') return;
    const ex = LANG[PY.lang].examples[+sel.value];
    pyShowEditor();
    pyEditor.set(ex.code);
    $('#py-stdin').value = ex.stdin;
    sel.value = '';
  });
  pyEditor.set(PY_EXAMPLES[0].code);
  // 처음 언어: 지난번에 쓰던 언어, 없으면 Java
  { let l0 = 'java'; try { l0 = localStorage.getItem('cv-lang') || 'java'; } catch (e) {}
    if (!LANG[l0]) l0 = 'java';
    $('#code-lang').value = l0; pySetLang(l0); }
  $('#py-run').addEventListener('click', pyRun);
  $('#py-stop').addEventListener('click', pyStopRun);
  // 실행 중 Esc = 중지 (자동완성 팝업이 열려 있으면 팝업이 먼저 Esc 를 가져감)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && PY.runner && PY.runner.busy) { e.preventDefault(); pyStopRun(); } });
  $('#py-edit').addEventListener('click', pyShowEditor);
  $$('#py-player [data-act]').forEach(b => b.addEventListener('click', () => pyAct(b.dataset.act)));
  $('#py-slider').addEventListener('input', e => { pyStop(); pyGo(+e.target.value); });
  window.addEventListener('resize', () => { if (PY.viewing && currentTab === 'py') (PY.runLang === 'c' ? cDrawArrows : pyDrawArrows)(); });
  $('#py-viz').addEventListener('scroll', () => {}, { passive: true });
  // 첫 화면 열자마자 엔진을 미리 받아둔다
  setTimeout(pyPreload, 300);
}

window.pyKey = e => {
  if (!PY.viewing) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); pyAct('next'); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); pyAct('prev'); }
  else if (e.key === ' ') { e.preventDefault(); pyAct('play'); }
  else if (e.key === 'Home') pyAct('first');
  else if (e.key === 'End') pyAct('last');
};

function pyShowEditor() {
  pyStop();
  PY.viewing = false;
  $('#py-editor-wrap').classList.remove('hidden');
  $('#py-sniphint').classList.remove('hidden');
  $('#py-codeview').classList.add('hidden');
  $('#py-legend').classList.add('hidden');
  $('#py-player').classList.add('hidden');
  $('#py-edit').classList.add('hidden');
  $('#py-code').focus();
}

/* ---------- Python · C 실행: Web Worker(runner.js) 우선, 안 되면 메인 스레드 ---------- */
const C_MAX_STEPS = 2000;

/** Python 엔진 미리 받기 (워커가 되면 워커에서, 아니면 예전처럼 메인 스레드에서) */
function pyPreload() {
  const fallback = () => loadPy().catch(() => {});
  if (!CvRunner.supported()) { fallback(); return; }
  RUNNERS.py.preloadPy().then(ok => { if (!ok) fallback(); });
}

function pyStopBtn(on) {
  $('#py-stop').classList.toggle('hidden', !on);
  $('#py-run').classList.toggle('hidden', !!on);
}

function pyStopRun() {
  if (PY.runner && PY.runner.stop()) pyStopBtn(false);
}

function pyShowAbort(title, detail, status) {
  setStatus(status, 'bad');
  $('#py-viz').innerHTML = `<div class="errbox"><b>${title}</b><br>${detail}</div>`;
}

function pyShowEngineError(msg) {
  setStatus('Python 엔진 로드 실패', 'bad');
  $('#py-viz').innerHTML = `<div class="errbox"><b>Python 엔진을 불러오지 못했어요.</b><br>인터넷 연결을 확인하고 다시 시도해 주세요.<br><span class="muted">${esc(msg)}</span></div>`;
}

/** 예전 방식: 메인 스레드에서 실행 (워커를 못 쓸 때). 실패 화면을 그렸으면 null */
async function pyRunMainThread(lang, code, stdin, maxSteps) {
  if (lang === 'c') {
    setStatus('실행 중…', 'busy');
    await new Promise(r => setTimeout(r, 20));
    return CInterp.trace(code, stdin, maxSteps);
  }
  let py;
  try {
    py = await loadPy();
  } catch (err) {
    pyShowEngineError(err.message || err);
    return null;
  }
  setStatus('실행 중…', 'busy');
  await new Promise(r => setTimeout(r, 20));
  const fn = py.globals.get('run_trace');
  try {
    return JSON.parse(fn(code, stdin, maxSteps));
  } catch (err) {
    return { ok: false, error: { msg: String(err.message || err), line: 0 }, steps: [], out: '' };
  } finally {
    fn.destroy();
  }
}

/** Python · C 실행 → 단계 결과(res). 중지·타임아웃·엔진 실패면 화면을 그리고 null */
async function pyRunEngine(lang, code, stdin) {
  const maxSteps = lang === 'py' ? PY_MAX_STEPS : C_MAX_STEPS;
  if (!CvRunner.supported()) return pyRunMainThread(lang, code, stdin, maxSteps);
  const runner = RUNNERS[lang];
  PY.runner = runner;
  pyStopBtn(true);
  setStatus(lang === 'py' && !runner.pyReady ? 'Python 엔진 준비 중…' : '실행 준비 중…', 'busy');
  let ticker = null;
  let r;
  try {
    r = await runner.run(lang, code, stdin, maxSteps, {
      onStart() {
        const t0 = Date.now();
        const tick = () => setStatus(`실행 중… ${Math.floor((Date.now() - t0) / 1000)}초 · ■ 중지(Esc)로 멈출 수 있어요`, 'busy');
        tick();
        ticker = setInterval(tick, 1000);
      },
    });
  } finally {
    clearInterval(ticker);
    PY.runner = null;
    pyStopBtn(false);
  }
  if (r.fallback) return pyRunMainThread(lang, code, stdin, maxSteps);
  // 워커를 끝냈으면 Python 엔진은 새 워커로 다시 받아 둔다 (상태 표시줄에는 멈춘 이유를 남긴 채로)
  const repreload = why => { if (lang === 'py') { RUNNERS.py.statusPrefix = why + ' · '; pyPreload(); } };
  const pyNote = lang === 'py' ? '<br><span class="muted">Python 엔진은 새로 준비해요 (다시 내려받느라 몇 초 걸릴 수 있어요).</span>' : '';
  if (r.stopped) {
    pyShowAbort('⏹ 실행을 중지했어요.', '중간에 멈춰서 기록된 단계는 없어요. 코드나 입력값을 고친 뒤 다시 <b>▶ 시각화 실행</b>을 눌러 주세요.' + pyNote, '중지됨');
    repreload('중지됨');
    return null;
  }
  if (r.timeout) {
    pyShowAbort(`⏱ ${RUN_HARD_LIMIT_MS / 1000}초 안에 끝나지 않아서 강제로 멈췄어요.`,
      '무한 루프이거나, 한 번의 호출이 아주 오래 걸리는 코드예요 (예: <code>sum(range(10**10))</code>). 작은 입력으로 다시 해 보세요.' + pyNote, '시간 초과로 중지');
    repreload('시간 초과로 중지');
    return null;
  }
  if (r.engineError) { pyShowEngineError(r.engineError); return null; }
  if (r.crash) {
    pyShowAbort('실행 엔진에 문제가 생겼어요.', esc(r.crash) + pyNote, '실행 실패');
    repreload('실행 실패');
    return null;
  }
  return r.res;
}

async function pyRun() {
  if (PY.running) return;
  let code = $('#py-code').value;
  let stdin = $('#py-stdin').value;
  const prog = progMode(PY.lang, code);
  if (prog) {
    const built = progWrap(PY.lang, code, stdin, prog);
    if (built.error) {
      setStatus('solution 인자가 필요해요', 'bad');
      $('#py-viz').innerHTML = `<div class="errbox"><b>프로그래머스 모드</b><br>${built.error}</div>`;
      return;
    }
    code = built.code;
    stdin = '';
  }
  const lang = PY.lang;
  pyStop();
  PY.running = true;
  $('#py-run').disabled = true;
  let res;
  try {
    if (lang === 'py' || lang === 'c') {
      res = await pyRunEngine(lang, code, stdin);
      if (!res) return;
    } else {
      setStatus('Java 컴파일 · 실행 중… (몇 초 걸려요)', 'busy');
      res = await javaTrace(code, stdin);
    }
  } finally {
    PY.running = false;
    $('#py-run').disabled = false;
  }

  PY.codeLines = code.split('\n');
  if (res.fatal) {
    setStatus('실행 실패', 'bad');
    $('#py-viz').innerHTML = `<div class="errbox">${esc(res.fatal).replace(/\n/g, '<br>')}</div>`;
    return;
  }
  if (res.syntax) {
    setStatus('문법 오류', 'bad');
    const ln = res.error.line;
    $('#py-viz').innerHTML = `<div class="errbox"><b>${ln ? ln + '번째 줄 ' : ''}문법(컴파일) 오류</b><br>${esc(res.error.msg).replace(/\n/g, '<br>')}${ln ? `<br><code>${esc(PY.codeLines[ln - 1] || '')}</code>` : ''}</div>`;
    $('#py-out').textContent = '';
    return;
  }
  PY.runLang = lang;

  const steps = res.steps;
  if (res.error && !res.error.inSteps) {
    const last = steps[steps.length - 1] || { frames: [], heap: [], line: res.error.line };
    steps.push({ ...last, event: 'error', line: res.error.line || last.line, msg: res.error.msg, out: res.out.length });
  }
  if (!steps.length) {
    setStatus('실행할 코드가 없어요', 'bad');
    return;
  }
  const tr = res.truncated;
  if (tr && steps[tr.recorded]) steps[tr.recorded].gap = tr.executed < 0 ? -1 : tr.executed - tr.recorded;
  PY.steps = steps;
  PY.out = res.out;
  const recTxt = tr ? `처음 ${tr.recorded}단계 기록 · ` + (tr.executed < 0 ? '나머지는 기록 없이 실행' : `총 ${tr.executed.toLocaleString()}단계 실행`) : `${steps.length}단계 기록`;
  setStatus(res.error ? `오류로 중단 · ${recTxt}` : `완료 · ${recTxt}`, res.error ? 'bad' : 'ok');

  // 재생 모드로 전환
  PY.viewing = true;
  $('#py-editor-wrap').classList.add('hidden');
  $('#py-sniphint').classList.add('hidden');
  $('#py-codeview').classList.remove('hidden');
  $('#py-legend').classList.remove('hidden');
  $('#py-player').classList.remove('hidden');
  $('#py-edit').classList.remove('hidden');
  // 입력창과 같은 VS Code 색으로 (여러 줄 문자열·주석도 맞게)
  const kwSet = ({ py: PY_KW, c: C_KW, java: JAVA_KW })[lang];
  const hlLines = rbTokenize(PY.codeLines.join('\n'), lang, kwSet, lang === 'py' ? PY_BI : CLIKE_BI).html.split('\n');
  $('#py-codeview').innerHTML = PY.codeLines.map((l, i) =>
    `<div class="cl" data-line="${i + 1}"><span class="ln">${i + 1}</span><span class="mk"></span><span class="src">${hlLines[i] || ' '}</span></div>`).join('');
  $$('#py-codeview .cl').forEach(el => el.addEventListener('click', () => pyJumpToLine(+el.dataset.line)));
  $('#py-slider').max = steps.length - 1;
  pyGo(0);
}

function pyJumpToLine(line) {
  pyStop();
  const n = PY.steps.length;
  for (let k = 1; k <= n; k++) {
    const j = (PY.idx + k) % n;
    if (PY.steps[j].line === line) { pyGo(j); return; }
  }
}

function pyAct(a) {
  const n = PY.steps.length;
  if (!n) return;
  if (a === 'play') { PY.timer ? pyStop() : pyPlay(); return; }
  pyStop();
  if (a === 'first') pyGo(0);
  if (a === 'last') pyGo(n - 1);
  if (a === 'next') pyGo(Math.min(n - 1, PY.idx + 1));
  if (a === 'prev') pyGo(Math.max(0, PY.idx - 1));
}

function pyPlay() {
  if (PY.idx >= PY.steps.length - 1) pyGo(0);
  $('#py-play').textContent = '⏸ 멈춤';
  const tick = () => {
    if (PY.idx >= PY.steps.length - 1) { pyStop(); return; }
    pyGo(PY.idx + 1);
    PY.timer = setTimeout(tick, +$('#py-speed').value);
  };
  PY.timer = setTimeout(tick, +$('#py-speed').value);
}

function pyStop() {
  if (PY.timer) clearTimeout(PY.timer);
  PY.timer = null;
  $('#py-play').textContent = '▶ 재생';
}

function pyGo(i) {
  PY.idx = i;
  const st = PY.steps[i];
  const prev = i > 0 ? PY.steps[i - 1] : null;

  $$('#py-codeview .cl').forEach(el => el.classList.remove('next', 'prev', 'err', 'ret'));
  if (prev && prev.line && prev.line !== st.line) $(`#py-codeview .cl[data-line="${prev.line}"]`)?.classList.add('prev');
  const cls = (st.event === 'error' || st.event === 'exception') ? 'err' : st.event === 'return' ? 'ret' : 'next';
  const curEl = $(`#py-codeview .cl[data-line="${st.line}"]`);
  if (curEl) { curEl.classList.add(cls); curEl.scrollIntoView({ block: 'nearest' }); }

  $('#py-slider').value = i;
  $('#py-stepno').textContent = `${i + 1} / ${PY.steps.length}`;
  $('#py-stepdesc').innerHTML = pyDescribe(st, prev);
  const outEl = $('#py-out');
  outEl.textContent = PY.out.slice(0, st.out);
  outEl.scrollTop = outEl.scrollHeight;
  if (DOT.on) dotRender(i);
  else (PY.runLang === 'c' ? cRenderViz : pyRenderViz)(st, prev);
}

/* ---------- 단계 설명 ---------- */
function shortVal(v, heap) {
  if (!v) return '';
  if (v.t === 'p') return v.v;
  const o = heap.get(v.id);
  if (!o) return '#' + v.id;
  const sv = x => shortVal(x, heap);
  if (o.k === 'list' || o.k === 'tuple' || o.k === 'set') {
    const [l, r] = o.k === 'list' ? ['[', ']'] : o.k === 'tuple' ? ['(', ')'] : ['{', '}'];
    const s = l + o.items.slice(0, 8).map(sv).join(', ') + (o.len > 8 ? ', …' : '') + r;
    return o.tn === 'deque' ? 'deque(' + s + ')' : s;
  }
  if (o.k === 'dict') return '{' + o.pairs.slice(0, 5).map(([a, b]) => sv(a) + ': ' + sv(b)).join(', ') + (o.len > 5 ? ', …' : '') + '}';
  if (o.k === 'obj') return o.tn + ' 객체';
  return o.repr || o.tn;
}

function pyDescribe(st, prev) {
  const isC = PY.runLang === 'c';
  const heap = isC ? new Map() : new Map(st.heap);
  const callFrames = st.frames.filter(f => f.name !== '전역' && f.name !== 'static');
  const fr = st.frames[st.frames.length - 1] || { name: '전역' };
  const src = (PY.codeLines[st.line - 1] || '').trim();
  const called = prev && st.frames.length > prev.frames.length;
  const fnLabel = n => (n.startsWith('new ') ? `<b>${esc(n.slice(4))}</b> 생성자` : `함수 <b>${esc(n)}()</b>`);
  let h = '';
  if (st.gap) h += `<span class="gapnote">⏩ 단계가 많아서 ${st.gap > 0 ? '중간 ' + st.gap.toLocaleString() + '단계는' : '나머지는'} 기록하지 않고 실행했어요. 아래는 그 뒤의 상태예요.</span><br>`;
  if (called && !st.gap) h += `📞 ${fnLabel(fr.name)} 호출! 새 프레임(변수 공간)이 생겼어요. `;
  switch (st.event) {
    case 'line':
      h += `<b>${st.line}번째 줄</b>을 실행하기 직전이에요 → <code>${esc(src)}</code>`;
      break;
    case 'return': {
      const isMain = fr.name === 'main' || fr.name.endsWith('.main');
      if (fr.name === '전역' || (isMain && callFrames.length <= 1)) {
        h += '✅ 프로그램이 끝까지 실행됐어요.' + (isC && st.ret ? ` (main 반환값 ${esc(st.ret.v)})` : '');
      } else if (!st.ret) {
        h += `↩ ${fnLabel(fr.name)} 실행이 끝나요. 이 프레임은 사라지고 호출한 곳으로 돌아가요.`;
      } else {
        const rv = st.ret.t === 'ptr' ? st.ret.hex : shortVal(st.ret, heap);
        h += `↩ ${fnLabel(fr.name)}가 값 <code>${esc(rv)}</code>을(를) 돌려주고 끝나요. 이 프레임은 사라져요.`;
      }
      break;
    }
    case 'exception':
      h += `⚠️ ${st.line}번째 줄에서 예외 발생: <code>${esc(st.exc)}</code>`;
      break;
    case 'error':
      h += `❌ <b>${st.line}번째 줄에서 멈췄어요.</b> <code>${esc(st.msg)}</code>`;
      break;
  }
  return h;
}

/* ---------- 메모리 그림 ---------- */
const PTR_RE = /^(i|j|k|l|r|lo|hi|low|high|mid|left|right|start|end|idx|index|pivot|ptr|front|rear|top|p1|p2|min_idx|max_idx|min_i|max_i)$/;
const CELL_PAIRS = [['r', 'c'], ['row', 'col'], ['i', 'j'], ['y', 'x'], ['x', 'y'], ['nr', 'nc'], ['ny', 'nx']];

function childVals(o) {
  if (!o) return [];
  if (o.items) return o.items;
  if (o.pairs) return o.pairs.flat();
  if (o.attrs) return o.attrs.map(a => a[1]);
  return [];
}

function pyRenderViz(st, prev) {
  const heap = new Map(st.heap);
  const prevHeap = prev ? new Map(prev.heap) : new Map();
  const prevVars = new Map();
  if (prev) prev.frames.forEach(f => f.vars.forEach(([n, v]) => prevVars.set(f.fid + ':' + n, JSON.stringify(v))));

  // 참조 횟수
  const fromFrames = new Map(), fromHeap = new Map();
  const inc = (m, id) => m.set(id, (m.get(id) || 0) + 1);
  st.frames.forEach(f => f.vars.forEach(([, v]) => { if (v.t === 'r') inc(fromFrames, v.id); }));
  if (st.ret && st.ret.t === 'r') inc(fromFrames, st.ret.id);
  for (const [, o] of heap) childVals(o).forEach(v => { if (v && v.t === 'r') inc(fromHeap, v.id); });

  const isPrimSeq = o => o && (o.k === 'list' || o.k === 'tuple' || o.k === 'set') && o.items.every(x => x.t === 'p');
  const matrix = new Set(), embedded = new Set(), inline = new Set();
  for (const [id, o] of heap) {
    if (o && o.k === 'list' && (o.tn === 'list' || /\[\]\[\]$/.test(o.tn)) && o.items.length && o.items.length <= 40 &&
        o.items.every(x => x.t === 'r' && heap.get(x.id) && heap.get(x.id).k === 'list' && isPrimSeq(heap.get(x.id)))) {
      matrix.add(id);
      o.items.forEach(x => embedded.add(x.id));
    }
  }
  for (const [id, o] of heap) {
    if (embedded.has(id) || matrix.has(id)) continue;
    if (isPrimSeq(o) && o.items.length <= 12 && !fromFrames.get(id) && fromHeap.get(id) === 1) { inline.add(id); embedded.add(id); }
  }

  // 현재 프레임의 인덱스 변수 → 리스트 칸 위 화살표
  const cur = st.frames[st.frames.length - 1];
  const pointers = new Map(), focusCell = new Map();
  if (cur) {
    const ints = new Map();
    const lists = [];
    const scan = vars => vars.forEach(([n, v]) => {
      if (v.t === 'p' && v.k === 'int') { if (!ints.has(n)) ints.set(n, parseInt(v.v, 10)); }
      else if (v.t === 'r') { const o = heap.get(v.id); if (o && (o.k === 'list' || o.k === 'tuple')) lists.push(v.id); }
    });
    scan(cur.vars);
    if (!lists.length && st.frames.length > 1) scan(st.frames[0].vars);
    for (const lid of lists) {
      const o = heap.get(lid);
      if (matrix.has(lid)) {
        for (const [a, b] of CELL_PAIRS) {
          if (ints.has(a) && ints.has(b)) {
            const r = ints.get(a), c = ints.get(b);
            if (r >= 0 && r < o.items.length) { focusCell.set(lid, [r, c]); break; }
          }
        }
        continue;
      }
      const m = {};
      for (const [n, val] of ints) {
        if (PTR_RE.test(n) && val >= 0 && val < o.items.length) (m[val] = m[val] || []).push(n);
      }
      pointers.set(lid, m);
    }
  }

  const ctx = { heap, prevHeap, hasPrev: !!prev, inline, matrix, pointers, focusCell };

  // 프레임
  let fh = '<div class="vcol frames"><div class="colhead">변수 · 호출 스택 (위 → 아래로 호출)</div>';
  st.frames.forEach((f, fi) => {
    const isCur = fi === st.frames.length - 1;
    const special = f.name === '전역' || f.name === 'static';
    const title = f.name === '전역' ? '🌐 전역 변수' : f.name === 'static' ? '🌐 static 필드 (클래스 변수)'
      : f.name.startsWith('new ') ? '🔧 ' + esc(f.name.slice(4)) + ' 생성자' : '🔧 ' + esc(f.name) + '()';
    const showCur = isCur && !(special && st.frames.length > 1);
    fh += `<div class="frame ${showCur ? 'current' : ''}"><div class="fname">${title}${showCur ? '<span class="badge">실행 중</span>' : ''}</div>`;
    let rows = f.vars.map(([n, v]) => {
      const ch = prev && prevVars.get(f.fid + ':' + n) !== JSON.stringify(v);
      return `<tr class="${ch ? 'changed' : ''}"><td class="vn">${esc(n)}</td><td class="vv">${pyVal(v, ctx)}</td></tr>`;
    }).join('');
    if (isCur && st.event === 'return' && !special && st.ret) rows += `<tr class="retrow"><td class="vn">반환값</td><td class="vv">${pyVal(st.ret, ctx)}</td></tr>`;
    fh += rows ? `<table class="vars">${rows}</table>` : '<div class="novars">(아직 변수 없음)</div>';
    fh += '</div>';
  });
  fh += '</div>';

  // 힙
  let hh = '<div class="vcol heap"><div class="colhead">객체 (리스트 · 딕셔너리 · 인스턴스 …)</div>';
  let nObj = 0;
  for (const [id, o] of heap) {
    if (embedded.has(id) || !o) continue;
    hh += pyHeapObj(id, o, ctx);
    nObj++;
  }
  if (!nObj) hh += '<div class="novars">(객체 없음 — 숫자·문자열은 변수 칸에 바로 표시돼요)</div>';
  hh += '</div>';

  const viz = $('#py-viz');
  const keepScroll = [viz.scrollLeft, viz.scrollTop];
  viz.innerHTML = `<div class="viz-inner"><svg class="arrows"></svg>${fh}${hh}</div>`;
  viz.scrollLeft = keepScroll[0]; viz.scrollTop = keepScroll[1];
  requestAnimationFrame(pyDrawArrows);
}

function pyVal(v, ctx) {
  if (!v) return '';
  if (v.t === 'p') return `<span class="pv k-${esc(v.k)}">${esc(v.v)}</span>`;
  if (ctx.inline.has(v.id)) return pyInline(v.id, ctx);
  return `<span class="ref-dot" data-ref="${v.id}" title="객체 #${v.id} 를 가리킴"></span>`;
}

function pyInline(id, ctx) {
  const o = ctx.heap.get(id), po = ctx.prevHeap.get(id);
  const [l, r] = o.k === 'list' ? ['[', ']'] : o.k === 'tuple' ? ['(', ')'] : ['{', '}'];
  const cells = o.items.map((x, i) => {
    const ch = ctx.hasPrev && (!po || JSON.stringify(po.items?.[i]) !== JSON.stringify(x));
    return `<span class="ic ${ch ? 'changed' : ''}">${esc(x.v)}</span>`;
  }).join('');
  return `<span class="inl" data-heap-id="${id}"><span class="br">${l}</span>${cells || ''}<span class="br">${r}</span></span>`;
}

const KIND_KO = { list: '리스트', tuple: '튜플', set: '집합(set)', dict: '딕셔너리', obj: '객체', other: '값' };

function pyHeapObj(id, o, ctx) {
  const po = ctx.prevHeap.get(id);
  const isNew = ctx.hasPrev && !po;
  const std = ['list', 'tuple', 'set', 'dict'].includes(o.tn);
  let title = o.label ? esc(o.label) : o.k === 'obj' ? `${esc(o.tn)} 인스턴스` : (std ? KIND_KO[o.k] : `${esc(o.tn)} (${KIND_KO[o.k]})`);
  if (o.len !== undefined && o.k !== 'obj') title += ` · 길이 ${o.len}`;
  let body = '';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  if (ctx.matrix.has(id)) {
    const rows = o.items.map(x => ({ rid: x.id, row: ctx.heap.get(x.id) }));
    const ncol = Math.max(...rows.map(r => r.row.items.length));
    const focus = ctx.focusCell.get(id);
    body = '<table class="matrix"><tr><th></th>' + Array.from({ length: ncol }, (_, c) => `<th>${c}</th>`).join('') + '</tr>';
    rows.forEach(({ rid, row }, r) => {
      const prow = ctx.prevHeap.get(rid);
      body += `<tr data-heap-id="${rid}"><th>${r}</th>`;
      for (let c = 0; c < ncol; c++) {
        const x = row.items[c];
        if (!x) { body += '<td style="border:0"></td>'; continue; }
        const ch = ctx.hasPrev && prow && !same(prow.items[c], x);
        const fc = focus && focus[0] === r && focus[1] === c;
        body += `<td class="${ch ? 'changed' : ''} ${fc ? 'focus' : ''}">${esc(x.v)}</td>`;
      }
      body += '</tr>';
    });
    body += '</table>';
    title = o.label ? `${esc(o.tn)} 2차원 배열 · ${o.len}행` : `2차원 리스트 · ${o.len}행`;
  } else if (o.k === 'list' || o.k === 'tuple' || o.k === 'set') {
    const ptr = ctx.pointers.get(id) || {};
    body = `<div class="arr kind-${o.k}">` + o.items.map((x, i) => {
      const ch = ctx.hasPrev && po && po.items && !same(po.items[i], x);
      const p = ptr[i];
      return `<div class="cell ${ch ? 'changed' : ''} ${p ? 'pointed' : ''}">` +
        (o.k !== 'set' ? `<div class="idx">${i}</div>` : '<div class="idx"></div>') +
        `<div class="cv">${pyVal(x, ctx)}</div>` +
        (p ? `<div class="ptr">${p.map(esc).join(',')}</div>` : '') + '</div>';
    }).join('') + (o.items.length ? '' : '<div class="empty">(비어 있음)</div>') +
      (o.len > o.items.length ? `<div class="more">… +${o.len - o.items.length}개</div>` : '') + '</div>';
  } else if (o.k === 'dict') {
    const pmap = new Map((po && po.pairs || []).map(([k, v]) => [JSON.stringify(k), JSON.stringify(v)]));
    body = '<table class="kv">' + o.pairs.map(([k, v]) => {
      const ch = ctx.hasPrev && po && pmap.get(JSON.stringify(k)) !== JSON.stringify(v);
      return `<tr class="${ch ? 'changed' : ''}"><td class="k">${pyVal(k, ctx)}</td><td>${pyVal(v, ctx)}</td></tr>`;
    }).join('') + '</table>' + (o.pairs.length ? '' : '<div class="empty">(비어 있음)</div>');
  } else if (o.k === 'obj') {
    const pmap = new Map((po && po.attrs || []).map(([k, v]) => [k, JSON.stringify(v)]));
    body = '<table class="kv">' + o.attrs.map(([k, v]) => {
      const ch = ctx.hasPrev && po && pmap.get(k) !== JSON.stringify(v);
      return `<tr class="${ch ? 'changed' : ''}"><td class="k">.${esc(k)}</td><td>${pyVal(v, ctx)}</td></tr>`;
    }).join('') + '</table>' + (o.attrs.length ? '' : '<div class="empty">(속성 없음)</div>');
  } else {
    body = `<div class="repr">${esc(o.repr)}</div>`;
  }
  return `<div class="hobj ${isNew ? 'new' : ''}" data-heap-id="${id}"><div class="htitle">${title} <span class="hid">#${id}</span></div>${body}</div>`;
}

function pyDrawArrows() {
  const inner = $('#py-viz .viz-inner');
  if (!inner) return;
  const svg = inner.querySelector('svg.arrows');
  const base = inner.getBoundingClientRect();
  svg.setAttribute('width', inner.scrollWidth);
  svg.setAttribute('height', inner.scrollHeight);
  let paths = '';
  inner.querySelectorAll('[data-ref]').forEach(dot => {
    const target = inner.querySelector(`.heap [data-heap-id="${dot.dataset.ref}"]`);
    if (!target) return;
    const a = dot.getBoundingClientRect(), b = target.getBoundingClientRect();
    const x1 = a.left + a.width / 2 - base.left, y1 = a.top + a.height / 2 - base.top;
    const x2 = b.left - base.left - 3, y2 = b.top - base.top + Math.min(18, b.height / 2);
    const dx = Math.max(45, Math.abs(x2 - x1) / 2);
    paths += `<path d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}" marker-end="url(#ah)"/>`;
  });
  svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6366f1" stroke="none"/></marker></defs>' + paths;
}

/* ---------- 간단한 파이썬 구문 강조 ---------- */
const PY_KW = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
const PY_BI = new Set('print range len input int str float list dict set tuple map sorted sum min max abs enumerate zip append pop popleft deque self'.split(' '));
function hlPy(line) {
  const re = /(#.*$)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(line))) {
    out += esc(line.slice(last, m.index));
    const t = m[0];
    if (m[1]) out += `<span class="t-com">${esc(t)}</span>`;
    else if (m[2]) out += `<span class="t-str">${esc(t)}</span>`;
    else if (m[3]) out += `<span class="t-num">${t}</span>`;
    else if (PY_KW.has(t)) out += `<span class="t-kw">${t}</span>`;
    else if (PY_BI.has(t)) out += `<span class="t-bi">${t}</span>`;
    else out += t;
    last = re.lastIndex;
  }
  return out + esc(line.slice(last));
}

initPy();
