'use strict';

CodeVisualizer.createEditor = ({ onRun, onEdit, onLanguageChange }) => {
  let language = 'py';
  let pyEditor;
  const persist = CodeVisualizer.persist || null;   // 자동 저장 (persist.js)
  const saved = persist ? persist.drafts() : {};

  const PY_KW = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
  const PY_BI = new Set('print range len input int str float list dict set tuple map sorted sum min max abs enumerate zip append pop popleft deque self'.split(' '));

  const C_KW = new Set('auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while NULL bool true false'.split(' '));
  const JAVA_KW = new Set('abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws try void while true false var'.split(' '));
  const CLIKE_BI = new Set('printf scanf puts putchar getchar malloc free strlen strcpy strcat strcmp sizeof System out println print String Math Scanner ArrayList HashMap List Map Arrays Integer'.split(' '));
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
    py: { examples: CodeVisualizer.python.examples, indentRe: /:\s*$/ },
    c: { examples: C_EXAMPLES, indentRe: /\{\s*$/ },
    java: { examples: JAVA_EXAMPLES, indentRe: /\{\s*$/ },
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
    const info = progMode(language, $('#py-code').value);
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
    const lang = language, D = AC_DATA[lang];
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
    const map = SNIPPETS[language];
    el.innerHTML = '⌨ 단축어 (입력 후 <kbd>Tab</kbd>): ' +
      Object.entries(map).filter(([k, v], i, a) => a.findIndex(x => x[1].d === v.d) === i)
        .map(([k, v]) => `<code title="${esc(v.d)}">${k}</code>`).join(' ');
  }

  function pyFillExamples() {
    $('#py-example').innerHTML = '<option value="">📂 예제 불러오기…</option>' +
      LANG[language].examples.map((e, i) => `<option value="${i}">${esc(e.name)}</option>`).join('');
  }

  function pySetLang(lang) {
    if (lang === language) return;
    if (persist) persist.flush();   // 바꾸기 전 언어의 코드를 바로 저장
    try { localStorage.setItem('cv-lang', lang); } catch (e) {}
    saved[language] = { code: $('#py-code').value, stdin: $('#py-stdin').value };
    language = lang;
    onEdit();
    pyFillExamples();
    const s = saved[lang] || { code: LANG[lang].examples[0].code, stdin: LANG[lang].examples[0].stdin };
    pyEditor.set(s.code);
    $('#py-stdin').value = s.stdin;
    $('#py-out').textContent = '';
    pySnipHint(null);
    progUpdateLabel();
    rangeSync();   // 기록 범위는 언어별로 따로
    const hint = {
      py: 'Python 코드는 브라우저 속 Python 엔진(Pyodide)에서 실제로 실행돼요.',
      c: 'C 코드는 브라우저 안의 교육용 C 인터프리터로 실행돼요. 변수 주소와 포인터 화살표까지 보여줘요.',
      java: 'Java 코드는 이 PC의 JDK로 실제 실행하면서 디버거로 한 줄씩 읽어와요.',
    }[lang];
    $('#py-viz').innerHTML = `<div class="placeholder"><div class="big">${lang === 'py' ? '🐍' : lang === 'c' ? '🅲' : '☕'}</div>${hint}<br><b>▶ 시각화 실행</b>을 눌러 보세요.</div>`;
    onLanguageChange(lang);
  }

  /* ---------- 기록 범위: 거터(줄 번호) 클릭 = '여기부터 기록' 시작 줄, 옵션 입력칸 ----------
   * 코드 영역 클릭은 지금처럼 편집, 재생 화면의 줄 클릭은 단계 이동 — 줄 번호 칸만 시작 줄 지정/해제.
   * 값은 언어별로 따로 기억한다 (localStorage 'cv-record-range'). 실행할 때 runner 가 recordRange.read 로 읽어 간다 */
  const RANGE_KEY = 'cv-record-range';
  const rangeByLang = (() => { try { return JSON.parse(localStorage.getItem(RANGE_KEY)) || {}; } catch (e) { return {}; } })();
  const range = () => {
    const r = rangeByLang[language] || (rangeByLang[language] = {});
    for (const k of ['recordFrom', 'maxSteps', 'sampleEvery']) if (r[k] == null) r[k] = '';
    return r;
  };
  let rfMark = null, rfGhost = null;

  function rangeLine() {
    const v = String(range().recordFrom).trim();
    return /^\d+$/.test(v) && +v > 0 ? +v : null;
  }

  function rangeSave() {
    try { localStorage.setItem(RANGE_KEY, JSON.stringify(rangeByLang)); } catch (e) {}
  }

  function rangeSet(key, value) {
    range()[key] = value == null ? '' : String(value);
    rangeSave();
    rangeSync();
  }

  function rangeToggleLine(line) {
    rangeSet('recordFrom', rangeLine() === line ? '' : line);
  }

  /** 코드 속 함수 이름 (기록 시작 입력칸의 자동완성 후보) */
  function rangeFunctionNames(code) {
    const re = language === 'py' ? /^[ \t]*def\s+([A-Za-z_]\w*)/gm
      : language === 'c' ? /^[ \t]*(?:[A-Za-z_][\w\s\*]*?[\s\*])([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{/gm
      : /\b(?:static|public|private|protected|final|synchronized|void|int|long|double|boolean|char|String|[A-Z]\w*(?:<[^>]*>)?(?:\[\])*)\s+([A-Za-z_$][\w$]*)\s*\([^;{}]*\)\s*(?:throws[^{]*)?\{/g;
    const names = new Set();
    for (const m of code.matchAll(re)) if (!/^(if|for|while|switch|catch|return|new|else)$/.test(m[1])) names.add(m[1]);
    return [...names];
  }

  /** 상태 → 입력칸 · 요약 · 거터 표시 · 재생 화면 표시 */
  function rangeSync() {
    const r = range(), box = $('#py-runopts');
    if (!box) return;
    const fields = RECORD_RANGE_FIELDS;
    for (const [key, sel] of Object.entries(fields)) {
      const el = $(sel);
      if (document.activeElement !== el && el.value !== r[key]) el.value = r[key];
    }
    const RR = CodeVisualizer.recordRange;
    $('#py-ro-max').placeholder = '기본 ' + RR.DEFAULT_STEPS[language];
    const checked = RR.normalize(r);
    for (const [key, sel] of Object.entries(fields)) {
      const input = $(sel);
      const invalid = checked.field === key;
      input.classList.toggle('bad', invalid);
      input.setAttribute('aria-invalid', String(invalid));
      if (invalid) input.setAttribute('aria-errormessage', 'py-run-detail');
      else input.removeAttribute('aria-errormessage');
    }
    if ($('#py-run-status').textContent === '기록 범위 설정 오류') {
      setStatus(checked.error ? '기록 범위 설정 오류' : '', checked.error ? 'bad' : '', checked.error);
    }
    const text = checked.error ? '⚠ 설정을 확인해 주세요' : RR.describe(checked.options);
    $('#py-ro-sum').textContent = text || '처음부터 모두 기록';
    box.classList.toggle('on', !!text);
    rangeMark();
    document.dispatchEvent(new CustomEvent('cv-record-from'));
  }

  /** 거터 위 표시: 시작 줄(rfMark) · 마우스가 올라간 줄(rfGhost) */
  function rangePlace(el, line) {
    const gutter = $('#py-gutter');
    const lh = parseFloat(getComputedStyle(gutter).lineHeight) || 21;
    const top = 10 + (line - 1) * lh - gutter.scrollTop;
    const lines = $('#py-code').value.split('\n').length;
    const visible = line >= 1 && line <= lines && top > -lh / 2 && top < gutter.clientHeight - lh / 2;
    el.classList.toggle('hidden', !visible);
    if (!visible) return;
    el.style.top = top + 'px';
    el.style.height = lh + 'px';
    el.style.width = gutter.offsetWidth + 'px';
    el.textContent = line;
  }

  function rangeMark() {
    if (!rfMark) return;
    const line = rangeLine();
    if (line) rangePlace(rfMark, line); else rfMark.classList.add('hidden');
  }

  function rangeInit() {
    const gutter = $('#py-gutter'), ta = $('#py-code'), wrap = $('#py-editor-wrap');
    if (!$('#py-runopts')) return;
    rfMark = document.createElement('div');
    rfMark.className = 'rf-mark hidden';
    rfMark.title = '여기부터 기록 (줄 번호를 다시 누르면 해제)';
    rfGhost = document.createElement('div');
    rfGhost.className = 'rf-ghost hidden';
    wrap.append(rfGhost, rfMark);
    gutter.classList.add('rf-gutter');
    gutter.title = '줄 번호 클릭: 이 줄부터 기록 (다시 누르면 해제)';
    const lineAt = e => {
      const lh = parseFloat(getComputedStyle(gutter).lineHeight) || 21;
      return Math.floor((e.clientY - gutter.getBoundingClientRect().top - 10 + gutter.scrollTop) / lh) + 1;
    };
    gutter.addEventListener('click', e => {
      const line = lineAt(e);
      if (line >= 1 && line <= ta.value.split('\n').length) rangeToggleLine(line);
    });
    gutter.addEventListener('mousemove', e => rangePlace(rfGhost, lineAt(e)));
    gutter.addEventListener('mouseleave', () => rfGhost.classList.add('hidden'));
    ta.addEventListener('scroll', () => { rangeMark(); rfGhost.classList.add('hidden'); });
    ta.addEventListener('input', rangeMark);
    window.addEventListener('resize', rangeMark);
    const fields = { recordFrom: '#py-ro-from', maxSteps: '#py-ro-max', sampleEvery: '#py-ro-every' };
    for (const [key, sel] of Object.entries(fields)) {
      $(sel).addEventListener('input', e => rangeSet(key, e.target.value.trim()));
      $(sel).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); onRun(); } });
    }
    $('#py-ro-from').addEventListener('focus', () => {
      $('#py-ro-fns').innerHTML = rangeFunctionNames(ta.value).map(n => `<option value="${esc(n)}"></option>`).join('');
    });
    $('#py-ro-reset').addEventListener('click', () => {
      rangeByLang[language] = {};
      rangeSave();
      rangeSync();
    });
    $('#py-runopts').addEventListener('toggle', rangeMark);
    CodeVisualizer.recordRange.bind({ provider: lang => rangeByLang[lang] || {}, line: rangeLine, toggleLine: rangeToggleLine });
    rangeSync();
  }

  function init() {
    pyEditor = makeEditor($('#py-code'), $('#py-gutter'), { onRun, autoIndent: () => LANG[language].indentRe, snippets: () => SNIPPETS[language], onHint: pySnipHint, complete: acProvider,
      rainbow: { lang: () => language, kw: () => ({ py: PY_KW, c: C_KW, java: JAVA_KW })[language], bi: () => (language === 'py' ? PY_BI : CLIKE_BI) } });
    { const set0 = pyEditor.set; pyEditor.set = v => { set0(v); progUpdateLabel(); if (persist) persist.changed(); }; }
    $('#py-code').addEventListener('input', progUpdateLabel);
    pySnipHint(null);
    const sel = $('#py-example');
    pyFillExamples();
    $('#code-lang').addEventListener('change', e => pySetLang(e.target.value));
    rangeInit();
    sel.addEventListener('change', () => {
      if (sel.value === '') return;
      const ex = LANG[language].examples[+sel.value];
      onEdit();
      pyEditor.set(ex.code);
      $('#py-stdin').value = ex.stdin;
      sel.value = '';
      if (rangeLine()) rangeSet('recordFrom', '');   // 다른 코드의 줄 번호는 의미가 없으니 해제
    });
    pyEditor.set((saved.py || LANG.py.examples[0]).code);
    if (saved.py) $('#py-stdin').value = saved.py.stdin;
    // 처음 언어: 지난번에 쓰던 언어, 없으면 Java
    { let l0 = 'java'; try { l0 = localStorage.getItem('cv-lang') || 'java'; } catch (e) {}
      if (!LANG[l0]) l0 = 'java';
      $('#code-lang').value = l0; pySetLang(l0); }
  }

  function readInput() {
    const code = $('#py-code').value;
    const stdin = $('#py-stdin').value;
    const prog = progMode(language, code);
    if (!prog) return { language, code, stdin };
    const built = progWrap(language, code, stdin, prog);
    if (built.error) return { error: built.error };
    return { language, code: built.code, stdin: '' };
  }

  function highlight(code, lang) {
    const keywords = ({ py: PY_KW, c: C_KW, java: JAVA_KW })[lang];
    return rbTokenize(code, lang, keywords, lang === 'py' ? PY_BI : CLIKE_BI).html;
  }

  /* 자동 저장 · 공유 링크용 (persist.js · share.js) */
  const getState = () => ({ lang: language, code: $('#py-code').value, stdin: $('#py-stdin').value });
  function setState({ lang, code, stdin }) {
    if (LANG[lang] && lang !== language) { $('#code-lang').value = lang; pySetLang(lang); }
    onEdit();
    pyEditor.set(code);
    $('#py-stdin').value = stdin;
  }

  const api = { init, readInput, highlight, language: () => language, getState, setState };
  CodeVisualizer.editorApi = api;
  return api;
};
