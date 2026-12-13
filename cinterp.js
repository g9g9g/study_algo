'use strict';
/* =====================================================================
 *  교육용 C 인터프리터 (브라우저에서 동작)
 *  - 전처리(#define) → 렉서 → 파서(AST) → 바이트 단위 메모리 위에서 실행
 *  - 문장마다 스택 프레임 / 전역 / malloc 블록 상태를 기록해서 시각화에 넘긴다
 *  지원: int/char/short/long/float/double/unsigned, 포인터, 배열(다차원·VLA),
 *        구조체/공용체/typedef/enum, static, switch, 재귀, 주요 표준 함수
 * ===================================================================== */
// 팩토리 함수로 둔 이유: runner.js 가 이 함수의 소스(toString)를 Web Worker 안에 그대로 넣어서 쓴다.
// 그래서 이 함수 안에서는 바깥 전역(DOM 등)을 쓰면 안 된다.
function cinterpFactory() {

  class CError extends Error { constructor(msg, line) { super(msg); this.line = line || 0; } }
  class StepLimit extends Error {}
  class ExitSig { constructor(code) { this.code = code; } }

  /* ---------------- 타입 ---------------- */
  const mk = (name, k, size, extra = {}) => ({ name, k, size, ...extra });
  const T = {
    void: mk('void', 'void', 1),
    char: mk('char', 'int', 1, { signed: true }),
    uchar: mk('unsigned char', 'int', 1, { signed: false }),
    short: mk('short', 'int', 2, { signed: true }),
    ushort: mk('unsigned short', 'int', 2, { signed: false }),
    int: mk('int', 'int', 4, { signed: true }),
    uint: mk('unsigned int', 'int', 4, { signed: false }),
    long: mk('long', 'int', 8, { signed: true }),
    ulong: mk('unsigned long', 'int', 8, { signed: false }),
    bool: mk('bool', 'int', 1, { signed: false, isBool: true }),
    float: mk('float', 'float', 4),
    double: mk('double', 'float', 8),
  };
  const PTR_SIZE = 8;
  const ptrT = base => ({ k: 'ptr', base, size: PTR_SIZE });
  const arrT = (base, len, lenExpr = null) => ({ k: 'arr', base, len, lenExpr, get size() { return this.base.size * (this.len || 0); } });
  const funcT = (ret, p) => ({ k: 'func', ret, params: p.params, variadic: p.variadic, size: 1 });
  const isCharT = t => t.k === 'int' && t.size === 1 && !t.isBool;
  const hex = v => '0x' + (v >>> 0).toString(16);
  const roundUp = (x, a) => Math.ceil(x / a) * a;
  // 8바이트 정수(long, long long, unsigned long …)는 값을 BigInt 로 들고 다닌다 (2^53 을 넘어도 정확하게).
  // 나머지 정수·실수·포인터는 Number. N() 은 인덱스·크기처럼 Number 가 필요한 곳에서 쓴다.
  const N = v => (typeof v === 'bigint' ? Number(v) : v);
  const toBig = v => (typeof v === 'bigint' ? v : Number.isFinite(+v) ? BigInt(Math.trunc(+v)) : 0n);
  const addStep = (v, step) => (typeof v === 'bigint' ? v + BigInt(step) : v + step);   // ++ / -- (long 이면 BigInt 끼리)

  function typeName(t) {
    switch (t.k) {
      case 'ptr': return t.base.k === 'func' ? '함수포인터' : typeName(t.base) + '*';
      case 'arr': { let dims = '', b = t; while (b.k === 'arr') { dims += `[${b.len ?? ''}]`; b = b.base; } return typeName(b) + dims; }
      case 'struct': return t.alias || (t.union ? 'union ' : 'struct ') + (t.tag || '(이름없음)');
      case 'func': return 'function';
      default: return t.name;
    }
  }
  function alignOf(t) {
    if (t.k === 'arr') return alignOf(t.base);
    if (t.k === 'struct') return t.align || 1;
    if (t.k === 'ptr') return PTR_SIZE;
    return Math.min(t.size, 8);
  }

  /* ---------------- 렉서 ---------------- */
  const KW = new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool bool'.split(' '));
  const TYPE_KW = new Set('void char short int long float double signed unsigned const volatile static extern register auto struct union enum typedef _Bool bool inline'.split(' '));
  const OPS = ['...', '<<=', '>>=', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '^=', '|=',
    '+', '-', '*', '/', '%', '&', '|', '^', '~', '!', '=', '<', '>', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}', '#'];
  const enc8 = new TextEncoder();
  const utf8 = s => [...enc8.encode(s)];

  function readEsc(s, i) {
    if (s[i] !== '\\') return [s.charCodeAt(i), i + 1];
    const c = s[i + 1];
    const map = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '\\': 92, "'": 39, '"': 34, '?': 63 };
    if (c in map) return [map[c], i + 2];
    if (c === 'x') { const m = /^[0-9a-fA-F]+/.exec(s.slice(i + 2)); return [parseInt(m ? m[0] : '0', 16) & 255, i + 2 + (m ? m[0].length : 0)]; }
    if (/[0-7]/.test(c)) { const m = /^[0-7]{1,3}/.exec(s.slice(i + 1)); return [parseInt(m[0], 8) & 255, i + 1 + m[0].length]; }
    return [c.charCodeAt(0), i + 2];
  }

  function lexText(src, lineStart = 1) {
    const toks = [];
    let i = 0, line = lineStart;
    const n = src.length;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') {
        i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
        i += 2; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i + 1;
        while (j < n && /\w/.test(src[j])) j++;
        const w = src.slice(i, j);
        toks.push({ t: KW.has(w) ? 'kw' : 'id', v: w, line });
        i = j; continue;
      }
      if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1]))) {
        const m = /^(0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([uUlLfF]*)/.exec(src.slice(i, i + 80));
        const txt = m[1], suf = m[2].toLowerCase();
        let v, isFloat = false;
        if (/^0[xX]/.test(txt)) v = BigInt(txt);
        else if (/[.eE]/.test(txt)) { v = parseFloat(txt); isFloat = true; }
        else if (txt.length > 1 && txt[0] === '0') v = BigInt('0o' + (/^[0-7]*/.exec(txt.slice(1))[0] || '0'));
        else v = BigInt(txt);
        if (suf.includes('f') && !/^0[xX]/.test(txt)) { isFloat = true; v = N(v); }
        const type = isFloat ? (suf.includes('f') ? T.float : T.double)
          : suf.includes('l') ? (suf.includes('u') ? T.ulong : T.long)
            : suf.includes('u') ? T.uint : (v > 2147483647n ? (v > 9223372036854775807n ? T.ulong : T.long) : T.int);
        if (!isFloat && type.size !== 8) v = N(v);      // 4바이트 이하 정수는 Number, 8바이트는 BigInt 그대로
        toks.push({ t: 'num', v, type, line });
        i += m[0].length; continue;
      }
      if (c === "'") {
        const [code, j] = readEsc(src, i + 1);
        if (src[j] !== "'") throw new CError("문자 상수('...')가 제대로 닫히지 않았어요", line);
        toks.push({ t: 'num', v: code, type: T.int, isChar: true, line });
        i = j + 1; continue;
      }
      if (c === '"') {
        i++;
        const bytes = [];
        while (i < n && src[i] !== '"') {
          if (src[i] === '\n') throw new CError('문자열(" ")이 닫히지 않았어요', line);
          if (src[i] === '\\') { const [code, j] = readEsc(src, i); bytes.push(code); i = j; }
          else { const cp = src.codePointAt(i); bytes.push(...utf8(String.fromCodePoint(cp))); i += cp > 0xffff ? 2 : 1; }
        }
        i++;
        toks.push({ t: 'str', bytes, line });
        continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (!op) throw new CError(`알 수 없는 문자 '${c}'가 있어요`, line);
      toks.push({ t: 'op', v: op, line });
      i += op.length;
    }
    return toks;
  }

  /* ---------------- 전처리기 (#define 만) ---------------- */
  const BUILTIN_MACROS = {
    NULL: '0', true: '1', false: '0', EOF: '(-1)', RAND_MAX: '32767', INT_MAX: '2147483647', INT_MIN: '(-2147483647-1)',
    CHAR_MAX: '127', CHAR_MIN: '(-128)', UINT_MAX: '4294967295U',
    LONG_MAX: '9223372036854775807L', LONG_MIN: '(-9223372036854775807L-1)', LLONG_MAX: '9223372036854775807LL',
    LLONG_MIN: '(-9223372036854775807LL-1)', ULLONG_MAX: '18446744073709551615ULL', stdin: '0', stdout: '1', stderr: '2', EXIT_SUCCESS: '0', EXIT_FAILURE: '1',
  };
  function preprocess(src) {
    const macros = new Map();
    for (const [k, v] of Object.entries(BUILTIN_MACROS)) macros.set(k, { params: null, body: lexText(v) });
    const lines = src.split('\n');
    const out = [];
    for (let li = 0; li < lines.length; li++) {
      const m = /^\s*#\s*(\w+)(.*)$/.exec(lines[li]);
      if (!m) { out.push(lines[li]); continue; }
      let rest = m[2];
      out.push('');
      while (/\\\s*$/.test(rest) && li + 1 < lines.length) { rest = rest.replace(/\\\s*$/, ' ') + lines[++li]; out.push(''); }
      if (m[1] === 'define') {
        const d = /^\s+([A-Za-z_]\w*)(\(([^)]*)\))?(.*)$/.exec(rest);
        if (d) macros.set(d[1], { params: d[2] ? d[3].split(',').map(s => s.trim()).filter(Boolean) : null, body: lexText(d[4], li + 1) });
      } else if (m[1] === 'undef') {
        macros.delete(rest.trim());
      }
    }
    return { text: out.join('\n'), macros, lineCount: lines.length };
  }

  function expandMacros(toks, macros) {
    const exp = (list, hide) => {
      const res = [];
      for (let i = 0; i < list.length; i++) {
        const tk = list[i];
        if (tk.t === 'id' && macros.has(tk.v) && !hide.has(tk.v)) {
          const mac = macros.get(tk.v);
          const hide2 = new Set(hide); hide2.add(tk.v);
          if (mac.params === null) { res.push(...exp(mac.body.map(b => ({ ...b, line: tk.line })), hide2)); continue; }
          const nx = list[i + 1];
          if (nx && nx.t === 'op' && nx.v === '(') {
            let depth = 0, j = i + 1, args = [[]];
            for (; j < list.length; j++) {
              const x = list[j];
              if (x.t === 'op' && x.v === '(') { depth++; if (depth === 1) continue; args[args.length - 1].push(x); continue; }
              if (x.t === 'op' && x.v === ')') { depth--; if (depth === 0) break; args[args.length - 1].push(x); continue; }
              if (x.t === 'op' && x.v === ',' && depth === 1) { args.push([]); continue; }
              args[args.length - 1].push(x);
            }
            if (mac.params.length === 0) args = [];
            const body = [];
            for (const b of mac.body) {
              const pi = b.t === 'id' ? mac.params.indexOf(b.v) : -1;
              if (pi >= 0) body.push(...exp((args[pi] || []).map(a => ({ ...a, line: tk.line })), hide));
              else body.push({ ...b, line: tk.line });
            }
            res.push(...exp(body, hide2));
            i = j; continue;
          }
        }
        res.push(tk);
      }
      return res;
    };
    return exp(toks, new Set());
  }

  /* ---------------- 파서 ---------------- */
  const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
  const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);

  class Parser {
    constructor(toks) {
      this.toks = toks; this.p = 0; this.prevLine = 1;
      this.typedefs = new Map(); this.structs = new Map(); this.enumConsts = new Map();
      this.funcs = new Map(); this.globals = [];
    }
    peek(o = 0) { return this.toks[Math.min(this.p + o, this.toks.length - 1)]; }
    next() { const t = this.toks[this.p]; if (this.p < this.toks.length - 1) this.p++; this.prevLine = t.line; return t; }
    isOp(v, o = 0) { const t = this.peek(o); return t.t === 'op' && t.v === v; }
    isKw(v, o = 0) { const t = this.peek(o); return t.t === 'kw' && t.v === v; }
    acceptOp(v) { if (this.isOp(v)) { this.next(); return true; } return false; }
    acceptKw(v) { if (this.isKw(v)) { this.next(); return true; } return false; }
    expectOp(v) {
      if (this.acceptOp(v)) return;
      const t = this.peek();
      if (v === ';') throw new CError("세미콜론(;)이 빠졌어요", this.prevLine);
      throw new CError(`'${v}'가 필요한 자리에 '${t.v ?? (t.t === 'eof' ? '파일 끝' : t.t)}'가 있어요`, t.line);
    }
    expectId() {
      const t = this.next();
      if (t.t !== 'id') throw new CError(`이름(식별자)이 필요한데 '${t.v ?? t.t}'가 있어요`, t.line);
      return t.v;
    }
    isTypeStart(tk = this.peek()) {
      return (tk.t === 'kw' && TYPE_KW.has(tk.v)) || (tk.t === 'id' && this.typedefs.has(tk.v));
    }

    constEval(e) {
      const ev = x => {
        switch (x.k) {
          case 'num': return N(x.v);
          case 'un': { const v = ev(x.e); if (v === null) return null; return x.op === '-' ? -v : x.op === '+' ? v : x.op === '~' ? ~v : x.op === '!' ? +!v : null; }
          case 'bin': {
            const a = ev(x.l), b = ev(x.r); if (a === null || b === null) return null;
            switch (x.op) {
              case '+': return a + b; case '-': return a - b; case '*': return a * b;
              case '/': return b ? Math.trunc(a / b) : null; case '%': return b ? a % b : null;
              case '<<': return a << b; case '>>': return a >> b; case '&': return a & b; case '|': return a | b; case '^': return a ^ b;
              case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b);
              case '==': return +(a === b); case '!=': return +(a !== b); case '&&': return +(a && b); case '||': return +(a || b);
            }
            return null;
          }
          case 'cond': { const c = ev(x.c); if (c === null) return null; return c ? ev(x.a) : ev(x.b); }
          case 'sizeof_t': return x.t.size;
          case 'cast': return ev(x.e);
        }
        return null;
      };
      return ev(e);
    }

    parseSpec() {
      const s = { static: false, typedef: false };
      let base = null, longs = 0, unsigned = null, short = false, sawInt = false;
      for (;;) {
        const tk = this.peek();
        if (tk.t === 'kw') {
          const v = tk.v;
          if (v === 'static') { s.static = true; this.next(); continue; }
          if (v === 'typedef') { s.typedef = true; this.next(); continue; }
          if (['extern', 'register', 'auto', 'const', 'volatile', 'inline'].includes(v)) { this.next(); continue; }
          if (v === 'unsigned') { unsigned = true; this.next(); continue; }
          if (v === 'signed') { unsigned = false; this.next(); continue; }
          if (v === 'long') { longs++; this.next(); continue; }
          if (v === 'short') { short = true; this.next(); continue; }
          if (v === 'int') { sawInt = true; this.next(); continue; }
          if (['char', 'float', 'double', 'void'].includes(v)) { base = v; this.next(); continue; }
          if (v === '_Bool' || v === 'bool') { base = 'bool'; this.next(); continue; }
          if (v === 'struct' || v === 'union') { base = this.parseStruct(); continue; }
          if (v === 'enum') { this.parseEnum(); base = T.int; continue; }
          break;
        }
        if (tk.t === 'id' && this.typedefs.has(tk.v) && base === null && !sawInt && !longs && unsigned === null && !short) {
          base = this.typedefs.get(tk.v); this.next(); continue;
        }
        break;
      }
      let type;
      if (base && typeof base === 'object') type = base;
      else if (base === 'char') type = unsigned ? T.uchar : T.char;
      else if (base === 'float') type = T.float;
      else if (base === 'double') type = T.double;
      else if (base === 'void') type = T.void;
      else if (base === 'bool') type = T.bool;
      else if (short) type = unsigned ? T.ushort : T.short;
      else if (longs) type = unsigned ? T.ulong : T.long;
      else type = unsigned ? T.uint : T.int;
      return { type, ...s };
    }

    parseStruct() {
      const isUnion = this.next().v === 'union';
      let tag = null;
      if (this.peek().t === 'id') tag = this.next().v;
      const key = (isUnion ? 'u:' : 's:') + tag;
      let st = tag ? this.structs.get(key) : null;
      if (!st) { st = { k: 'struct', union: isUnion, tag, fields: [], size: 0, align: 1, complete: false }; if (tag) this.structs.set(key, st); }
      if (this.acceptOp('{')) {
        const fields = [];
        while (!this.acceptOp('}')) {
          const spec = this.parseSpec();
          do {
            const d = this.parseDeclarator();
            fields.push({ name: d.name, type: d.wrap(spec.type) });
          } while (this.acceptOp(','));
          this.expectOp(';');
        }
        let off = 0, al = 1, maxSize = 0;
        for (const f of fields) {
          const a = alignOf(f.type);
          al = Math.max(al, a);
          if (isUnion) { f.offset = 0; maxSize = Math.max(maxSize, f.type.size); }
          else { off = roundUp(off, a); f.offset = off; off += f.type.size; }
        }
        st.fields = fields;
        st.align = al;
        st.size = roundUp(isUnion ? maxSize : off, al) || al;
        st.complete = true;
      }
      return st;
    }

    parseEnum() {
      this.next();
      if (this.peek().t === 'id') this.next();
      if (!this.acceptOp('{')) return;
      let val = 0;
      while (!this.acceptOp('}')) {
        const name = this.expectId();
        if (this.acceptOp('=')) {
          const v = this.constEval(this.parseCond());
          if (v === null) throw new CError('enum 값은 상수여야 해요', this.prevLine);
          val = v;
        }
        this.enumConsts.set(name, val++);
        this.acceptOp(',');
      }
    }

    parseDeclarator() {
      let ptrs = 0;
      while (this.acceptOp('*')) { ptrs++; while (this.acceptKw('const') || this.acceptKw('volatile')); }
      let name = null, inner = null;
      if (this.isOp('(') && this.isOp('*', 1)) { this.next(); inner = this.parseDeclarator(); this.expectOp(')'); }
      else if (this.peek().t === 'id' && !this.typedefs.has(this.peek().v)) name = this.next().v;
      else if (this.peek().t === 'id' && this.typedefs.has(this.peek().v) && !this.isOp('(', 1) && !this.isTypeStart(this.peek(1)) && !this.isOp('*', 1)) name = this.next().v;
      const suffix = [];
      for (;;) {
        if (this.acceptOp('[')) {
          let len = null, lenExpr = null;
          if (!this.isOp(']')) { const e = this.parseAssign(); len = this.constEval(e); if (len === null) lenExpr = e; }
          this.expectOp(']');
          suffix.push(['arr', len, lenExpr]);
        } else if (this.isOp('(')) {
          this.next();
          suffix.push(['func', this.parseParams()]);
        } else break;
      }
      const wrap = t => {
        for (let k = 0; k < ptrs; k++) t = ptrT(t);
        for (let k = suffix.length - 1; k >= 0; k--) {
          const s = suffix[k];
          t = s[0] === 'arr' ? arrT(t, s[1], s[2]) : funcT(t, s[1]);
        }
        return inner ? inner.wrap(t) : t;
      };
      return { name: inner ? inner.name : name, wrap };
    }

    parseParams() {
      const params = [];
      let variadic = false;
      if (this.acceptOp(')')) return { params, variadic };
      if (this.isKw('void') && this.isOp(')', 1)) { this.next(); this.next(); return { params, variadic }; }
      for (;;) {
        if (this.acceptOp('...')) { variadic = true; break; }
        const spec = this.parseSpec();
        const d = this.parseDeclarator();
        let t = d.wrap(spec.type);
        if (t.k === 'arr') t = ptrT(t.base);
        if (t.k === 'func') t = ptrT(t);
        params.push({ name: d.name, type: t });
        if (!this.acceptOp(',')) break;
      }
      this.expectOp(')');
      return { params, variadic };
    }

    parseProgram() {
      while (this.peek().t !== 'eof') {
        if (this.acceptOp(';')) continue;
        const line = this.peek().line;
        if (!this.isTypeStart()) {
          const t = this.peek();
          throw new CError(`함수나 변수 선언이 와야 하는 자리에 '${t.v}'가 있어요 (자료형을 빠뜨렸나요?)`, t.line);
        }
        const spec = this.parseSpec();
        if (this.acceptOp(';')) continue;
        let first = true, isDef = false;
        for (;;) {
          const d = this.parseDeclarator();
          const t = d.wrap(spec.type);
          if (spec.typedef) {
            this.typedefs.set(d.name, t);
            if (t.k === 'struct' && !t.alias) t.alias = d.name;
          } else if (t.k === 'func') {
            if (first && this.isOp('{')) {
              const body = this.parseBlock();
              this.funcs.set(d.name, { name: d.name, ret: t.ret, params: t.params, variadic: t.variadic, body, line, endLine: body.endLine });
              isDef = true;
              break;
            }
          } else {
            const init = this.acceptOp('=') ? this.parseInitializer() : null;
            this.globals.push({ name: d.name, type: t, init, line });
          }
          first = false;
          if (!this.acceptOp(',')) break;
        }
        if (!isDef) this.expectOp(';');
      }
      return { funcs: this.funcs, globals: this.globals };
    }

    parseInitializer() {
      if (this.isOp('{')) {
        const line = this.next().line;
        const items = [];
        while (!this.acceptOp('}')) {
          if (this.isOp('.') || this.isOp('[')) throw new CError('지정 초기화(.x = …)는 지원하지 않아요', this.peek().line);
          items.push(this.parseInitializer());
          if (!this.acceptOp(',')) { this.expectOp('}'); break; }
        }
        return { k: 'init', items, line };
      }
      return this.parseAssign();
    }

    parseBlock() {
      const line = this.peek().line;
      this.expectOp('{');
      const items = [];
      while (!this.isOp('}')) {
        if (this.peek().t === 'eof') throw new CError("중괄호 '}'가 닫히지 않았어요", line);
        items.push(this.parseStatement());
      }
      this.next();
      return { k: 'block', items, line, endLine: this.prevLine };
    }

    parseStatement() {
      const tk = this.peek(), line = tk.line;
      if (this.isOp('{')) return this.parseBlock();
      if (tk.t === 'kw') {
        switch (tk.v) {
          case 'if': {
            this.next(); this.expectOp('(');
            const c = this.parseExpr(); this.expectOp(')');
            const then = this.parseStatement();
            const els = this.acceptKw('else') ? this.parseStatement() : null;
            return { k: 'if', c, then, else: els, line };
          }
          case 'while': {
            this.next(); this.expectOp('(');
            const c = this.parseExpr(); this.expectOp(')');
            return { k: 'while', c, body: this.parseStatement(), line };
          }
          case 'do': {
            this.next();
            const body = this.parseStatement();
            if (!this.isKw('while')) throw new CError('do { } 뒤에 while(조건); 이 필요해요', this.peek().line);
            const condLine = this.next().line;
            this.expectOp('(');
            const c = this.parseExpr(); this.expectOp(')'); this.expectOp(';');
            return { k: 'do', body, c, line, condLine };
          }
          case 'for': {
            this.next(); this.expectOp('(');
            let init = null;
            if (this.acceptOp(';')) init = null;
            else if (this.isTypeStart()) init = this.parseDeclStmt();
            else { init = { k: 'expr', e: this.parseExpr(), line }; this.expectOp(';'); }
            const c = this.isOp(';') ? null : this.parseExpr(); this.expectOp(';');
            const inc = this.isOp(')') ? null : this.parseExpr(); this.expectOp(')');
            return { k: 'for', init, c, inc, body: this.parseStatement(), line };
          }
          case 'switch': {
            this.next(); this.expectOp('(');
            const e = this.parseExpr(); this.expectOp(')');
            return { k: 'switch', e, body: this.parseStatement(), line };
          }
          case 'case': { this.next(); const e = this.parseCond(); this.expectOp(':'); return { k: 'case', e, line }; }
          case 'default': { this.next(); this.expectOp(':'); return { k: 'default', line }; }
          case 'break': case 'continue': this.next(); this.expectOp(';'); return { k: tk.v, line };
          case 'return': {
            this.next();
            const e = this.isOp(';') ? null : this.parseExpr();
            this.expectOp(';');
            return { k: 'return', e, line };
          }
          case 'goto': throw new CError('goto는 지원하지 않아요', line);
        }
      }
      if (this.isTypeStart()) return this.parseDeclStmt();
      if (this.acceptOp(';')) return { k: 'empty', line };
      const e = this.parseExpr();
      this.expectOp(';');
      return { k: 'expr', e, line };
    }

    parseDeclStmt() {
      const line = this.peek().line;
      const spec = this.parseSpec();
      const decls = [];
      if (this.acceptOp(';')) return { k: 'empty', line };
      do {
        const d = this.parseDeclarator();
        const t = d.wrap(spec.type);
        if (spec.typedef) { this.typedefs.set(d.name, t); if (t.k === 'struct' && !t.alias) t.alias = d.name; continue; }
        if (!d.name) throw new CError('변수 이름이 필요해요', line);
        const init = this.acceptOp('=') ? this.parseInitializer() : null;
        decls.push({ name: d.name, type: t, init, isStatic: spec.static, line });
      } while (this.acceptOp(','));
      this.expectOp(';');
      return { k: 'decl', decls, line };
    }

    parseExpr() {
      let e = this.parseAssign();
      while (this.isOp(',')) { const line = this.next().line; e = { k: 'comma', l: e, r: this.parseAssign(), line }; }
      return e;
    }
    parseAssign() {
      const l = this.parseCond();
      const tk = this.peek();
      if (tk.t === 'op' && ASSIGN.has(tk.v)) { this.next(); return { k: 'assign', op: tk.v, l, r: this.parseAssign(), line: tk.line }; }
      return l;
    }
    parseCond() {
      const c = this.parseBin(1);
      if (this.isOp('?')) {
        const line = this.next().line;
        const a = this.parseExpr(); this.expectOp(':');
        return { k: 'cond', c, a, b: this.parseCond(), line };
      }
      return c;
    }
    parseBin(minP) {
      let l = this.parseUnary();
      for (;;) {
        const tk = this.peek();
        const p = tk.t === 'op' ? PREC[tk.v] : undefined;
        if (!p || p < minP) return l;
        this.next();
        l = { k: 'bin', op: tk.v, l, r: this.parseBin(p + 1), line: tk.line };
      }
    }
    parseUnary() {
      const tk = this.peek();
      if (tk.t === 'op' && ['++', '--', '+', '-', '!', '~', '*', '&'].includes(tk.v)) {
        this.next();
        return { k: 'un', op: tk.v, e: this.parseUnary(), line: tk.line };
      }
      if (tk.t === 'kw' && tk.v === 'sizeof') {
        this.next();
        if (this.isOp('(') && this.isTypeStart(this.peek(1))) {
          this.next(); const t = this.parseTypeName(); this.expectOp(')');
          return { k: 'sizeof_t', t, line: tk.line };
        }
        return { k: 'sizeof_e', e: this.parseUnary(), line: tk.line };
      }
      if (tk.t === 'op' && tk.v === '(' && this.isTypeStart(this.peek(1))) {
        this.next();
        const t = this.parseTypeName();
        this.expectOp(')');
        if (this.isOp('{')) throw new CError('복합 리터럴 (타입){…} 은 지원하지 않아요', tk.line);
        return { k: 'cast', t, e: this.parseUnary(), line: tk.line };
      }
      return this.parsePostfix(this.parsePrimary());
    }
    parseTypeName() { const spec = this.parseSpec(); const d = this.parseDeclarator(); return d.wrap(spec.type); }
    parsePostfix(e) {
      for (;;) {
        const tk = this.peek();
        if (tk.t !== 'op') return e;
        if (tk.v === '[') { this.next(); const i = this.parseExpr(); this.expectOp(']'); e = { k: 'idx', a: e, i, line: tk.line }; }
        else if (tk.v === '(') {
          this.next();
          const args = [];
          if (!this.acceptOp(')')) { do args.push(this.parseAssign()); while (this.acceptOp(',')); this.expectOp(')'); }
          e = { k: 'call', f: e, args, line: tk.line };
        } else if (tk.v === '.' || tk.v === '->') { this.next(); e = { k: 'mem', e, name: this.expectId(), arrow: tk.v === '->', line: tk.line }; }
        else if (tk.v === '++' || tk.v === '--') { this.next(); e = { k: 'post', op: tk.v, e, line: tk.line }; }
        else return e;
      }
    }
    parsePrimary() {
      const tk = this.next();
      if (tk.t === 'num') return { k: 'num', v: tk.v, t: tk.type, line: tk.line };
      if (tk.t === 'str') {
        let bytes = tk.bytes.slice();
        while (this.peek().t === 'str') bytes = bytes.concat(this.next().bytes);
        return { k: 'str', bytes, line: tk.line };
      }
      if (tk.t === 'id') {
        if (this.enumConsts.has(tk.v)) return { k: 'num', v: this.enumConsts.get(tk.v), t: T.int, line: tk.line };
        return { k: 'id', name: tk.v, line: tk.line };
      }
      if (tk.t === 'op' && tk.v === '(') { const e = this.parseExpr(); this.expectOp(')'); return e; }
      throw new CError(`여기에 '${tk.v ?? (tk.t === 'eof' ? '파일 끝' : tk.t)}'가 올 수 없어요`, tk.line);
    }
  }

  /* ---------------- 실행기 ---------------- */
  // 전역 32MB · 문자열 상수 1MB · 스택 8MB · 힙 ~23MB  (백준식 큰 전역 배열도 들어가도록)
  const MEM_SIZE = 0x4000000;
  const GLOBAL_BASE = 0x1000, RODATA_BASE = 0x2000000, STACK_BASE = 0x2100000, STACK_END = 0x2900000, HEAP_BASE = 0x2900000;
  const FUNC_BASE = 0xF0000000;   // 함수 '주소' (역참조 불가)
  const SNAP_BUDGET = 3000;      // 한 단계 그림에 담을 값 최대 개수
  const CMP = new Set(['<', '>', '<=', '>=', '==', '!=']);
  const cmp = (op, a, b) => op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : op === '==' ? a === b : a !== b;
  const SEG_MIN = 0x10000;       // 메모리 구역은 64KB 부터 시작해서 필요한 만큼 두 배씩 늘린다
  const isWsByte = b => b === 32 || (b >= 9 && b <= 13);

  /**
   * 메모리 구역 하나 (전역 / 문자열 상수 / 스택 / 힙). 주소 체계는 예전과 같고(0x1000…),
   * 실제 바이트 배열은 쓰는 만큼만 잡는다. list = 이 구역의 할당 블록(주소 오름차순).
   */
  class Seg {
    constructor(base, limit) {
      this.base = base; this.limit = limit;
      this.cap = 0;
      this.u8 = new Uint8Array(0); this.dv = new DataView(this.u8.buffer); this.init = new Uint8Array(0);
      this.list = [];
    }
    ensure(end) {
      const need = end - this.base;
      if (need <= this.cap) return;
      let cap = Math.max(SEG_MIN, this.cap * 2);
      while (cap < need) cap *= 2;
      cap = Math.min(cap, this.limit - this.base);
      const u8 = new Uint8Array(cap), init = new Uint8Array(cap);
      u8.set(this.u8); init.set(this.init);
      this.u8 = u8; this.init = init; this.dv = new DataView(u8.buffer); this.cap = cap;
    }
    /** list 에서 시작 주소가 addr 이하인 마지막 블록 (없으면 null) */
    blockAt(addr) {
      const L = this.list;
      let lo = 0, hi = L.length - 1, best = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (L[mid].addr <= addr) { best = mid; lo = mid + 1; } else hi = mid - 1; }
      return best < 0 ? null : L[best];
    }
  }

  class Machine {
    constructor(prog, stdin, maxSteps, opts = {}) {
      this.prog = prog;
      // 기록 범위 (Java /api/java 와 같은 뜻): recordFrom = 줄 번호 또는 함수 이름에 처음 닿을 때부터 기록,
      // sampleEvery = 기록 중 N 단계마다 1개만 남김. 옵션이 없으면 예전과 똑같이 동작한다
      const rf = opts.recordFrom == null ? null : String(opts.recordFrom).trim();
      this.recordFrom = rf || null;
      this.recLine = this.recordFrom && /^\d+$/.test(this.recordFrom) ? +this.recordFrom : null;
      this.recName = this.recordFrom && this.recLine == null ? this.recordFrom.split('.').pop() : null;
      this.pre = !!this.recordFrom;   // 아직 기록 시작 위치에 못 닿음 (스냅샷 없이 실행만)
      this.recHit = false;
      this.preCount = 0;              // 기록 전에 지나간 단계 수
      this.sampleEvery = Math.max(1, Math.floor(+opts.sampleEvery) || 1);
      this.seen = 0;                  // 기록 중 지나간 단계 수 (표본 기록의 seq)
      this.truncRecorded = 0;
      this.stdin = stdin || '';
      this.inB = Uint8Array.from(utf8(this.stdin));   // stdin 은 바이트 단위로 읽는다 (getchar 가 한글도 1바이트씩)
      this.inPos = 0;
      this.maxSteps = maxSteps;
      this.sg = new Seg(GLOBAL_BASE, RODATA_BASE);
      this.sr = new Seg(RODATA_BASE, STACK_BASE);
      this.ss = new Seg(STACK_BASE, STACK_END);
      this.sh = new Seg(HEAP_BASE, MEM_SIZE);
      this.liveHeap = new Map();   // 살아 있는 malloc 블록 (주소 → 블록). free 하면 여기서 빠진다
      this.gp = GLOBAL_BASE; this.rp = RODATA_BASE; this.sp = STACK_BASE; this.hp = HEAP_BASE;
      this.globals = new Map();
      this.frames = [];
      this.steps = [];
      this.outStr = '';
      this.decoder = new TextDecoder();
      this.strCache = new Map();
      this.statics = new Map();
      this.fidSeq = 0;
      this.curLine = 0;
      this.seed = 1;
      this.lastAlloc = null;
      this.executed = 0;
      this.truncated = false;
      this.t0 = Date.now();
      this.funcAddrs = new Map();
      [...prog.funcs.keys()].forEach((n, i) => this.funcAddrs.set(n, FUNC_BASE + (i + 1) * 16));
    }
    funcPtr(name) {
      const fn = this.prog.funcs.get(name);
      return { t: ptrT(funcT(fn.ret, { params: fn.params, variadic: fn.variadic })), v: this.funcAddrs.get(name) };
    }
    funcAt(addr, line) {
      for (const [n, a] of this.funcAddrs) if (a === addr) return this.prog.funcs.get(n);
      throw new CError(addr === 0 ? 'NULL 함수 포인터를 호출했어요' : `함수가 아닌 주소(${hex(addr)})를 함수처럼 호출했어요`, line);
    }
    callPtr(addr, args, line) {
      const fn = this.funcAt(addr, line);
      return this.callUser(fn, args, line);
    }

    /* --- 메모리 --- */
    alloc(kind, size, align = 8, extra = {}) {
      size = Math.max(size, 1);
      let addr;
      if (kind === 'global') { addr = this.gp = roundUp(this.gp, align); this.gp += size; if (this.gp > RODATA_BASE) throw new CError('전역 메모리가 부족해요 (32MB 제한)', this.curLine); }
      else if (kind === 'rodata') { addr = this.rp; this.rp += size; if (this.rp > STACK_BASE) throw new CError('문자열 상수가 너무 많아요', this.curLine); }
      else if (kind === 'heap') { addr = this.hp = roundUp(this.hp, 8); this.hp += size; if (this.hp > MEM_SIZE) throw new CError('malloc 할 메모리가 부족해요 (약 23MB 제한)', this.curLine); }
      else {
        addr = this.sp = roundUp(this.sp, align); this.sp += size;
        if (this.sp > STACK_END) throw new CError('스택 오버플로! 재귀가 너무 깊거나 지역 배열이 너무 커요', this.curLine);
      }
      const a = { addr, size, kind, alive: true, ...extra };
      const s = this.segFor(kind);
      s.ensure(addr + size);
      s.list.push(a);              // 구역마다 주소가 늘어나는 순서로 할당되므로 list 는 항상 정렬 상태
      if (kind === 'heap') this.liveHeap.set(addr, a);
      return a;
    }
    segFor(kind) { return kind === 'global' ? this.sg : kind === 'rodata' ? this.sr : kind === 'heap' ? this.sh : this.ss; }
    segOf(addr) { return addr < RODATA_BASE ? this.sg : addr < STACK_BASE ? this.sr : addr < STACK_END ? this.ss : this.sh; }
    /** [addr, addr+size) 를 통째로 담는 살아 있는 블록 — 구역 안에서 이진 탐색 (예전: 전체 목록 선형 탐색) */
    findAlloc(addr, size) {
      const la = this.lastAlloc;
      if (la && la.alive && addr >= la.addr && addr + size <= la.addr + la.size) return la;
      if (addr < GLOBAL_BASE || addr >= MEM_SIZE) return null;
      const a = this.segOf(addr).blockAt(addr);
      if (a && a.alive && addr + size <= a.addr + a.size) { this.lastAlloc = a; return a; }
      return null;
    }
    check(addr, size, write) {
      if (addr === 0) throw new CError('NULL 포인터에 접근했어요 (Segmentation fault)', this.curLine);
      const a = this.findAlloc(addr, size);
      if (!a) {
        const h = addr >= HEAP_BASE && addr < MEM_SIZE ? this.sh.blockAt(addr) : null;
        const dead = h && !h.alive && addr < h.addr + h.size;
        throw new CError(dead ? 'free()로 이미 해제한 메모리에 접근했어요' : `잘못된 메모리 접근이에요 (주소 ${hex(addr)}) — 배열 범위를 벗어났거나 잘못된 포인터예요`, this.curLine);
      }
      if (write && a.kind === 'rodata') throw new CError('문자열 상수(리터럴)는 수정할 수 없어요 — char *가 아니라 char 배열로 선언해야 해요', this.curLine);
      return a;
    }
    rawLoad(addr, t) {
      const s = this.segOf(addr), dv = s.dv, o = addr - s.base;
      if (t.k === 'ptr') return dv.getUint32(o, true);
      if (t.k === 'float') return t.size === 4 ? dv.getFloat32(o, true) : dv.getFloat64(o, true);
      if (t.isBool) return dv.getUint8(o) ? 1 : 0;
      switch (t.size) {
        case 1: return t.signed ? dv.getInt8(o) : dv.getUint8(o);
        case 2: return t.signed ? dv.getInt16(o, true) : dv.getUint16(o, true);
        case 4: return t.signed ? dv.getInt32(o, true) : dv.getUint32(o, true);
        default: return t.signed ? dv.getBigInt64(o, true) : dv.getBigUint64(o, true);
      }
    }
    load(addr, t) {
      if (t.k !== 'int' && t.k !== 'float' && t.k !== 'ptr') throw new CError(`${typeName(t)} 값을 읽을 수 없어요`, this.curLine);
      this.check(addr, t.size, false);
      return this.rawLoad(addr, t);
    }
    /** 값을 타입에 맞게 자르기. 8바이트 정수는 BigInt(64비트 래핑), 나머지 정수는 Number. 입력은 Number/BigInt 둘 다 됨 */
    norm(t, v) {
      if (t.k === 'float') { const x = typeof v === 'bigint' ? Number(v) : +v; return t.size === 4 ? Math.fround(x) : x; }
      if (t.k === 'ptr') return typeof v === 'bigint' ? Number(BigInt.asUintN(32, v)) : Math.trunc(+v) >>> 0;
      if (t.k === 'int') {
        if (t.isBool) return (typeof v === 'bigint' ? v !== 0n : v) ? 1 : 0;
        if (t.size === 8) return t.signed ? BigInt.asIntN(64, toBig(v)) : BigInt.asUintN(64, toBig(v));
        if (typeof v === 'bigint') v = Number(BigInt.asIntN(32, v));     // 아래 32비트는 정확히 유지
        else { v = Math.trunc(+v); if (!isFinite(v)) v = 0; }
        switch (t.size) {
          case 1: return t.signed ? (v << 24) >> 24 : v & 0xff;
          case 2: return t.signed ? (v << 16) >> 16 : v & 0xffff;
          default: return t.signed ? v | 0 : v >>> 0;
        }
      }
      return v;
    }
    store(addr, t, v) {
      if (t.k !== 'int' && t.k !== 'float' && t.k !== 'ptr') throw new CError(`${typeName(t)}에는 값을 바로 넣을 수 없어요`, this.curLine);
      this.check(addr, t.size, true);
      v = this.norm(t, v);
      const s = this.segOf(addr), dv = s.dv, o = addr - s.base;
      if (t.k === 'ptr') { dv.setUint32(o, v, true); dv.setUint32(o + 4, 0, true); }
      else if (t.k === 'float') { if (t.size === 4) dv.setFloat32(o, v, true); else dv.setFloat64(o, v, true); }
      else switch (t.size) {
        case 1: dv.setUint8(o, v & 0xff); break;
        case 2: dv.setUint16(o, v & 0xffff, true); break;
        case 4: dv.setUint32(o, v >>> 0, true); break;
        default: dv.setBigUint64(o, BigInt.asUintN(64, v), true);
      }
      s.init.fill(1, o, o + t.size);
    }
    zero(addr, size) { this.check(addr, size, false); const s = this.segOf(addr), o = addr - s.base; s.u8.fill(0, o, o + size); s.init.fill(1, o, o + size); }
    /** memcpy/memmove/구조체 복사: 원본·대상 범위를 한 번씩 검사하고 통째로 복사 (겹쳐도 안전) */
    copyMem(dst, src, n) {
      this.check(src, n, false); this.check(dst, n, true);
      const a = this.segOf(src), b = this.segOf(dst), so = src - a.base, d = dst - b.base;
      if (a === b) { a.u8.copyWithin(d, so, so + n); a.init.copyWithin(d, so, so + n); }
      else { b.u8.set(a.u8.subarray(so, so + n), d); b.init.set(a.init.subarray(so, so + n), d); }
    }
    /**
     * 바이트 쓰기 (memset · strcpy · scanf %s …). 예전처럼 블록 경계를 넘으면 다음 블록으로 이어 쓰고
     * 잘못된 곳에서 멈추되, 검사는 블록마다 한 번만 하고 블록 안은 한꺼번에 쓴다.
     * fill: 같은 바이트 n 개 / bytes: 바이트 배열
     */
    writeRun(addr, n, fill, bytes) {
      let i = 0;
      while (i < n) {
        const p = addr + i;
        const a = this.check(p, 1, true);
        const s = this.segOf(p), o = p - s.base;
        const k = Math.min(n - i, a.addr + a.size - p);
        if (bytes) for (let j = 0; j < k; j++) s.u8[o + j] = bytes[i + j] & 0xff;
        else s.u8.fill(fill & 0xff, o, o + k);
        s.init.fill(1, o, o + k);
        i += k;
      }
    }
    isInit(addr) { const s = this.segOf(addr); return s.init[addr - s.base] === 1; }
    sizeOf(t, line) {
      if (t.k === 'struct' && !t.complete) throw new CError(`구조체 ${t.tag} 의 정의를 찾을 수 없어요`, line || this.curLine);
      return t.size || 1;
    }
    strLit(e) {
      let addr = this.strCache.get(e);
      if (addr === undefined) {
        const a = this.alloc('rodata', e.bytes.length + 1, 1);
        addr = a.addr;
        const s = this.sr, o = addr - s.base;
        s.u8.set(e.bytes, o); s.u8[o + e.bytes.length] = 0;
        s.init.fill(1, o, o + e.bytes.length + 1);
        this.strCache.set(e, addr);
      }
      return addr;
    }
    /** \0 앞까지의 바이트. 블록마다 한 번 검사하고 블록 안은 바로 읽는다 (오류는 예전과 같은 자리에서) */
    cbytes(addr) {
      const out = [];
      let p = addr;
      for (;;) {
        if (out.length > 100000) throw new CError('문자열 끝(\\0)을 찾지 못했어요', this.curLine);
        const a = this.check(p, 1, false);
        const s = this.segOf(p), u8 = s.u8, end = a.addr + a.size;
        for (; p < end; p++) {
          if (out.length > 100000) throw new CError('문자열 끝(\\0)을 찾지 못했어요', this.curLine);
          const b = u8[p - s.base];
          if (b === 0) return out;
          out.push(b);
        }
      }
    }
    cstr(addr) { return new TextDecoder().decode(Uint8Array.from(this.cbytes(addr))); }
    writeBytes(addr, bytes) { this.writeRun(addr, bytes.length, 0, bytes); }
    write(s) { this.outStr += s; }
    writeByte(b) { this.outStr += this.decoder.decode(Uint8Array.of(b & 255), { stream: true }); }

    /* --- 스코프 / 변수 --- */
    pushScope(f) { f.scopes.push(new Map()); f.spStack.push(this.sp); }
    popScope(f) {
      const sc = f.scopes.pop();
      for (const v of sc.values()) { const i = f.order.lastIndexOf(v); if (i >= 0) f.order.splice(i, 1); }
      this.releaseStack(f.spStack.pop());
    }
    releaseStack(sp) {
      const s = this.ss;
      if (this.sp > sp) s.init.fill(0, sp - s.base, this.sp - s.base);
      // 스택 블록은 주소 순서로 쌓이므로 끝에서부터 걷어내면 된다 (예전: 전체 할당 목록 filter)
      const L = s.list;
      while (L.length && L[L.length - 1].addr >= sp) L.pop();
      this.lastAlloc = null;
      this.sp = sp;
    }
    lookupVar(name) {
      const f = this.frames[this.frames.length - 1];
      if (f) for (let i = f.scopes.length - 1; i >= 0; i--) { const v = f.scopes[i].get(name); if (v) return v; }
      return this.globals.get(name) || null;
    }
    declareVar(f, name, t, isStatic, node) {
      let entry;
      if (isStatic) {
        let s = this.statics.get(node);
        const fresh = !s;
        if (!s) { const a = this.alloc('global', this.sizeOf(t), alignOf(t)); s = { addr: a.addr }; this.statics.set(node, s); }
        entry = { name, t, addr: s.addr, isStatic: true, fresh };
      } else {
        const a = this.alloc('stack', this.sizeOf(t), alignOf(t));
        entry = { name, t, addr: a.addr };
      }
      f.scopes[f.scopes.length - 1].set(name, entry);
      f.order.push(entry);
      return entry;
    }
    resolveType(t) {
      if (t.k === 'arr') {
        const base = this.resolveType(t.base);
        let len = t.len;
        if (len == null && t.lenExpr) {
          len = Math.trunc(N(this.rval(t.lenExpr).v));
          if (len <= 0) throw new CError(`배열 크기는 1 이상이어야 해요 (지금 ${len})`, this.curLine);
        }
        return base === t.base && len === t.len ? t : arrT(base, len);
      }
      return t;
    }
    scalarCount(t) {
      if (t.k === 'arr') return t.len * this.scalarCount(t.base);
      if (t.k === 'struct') return t.fields.reduce((a, f) => a + this.scalarCount(f.type), 0);
      return 1;
    }
    inferLen(t, init, line) {
      if (!init) throw new CError('크기를 생략한 배열은 초기값이 있어야 해요', line);
      if (init.k === 'str' && isCharT(t.base)) return arrT(t.base, init.bytes.length + 1);
      if (init.k !== 'init') throw new CError('배열은 { } 로 초기화해야 해요', line);
      const items = init.items;
      let n;
      if (t.base.k === 'arr' || t.base.k === 'struct') {
        const whole = items.every(it => it.k === 'init' || (it.k === 'str' && t.base.k === 'arr'));
        n = whole ? items.length : Math.ceil(items.length / this.scalarCount(t.base));
      } else n = items.length;
      return arrT(t.base, Math.max(n, 1));
    }
    initObj(addr, t, init, isStatic, line) {
      if (!init) { if (isStatic) this.zero(addr, t.size); return; }
      if (t.k === 'arr' && init.k === 'str' && isCharT(t.base)) {
        this.zero(addr, t.size);
        const n = Math.min(init.bytes.length, t.len);
        for (let i = 0; i < n; i++) this.store(addr + i, t.base, init.bytes[i]);
        return;
      }
      if (t.k === 'arr' || t.k === 'struct') {
        if (init.k === 'init') { this.zero(addr, t.size); this.fillAgg(addr, t, { list: init.items, i: 0 }, line); return; }
        if (t.k === 'struct') {
          const v = this.rval(init);
          if (v.t.k !== 'struct') throw new CError('구조체는 구조체로만 초기화할 수 있어요', line);
          this.copyMem(addr, v.addr, t.size);
          return;
        }
        throw new CError('배열은 { } 또는 문자열로 초기화해야 해요', line);
      }
      if (init.k === 'init') { if (!init.items.length) { this.zero(addr, t.size); return; } init = init.items[0]; }
      this.store(addr, t, this.convert(this.rval(init), t, line).v);
    }
    fillAgg(addr, t, it, line) {
      const n = t.k === 'arr' ? t.len : (t.union ? Math.min(1, t.fields.length) : t.fields.length);
      for (let k = 0; k < n && it.i < it.list.length; k++) {
        const et = t.k === 'arr' ? t.base : t.fields[k].type;
        const ea = addr + (t.k === 'arr' ? k * et.size : t.fields[k].offset);
        const item = it.list[it.i];
        if (et.k === 'arr' || et.k === 'struct') {
          if (item.k === 'init') { it.i++; this.fillAgg(ea, et, { list: item.items, i: 0 }, line); }
          else if (item.k === 'str' && et.k === 'arr') { it.i++; this.initObj(ea, et, item, false, line); }
          else this.fillAgg(ea, et, it, line);
        } else {
          it.i++;
          const v = item.k === 'init' ? item.items[0] : item;
          if (v) this.store(ea, et, this.convert(this.rval(v), et, line).v);
        }
      }
    }

    /* --- 기록 --- */
    record(line, event = 'line', ret = null) {
      this.curLine = line;
      this.executed++;
      if (this.pre) {
        if (this.recLine != null && event === 'line' && line === this.recLine) {
          this.pre = false;
          this.recHit = true;
        } else {
          // 기록 전: 세기만 한다. 시작 위치에 끝내 못 닿으면 main 이 끝나는 순간만 남긴다
          if (event === 'return' && this.frames.length === 1) { this.steps.push(this.snapshot(line, event, ret)); return; }
          this.preCount++;
          if ((this.executed & 1023) === 0 && Date.now() - this.t0 > 8000) throw new StepLimit();
          return;
        }
      }
      if (this.truncated || this.steps.length >= this.maxSteps) {
        // 기록은 멈추고 프로그램은 끝까지 실행 (대신 시간 제한)
        if (!this.truncated) this.truncRecorded = this.steps.length;
        this.truncated = true;
        if ((this.executed & 1023) === 0 && Date.now() - this.t0 > 8000) throw new StepLimit();
        // main 이 끝나는 순간의 상태는 하나 더 남긴다
        if (event === 'return' && this.frames.length === 1) this.steps.push(this.snapshot(line, event, ret));
        return;
      }
      if (this.sampleEvery > 1) {
        this.seen++;
        // 표본 기록이어도 main 이 끝나는 순간은 항상 남긴다
        if ((this.seen - 1) % this.sampleEvery !== 0 && !(event === 'return' && this.frames.length === 1)) {
          if ((this.executed & 1023) === 0 && Date.now() - this.t0 > 8000) throw new StepLimit();
          return;
        }
        const snap = this.snapshot(line, event, ret);
        snap.seq = this.seen;
        this.steps.push(snap);
        return;
      }
      this.seen++;
      this.steps.push(this.snapshot(line, event, ret));
    }
    fmtScalar(t, v) {
      if (t.k === 'float') {
        let s = String(t.size === 4 ? +v.toPrecision(7) : +v.toPrecision(15));
        if (/^-?\d+$/.test(s)) s += '.0';
        return { t: 'p', v: s, k: 'float' };
      }
      if (isCharT(t)) {
        const esc = { 0: "'\\0'", 10: "'\\n'", 9: "'\\t'", 13: "'\\r'", 39: "'\\''", 92: "'\\\\'" };
        const s = esc[v] ?? (v >= 32 && v < 127 ? `'${String.fromCharCode(v)}'` : String(v));
        return { t: 'p', v: s, k: 'char', n: v };
      }
      return { t: 'p', v: String(v), k: 'int' };
    }
    encAt(addr, t, ctx) {
      if (t.k === 'arr') {
        const n = Math.min(t.len, t.base.k === 'arr' ? 30 : 100), es = t.base.size, items = [];
        for (let i = 0; i < n && ctx.budget > 0; i++) items.push({ addr: addr + i * es, val: this.encAt(addr + i * es, t.base, ctx) });
        return { t: 'arr', addr, len: t.len, items, et: typeName(t.base), isChar: isCharT(t.base) };
      }
      if (t.k === 'struct') return { t: 'struct', tn: typeName(t), addr, fields: t.fields.map(f => ({ name: f.name, addr: addr + f.offset, val: this.encAt(addr + f.offset, f.type, ctx) })) };
      ctx.budget--;
      if (!this.isInit(addr)) return { t: 'p', v: '?', k: 'garbage' };
      const v = this.rawLoad(addr, t);
      if (t.k === 'ptr' && t.base.k === 'func' && v !== 0) {
        for (const [n, a] of this.funcAddrs) if (a === v) return { t: 'p', v: `→ ${n}()`, k: 'func' };
      }
      if (t.k === 'ptr') {
        if (v === 0) return { t: 'p', v: 'NULL', k: 'NoneType' };
        ctx.pointed.push(v);
        return { t: 'ptr', addr: v, hex: hex(v) };
      }
      return this.fmtScalar(t, v);
    }
    encValue(val) {
      if (!val) return null;
      if (val.t.k === 'struct') return { t: 'p', v: `{${typeName(val.t)}}`, k: 'func' };
      if (val.t.k === 'ptr' && val.t.base.k === 'func' && val.v) { const fn = this.funcAt(val.v, this.curLine); return { t: 'p', v: `→ ${fn.name}()`, k: 'func' }; }
      if (val.t.k === 'ptr') return val.v === 0 ? { t: 'p', v: 'NULL', k: 'NoneType' } : { t: 'ptr', addr: val.v, hex: hex(val.v) };
      if (val.t.k === 'void') return null;
      return this.fmtScalar(val.t, this.norm(val.t, val.v));
    }
    encVar(v, ctx) {
      return { name: v.name, type: typeName(v.t), addr: v.addr, val: this.encAt(v.addr, v.t, ctx), static: !!v.isStatic };
    }
    snapshot(line, event, ret) {
      const ctx = { pointed: [], budget: SNAP_BUDGET };
      const frames = [];
      if (this.globals.size) frames.push({ name: '전역', fid: 'g', vars: [...this.globals.values()].map(v => this.encVar(v, ctx)) });
      for (const f of this.frames) {
        const vis = new Map();
        for (const v of f.order) vis.set(v.name, v);
        frames.push({ name: f.name, fid: f.fid, vars: [...vis.values()].map(v => this.encVar(v, ctx)) });
      }
      const heap = [];
      for (const a of this.liveHeap.values()) {
        const t = a.elemType || T.uchar;
        const cnt = Math.max(1, Math.floor(a.size / (t.size || 1)));
        const vt = cnt === 1 ? t : arrT(t, cnt);
        const label = `malloc 블록 · ${a.size}바이트` + (a.elemType ? ` · ${typeName(t)}${cnt > 1 ? ' × ' + cnt : ''}` : ' · 타입 미정');
        heap.push({ addr: a.addr, label, val: this.encAt(a.addr, vt, ctx) });
      }
      for (const a of this.sr.list) {
        if (ctx.pointed.some(p => p >= a.addr && p < a.addr + a.size)) {
          heap.push({ addr: a.addr, label: '문자열 상수 (읽기 전용)', ro: true, val: this.encAt(a.addr, arrT(T.char, a.size), ctx) });
        }
      }
      return { line, event, frames, heap, out: this.outStr.length, ret };
    }

    /* --- 문장 실행 --- */
    exec(s, f) {
      switch (s.k) {
        case 'block': {
          this.pushScope(f);
          for (const it of s.items) { const r = this.exec(it, f); if (r) { this.popScope(f); return r; } }
          this.popScope(f);
          return null;
        }
        case 'decl': this.record(s.line); this.execDecl(s, f); return null;
        case 'expr': this.record(s.line); this.rval(s.e); return null;
        case 'empty': case 'case': case 'default': return null;
        case 'if':
          this.record(s.line);
          if (this.truthy(this.rval(s.c))) return this.exec(s.then, f);
          return s.else ? this.exec(s.else, f) : null;
        case 'while':
          for (;;) {
            this.record(s.line);
            if (!this.truthy(this.rval(s.c))) return null;
            const r = this.exec(s.body, f);
            if (r) { if (r.type === 'break') return null; if (r.type !== 'continue') return r; }
          }
        case 'do':
          for (;;) {
            const r = this.exec(s.body, f);
            if (r) { if (r.type === 'break') return null; if (r.type !== 'continue') return r; }
            this.record(s.condLine);
            if (!this.truthy(this.rval(s.c))) return null;
          }
        case 'for': {
          this.pushScope(f);
          this.record(s.line);
          if (s.init) { if (s.init.k === 'decl') this.execDecl(s.init, f); else if (s.init.k === 'expr') this.rval(s.init.e); }
          for (;;) {
            if (s.c && !this.truthy(this.rval(s.c))) break;
            const r = this.exec(s.body, f);
            if (r) { if (r.type === 'break') break; if (r.type !== 'continue') { this.popScope(f); return r; } }
            this.record(s.line);
            if (s.inc) this.rval(s.inc);
          }
          this.popScope(f);
          return null;
        }
        case 'switch': {
          this.record(s.line);
          const v = this.rval(s.e);
          if (s.body.k !== 'block') throw new CError('switch 본문은 { } 블록이어야 해요', s.line);
          const items = s.body.items;
          let start = -1, def = -1;
          for (let i = 0; i < items.length; i++) {
            if (items[i].k === 'case' && start < 0 && this.rval(items[i].e).v == v.v) start = i;   // == : long(BigInt) 과 int 상수 비교
            if (items[i].k === 'default') def = i;
          }
          if (start < 0) start = def;
          if (start < 0) return null;
          this.pushScope(f);
          for (let i = start; i < items.length; i++) {
            const r = this.exec(items[i], f);
            if (r) { this.popScope(f); return r.type === 'break' ? null : r; }
          }
          this.popScope(f);
          return null;
        }
        case 'break': case 'continue': this.record(s.line); return { type: s.k };
        case 'return': {
          this.record(s.line);
          const value = s.e ? this.rval(s.e) : null;
          return { type: 'return', value, line: s.line };
        }
      }
      throw new CError('알 수 없는 문장이에요', s.line);
    }
    execDecl(s, f) {
      for (const d of s.decls) {
        this.curLine = d.line;
        let t = this.resolveType(d.type);
        if (t.k === 'arr' && t.len == null) t = this.inferLen(t, d.init, d.line);
        if (t.k === 'void') throw new CError('void 타입 변수는 만들 수 없어요', d.line);
        const v = this.declareVar(f, d.name, t, d.isStatic, d);
        if (d.isStatic) { if (v.fresh) this.initObj(v.addr, t, d.init, true, d.line); }
        else this.initObj(v.addr, t, d.init, false, d.line);
      }
    }

    /* --- 식 계산 --- */
    truthy(v) {
      if (v.t.k === 'struct') throw new CError('구조체는 조건식에 쓸 수 없어요', this.curLine);
      return typeof v.v === 'bigint' ? v.v !== 0n : v.v !== 0;
    }
    promote(t) { return t.k === 'int' && t.size < 4 ? T.int : t; }
    common(a, b) {
      if (a.k === 'float' || b.k === 'float') return (a.k === 'float' && a.size === 8) || (b.k === 'float' && b.size === 8) ? T.double : T.float;
      const p = this.promote(a), q = this.promote(b);
      if ((p.size === 8 && !p.signed) || (q.size === 8 && !q.signed)) return T.ulong;
      if (p.size === 8 || q.size === 8) return T.long;
      if (!p.signed || !q.signed) return T.uint;
      return T.int;
    }
    toR(lv) {
      const t = lv.t;
      if (t.k === 'arr') return { t: ptrT(t.base), v: lv.addr };
      if (t.k === 'struct') return { t, addr: lv.addr };
      return { t, v: this.load(lv.addr, t) };
    }
    lval(e) {
      switch (e.k) {
        case 'id': {
          const v = this.lookupVar(e.name);
          if (v) return v;
          throw new CError(`'${e.name}'이(가) 선언되지 않았어요`, e.line);
        }
        case 'un':
          if (e.op === '*') {
            const p = this.rval(e.e);
            if (p.t.k !== 'ptr') throw new CError('포인터가 아닌 값에 * 를 썼어요', e.line);
            if (p.t.base.k === 'void') throw new CError('void* 는 바로 역참조할 수 없어요 (형변환 필요)', e.line);
            return { t: p.t.base, addr: p.v };
          }
          break;
        case 'idx': {
          let a = this.rval(e.a), i = this.rval(e.i);
          if (a.t.k !== 'ptr' && i.t.k === 'ptr') [a, i] = [i, a];
          if (a.t.k !== 'ptr') throw new CError('배열이나 포인터가 아닌 것에 [ ]를 썼어요', e.line);
          return { t: a.t.base, addr: a.v + Math.trunc(N(i.v)) * this.sizeOf(a.t.base, e.line) };
        }
        case 'mem': {
          let st, base;
          if (e.arrow) {
            const p = this.rval(e.e);
            if (p.t.k !== 'ptr' || p.t.base.k !== 'struct') throw new CError('-> 는 구조체 포인터에만 쓸 수 있어요', e.line);
            if (p.v === 0) throw new CError('NULL 포인터에 -> 를 썼어요 (Segmentation fault)', e.line);
            st = p.t.base; base = p.v;
          } else {
            const s = this.rval(e.e);
            if (s.t.k !== 'struct') throw new CError(s.t.k === 'ptr' ? '포인터에는 . 대신 -> 를 써야 해요' : '. 은 구조체에만 쓸 수 있어요', e.line);
            st = s.t; base = s.addr;
          }
          if (!st.complete) throw new CError(`구조체 ${st.tag} 의 정의를 찾을 수 없어요`, e.line);
          const fd = st.fields.find(x => x.name === e.name);
          if (!fd) throw new CError(`${typeName(st)}에는 '${e.name}' 멤버가 없어요`, e.line);
          return { t: fd.type, addr: base + fd.offset };
        }
      }
      throw new CError('값을 대입할 수 있는 대상(변수, 배열 원소 등)이 아니에요', e.line);
    }
    rval(e) {
      switch (e.k) {
        case 'num': return { t: e.t, v: e.v };
        case 'str': return { t: ptrT(T.char), v: this.strLit(e) };
        case 'id': {
          const v = this.lookupVar(e.name);
          if (v) return this.toR(v);
          if (this.prog.funcs.has(e.name)) return this.funcPtr(e.name);
          if (BUILTINS[e.name]) throw new CError(`표준 함수 '${e.name}'은(는) 함수 포인터로 넘길 수 없어요 — 감싸는 함수를 직접 만들어 넘겨 주세요`, e.line);
          throw new CError(`'${e.name}'이(가) 선언되지 않았어요`, e.line);
        }
        case 'idx': case 'mem': return this.toR(this.lval(e));
        case 'un': return this.unary(e);
        case 'post': {
          const lv = this.lval(e.e);
          const old = this.toR(lv);
          const step = lv.t.k === 'ptr' ? this.sizeOf(lv.t.base, e.line) : 1;
          this.store(lv.addr, lv.t, addStep(old.v, e.op === '++' ? step : -step));
          return old;
        }
        case 'bin': {
          if (e.op === '&&') return { t: T.int, v: this.truthy(this.rval(e.l)) && this.truthy(this.rval(e.r)) ? 1 : 0 };
          if (e.op === '||') return { t: T.int, v: this.truthy(this.rval(e.l)) || this.truthy(this.rval(e.r)) ? 1 : 0 };
          return this.binop(e.op, this.rval(e.l), this.rval(e.r), e.line);
        }
        case 'assign': return this.assign(e);
        case 'cond': return this.truthy(this.rval(e.c)) ? this.rval(e.a) : this.rval(e.b);
        case 'comma': this.rval(e.l); return this.rval(e.r);
        case 'call': return this.call(e);
        case 'cast': {
          const t = this.resolveType(e.t);
          if (t.k === 'void') { this.rval(e.e); return { t: T.void, v: 0 }; }
          return this.convert(this.rval(e.e), t, e.line);
        }
        case 'sizeof_t': return { t: T.ulong, v: BigInt(this.sizeOf(this.resolveType(e.t), e.line)) };
        case 'sizeof_e': {
          const x = e.e;
          if (x.k === 'str') return { t: T.ulong, v: BigInt(x.bytes.length + 1) };
          if (x.k === 'id' || x.k === 'idx' || x.k === 'mem' || (x.k === 'un' && x.op === '*')) return { t: T.ulong, v: BigInt(this.lval(x).t.size) };
          return { t: T.ulong, v: BigInt(this.rval(x).t.size) };
        }
        case 'init': throw new CError('{ } 초기화는 선언할 때만 쓸 수 있어요', e.line);
      }
      throw new CError('알 수 없는 식이에요', e.line);
    }
    unary(e) {
      switch (e.op) {
        case '&': {
          if (e.e.k === 'id' && !this.lookupVar(e.e.name) && this.prog.funcs.has(e.e.name)) return this.funcPtr(e.e.name);
          const lv = this.lval(e.e);
          return { t: ptrT(lv.t), v: lv.addr };
        }
        case '*': {
          const p = this.rval(e.e);
          if (p.t.k === 'ptr' && p.t.base.k === 'func') return p;   // (*fp) 는 fp 와 같다
          return this.toR(this.lval(e));
        }
        case '++': case '--': {
          const lv = this.lval(e.e);
          const cur = this.toR(lv);
          const step = lv.t.k === 'ptr' ? this.sizeOf(lv.t.base, e.line) : 1;
          this.store(lv.addr, lv.t, addStep(cur.v, e.op === '++' ? step : -step));
          return this.toR(lv);
        }
        case '-': case '+': {
          const v = this.rval(e.e);
          if (v.t.k !== 'int' && v.t.k !== 'float') throw new CError(`'${e.op}'는 숫자에만 쓸 수 있어요`, e.line);
          const t = this.promote(v.t);
          return { t, v: this.norm(t, e.op === '-' ? -v.v : v.v) };
        }
        case '!': return { t: T.int, v: this.truthy(this.rval(e.e)) ? 0 : 1 };
        case '~': {
          const v = this.rval(e.e);
          if (v.t.k !== 'int') throw new CError('~ 는 정수에만 쓸 수 있어요', e.line);
          const t = this.promote(v.t);
          return { t, v: this.norm(t, t.size === 8 ? ~toBig(v.v) : ~v.v) };
        }
      }
      throw new CError(`알 수 없는 연산자 ${e.op}`, e.line);
    }
    binop(op, a, b, line) {
      if (a.t.k === 'struct' || b.t.k === 'struct') throw new CError('구조체끼리는 바로 연산할 수 없어요', line);
      const ap = a.t.k === 'ptr', bp = b.t.k === 'ptr';
      if (ap || bp) {
        if (op === '+' && ap && !bp) return { t: a.t, v: a.v + Math.trunc(N(b.v)) * this.sizeOf(a.t.base, line) };
        if (op === '+' && bp && !ap) return { t: b.t, v: b.v + Math.trunc(N(a.v)) * this.sizeOf(b.t.base, line) };
        if (op === '-' && ap && !bp) return { t: a.t, v: a.v - Math.trunc(N(b.v)) * this.sizeOf(a.t.base, line) };
        if (op === '-' && ap && bp) return { t: T.long, v: BigInt(Math.trunc((a.v - b.v) / this.sizeOf(a.t.base, line))) };
        if (CMP.has(op)) return { t: T.int, v: cmp(op, N(a.v), N(b.v)) ? 1 : 0 };
        throw new CError(`포인터에는 '${op}' 연산을 쓸 수 없어요`, line);
      }
      const t = this.common(a.t, b.t);
      const x = this.norm(t, a.v), y = this.norm(t, b.v);
      if (CMP.has(op)) return { t: T.int, v: cmp(op, x, y) ? 1 : 0 };
      let r;
      if (t.k === 'float') {
        switch (op) {
          case '+': r = x + y; break; case '-': r = x - y; break; case '*': r = x * y; break; case '/': r = x / y; break;
          default: throw new CError(`실수(float/double)에는 '${op}' 연산을 쓸 수 없어요`, line);
        }
        return { t, v: this.norm(t, r) };
      }
      if (t.size === 8) {
        // long / long long / unsigned long: x, y 가 BigInt → 정확히 계산하고 norm 에서 64비트로 래핑
        switch (op) {
          case '+': r = x + y; break;
          case '-': r = x - y; break;
          case '*': r = x * y; break;
          case '/': if (y === 0n) throw new CError('0으로 나눴어요 (런타임 오류)', line); r = x / y; break;   // BigInt 나눗셈은 C 처럼 0 쪽으로 버림
          case '%': if (y === 0n) throw new CError('0으로 나머지 연산을 했어요 (런타임 오류)', line); r = x % y; break;
          case '<<': r = x << (y & 63n); break;
          case '>>': r = x >> (y & 63n); break;
          case '&': r = x & y; break;
          case '|': r = x | y; break;
          case '^': r = x ^ y; break;
          default: throw new CError(`알 수 없는 연산자 ${op}`, line);
        }
        return { t, v: this.norm(t, r) };
      }
      switch (op) {
        case '+': r = x + y; break;
        case '-': r = x - y; break;
        case '*': r = t.signed ? Math.imul(x, y) : Math.imul(x, y) >>> 0; break;
        case '/': if (y === 0) throw new CError('0으로 나눴어요 (런타임 오류)', line); r = Math.trunc(x / y); break;
        case '%': if (y === 0) throw new CError('0으로 나머지 연산을 했어요 (런타임 오류)', line); r = x % y; break;
        case '<<': r = x << y; break;
        case '>>': r = t.signed ? x >> y : x >>> y; break;
        case '&': r = x & y; break;
        case '|': r = x | y; break;
        case '^': r = x ^ y; break;
        default: throw new CError(`알 수 없는 연산자 ${op}`, line);
      }
      return { t, v: this.norm(t, r) };
    }
    assign(e) {
      const lv = this.lval(e.l);
      if (lv.t.k === 'arr') throw new CError('배열 전체에는 = 로 대입할 수 없어요 (strcpy나 반복문을 쓰세요)', e.line);
      let r = this.rval(e.r);
      if (e.op !== '=') r = this.binop(e.op.slice(0, -1), this.toR(lv), r, e.line);
      if (lv.t.k === 'struct') {
        if (r.t.k !== 'struct') throw new CError('구조체에는 구조체만 대입할 수 있어요', e.line);
        this.copyMem(lv.addr, r.addr, lv.t.size);
        return { t: lv.t, addr: lv.addr };
      }
      this.store(lv.addr, lv.t, this.convert(r, lv.t, e.line).v);
      return this.toR(lv);
    }
    convert(v, t, line) {
      if (t.k === 'struct') { if (v.t.k !== 'struct') throw new CError(`${typeName(v.t)} 값을 구조체로 바꿀 수 없어요`, line); return v; }
      if (v.t.k === 'struct') throw new CError('구조체를 다른 타입으로 바꿀 수 없어요', line);
      if (v.t.k === 'void') throw new CError('void 함수의 결과는 값으로 쓸 수 없어요', line);
      if (t.k === 'ptr') {
        const pv = this.norm(t, v.v);
        if (t.base.k !== 'void') {
          const a = this.liveHeap.get(pv);
          if (a && !a.elemType) a.elemType = t.base;
        }
        return { t, v: pv };
      }
      if (t.k === 'int' || t.k === 'float') return { t, v: this.norm(t, v.v) };
      return { t, v: v.v };
    }
    call(e) {
      if (e.f.k !== 'id' || this.lookupVar(e.f.name)) {
        const fp = this.rval(e.f);
        if (fp.t.k !== 'ptr' || fp.t.base.k !== 'func') throw new CError('함수가 아닌 것을 호출했어요', e.line);
        return this.callPtr(fp.v, e.args.map(a => this.rval(a)), e.line);
      }
      const name = e.f.name;
      const fn = this.prog.funcs.get(name);
      if (fn) {
        const args = e.args.map(a => this.rval(a));
        if (args.length < fn.params.length || (!fn.variadic && args.length > fn.params.length))
          throw new CError(`${name}() 함수는 인자가 ${fn.params.length}개인데 ${args.length}개를 넘겼어요`, e.line);
        return this.callUser(fn, args, e.line);
      }
      const b = BUILTINS[name];
      if (b) {
        this.curLine = e.line;
        // 표준 함수에는 Number 로 넘기고(크기·인덱스 계산용), 8바이트 정수의 원래 값은 bv 로 같이 넘긴다 (printf %lld 등)
        const args = e.args.map(a => { const x = this.rval(a); return typeof x.v === 'bigint' ? { t: x.t, v: Number(x.v), bv: x.v } : x; });
        const r = b(this, args, e.line) || { t: T.void, v: 0 };
        // 8바이트 정수를 돌려주는 함수(strlen, time …)는 값을 BigInt 로 맞춘다
        return r.t.k === 'int' && r.t.size === 8 && typeof r.v !== 'bigint' ? { t: r.t, v: this.norm(r.t, r.v) } : r;
      }
      throw new CError(`'${name}' 함수를 찾을 수 없어요 (직접 정의하거나 지원되는 표준 함수만 쓸 수 있어요)`, e.line);
    }
    callUser(fn, args, line) {
      if (this.frames.length >= 300) throw new CError('재귀 호출이 너무 깊어요 (스택 오버플로)', line);
      const f = { name: fn.name, fid: ++this.fidSeq, scopes: [new Map()], spStack: [], order: [], sp0: this.sp };
      this.frames.push(f);
      if (this.pre && this.recName === fn.name) { this.pre = false; this.recHit = true; }
      fn.params.forEach((p, i) => {
        const v = this.declareVar(f, p.name || `(인자${i + 1})`, p.type, false);
        if (p.type.k === 'struct') this.copyMem(v.addr, args[i].addr, p.type.size);
        else this.store(v.addr, p.type, this.convert(args[i], p.type, line).v);
      });
      const r = this.exec(fn.body, f);
      const retLine = r && r.type === 'return' ? r.line : fn.endLine;
      let ret = null;
      if (fn.ret.k !== 'void') {
        if (r && r.type === 'return' && r.value) ret = this.convert(r.value, fn.ret, retLine);
        else if (fn.ret.k !== 'struct') ret = { t: fn.ret, v: 0 };
      }
      this.record(retLine, 'return', this.encValue(ret));
      let saved = null;
      if (ret && ret.t.k === 'struct') {
        const s = this.segOf(ret.addr), o = ret.addr - s.base;
        saved = { b: s.u8.slice(o, o + ret.t.size), i: s.init.slice(o, o + ret.t.size) };
      }
      this.frames.pop();
      this.releaseStack(f.sp0);
      if (saved) {
        const tmp = this.alloc('temp', ret.t.size, alignOf(ret.t));
        const s = this.segOf(tmp.addr);
        s.u8.set(saved.b, tmp.addr - s.base); s.init.set(saved.i, tmp.addr - s.base);
        ret = { t: ret.t, addr: tmp.addr };
      }
      return ret || { t: T.void, v: 0 };
    }

    /* --- 입출력 --- */
    format(a, fi, line) {
      if (!a[fi] || a[fi].t.k !== 'ptr') throw new CError('printf 의 첫 인자는 "형식 문자열"이어야 해요', line);
      const fmt = this.cstr(a[fi].v);
      let ai = fi + 1;
      const next = () => { if (ai >= a.length) throw new CError('형식 지정자(%d 등)보다 넘긴 인자가 적어요', line); return a[ai++]; };
      return fmt.replace(/%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d*))?(hh|h|ll|l|L|z)?([diouxXeEfFgGcspn%])/g, (all, flags, w, p, len, c) => {
        if (c === '%') return '%';
        if (w === '*') w = N(next().v);
        if (p === '*') p = N(next().v);
        const width = w ? +w : 0;
        const prec = p === undefined ? null : (p === '' ? 0 : +p);
        const arg = next();
        // 정수 변환은 BigInt 로 (long long 도 정확하게). bv = 8바이트 정수 인자의 원래 값
        const iv = toBig(arg.bv ?? arg.v);
        const uns = bits => BigInt.asUintN(bits, iv);
        let s;
        switch (c) {
          case 'd': case 'i': {
            s = (iv < 0n ? -iv : iv).toString();
            if (prec !== null) s = s.padStart(prec, '0');
            s = (iv < 0n ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s;
            break;
          }
          case 'u': s = (iv < 0n ? uns(len && len.startsWith('l') ? 64 : 32) : iv).toString(); break;
          case 'x': case 'X': case 'o': {
            const bits = (len && len.startsWith('l')) || arg.t.size === 8 ? 64 : 32;
            s = (iv < 0n ? uns(bits) : iv).toString(c === 'o' ? 8 : 16);
            if (c === 'X') s = s.toUpperCase();
            if (flags.includes('#') && iv !== 0n) s = (c === 'o' ? '0' : c === 'x' ? '0x' : '0X') + s;
            break;
          }
          case 'c': s = String.fromCharCode(arg.v & 255); break;
          case 's': s = arg.v === 0 ? '(null)' : this.cstr(arg.v); if (prec !== null) s = s.slice(0, prec); break;
          case 'f': case 'F': s = fixed(arg.v, prec ?? 6, flags); break;
          case 'e': case 'E': s = expo(arg.v, prec ?? 6, flags); if (c === 'E') s = s.toUpperCase(); break;
          case 'g': case 'G': s = gfmt(arg.v, prec ?? 6, flags); if (c === 'G') s = s.toUpperCase(); break;
          case 'p': s = hex(arg.v); break;
          case 'n': return '';
        }
        if (s.length < width) {
          if (flags.includes('-')) s = s.padEnd(width);
          else if (flags.includes('0') && /[diouxXeEfFgG]/.test(c) && !(prec !== null && /[diouxX]/.test(c))) {
            const sign = /^[+\- ]/.test(s) ? s[0] : '';
            s = sign + s.slice(sign.length).padStart(width - sign.length, '0');
          } else s = s.padStart(width);
        }
        return s;
      });
    }
    /* stdin 은 UTF-8 바이트 배열(inB) + 읽은 위치(inPos, 바이트 단위) */
    skipWs() { const B = this.inB; while (this.inPos < B.length && isWsByte(B[this.inPos])) this.inPos++; }
    /** 숫자 해석용으로 앞부분만 문자열로 (ASCII 만 의미 있음 — 다른 바이트는 숫자 정규식에 안 맞는 글자가 됨) */
    peekAscii(max) {
      const B = this.inB, end = Math.min(B.length, this.inPos + max);
      let s = '';
      for (let k = this.inPos; k < end; k++) s += String.fromCharCode(B[k]);
      return s;
    }
    scanf(a, line) {
      if (!a[0] || a[0].t.k !== 'ptr') throw new CError('scanf 의 첫 인자는 "형식 문자열"이어야 해요', line);
      const fmt = this.cstr(a[0].v);
      let ai = 1, count = 0;
      const B = this.inB;
      for (let i = 0; i < fmt.length; i++) {
        const c = fmt[i];
        if (/\s/.test(c)) { this.skipWs(); continue; }
        if (c !== '%') {
          const cb = utf8(c);
          if (cb.every((b, k) => B[this.inPos + k] === b)) { this.inPos += cb.length; continue; }
          return count;
        }
        let j = i + 1, width = '', len = '';
        while (/\d/.test(fmt[j])) width += fmt[j++];
        while (/[hlL]/.test(fmt[j])) len += fmt[j++];
        const conv = fmt[j];
        i = j;
        if (conv === '%') { this.skipWs(); if (B[this.inPos] === 37) { this.inPos++; continue; } return count; }
        if (conv !== 'c') this.skipWs();
        if (this.inPos >= B.length) return count === 0 ? -1 : count;
        const p = a[ai++];
        if (!p) throw new CError('scanf 에 넘긴 변수가 형식 지정자보다 적어요', line);
        if (p.t.k !== 'ptr') throw new CError('scanf 에는 변수의 주소(&변수)를 넘겨야 해요 — & 를 빠뜨렸나요?', line);
        const maxW = width ? +width : Infinity;
        let used;
        const base = p.t.base.k === 'void' ? T.int : p.t.base;
        if (conv === 'd' || conv === 'i' || conv === 'u') {
          const m = /^[+-]?\d+/.exec(this.peekAscii(Math.min(maxW, 400))); if (!m) return count;
          // BigInt 로 읽어서 넣는다 → long long 도 정확, int 는 예전처럼 아래 32비트로 잘림
          this.store(p.v, base.k === 'int' || base.k === 'float' ? base : T.int, BigInt(m[0].replace(/^\+/, '')));
          used = m[0].length;
        } else if (conv === 'x') {
          const m = /^(0[xX])?([0-9a-fA-F]+)/.exec(this.peekAscii(Math.min(maxW, 400))); if (!m) return count;
          this.store(p.v, base, BigInt('0x' + m[2]));
          used = m[0].length;
        } else if ('feg'.includes(conv)) {
          const m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(this.peekAscii(Math.min(maxW, 400))); if (!m) return count;
          this.store(p.v, base.k === 'float' ? base : (len === 'l' ? T.double : T.float), parseFloat(m[0]));
          used = m[0].length;
        } else if (conv === 's') {
          let k = this.inPos;
          while (k < B.length && k - this.inPos < maxW && !isWsByte(B[k])) k++;
          if (k === this.inPos) return count;
          this.writeBytes(p.v, [...B.subarray(this.inPos, k), 0]);
          used = k - this.inPos;
        } else if (conv === 'c') {
          this.store(p.v, T.uchar, B[this.inPos]);     // 1바이트 (한글이면 UTF-8 첫 바이트)
          used = 1;
        } else throw new CError(`scanf 의 %${conv} 는 지원하지 않아요`, line);
        this.inPos += used;
        count++;
      }
      return count;
    }
    /** 다음 줄(줄바꿈 포함)의 바이트, 더 없으면 null */
    readLine() {
      const B = this.inB;
      if (this.inPos >= B.length) return null;
      const nl = B.indexOf(10, this.inPos);
      const end = nl < 0 ? B.length : nl + 1;
      const line = B.subarray(this.inPos, end);
      this.inPos = end;
      return line;
    }

    run() {
      const main = this.prog.funcs.get('main');
      if (!main) throw new CError('main 함수가 없어요', 1);
      for (const g of this.prog.globals) {
        this.curLine = g.line;
        let t = g.type;
        if (t.k === 'arr' && t.len == null) t = this.inferLen(t, g.init, g.line);
        if (t.k === 'func') continue;
        const a = this.alloc('global', this.sizeOf(t, g.line), alignOf(t));
        const v = { name: g.name, t, addr: a.addr };
        this.globals.set(g.name, v);
        this.initObj(a.addr, t, g.init, true, g.line);
      }
      this.callUser(main, main.params.map(p => ({ t: p.type, v: 0 })), main.line);
    }
  }

  function fixed(v, prec, flags) {
    let s = Math.abs(v) >= 1e21 ? String(v) : Math.abs(v).toFixed(prec);
    if (flags.includes('#') && prec === 0) s += '.';
    return (v < 0 || Object.is(v, -0) ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s;
  }
  function expo(v, prec, flags) {
    let s = Math.abs(v).toExponential(prec).replace(/e([+-])(\d)$/, 'e$10$2');
    return (v < 0 ? '-' : flags.includes('+') ? '+' : '') + s;
  }
  function gfmt(v, prec, flags) {
    if (v === 0) return '0';
    const P = prec === 0 ? 1 : prec;
    const ex = +Math.abs(v).toExponential(P - 1).split('e')[1];
    let s;
    if (ex < -4 || ex >= P) {
      s = expo(v, P - 1, flags);
      if (!flags.includes('#')) s = s.replace(/\.?0+e/, 'e');
    } else {
      s = fixed(v, Math.max(0, P - 1 - ex), flags);
      if (!flags.includes('#') && s.includes('.')) s = s.replace(/\.?0+$/, '');
    }
    return s;
  }

  /* ---------------- 표준 함수 ---------------- */
  const I = v => ({ t: T.int, v });
  const D = v => ({ t: T.double, v });
  const PC = v => ({ t: ptrT(T.char), v });
  const cAtoll = s => { const m = /^\s*([+-]?\d+)/.exec(s); return m ? BigInt.asIntN(64, BigInt(m[1].replace(/^\+/, ''))) : 0n; };
  const cmpBytes = (x, y, n = Infinity) => {
    for (let i = 0; i < n; i++) {
      const a = i < x.length ? x[i] : 0, b = i < y.length ? y[i] : 0;
      if (a !== b) return a < b ? -1 : 1;
      if (a === 0) return 0;
    }
    return 0;
  };
  /* qsort: 제자리 힙 정렬. 비교 함수에는 배열 안 실제 원소 주소를 넘긴다 (진짜 qsort 처럼) */
  function cQsort(m, a, line) {
    const base = a[0].v, n = Math.trunc(a[1].v), size = Math.trunc(a[2].v), cmpFn = a[3];
    if (cmpFn.t.k !== 'ptr' || cmpFn.t.base.k !== 'func') throw new CError('qsort 의 네 번째 인자는 비교 함수여야 해요', line);
    if (n <= 1) return;
    m.check(base, n * size, true);
    const vp = ptrT(T.void);
    const less = (i, j) => {
      const r = m.callPtr(cmpFn.v, [{ t: vp, v: base + i * size }, { t: vp, v: base + j * size }], line);
      m.curLine = line;
      return r.v;
    };
    const s = m.segOf(base);   // 위에서 범위를 검사했으므로 한 구역 안
    const swap = (i, j) => {
      // 비교 함수 호출 중에 구역이 커지면 배열이 바뀌므로 매번 새로 가져온다
      const u8 = s.u8, im = s.init;
      const x = base + i * size - s.base, y = base + j * size - s.base;
      const tb = u8.slice(x, x + size), ti = im.slice(x, x + size);
      u8.copyWithin(x, y, y + size); im.copyWithin(x, y, y + size);
      u8.set(tb, y); im.set(ti, y);
    };
    const sift = (i, end) => {
      for (;;) {
        let c = 2 * i + 1;
        if (c >= end) return;
        if (c + 1 < end && less(c, c + 1) < 0) c++;
        if (less(i, c) >= 0) return;
        swap(i, c); i = c;
      }
    };
    for (let i = (n >> 1) - 1; i >= 0; i--) sift(i, n);
    for (let end = n - 1; end > 0; end--) { swap(0, end); sift(0, end); }
  }
  function cBsearch(m, a, line) {
    const key = a[0].v, base = a[1].v, n = Math.trunc(a[2].v), size = Math.trunc(a[3].v), cmpFn = a[4];
    const vp = ptrT(T.void);
    let lo = 0, hi = n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = N(m.callPtr(cmpFn.v, [{ t: vp, v: key }, { t: vp, v: base + mid * size }], line).v);
      m.curLine = line;
      if (r === 0) return { t: vp, v: base + mid * size };
      if (r < 0) hi = mid - 1; else lo = mid + 1;
    }
    return { t: vp, v: 0 };
  }

  const BUILTINS = {
    qsort: (m, a, line) => { cQsort(m, a, line); },
    bsearch: (m, a, line) => cBsearch(m, a, line),
    printf: (m, a, l) => { const s = m.format(a, 0, l); m.write(s); return I(utf8(s).length); },
    fprintf: (m, a, l) => { const s = m.format(a, 1, l); m.write(s); return I(utf8(s).length); },
    sprintf: (m, a, l) => { const s = m.format(a, 1, l); const b = utf8(s); m.writeBytes(a[0].v, [...b, 0]); return I(b.length); },
    puts: (m, a) => { m.write(m.cstr(a[0].v) + '\n'); return I(0); },
    putchar: (m, a) => { m.writeByte(a[0].v); return I(a[0].v & 255); },
    fputs: (m, a) => { m.write(m.cstr(a[0].v)); return I(0); },
    getchar: m => I(m.inPos < m.inB.length ? m.inB[m.inPos++] : -1),
    scanf: (m, a, l) => I(m.scanf(a, l)),
    gets: (m, a) => {
      const b = m.readLine(); if (b === null) return PC(0);
      let n = b.length;
      if (n && b[n - 1] === 10) { n--; if (n && b[n - 1] === 13) n--; }
      m.writeBytes(a[0].v, [...b.subarray(0, n), 0]); return a[0];
    },
    fgets: (m, a) => { const b = m.readLine(); if (b === null) return PC(0); m.writeBytes(a[0].v, [...b.subarray(0, Math.max(0, a[1].v - 1)), 0]); return a[0]; },
    strlen: (m, a) => ({ t: T.ulong, v: m.cbytes(a[0].v).length }),
    strcpy: (m, a) => { m.writeBytes(a[0].v, [...m.cbytes(a[1].v), 0]); return a[0]; },
    strncpy: (m, a) => { const b = m.cbytes(a[1].v); const n = a[2].v; const out = []; for (let i = 0; i < n; i++) out.push(i < b.length ? b[i] : 0); m.writeBytes(a[0].v, out); return a[0]; },
    strcat: (m, a) => { const d = m.cbytes(a[0].v); m.writeBytes(a[0].v + d.length, [...m.cbytes(a[1].v), 0]); return a[0]; },
    strncat: (m, a) => { const d = m.cbytes(a[0].v); m.writeBytes(a[0].v + d.length, [...m.cbytes(a[1].v).slice(0, a[2].v), 0]); return a[0]; },
    strcmp: (m, a) => I(cmpBytes(m.cbytes(a[0].v), m.cbytes(a[1].v))),
    strncmp: (m, a) => I(cmpBytes(m.cbytes(a[0].v), m.cbytes(a[1].v), a[2].v)),
    strchr: (m, a) => { const b = m.cbytes(a[0].v); const c = a[1].v & 255; if (c === 0) return PC(a[0].v + b.length); const i = b.indexOf(c); return PC(i < 0 ? 0 : a[0].v + i); },
    strrchr: (m, a) => { const b = m.cbytes(a[0].v); const i = b.lastIndexOf(a[1].v & 255); return PC(i < 0 ? 0 : a[0].v + i); },
    strstr: (m, a) => { const h = String.fromCharCode(...m.cbytes(a[0].v)), n = String.fromCharCode(...m.cbytes(a[1].v)); const i = h.indexOf(n); return PC(i < 0 ? 0 : a[0].v + i); },
    // memset: 블록마다 범위 검사 한 번 + 한꺼번에 채우기 (예전: 바이트마다 store → 수 MB 에 수 초)
    memset: (m, a) => { const n = Math.trunc(a[2].v); if (n > 0) m.writeRun(a[0].v, n, a[1].v & 0xff, null); return a[0]; },
    memcpy: (m, a) => { const n = Math.trunc(a[2].v); if (n > 0) m.copyMem(a[0].v, a[1].v, n); return a[0]; },
    memmove: (m, a) => { const n = Math.trunc(a[2].v); if (n > 0) m.copyMem(a[0].v, a[1].v, n); return a[0]; },
    memcmp: (m, a) => {
      const n = Math.trunc(a[2].v);
      if (n <= 0) return I(0);
      m.check(a[0].v, n, false); m.check(a[1].v, n, false);
      const s1 = m.segOf(a[0].v), s2 = m.segOf(a[1].v), o1 = a[0].v - s1.base, o2 = a[1].v - s2.base;
      for (let i = 0; i < n; i++) { const x = s1.u8[o1 + i], y = s2.u8[o2 + i]; if (x !== y) return I(x < y ? -1 : 1); }
      return I(0);
    },
    malloc: (m, a) => { if (a[0].v <= 0) return { t: ptrT(T.void), v: 0 }; return { t: ptrT(T.void), v: m.alloc('heap', a[0].v, 8, { elemType: null }).addr }; },
    calloc: (m, a) => { const n = a[0].v * a[1].v; const al = m.alloc('heap', n, 8, { elemType: null }); m.zero(al.addr, n); return { t: ptrT(T.void), v: al.addr }; },
    realloc: (m, a, l) => {
      const old = a[0].v ? m.liveHeap.get(a[0].v) || null : null;
      const al = m.alloc('heap', a[1].v, 8, { elemType: old ? old.elemType : null });
      if (old) { m.copyMem(al.addr, old.addr, Math.min(old.size, a[1].v)); old.alive = false; m.liveHeap.delete(old.addr); }
      return { t: ptrT(T.void), v: al.addr };
    },
    free: (m, a, l) => {
      const p = a[0].v;
      if (!p) return null;
      const al = m.liveHeap.get(p);
      if (!al) {
        // 살아 있는 블록이 아니면: 예전에 free 한 블록 시작 주소인지(double free) 아닌지
        const h = p >= HEAP_BASE && p < MEM_SIZE ? m.sh.blockAt(p) : null;
        if (h && h.addr === p) throw new CError('이미 free 한 메모리를 또 free 했어요 (double free)', l);
        throw new CError('free() 에는 malloc 으로 받은 주소만 넘길 수 있어요', l);
      }
      al.alive = false;
      m.liveHeap.delete(p);    // 살아 있는 블록 목록에서 빼기 (해제 후 접근 진단용으로 주소 기록만 남김)
      if (m.lastAlloc === al) m.lastAlloc = null;
      const s = m.sh;
      s.init.fill(0, al.addr - s.base, al.addr - s.base + al.size);
      return null;
    },
    abs: (m, a) => I(Math.abs(a[0].v)),
    labs: (m, a) => { const x = a[0].bv ?? toBig(a[0].v); return { t: T.long, v: x < 0n ? -x : x }; },
    llabs: (m, a) => { const x = a[0].bv ?? toBig(a[0].v); return { t: T.long, v: x < 0n ? -x : x }; },
    fabs: (m, a) => D(Math.abs(a[0].v)), pow: (m, a) => D(Math.pow(a[0].v, a[1].v)), sqrt: (m, a) => D(Math.sqrt(a[0].v)),
    floor: (m, a) => D(Math.floor(a[0].v)), ceil: (m, a) => D(Math.ceil(a[0].v)), round: (m, a) => D(Math.sign(a[0].v) * Math.round(Math.abs(a[0].v))),
    sin: (m, a) => D(Math.sin(a[0].v)), cos: (m, a) => D(Math.cos(a[0].v)), tan: (m, a) => D(Math.tan(a[0].v)),
    exp: (m, a) => D(Math.exp(a[0].v)), log: (m, a) => D(Math.log(a[0].v)), log10: (m, a) => D(Math.log10(a[0].v)),
    fmax: (m, a) => D(Math.max(a[0].v, a[1].v)), fmin: (m, a) => D(Math.min(a[0].v, a[1].v)),
    isdigit: (m, a) => I(/[0-9]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    isalpha: (m, a) => I(/[A-Za-z]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    isalnum: (m, a) => I(/[A-Za-z0-9]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    isupper: (m, a) => I(/[A-Z]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    islower: (m, a) => I(/[a-z]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    isspace: (m, a) => I(/[ \t\n\r\f\v]/.test(String.fromCharCode(a[0].v)) ? 1 : 0),
    toupper: (m, a) => I(a[0].v >= 97 && a[0].v <= 122 ? a[0].v - 32 : a[0].v),
    tolower: (m, a) => I(a[0].v >= 65 && a[0].v <= 90 ? a[0].v + 32 : a[0].v),
    atoi: (m, a) => I(parseInt(m.cstr(a[0].v), 10) || 0), atol: (m, a) => ({ t: T.long, v: cAtoll(m.cstr(a[0].v)) }), atoll: (m, a) => ({ t: T.long, v: cAtoll(m.cstr(a[0].v)) }),
    atof: (m, a) => D(parseFloat(m.cstr(a[0].v)) || 0),
    rand: m => { m.seed = (m.seed * 1103515245 + 12345) % 2147483648; return I(Math.floor(m.seed / 65536) % 32768); },
    srand: (m, a) => { m.seed = a[0].v >>> 0; return null; },
    time: () => ({ t: T.long, v: 0 }),
    exit: (m, a) => { throw new ExitSig(a[0] ? a[0].v : 0); },
    system: () => I(0), Sleep: () => null, sleep: () => I(0), fflush: () => I(0), getch: m => I(m.inPos < m.inB.length ? m.inB[m.inPos++] : -1),
  };

  /* ---------------- 진입점 ---------------- */
  function trace(code, stdin, maxSteps, opts = {}) {
    let prog;
    try {
      const pp = preprocess(code);
      const toks = expandMacros(lexText(pp.text), pp.macros);
      toks.push({ t: 'eof', line: pp.lineCount });
      prog = new Parser(toks).parseProgram();
    } catch (e) {
      if (e instanceof CError) return { ok: false, syntax: true, error: { line: e.line, msg: e.message }, steps: [], out: '' };
      return { ok: false, syntax: true, error: { line: 0, msg: '해석 중 내부 오류: ' + e.message }, steps: [], out: '' };
    }
    const m = new Machine(prog, stdin, maxSteps, opts || {});
    let error = null;
    try { m.run(); }
    catch (e) {
      if (e instanceof ExitSig) error = null;
      else if (e instanceof StepLimit && m.pre) error = { msg: `실행 시간이 8초를 넘어서 멈췄어요. 기록 시작 위치(${m.recordFrom})에 닿기 전이라 기록된 단계가 없어요.`, line: m.curLine };
      else if (e instanceof StepLimit) error = { msg: `실행 시간이 8초를 넘어서 멈췄어요. 무한 루프이거나 반복이 너무 많아요 (처음 ${m.recordFrom || m.sampleEvery > 1 ? m.truncRecorded || m.steps.length : maxSteps}단계까지는 기록돼 있어요).`, line: m.curLine };
      else if (e instanceof CError) error = { msg: e.message, line: e.line || m.curLine };
      else error = { msg: '인터프리터 내부 오류: ' + (e && e.message), line: m.curLine };
      if (error && !(e instanceof StepLimit)) {
        try { const snap = m.snapshot(error.line, 'error', null); snap.msg = error.msg; m.steps.push(snap); error.inSteps = true; } catch (x) { /* 무시 */ }
      }
    }
    m.outStr += m.decoder.decode();
    const res = { ok: !error, error, steps: m.steps, out: m.outStr, truncated: m.truncated ? { recorded: m.truncRecorded, executed: m.executed } : null };
    // Java(/api/java) 와 같은 모양. executed = 기록 전에 지나간 단계 수 (C 는 정확히 센다)
    if (m.recordFrom) res.skipped = { recordFrom: m.recordFrom, hit: m.recHit, executed: m.preCount };
    if (m.sampleEvery > 1) res.sampled = { every: m.sampleEvery, seen: m.seen };
    return res;
  }

  return { trace, hex };
}
const CInterp = cinterpFactory();
