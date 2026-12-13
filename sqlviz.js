'use strict';
/* =====================================================================
 *  SQL 단계별 시각화
 *  - sql.js(브라우저 속 SQLite)로 실제 실행
 *  - SELECT 문을 절(clause)로 나누고, 논리적 실행 순서대로
 *    FROM → (JOIN) → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT
 *    각 단계의 중간 결과를 따로 쿼리해서 보여준다.
 * ===================================================================== */

// sql.js 주소(vendor/ 먼저, 없으면 CDN)와 비동기 로드는 assets.js 의 CvAssets.loadSqlJs()

const SQL_SETUP = `-- SQLD 교재에 자주 나오는 EMP / DEPT 테이블
CREATE TABLE DEPT (
  DEPTNO INTEGER PRIMARY KEY,
  DNAME  TEXT,
  LOC    TEXT
);
INSERT INTO DEPT VALUES
 (10, 'ACCOUNTING', 'NEW YORK'),
 (20, 'RESEARCH',   'DALLAS'),
 (30, 'SALES',      'CHICAGO'),
 (40, 'OPERATIONS', 'BOSTON');

CREATE TABLE EMP (
  EMPNO    INTEGER PRIMARY KEY,
  ENAME    TEXT,
  JOB      TEXT,
  MGR      INTEGER,
  HIREDATE TEXT,
  SAL      INTEGER,
  COMM     INTEGER,
  DEPTNO   INTEGER
);
INSERT INTO EMP VALUES
 (7369, 'SMITH',  'CLERK',     7902, '1980-12-17',  800, NULL, 20),
 (7499, 'ALLEN',  'SALESMAN',  7698, '1981-02-20', 1600,  300, 30),
 (7521, 'WARD',   'SALESMAN',  7698, '1981-02-22', 1250,  500, 30),
 (7566, 'JONES',  'MANAGER',   7839, '1981-04-02', 2975, NULL, 20),
 (7654, 'MARTIN', 'SALESMAN',  7698, '1981-09-28', 1250, 1400, 30),
 (7698, 'BLAKE',  'MANAGER',   7839, '1981-05-01', 2850, NULL, 30),
 (7782, 'CLARK',  'MANAGER',   7839, '1981-06-09', 2450, NULL, 10),
 (7788, 'SCOTT',  'ANALYST',   7566, '1987-04-19', 3000, NULL, 20),
 (7839, 'KING',   'PRESIDENT', NULL, '1981-11-17', 5000, NULL, 10),
 (7844, 'TURNER', 'SALESMAN',  7698, '1981-09-08', 1500,    0, 30),
 (7876, 'ADAMS',  'CLERK',     7788, '1987-05-23', 1100, NULL, 20),
 (7900, 'JAMES',  'CLERK',     7698, '1981-12-03',  950, NULL, 30),
 (7902, 'FORD',   'ANALYST',   7566, '1981-12-03', 3000, NULL, 20),
 (7934, 'MILLER', 'CLERK',     7782, '1982-01-23', 1300, NULL, 10);
`;

const SQL_EXAMPLES = [
  { name: 'WHERE + ORDER BY 기본', sql: `SELECT ENAME, JOB, SAL
FROM EMP
WHERE SAL >= 2000
ORDER BY SAL DESC;` },
  { name: 'GROUP BY + HAVING', sql: `SELECT DEPTNO, COUNT(*) AS 인원, AVG(SAL) AS 평균급여
FROM EMP
WHERE JOB <> 'PRESIDENT'
GROUP BY DEPTNO
HAVING AVG(SAL) > 2000
ORDER BY 평균급여 DESC;` },
  { name: 'INNER JOIN', sql: `SELECT E.ENAME, D.DNAME, D.LOC
FROM EMP E
JOIN DEPT D ON E.DEPTNO = D.DEPTNO
WHERE D.LOC = 'DALLAS';` },
  { name: 'LEFT OUTER JOIN (짝 없는 행)', sql: `SELECT D.DEPTNO, D.DNAME, E.ENAME
FROM DEPT D
LEFT OUTER JOIN EMP E ON D.DEPTNO = E.DEPTNO AND E.SAL >= 3000
ORDER BY D.DEPTNO;` },
  { name: '콤마 조인 = 카티션 곱 + WHERE', sql: `SELECT E.ENAME, D.DNAME
FROM EMP E, DEPT D
WHERE E.DEPTNO = D.DEPTNO
  AND E.SAL > 2500;` },
  { name: 'SELF JOIN (사원-관리자)', sql: `SELECT E.ENAME AS 사원, M.ENAME AS 관리자
FROM EMP E
LEFT JOIN EMP M ON E.MGR = M.EMPNO;` },
  { name: '서브쿼리 (평균보다 많이 받는 사원)', sql: `SELECT ENAME, SAL
FROM EMP
WHERE SAL > (SELECT AVG(SAL) FROM EMP)
ORDER BY SAL DESC;` },
  { name: '윈도우 함수 RANK() OVER', sql: `SELECT ENAME, DEPTNO, SAL,
       RANK() OVER (PARTITION BY DEPTNO ORDER BY SAL DESC) AS 부서내순위
FROM EMP
WHERE DEPTNO IN (10, 20);` },
  { name: 'NULL 함정 (SAL + COMM)', sql: `SELECT ENAME, SAL, COMM,
       SAL + COMM AS 그냥더하기,
       SAL + NVL(COMM, 0) AS NVL사용
FROM EMP
WHERE DEPTNO = 30;` },
  { name: 'DISTINCT', sql: `SELECT DISTINCT JOB
FROM EMP
ORDER BY JOB;` },
  { name: 'UNION ALL vs UNION', sql: `SELECT JOB FROM EMP WHERE DEPTNO = 10
UNION
SELECT JOB FROM EMP WHERE DEPTNO = 20;` },
  { name: 'UPDATE', sql: `UPDATE EMP
SET SAL = SAL * 1.1
WHERE DEPTNO = 10;` },
  { name: 'DELETE', sql: `DELETE FROM EMP
WHERE JOB = 'CLERK' AND SAL < 1000;` },
  { name: 'INSERT', sql: `INSERT INTO DEPT VALUES (50, 'DEV', 'SEOUL');` },
];

/* ---------- 유틸: 주석 제거 / 괄호·문자열 가리기 ---------- */
function stripComments(s) {
  let out = '', i = 0, q = null;
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (q) { out += c; if (c === q) q = null; i++; continue; }
    if (c === "'" || c === '"') { q = c; out += c; i++; continue; }
    if (c === '-' && n === '-') { while (i < s.length && s[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && n === '*') {
      const e = s.indexOf('*/', i + 2);
      const end = e < 0 ? s.length : e + 2;
      out += s.slice(i, end).replace(/[^\n]/g, ' ');
      i = end; continue;
    }
    out += c; i++;
  }
  return out;
}

/** 괄호 안쪽과 문자열을 공백으로 바꾼 같은 길이의 문자열 (최상위 키워드만 찾기 위해) */
function maskTop(s) {
  let out = '', depth = 0, q = null;
  for (const ch of s) {
    if (q) { out += ' '; if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; out += ' '; continue; }
    if (ch === '(') { depth++; out += ' '; continue; }
    if (ch === ')') { depth = Math.max(0, depth - 1); out += ' '; continue; }
    out += depth > 0 ? ' ' : ch;
  }
  return out;
}

function matchParen(s, i) {
  let depth = 0, q = null;
  for (let k = i; k < s.length; k++) {
    const ch = s[k];
    if (q) { if (ch === q) q = null; continue; }
    if (ch === "'" || ch === '"') { q = ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') { depth--; if (depth === 0) return k; }
  }
  return s.length - 1;
}

function splitTop(s, sep = ',') {
  const m = maskTop(s);
  const parts = [];
  let last = 0;
  for (let i = 0; i < m.length; i++) if (m[i] === sep) { parts.push(s.slice(last, i).trim()); last = i + 1; }
  parts.push(s.slice(last).trim());
  return parts.filter(p => p);
}

function splitStatements(raw) {
  const clean = stripComments(raw);
  const m = maskTop(clean);
  const out = [];
  let last = 0;
  const push = (a, b) => {
    const c = clean.slice(a, b);
    const lead = c.length - c.trimStart().length;
    const trail = c.length - c.trimEnd().length;
    if (!c.trim()) return;
    out.push({ clean: c.slice(lead, c.length - trail), raw: raw.slice(a + lead, b - trail) });
  };
  for (let i = 0; i < m.length; i++) if (m[i] === ';') { push(last, i); last = i + 1; }
  push(last, m.length);
  return out;
}

const SELECT_KW = /\b(WITH|SELECT|FROM|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|LIMIT|UNION|INTERSECT|EXCEPT|MINUS|WINDOW)\b/gi;

function clauses(text, re) {
  const m = maskTop(text);
  const found = [...m.matchAll(re)].map(x => ({ kw: x[1].toUpperCase().replace(/\s+/g, ' '), start: x.index, bodyStart: x.index + x[0].length }));
  found.forEach((c, i) => {
    c.end = i + 1 < found.length ? found[i + 1].start : text.length;
    c.body = text.slice(c.bodyStart, c.end).trim();
  });
  return found;
}

/** (SELECT ...) 서브쿼리 부분을 공백으로 */
function blankSubqueries(s) {
  let out = s;
  const re = /\(\s*SELECT\b/gi;
  let m;
  while ((m = re.exec(out))) {
    const end = matchParen(out, m.index);
    out = out.slice(0, m.index) + ' '.repeat(end - m.index + 1) + out.slice(end + 1);
  }
  return out;
}

function hasAggregate(s) {
  const t = blankSubqueries(s).replace(/\b(COUNT|SUM|AVG|MIN|MAX|GROUP_CONCAT)\s*\([^()]*\)\s*OVER\b/gi, '');
  return /\b(COUNT|SUM|AVG|MIN|MAX|GROUP_CONCAT)\s*\(/i.test(t);
}

function extractAggs(s) {
  const res = [];
  const re = /\b(COUNT|SUM|AVG|MIN|MAX)\s*\(/gi;
  let m;
  while ((m = re.exec(s))) {
    const open = s.indexOf('(', m.index);
    const close = matchParen(s, open);
    const call = s.slice(m.index, close + 1).trim();
    if (!res.some(r => r.toUpperCase() === call.toUpperCase())) res.push(call);
    re.lastIndex = close + 1;
  }
  return res;
}

function parseFromRefs(from) {
  const m = maskTop(from);
  const re = /,|\b(?:NATURAL\s+)?(?:(?:LEFT|RIGHT|FULL)(?:\s+OUTER)?\s+|INNER\s+|CROSS\s+)?JOIN\b/gi;
  let last = 0;
  const segs = [], kinds = ['FROM'];
  for (const mt of m.matchAll(re)) {
    segs.push([last, mt.index]);
    last = mt.index + mt[0].length;
    kinds.push(mt[0].toUpperCase().replace(/\s+/g, ' '));
  }
  segs.push([last, from.length]);
  return segs.map(([a, b], i) => {
    const on = m.slice(a, b).search(/\b(ON|USING)\b/i);
    const end = on >= 0 ? a + on : b;
    const text = from.slice(a, end).trim();
    let source, rest;
    if (text.startsWith('(')) {
      const close = matchParen(text, 0);
      source = text.slice(0, close + 1);
      rest = text.slice(close + 1);
    } else {
      const mm = text.match(/^(\S+)\s*([\s\S]*)$/) || [text, text, ''];
      source = mm[1]; rest = mm[2];
    }
    rest = rest.trim().replace(/^AS\s+/i, '');
    const alias = rest.split(/\s+/)[0] || '';
    return {
      source, alias,
      name: source.startsWith('(') ? '(서브쿼리)' : source,
      label: alias || source,
      kind: kinds[i],
      on: on >= 0 ? from.slice(a + on, b).trim() : '',
    };
  });
}

const normName = s => String(s).trim().replace(/["`[\]]/g, '').split('.').pop().toUpperCase();

/* ---------- 실행 / 표 그리기 ---------- */
function q(db, sql) {
  const st = db.prepare(sql);
  try {
    const columns = st.getColumnNames();
    const rows = [];
    while (st.step()) rows.push(st.get());
    return { columns, rows };
  } finally {
    st.free();
  }
}

function cellHtml(v) {
  if (v === null || v === undefined) return '<span class="null">NULL</span>';
  if (typeof v === 'number' && !Number.isInteger(v)) return String(+v.toFixed(4));
  if (v instanceof Uint8Array) return '[BLOB]';
  return esc(v);
}

function tableHtml(cols, rows, o = {}) {
  const MAX = 300;
  const caption = o.caption ?? `이 단계의 표 · ${rows.length}행`;
  let h = '<div class="tblwrap" tabindex="0" role="group" aria-label="SQL 결과 표 영역">';
  h += `<table class="rt"><caption class="tcap">${caption}</caption><thead><tr>` +
    (o.lead ? `<th scope="col" class="lead">${o.leadHead || '판정'}</th>` : '') +
    cols.map((c, j) => `<th scope="col" class="${o.colClass ? o.colClass(j) : ''}">${esc(c)}</th>`).join('') + '</tr></thead><tbody>';
  rows.slice(0, MAX).forEach((r, i) => {
    if (o.before) h += o.before(i, r) || '';
    h += `<tr class="${o.rowClass ? o.rowClass(i, r) : ''}">` + (o.lead ? `<td class="lead">${o.lead(i, r)}</td>` : '') +
      r.map((v, j) => `<td class="${o.cellClass ? o.cellClass(i, j, v) : ''} ${o.colClass ? o.colClass(j) : ''}">${cellHtml(v)}</td>`).join('') + '</tr>';
  });
  if (!rows.length) h += `<tr><td colspan="${cols.length + (o.lead ? 1 : 0)}" class="norows">(행 없음)</td></tr>`;
  h += '</tbody></table>';
  if (rows.length > MAX) h += `<div class="legend-inline">… ${rows.length - MAX}행 더 있음 (화면에는 ${MAX}행까지만)</div>`;
  return h + '</div>';
}

/** allRows 중 keptRows 에 들어 있는 행(중복 개수까지 고려) 표시 */
function markKept(allRows, keptRows) {
  const cnt = new Map();
  keptRows.forEach(r => { const k = JSON.stringify(r); cnt.set(k, (cnt.get(k) || 0) + 1); });
  return allRows.map(r => {
    const k = JSON.stringify(r);
    const c = cnt.get(k) || 0;
    if (c > 0) { cnt.set(k, c - 1); return true; }
    return false;
  });
}

function registerOracleFns(db) {
  const variadic = (name, f) => {
    try { Object.defineProperty(f, 'length', { value: -1 }); db.create_function(name, f); } catch (e) { /* 무시 */ }
  };
  db.create_function('NVL', (a, b) => (a === null || a === undefined ? b : a));
  db.create_function('NVL2', (a, b, c) => (a === null || a === undefined ? c : b));
  variadic('DECODE', (...args) => {
    const [x, ...rest] = args;
    for (let i = 0; i + 1 < rest.length; i += 2) if (rest[i] === x) return rest[i + 1];
    return rest.length % 2 ? rest[rest.length - 1] : null;
  });
  variadic('TRUNC', (...args) => {
    const [x, d = 0] = args;
    if (x === null || x === undefined) return null;
    const p = Math.pow(10, d);
    return Math.trunc(x * p) / p;
  });
  db.create_function('MOD', (a, b) => (a === null || b === null ? null : a % b));
}

/* ---------- SELECT 단계 만들기 ---------- */
function buildSelectSteps(db, text) {
  const cls = clauses(text, SELECT_KW);
  const get = kw => cls.find(c => c.kw === kw);
  const hl = c => (c ? [c.start, c.end] : null);
  const steps = [];

  // 집합 연산 (UNION / INTERSECT / EXCEPT)
  const setOps = cls.filter(c => ['UNION', 'INTERSECT', 'EXCEPT', 'MINUS'].includes(c.kw));
  if (get('WITH')) {
    const r = q(db, text);
    steps.push({ label: '결과', title: `WITH (CTE) · 결과 ${r.rows.length}행`, desc: 'WITH 절은 이름 붙인 임시 결과(CTE)를 먼저 만들고 본 쿼리에서 테이블처럼 써요. 이 도구는 WITH 쿼리의 최종 결과만 보여줘요.', body: tableHtml(r.columns, r.rows), hl: null });
    return steps;
  }
  if (setOps.length) {
    const bounds = [];
    let start = 0;
    setOps.forEach(op => { bounds.push([start, op.start]); start = op.bodyStart + (/^ALL\b/i.test(op.body) ? text.slice(op.bodyStart).match(/^\s*ALL/i)[0].length : 0); });
    const lastOrder = cls.filter(c => c.kw === 'ORDER BY' && c.start > setOps[setOps.length - 1].start)[0];
    bounds.push([start, lastOrder ? lastOrder.start : text.length]);
    bounds.forEach(([a, b], i) => {
      const r = q(db, text.slice(a, b));
      steps.push({ label: `SELECT ${i + 1}`, title: `${i + 1}번째 SELECT 결과`, desc: `집합 연산은 각 SELECT를 따로 실행한 뒤 결과를 합쳐요. ${i + 1}번째 SELECT의 결과는 <b>${r.rows.length}행</b>이에요.`, body: tableHtml(r.columns, r.rows), hl: [a, b] });
    });
    const r = q(db, text);
    const op = setOps[0].kw + (/^ALL\b/i.test(setOps[0].body) ? ' ALL' : '');
    const explain = {
      'UNION': '두 결과를 합친 뒤 <b>중복 행을 제거</b>해요 (정렬 효과가 생길 수 있음).',
      'UNION ALL': '두 결과를 <b>중복 제거 없이 그대로 이어붙여요</b>. UNION보다 빨라요.',
      'INTERSECT': '두 결과에 <b>모두 있는 행</b>만 남겨요 (교집합).',
      'EXCEPT': '첫 결과에서 두 번째 결과에 있는 행을 <b>빼요</b> (차집합, 오라클의 MINUS).',
      'MINUS': '첫 결과에서 두 번째 결과에 있는 행을 <b>빼요</b> (차집합).',
    }[op] || '';
    steps.push({ label: op, title: `${op} · 결과 ${r.rows.length}행`, desc: `${explain} 최종 <b>${r.rows.length}행</b>.`, body: tableHtml(r.columns, r.rows), hl: [setOps[0].start, setOps[0].bodyStart], final: true });
    return steps;
  }

  const S = get('SELECT'), F = get('FROM'), Wc = get('WHERE'), Gc = get('GROUP BY'), Hc = get('HAVING'), Oc = get('ORDER BY'), Lc = get('LIMIT');
  if (!S) throw new Error('SELECT 절을 찾지 못했어요.');
  const selectBody = S.body;
  const distinct = /^DISTINCT\b/i.test(selectBody);
  const selectNoD = selectBody.replace(/^(DISTINCT|ALL)\s+/i, '');

  if (!F) {
    const r = q(db, text);
    steps.push({ label: 'SELECT', title: `SELECT · ${r.rows.length}행 · ${r.columns.length}열`, desc: 'FROM 절이 없어서 SELECT 절의 식을 바로 계산해요.', body: tableHtml(r.columns, r.rows), hl: hl(S), final: true });
    return steps;
  }

  const from = F.body;
  const W = Wc ? ` WHERE ${Wc.body}` : '';
  const G = Gc ? ` GROUP BY ${Gc.body}` : '';
  const H = Hc ? ` HAVING ${Hc.body}` : '';
  const hasAgg = hasAggregate(selectBody) || !!Hc;
  const grouped = !!Gc || hasAgg;
  const gEx = Gc ? splitTop(Gc.body) : [];

  const tryStep = (fn, label, c) => {
    try { fn(); } catch (e) {
      steps.push({ label, title: `${label} — 이 단계는 따로 계산하지 못했어요`, desc: `<span class="noc">${esc(e.message)}</span><span class="tip">별칭(AS)을 WHERE/GROUP BY에서 쓰는 등 SQLite에서만 허용되는 문법일 때 생길 수 있어요. 최종 결과는 마지막 단계에서 확인하세요.</span>`, body: '', hl: hl(c) });
    }
  };

  // 1) FROM
  const refs = parseFromRefs(from);
  const R = q(db, `SELECT * FROM ${from}`);
  const tinfo = refs.map(r => { try { return { ...r, ...q(db, `SELECT * FROM ${r.source}`) }; } catch (e) { return { ...r, err: e.message }; } });
  let headers = R.columns;
  const okInfo = tinfo.every(t => t.columns);
  const sumCols = okInfo ? tinfo.reduce((a, t) => a + t.columns.length, 0) : -1;
  const groupsOfCols = [];
  if (refs.length > 1 && sumCols === R.columns.length) {
    headers = tinfo.flatMap(t => t.columns.map(c => `${t.label}.${c}`));
    let off = 0;
    tinfo.forEach(t => { groupsOfCols.push([off, off + t.columns.length]); off += t.columns.length; });
  }
  {
    const caps = tinfo.map(t => (t.err ? `<div class="tblwrap"><div class="tcap">${esc(t.name)}</div><span class="noc">${esc(t.err)}</span></div>` :
      tableHtml(t.columns, t.rows, { caption: `${esc(t.name)}${t.alias ? ` <span class="alias">별칭 ${esc(t.alias)}</span>` : ''} · ${t.rows.length}행` })));
    const desc = refs.length === 1
      ? `SQL의 논리적 처리에서는 <b>FROM부터</b> 테이블을 읽어요. 먼저 <code>${esc(refs[0].name)}</code> 테이블의 행 <b>${R.rows.length}개</b>를 모두 가져와요.`
      : `SQL의 논리적 처리에서는 <b>FROM부터</b> 테이블을 읽어요. 먼저 사용할 테이블 ${refs.length}개를 가져와요.`;
    steps.push({ label: 'FROM', title: `FROM · ${tinfo.length}개 테이블`, desc, body: `<div class="tables-row">${caps.join('')}</div>`, hl: hl(F) });
  }

  // 2) JOIN
  if (refs.length > 1) {
    const kinds = refs.slice(1).map(r => r.kind);
    let desc;
    if (kinds.every(k => k === ',' || k.startsWith('CROSS'))) {
      desc = `테이블을 콤마(,)로 나열하면(또는 CROSS JOIN) <b>카티션 곱</b>이 만들어져요. 모든 행끼리 짝을 지어 ${tinfo.map(t => (t.rows ? t.rows.length : '?')).join(' × ')} = <b>${R.rows.length}행</b>이 돼요.` +
        (Wc ? ' 진짜 조인 조건은 다음 <b>WHERE</b> 단계에서 걸러져요.' : '<span class="tip">조인 조건이 없어서 이 카티션 곱이 그대로 결과가 돼요!</span>');
    } else {
      desc = refs.slice(1).map(r => {
        const k = r.kind;
        const on = r.on ? ` 조건 <code>${esc(r.on)}</code>` : '';
        if (k.startsWith('LEFT')) return `<b>LEFT OUTER JOIN</b>: 왼쪽 테이블의 행은 짝이 없어도 <b>모두 남고</b>, 짝이 없으면 오른쪽 컬럼이 <span class="null">NULL</span>로 채워져요.${on}`;
        if (k.startsWith('RIGHT')) return `<b>RIGHT OUTER JOIN</b>: 오른쪽 테이블의 행은 짝이 없어도 모두 남아요.${on}`;
        if (k.startsWith('FULL')) return `<b>FULL OUTER JOIN</b>: 양쪽 모두 짝이 없어도 남아요.${on}`;
        if (k.startsWith('NATURAL')) return '<b>NATURAL JOIN</b>: 이름이 같은 컬럼끼리 같은 값인 행을 붙이고, 그 컬럼은 하나로 합쳐져요.';
        if (k.startsWith('CROSS') || k === ',') return '<b>카티션 곱</b>: 모든 행끼리 짝을 지어요.';
        return `<b>INNER JOIN</b>:${on}을 만족하는 행끼리만 옆으로 붙여요. 짝이 없는 행은 사라져요.`;
      }).join('<br>') + ` → 결과 <b>${R.rows.length}행</b>.`;
    }
    const nullpad = r => groupsOfCols.some(([a, b]) => r.slice(a, b).every(v => v === null));
    const anyPad = groupsOfCols.length && R.rows.some(nullpad);
    steps.push({
      label: 'JOIN', title: `JOIN · ${R.rows.length}행`, desc: desc + (anyPad ? '<div class="legend-inline"><span class="swatch sql-null-swatch"></span>보라색 행 = 짝이 없어서 NULL로 채워진 행</div>' : ''),
      body: tableHtml(headers, R.rows, { rowClass: (i, r) => (groupsOfCols.length && nullpad(r) ? 'nullpad' : '') }), hl: hl(F),
    });
  }

  // 3) WHERE
  let Frows = R.rows;
  if (Wc) tryStep(() => {
    const Wr = q(db, `SELECT * FROM ${from}${W}`);
    const kept = markKept(R.rows, Wr.rows);
    let tip = '';
    if (/(=|<>|!=)\s*NULL\b/i.test(Wc.body)) tip = '<span class="tip"><code>= NULL</code>은 항상 참이 아니에요(UNKNOWN). NULL 비교는 <code>IS NULL</code> / <code>IS NOT NULL</code>을 써야 해요.</span>';
    else if (/\(\s*SELECT\b/i.test(Wc.body)) tip = '<span class="tip">괄호 안의 서브쿼리가 먼저 계산되고, 그 값으로 각 행을 비교해요.</span>';
    else if (/\bNOT\s+IN\b/i.test(Wc.body)) tip = '<span class="tip">NOT IN 목록에 NULL이 섞여 있으면 결과가 0행이 돼요 — SQLD 단골 함정!</span>';
    steps.push({
      label: 'WHERE', title: `WHERE · ${R.rows.length}행 중 ${Wr.rows.length}행 유지`,
      desc: `조건 <code>${esc(Wc.body)}</code>을(를) <b>한 행씩</b> 검사해요. <b class="okc">✔ ${Wr.rows.length}행 통과</b>, <b class="noc">✘ ${R.rows.length - Wr.rows.length}행 제외</b>.${tip}`,
      body: tableHtml(headers, R.rows, { lead: i => (kept[i] ? '✔' : '✘'), rowClass: i => (kept[i] ? 'keep' : 'drop') }), hl: hl(Wc),
    });
    Frows = Wr.rows;
  }, 'WHERE', Wc);

  // 4) GROUP BY (또는 GROUP BY 없는 집계)
  const isGroupCol = j => gEx.some(e => normName(e) === normName(headers[j]));
  if (Gc) tryStep(() => {
    const gq = q(db, `SELECT ${gEx.map((e, i) => `${e} AS __g${i}`).join(', ')}, * FROM ${from}${W} ORDER BY ${gEx.map((_, i) => i + 1).join(', ')}`);
    const ng = gEx.length;
    const rows = gq.rows.map(r => r.slice(ng));
    let gi = -1, lastK = null;
    const gidx = gq.rows.map(r => { const k = JSON.stringify(r.slice(0, ng)); if (k !== lastK) { gi++; lastK = k; } return gi; });
    const sizes = [];
    gidx.forEach(g => { sizes[g] = (sizes[g] || 0) + 1; });
    steps.push({
      label: 'GROUP BY', title: `GROUP BY · ${gi + 1}개 그룹`,
      desc: `<code>${esc(Gc.body)}</code> 값이 같은 행끼리 묶어서 <b>${gi + 1}개 그룹</b>을 만들어요. 이제부터는 행 하나하나가 아니라 <b>그룹 단위</b>로 처리돼요.`,
      body: tableHtml(headers, rows, {
        rowClass: i => `g${gidx[i] % 8}`,
        colClass: j => (isGroupCol(j) ? 'gcol' : ''),
        before: i => (i === 0 || gidx[i] !== gidx[i - 1])
          ? `<tr class="ghead g${gidx[i] % 8}"><td colspan="${headers.length}">그룹 ${gidx[i] + 1} · ${gEx.map((e, j) => `${esc(e)} = ${cellHtml(gq.rows[i][j])}`).join(', ')} · ${sizes[gidx[i]]}행</td></tr>` : '',
      }), hl: hl(Gc),
    });
  }, 'GROUP BY', Gc);
  else if (hasAgg) {
    steps.push({
      label: '집계', title: `집계 · ${Frows.length}행을 1개 그룹으로`,
      desc: `GROUP BY는 없지만 SELECT에 집계 함수(COUNT, SUM, AVG…)가 있어서 <b>남은 ${Frows.length}행 전체를 하나의 그룹</b>으로 보고 계산해요. 그래서 결과는 1행이 돼요.<span class="tip">집계 함수는 NULL을 빼고 계산해요. 단, COUNT(*)는 NULL이 있는 행도 셉니다.</span>`,
      body: tableHtml(headers, Frows, { rowClass: () => 'g0', before: i => (i === 0 ? `<tr class="ghead g0"><td colspan="${headers.length}">그룹 1 · (전체) · ${Frows.length}행</td></tr>` : '') }),
      hl: hl(S),
    });
  }

  // 5) HAVING
  if (Hc) tryStep(() => {
    const aggs = extractAggs(Hc.body);
    const cols = [...gEx, ...aggs];
    const hq = q(db, `SELECT ${cols.length ? cols.join(', ') + ', ' : ''}CASE WHEN ${Hc.body} THEN 1 ELSE 0 END AS __keep FROM ${from}${W}${G}${gEx.length ? ' ORDER BY ' + gEx.map((_, i) => i + 1).join(', ') : ''}`);
    const keep = hq.rows.map(r => r[r.length - 1] === 1);
    const nk = keep.filter(Boolean).length;
    steps.push({
      label: 'HAVING', title: `HAVING · ${keep.length}개 그룹 중 ${nk}개 유지`,
      desc: `그룹마다 조건 <code>${esc(Hc.body)}</code>을 검사해요. <b class="okc">✔ ${nk}개 그룹 통과</b>, <b class="noc">✘ ${keep.length - nk}개 그룹 제외</b>.<span class="tip">WHERE는 그룹을 만들기 <b>전에 행</b>을 거르고, HAVING은 그룹을 만든 <b>뒤에 그룹</b>을 걸러요. 그래서 집계 함수 조건은 HAVING에만 쓸 수 있어요.</span>`,
      body: tableHtml(cols.length ? cols : ['(그룹)'], hq.rows.map(r => (cols.length ? r.slice(0, -1) : ['전체'])), { lead: i => (keep[i] ? '✔' : '✘'), rowClass: i => (keep[i] ? 'keep' : 'drop') }),
      hl: hl(Hc),
    });
  }, 'HAVING', Hc);

  // 6) SELECT
  let Srows = null, Scols = null;
  tryStep(() => {
    const Sres = q(db, `SELECT ${selectNoD} FROM ${from}${W}${G}${H}`);
    Srows = Sres.rows; Scols = Sres.columns;
    let desc = grouped
      ? `<b>그룹마다 한 행씩</b> 결과를 만들어요. SELECT 절의 컬럼과 집계 함수를 계산해서 <b>${Sres.rows.length}행</b>이 나와요.`
      : `남은 ${Frows.length}행 각각에서 SELECT 절에 적은 <b>컬럼만 골라내고 식을 계산</b>해요.`;
    if (Gc) desc += '<span class="tip">GROUP BY를 쓰면 SELECT에는 <b>그룹 기준 컬럼</b>과 <b>집계 함수</b>만 쓸 수 있어요(오라클 기준 — SQLite는 느슨하게 허용).</span>';
    if (/\bOVER\s*\(/i.test(selectBody)) desc += '<span class="tip"><b>윈도우 함수(OVER)</b>는 WHERE·GROUP BY·HAVING이 모두 끝난 뒤, 이 SELECT 단계에서 계산돼요. 행 수는 줄지 않아요.</span>';
    if (/\bAS\b/i.test(maskTop(selectBody))) desc += '<span class="tip">별칭(AS)은 이 SELECT 단계에서 만들어져요. 그래서 먼저 실행되는 WHERE에서는 못 쓰고, 나중에 실행되는 ORDER BY에서는 쓸 수 있어요.</span>';
    if (/\+|-|\*|\//.test(maskTop(selectBody)) && Sres.rows.some(r => r.includes(null))) desc += '<span class="tip">NULL과 계산하면(NULL + 100) 결과도 NULL이에요. NVL(컬럼, 0)로 바꿔서 계산하세요.</span>';
    steps.push({ label: 'SELECT', title: `SELECT · ${Sres.rows.length}행 · ${Sres.columns.length}열`, desc, body: tableHtml(Sres.columns, Sres.rows), hl: hl(S) });
  }, 'SELECT', S);

  // 7) DISTINCT
  if (distinct && Srows) {
    const seen = new Set();
    const keep = Srows.map(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
    steps.push({
      label: 'DISTINCT', title: `DISTINCT · ${Srows.length}행 → ${seen.size}행`,
      desc: `완전히 똑같은 행은 하나만 남겨요. ${Srows.length}행 → <b>${seen.size}행</b>.`,
      body: tableHtml(Scols, Srows, { lead: i => (keep[i] ? '✔' : '중복'), rowClass: i => (keep[i] ? 'keep' : 'drop') }), hl: [S.bodyStart, S.bodyStart + 9],
    });
  }

  // 8) ORDER BY
  if (Oc) tryStep(() => {
    const Ores = q(db, `SELECT ${selectBody} FROM ${from}${W}${G}${H} ORDER BY ${Oc.body}`);
    const items = splitTop(Oc.body).map(it => {
      const m = it.match(/^([\s\S]*?)(?:\s+(ASC|DESC))?(?:\s+NULLS\s+(FIRST|LAST))?$/i);
      return { expr: m[1].trim(), desc: /DESC/i.test(m[2] || '') };
    });
    const sortCols = new Set();
    items.forEach(it => {
      if (/^\d+$/.test(it.expr)) sortCols.add(+it.expr - 1);
      else Ores.columns.forEach((c, j) => { if (normName(c) === normName(it.expr) || c.toUpperCase() === it.expr.toUpperCase()) sortCols.add(j); });
    });
    const parts = items.map(it => `<code>${esc(it.expr)}</code> ${it.desc ? '<b>내림차순</b>(큰 값 → 작은 값)' : '<b>오름차순</b>(작은 값 → 큰 값)'}`);
    steps.push({
      label: 'ORDER BY', title: `ORDER BY · ${Ores.rows.length}행 정렬`,
      desc: `${parts.join(', 그다음 ')}으로 정렬해요.${items.length > 1 ? ' 앞 기준이 같은 행끼리만 다음 기준으로 비교해요.' : ''} ORDER BY는 거의 <b>마지막</b>에 실행돼서 SELECT의 별칭을 쓸 수 있어요.<span class="tip">NULL 정렬 위치가 DB마다 달라요: 오라클은 NULL을 <b>가장 큰 값</b>으로, SQLite·SQL Server는 <b>가장 작은 값</b>으로 취급해요.</span>`,
      body: tableHtml(Ores.columns, Ores.rows, { colClass: j => (sortCols.has(j) ? 'sortcol' : '') }), hl: hl(Oc),
    });
  }, 'ORDER BY', Oc);

  // 9) LIMIT
  if (Lc) tryStep(() => {
    const r = q(db, text);
    steps.push({ label: 'LIMIT', title: `LIMIT · ${r.rows.length}행 유지`, desc: `정렬된 결과에서 <code>${esc(Lc.body)}</code>만큼만 남겨요. (오라클에서는 ROWNUM 또는 FETCH FIRST N ROWS ONLY)`, body: tableHtml(r.columns, r.rows), hl: hl(Lc) });
  }, 'LIMIT', Lc);

  return steps;
}

/* ---------- INSERT / UPDATE / DELETE ---------- */
function buildDmlSteps(db, text, kind) {
  const m = maskTop(text);
  let table = null;
  if (kind === 'UPDATE') table = (text.match(/^\s*UPDATE\s+([^\s(]+)/i) || [])[1];
  if (kind === 'DELETE') table = (text.match(/^\s*DELETE\s+(?:FROM\s+)?([^\s(]+)/i) || [])[1];
  if (kind === 'INSERT') table = (text.match(/^\s*INSERT\s+(?:OR\s+\w+\s+)?INTO\s+([^\s(]+)/i) || [])[1];
  if (!table) throw new Error('대상 테이블 이름을 찾지 못했어요.');
  let where = null, wi = -1;
  if (kind !== 'INSERT') {
    wi = m.search(/\bWHERE\b/i);
    if (wi >= 0) where = text.slice(wi + 5).trim();
  }
  const steps = [];
  const snap = () => q(db, `SELECT rowid AS __rid, * FROM ${table}`);
  const before = snap();
  const cols = before.columns.slice(1);
  const strip = rows => rows.map(r => r.slice(1));
  steps.push({ label: '대상 테이블', title: `${kind} 전 — ${table} 테이블`, desc: `${kind} 문은 <code>${esc(table)}</code> 테이블을 바꿔요. 바뀌기 <b>전</b> 모습이에요 (${before.rows.length}행).`, body: tableHtml(cols, strip(before.rows)), hl: null });

  let targets = new Set();
  if (kind !== 'INSERT') {
    targets = new Set(q(db, `SELECT rowid FROM ${table}${where ? ' WHERE ' + where : ''}`).rows.map(r => r[0]));
    const verb = kind === 'UPDATE' ? '수정' : '삭제';
    steps.push({
      label: 'WHERE', title: `WHERE · ${targets.size}행 ${verb} 대상`,
      desc: where ? `조건 <code>${esc(where)}</code>에 맞는 <b>${targets.size}행</b>이 ${verb} 대상이에요 (노란색).` : `<b class="noc">⚠️ WHERE가 없어서 모든 행(${targets.size}행)이 ${verb} 대상이에요!</b>`,
      body: tableHtml(cols, strip(before.rows), { rowClass: (i, r) => (targets.has(before.rows[i][0]) ? (kind === 'DELETE' ? 'drop' : 'target') : '') }),
      hl: wi >= 0 ? [wi, text.length] : null,
    });
  }

  db.run(text);
  const changes = db.getRowsModified();
  const after = snap();
  const bmap = new Map(before.rows.map(r => [r[0], r]));
  if (kind === 'UPDATE') {
    const si = m.search(/\bSET\b/i);
    const setBody = text.slice(si + 3, wi >= 0 ? wi : text.length).trim();
    steps.push({
      label: 'SET', title: `SET · ${changes}행 변경`, desc: `<code>${esc(setBody)}</code>로 값을 바꿨어요. 바뀐 칸이 진하게 표시돼요. (<b>${changes}행</b> 변경)`,
      body: tableHtml(cols, strip(after.rows), { cellClass: (i, j, v) => { const b = bmap.get(after.rows[i][0]); return b && JSON.stringify(b[j + 1]) !== JSON.stringify(v) ? 'chg' : ''; } }),
      hl: si >= 0 ? [si, wi >= 0 ? wi : text.length] : null, final: true,
    });
  } else if (kind === 'DELETE') {
    steps.push({ label: '결과', title: `DELETE · ${changes}행 삭제`, desc: `<b>${changes}행</b>이 삭제되어 ${after.rows.length}행이 남았어요.<span class="tip">DELETE는 행만 지우고 롤백할 수 있어요. TRUNCATE는 전체를 지우고(롤백 불가·DDL), DROP은 테이블 자체를 없애요.</span>`, body: tableHtml(cols, strip(after.rows)), hl: null, final: true });
  } else {
    steps.push({ label: '결과', title: `INSERT · ${changes}행 추가`, desc: `새 행 <b>${changes}개</b>가 추가됐어요 (초록색).`, body: tableHtml(cols, strip(after.rows), { rowClass: (i, r) => (bmap.has(after.rows[i][0]) ? '' : 'newrow') }), hl: null, final: true });
  }
  return steps;
}

/* ---------- 실행 흐름 ---------- */
const SQLV = { steps: [], idx: 0, raw: '', clean: '' };
let sqlLibP = null;
function loadSqlLib() {
  if (!sqlLibP) {
    sqlLibP = CvAssets.loadSqlJs();
    sqlLibP.catch(() => { sqlLibP = null; });
  }
  return sqlLibP;
}

let sqlEditor, sqlSetupEditor;

function initSql() {
  sqlEditor = makeEditor($('#sql-code'), $('#sql-gutter'), { indent: '  ', onRun: sqlRun, rainbow: { lang: () => 'sql', kw: () => SQL_KW } });
  sqlSetupEditor = makeEditor($('#sql-setup'), $('#sql-setup-gutter'), { indent: '  ', onRun: sqlRun, rainbow: { lang: () => 'sql', kw: () => SQL_KW } });
  sqlSetupEditor.set(SQL_SETUP);
  sqlEditor.set(SQL_EXAMPLES[1].sql);
  $('#sql-setup-box').addEventListener('toggle', () => sqlSetupEditor.update());
  const sel = $('#sql-example');
  sel.innerHTML = '<option value="">📂 예제…</option>' + SQL_EXAMPLES.map((e, i) => `<option value="${i}">${esc(e.name)}</option>`).join('');
  sel.addEventListener('change', () => {
    if (sel.value === '') return;
    sqlEditor.set(SQL_EXAMPLES[+sel.value].sql);
    sel.value = '';
    sqlRun();
  });
  $('#sql-run').addEventListener('click', sqlRun);
  $('#sql-fix-code').addEventListener('click', event => {
    const setup = event.currentTarget.dataset.editor === 'sql-setup';
    if (setup) $('#sql-setup-box').open = true;
    $('#' + event.currentTarget.dataset.editor).focus();
  });
  $('#sql-prev').addEventListener('click', () => sqlGo(SQLV.idx - 1));
  $('#sql-next').addEventListener('click', () => sqlGo(SQLV.idx + 1));
  // 입력칸 밖이면 페이지 어디서든 ← → 로 단계 이동 (예전 전역 단축키 유지)
  document.addEventListener('keydown', sqlKey);
  sqlNavState();
}

function sqlKey(e) {
  if (currentTab !== 'sql' || !SQLV.steps.length || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  // 결과 표 영역(.tblwrap)에 포커스가 있으면 방향키는 표 가로 스크롤에 양보
  if (!CodeVisualizer.player.shortcutTarget(e.target, e.key) || e.target.closest?.('.tblwrap')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); sqlGo(SQLV.idx + 1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); sqlGo(SQLV.idx - 1); }
}

function sqlShowError(title, msg, editor = null) {
  SQLV.steps = [];
  $('#sql-chips').innerHTML = '';
  $('#sql-order-ref').textContent = '';
  $('#sql-step-title').innerHTML = '';
  $('#sql-step-desc').innerHTML = '';
  $('#sql-step-body').textContent = '';
  setStatus(title, 'bad', esc(msg), 'sql');
  if (editor) {
    const fix = $('#sql-fix-code');
    fix.dataset.editor = editor;
    fix.textContent = editor === 'sql-setup' ? '✎ 테이블 설정 수정' : '✎ 쿼리 수정';
    fix.classList.remove('hidden');
  }
  sqlNavState();
}

async function sqlRun() {
  let SQL;
  setStatus('SQL 엔진 준비 중…', 'busy', '', 'sql');
  try { SQL = await loadSqlLib(); } catch (e) {
    sqlShowError('SQL 엔진을 불러오지 못했어요.', e.message || String(e));
    return;
  }
  const db = new SQL.Database();
  setStatus('SQL 실행 중…', 'busy', '', 'sql');
  try {
    registerOracleFns(db);
    try { db.exec($('#sql-setup').value); } catch (e) {
      sqlShowError('① 테이블 & 데이터 SQL에 오류가 있어요.', e.message, 'sql-setup');
      return;
    }
    try { db.exec("CREATE TABLE IF NOT EXISTS DUAL (DUMMY TEXT); INSERT INTO DUAL SELECT 'X' WHERE NOT EXISTS (SELECT 1 FROM DUAL);"); } catch (e) { /* 무시 */ }

    const raw = $('#sql-code').value;
    const stmts = splitStatements(raw);
    if (!stmts.length) { sqlShowError('쿼리가 비어 있어요.', '', 'sql-code'); return; }
    for (const s of stmts.slice(0, -1)) {
      try { db.exec(s.clean); } catch (e) { sqlShowError('앞쪽 문장 실행 중 오류: ' + s.clean.slice(0, 60), e.message, 'sql-code'); return; }
    }
    let { clean, raw: shown } = stmts[stmts.length - 1];
    let minusNote = '';
    const mm = maskTop(clean);
    if (/\bMINUS\b/i.test(mm)) {
      const fix = (s) => s.replace(/\bMINUS\b/gi, (w, off) => (/\bMINUS\b/i.test(mm.slice(off, off + 5)) ? 'EXCEPT' : w));
      clean = fix(clean); shown = fix(shown);
      minusNote = ' (MINUS는 SQLite 문법인 EXCEPT로 바꿔서 실행)';
    }
    const kind = (clean.match(/^\s*\(?\s*(\w+)/) || [])[1]?.toUpperCase();
    let steps;
    try {
      if (kind === 'SELECT' || kind === 'WITH') {
        q(db, clean); // 문법 검사
        steps = buildSelectSteps(db, clean);
      } else if (['INSERT', 'UPDATE', 'DELETE'].includes(kind)) {
        steps = buildDmlSteps(db, clean, kind);
      } else {
        db.exec(clean);
        const t = q(db, "SELECT name AS 테이블 FROM sqlite_master WHERE type = 'table' ORDER BY name");
        steps = [{ label: '실행', title: `${kind} 실행 완료`, desc: '이 문장은 단계별 시각화 대상이 아니라 실행만 했어요. 현재 테이블 목록이에요.', body: tableHtml(t.columns, t.rows), hl: null, final: true }];
      }
    } catch (e) {
      let msg = e.message;
      if (/ROWNUM/i.test(msg)) msg += ' → SQLite에는 ROWNUM이 없어요. 맨 끝에 LIMIT N 을 쓰거나 ROW_NUMBER() OVER (...) 를 써 보세요.';
      else if (/\(\+\)|near "\+"/.test(msg) || /\(\+\)/.test(clean)) msg += ' → 오라클의 (+) 조인은 지원하지 않아요. LEFT JOIN ... ON 으로 바꿔 주세요.';
      sqlShowError('쿼리 오류', msg, 'sql-code');
      SQLV.raw = shown;
      $('#sql-query').innerHTML = hlSql(shown);
      return;
    }
    if (!steps.some(s => s.final)) steps[steps.length - 1].final = true;
    SQLV.steps = steps;
    SQLV.raw = shown;
    SQLV.kind = kind;
    $('#sql-order-ref').innerHTML = kind === 'SELECT'
      ? `작성 순서: SELECT → FROM → WHERE → GROUP BY → HAVING → ORDER BY &nbsp;|&nbsp; <b>SQL의 논리적 처리 순서 ↓</b>${minusNote}`
      : `<b>실행 과정 ↓</b>${minusNote}`;
    $('#sql-chips').innerHTML = steps.map((s, i) => `${i ? '<span class="chip-arrow">→</span>' : ''}<button class="chip" data-i="${i}"><span class="n">${i + 1}</span>${esc(s.label)}</button>`).join('');
    $$('#sql-chips .chip').forEach(c => c.addEventListener('click', () => sqlGo(+c.dataset.i)));
    setStatus(`SQL 기록 완료 · ${steps.length}단계`, 'ok', '', 'sql');
    sqlGo(0, false);
  } finally {
    db.close();
  }
}

function sqlGo(i, manual = true) {
  if (!SQLV.steps.length) return;
  i = Math.max(0, Math.min(SQLV.steps.length - 1, i));
  const moved = i !== SQLV.idx;
  SQLV.idx = i;
  const st = SQLV.steps[i];
  const raw = SQLV.raw;
  if (st.hl) {
    const [a, b] = st.hl;
    $('#sql-query').innerHTML = hlSql(raw.slice(0, a)) + '<mark>' + hlSql(raw.slice(a, b).trimEnd()) + '</mark>' + hlSql(raw.slice(a + raw.slice(a, b).trimEnd().length));
  } else {
    $('#sql-query').innerHTML = hlSql(raw);
  }
  const chips = $('#sql-chips');
  $$('.chip', chips).forEach((chip, index) => {
    const active = index === i;
    chip.classList.toggle('active', active);
    chip.classList.toggle('done', index < i);
    if (active) {
      chip.setAttribute('aria-current', 'step');
      const item = chip.getBoundingClientRect(), strip = chips.getBoundingClientRect();
      if (item.left < strip.left) chips.scrollLeft += item.left - strip.left - 8;
      if (item.right > strip.right) chips.scrollLeft += item.right - strip.right + 8;
    } else chip.removeAttribute('aria-current');
  });
  $('#sql-step-title').innerHTML = `<span class="snum">${i + 1}</span>${esc(st.title)}${st.final ? '<span class="final-badge">최종 결과</span>' : ''}`;
  $('#sql-step-desc').innerHTML = st.desc;
  $('#sql-step-body').innerHTML = st.body;
  $('.sql-step').scrollTop = 0;
  sqlNavState();
  if (manual && moved) announce(`SQL ${i + 1} / ${SQLV.steps.length}단계 · ${st.title}`);
}

function sqlNavState() {
  const n = SQLV.steps.length;
  $('#sql-prev').disabled = !n || SQLV.idx === 0;
  $('#sql-next').disabled = !n || SQLV.idx >= n - 1;
  $('#sql-stepno').textContent = n ? `${SQLV.idx + 1} / ${n} 단계 · ← → 키로도 이동` : '';
}

const SQL_KW = new Set(('SELECT FROM WHERE GROUP BY HAVING ORDER LIMIT OFFSET JOIN LEFT RIGHT FULL OUTER INNER CROSS NATURAL ON USING AS AND OR NOT IN IS NULL ' +
  'LIKE BETWEEN EXISTS DISTINCT ALL UNION INTERSECT EXCEPT MINUS CASE WHEN THEN ELSE END ASC DESC INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ' +
  'DROP ALTER WITH OVER PARTITION COUNT SUM AVG MIN MAX RANK DENSE_RANK ROW_NUMBER NVL NVL2 DECODE PRIMARY KEY INTEGER TEXT').split(' '));
function hlSql(s) {
  const re = /('(?:[^']|'')*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index));
    const t = m[0];
    if (m[1]) out += `<span class="q-str">${esc(t)}</span>`;
    else if (m[2]) out += `<span class="q-num">${t}</span>`;
    else if (SQL_KW.has(t.toUpperCase())) out += `<span class="q-kw">${t}</span>`;
    else out += esc(t);
    last = re.lastIndex;
  }
  return out + esc(s.slice(last));
}

if (typeof document !== 'undefined') initSql();
