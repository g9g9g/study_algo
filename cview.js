'use strict';
/* =====================================================================
 *  C 메모리 그림 — 스택 프레임(변수·주소) / malloc 블록 / 포인터 화살표
 * ===================================================================== */

const C_EXAMPLES = [
  { name: '포인터 기초 — swap 함수', stdin: '', code:
`#include <stdio.h>

void swap(int *a, int *b) {
    int temp = *a;
    *a = *b;
    *b = temp;
}

int main() {
    int x = 10, y = 20;
    swap(&x, &y);
    printf("x=%d, y=%d\\n", x, y);
    return 0;
}
` },
  { name: '배열과 포인터 연산 (정처기 단골)', stdin: '', code:
`#include <stdio.h>

int main() {
    int arr[5] = {10, 20, 30, 40, 50};
    int *p = arr;
    printf("%d\\n", *p);
    printf("%d\\n", *(p + 2));
    p++;
    printf("%d\\n", *p + 1);
    printf("%d\\n", p[2]);
    return 0;
}
` },
  { name: '버블 정렬', stdin: '', code:
`#include <stdio.h>

int main() {
    int a[5] = {5, 2, 9, 1, 6};
    int n = 5;
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {
                int t = a[j];
                a[j] = a[j + 1];
                a[j + 1] = t;
            }
        }
    }
    for (int i = 0; i < n; i++) printf("%d ", a[i]);
    return 0;
}
` },
  { name: '재귀 — 팩토리얼 (호출 스택)', stdin: '', code:
`#include <stdio.h>

int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

int main() {
    int r = fact(4);
    printf("%d\\n", r);
    return 0;
}
` },
  { name: 'static 변수 (정처기 단골)', stdin: '', code:
`#include <stdio.h>

int counter() {
    static int count = 0;
    int local = 0;
    count++;
    local++;
    return count * 10 + local;
}

int main() {
    for (int i = 0; i < 3; i++) {
        printf("%d\\n", counter());
    }
    return 0;
}
` },
  { name: '문자열 뒤집기 (char 배열)', stdin: '', code:
`#include <stdio.h>
#include <string.h>

int main() {
    char s[] = "HELLO";
    int n = strlen(s);
    for (int i = 0; i < n / 2; i++) {
        char t = s[i];
        s[i] = s[n - 1 - i];
        s[n - 1 - i] = t;
    }
    printf("%s\\n", s);
    return 0;
}
` },
  { name: '구조체 배열과 -> 연산자', stdin: '', code:
`#include <stdio.h>

struct Student {
    char name[8];
    int score;
};

int main() {
    struct Student s[3] = {{"Kim", 90}, {"Lee", 75}, {"Park", 85}};
    struct Student *p = s;
    int sum = 0;
    for (int i = 0; i < 3; i++) {
        sum += (p + i)->score;
    }
    printf("평균: %d\\n", sum / 3);
    return 0;
}
` },
  { name: '2차원 배열', stdin: '', code:
`#include <stdio.h>

int main() {
    int a[3][3] = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
    int sum = 0;
    for (int i = 0; i < 3; i++) {
        sum += a[i][i];
    }
    printf("대각선 합: %d\\n", sum);
    return 0;
}
` },
  { name: '연결 리스트 (malloc)', stdin: '', code:
`#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int data;
    struct Node *next;
} Node;

int main() {
    Node *head = NULL;
    for (int i = 3; i >= 1; i--) {
        Node *n = (Node *)malloc(sizeof(Node));
        n->data = i * 10;
        n->next = head;
        head = n;
    }
    for (Node *p = head; p != NULL; p = p->next) {
        printf("%d ", p->data);
    }
    return 0;
}
` },
  { name: 'switch 의 break 빠짐 (fall-through)', stdin: '', code:
`#include <stdio.h>

int main() {
    int n = 2, sum = 0;
    switch (n) {
        case 1: sum += 1;
        case 2: sum += 2;
        case 3: sum += 3;
            break;
        default: sum += 100;
    }
    printf("%d\\n", sum);
    return 0;
}
` },
  { name: '입력 받기 (scanf)', stdin: '5\n3 1 4 1 5', code:
`#include <stdio.h>

int main() {
    int n, x, total = 0;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &x);
        total += x;
    }
    printf("합계: %d, 평균: %.2f\\n", total, (double)total / n);
    return 0;
}
` },
];

function cRenderViz(st, prev) {
  const hex = CInterp.hex;
  // 이전 단계의 값 (주소 → 값) — 바뀐 칸 표시용
  const prevVals = new Map();
  const collect = (val, addr, map) => {
    if (!val) return;
    if (val.t === 'arr') val.items.forEach(it => collect(it.val, it.addr, map));
    else if (val.t === 'struct') val.fields.forEach(f => collect(f.val, f.addr, map));
    else map.set(addr, JSON.stringify(val));
  };
  if (prev) {
    prev.frames.forEach(f => f.vars.forEach(v => collect(v.val, v.addr, prevVals)));
    prev.heap.forEach(b => collect(b.val, b.addr, prevVals));
  }
  const changed = (addr, val) => !!prev && prevVals.get(addr) !== JSON.stringify(val);

  // 현재 함수의 인덱스 변수(i, j, …) → 배열 칸 표시
  const cur = st.frames[st.frames.length - 1];
  const ints = new Map();
  const pointers = new Map();
  if (cur) {
    cur.vars.forEach(v => { if (v.val.t === 'p' && v.val.k === 'int') ints.set(v.name, parseInt(v.val.v, 10)); });
    cur.vars.forEach(v => {
      if (v.val.t !== 'arr' || v.val.items[0]?.val.t === 'arr') return;
      const m = {};
      for (const [n, x] of ints) if (PTR_RE.test(n) && x >= 0 && x < v.val.items.length) (m[x] = m[x] || []).push(n);
      pointers.set(v.addr, m);
    });
  }
  let focus = null;
  for (const [a, b] of CELL_PAIRS) if (ints.has(a) && ints.has(b)) { focus = [ints.get(a), ints.get(b)]; break; }

  const val = (v, addr, opts = {}) => {
    if (!v) return '';
    if (v.t === 'p') return `<span class="pv k-${esc(v.k)}">${esc(v.v)}</span>`;
    if (v.t === 'ptr') return `<span class="ref-dot" data-ptr="${v.addr}" title="${v.hex} 를 가리킴"></span><span class="hex">${v.hex}</span>`;
    if (v.t === 'struct') {
      return '<table class="kv">' + v.fields.map(f => {
        const ch = f.val.t !== 'arr' && f.val.t !== 'struct' && changed(f.addr, f.val);
        return `<tr data-addr="${f.addr}" class="${ch ? 'changed' : ''}"><td class="k">.${esc(f.name)}</td><td>${val(f.val, f.addr)}</td></tr>`;
      }).join('') + '</table>';
    }
    if (v.t === 'arr') {
      const first = v.items[0]?.val;
      if (first && first.t === 'arr') {
        const ncol = Math.max(...v.items.map(r => r.val.items.length));
        let h = '<table class="matrix"><tr><th></th>' + Array.from({ length: ncol }, (_, c) => `<th>${c}</th>`).join('') + '</tr>';
        v.items.forEach((row, r) => {
          h += `<tr><th>${r}</th>` + row.val.items.map((c, k) => {
            const fc = opts.top && focus && focus[0] === r && focus[1] === k;
            return `<td data-addr="${c.addr}" class="${changed(c.addr, c.val) ? 'changed' : ''} ${fc ? 'focus' : ''}">${val(c.val, c.addr)}</td>`;
          }).join('') + '</tr>';
        });
        return h + '</table>';
      }
      if (first && first.t === 'struct') {
        return '<div class="sarr">' + v.items.map((it, i) => `<div class="srow"><span class="sidx">[${i}]</span>${val(it.val, it.addr)}</div>`).join('') + '</div>';
      }
      const ptr = opts.top ? (pointers.get(addr) || {}) : {};
      let h = '<div class="arr">' + v.items.map((it, i) => {
        const p = ptr[i];
        return `<div class="cell ${changed(it.addr, it.val) ? 'changed' : ''} ${p ? 'pointed' : ''}" data-addr="${it.addr}">` +
          `<div class="idx">${i}</div><div class="cv">${val(it.val, it.addr)}</div>` +
          (p ? `<div class="ptr">${p.map(esc).join(',')}</div>` : '') + '</div>';
      }).join('') + (v.len > v.items.length ? `<div class="more">… +${v.len - v.items.length}</div>` : '') + '</div>';
      if (v.isChar) {
        const chars = [];
        for (const it of v.items) { if (it.val.t !== 'p' || it.val.n === undefined || it.val.n === 0) break; chars.push(it.val.n); }
        h += `<div class="strline">문자열로 읽으면: <code>"${esc(new TextDecoder().decode(Uint8Array.from(chars.map(c => c & 255))))}"</code></div>`;
      }
      return h;
    }
    return '';
  };

  let fh = '<div class="vcol frames"><div class="colhead">스택 · 함수 호출마다 프레임 (위 → 아래로 호출)</div>';
  st.frames.forEach((f, fi) => {
    const isCur = fi === st.frames.length - 1;
    const title = f.name === '전역' ? '🌐 전역 변수' : '🔧 ' + esc(f.name) + '()';
    fh += `<div class="frame ${isCur && f.name !== '전역' ? 'current' : ''}"><div class="fname">${title}${isCur && f.name !== '전역' ? '<span class="badge">실행 중</span>' : ''}</div>`;
    let rows = f.vars.map(v => {
      const scalar = v.val.t === 'p' || v.val.t === 'ptr';
      const ch = scalar && changed(v.addr, v.val);
      return `<tr data-addr="${v.addr}" class="${ch ? 'changed' : ''}"><td class="vn"><span class="vt">${esc(v.type)}${v.static ? ' <b>static</b>' : ''}</span> ${esc(v.name)}<div class="vaddr">${hex(v.addr)}</div></td><td class="vv">${val(v.val, v.addr, { top: isCur })}</td></tr>`;
    }).join('');
    if (isCur && st.event === 'return' && st.ret) rows += `<tr class="retrow"><td class="vn">반환값</td><td class="vv">${val(st.ret)}</td></tr>`;
    fh += rows ? `<table class="vars">${rows}</table>` : '<div class="novars">(변수 없음)</div>';
    fh += '</div>';
  });
  fh += '</div>';

  let hh = '<div class="vcol heap"><div class="colhead">힙 (malloc) · 문자열 상수</div>';
  if (!st.heap.length) hh += '<div class="novars">(없음 — malloc 으로 만든 메모리가 여기에 나타나요)</div>';
  for (const b of st.heap) {
    const isNew = prev && !prev.heap.some(x => x.addr === b.addr);
    hh += `<div class="hobj ${isNew ? 'new' : ''} ${b.ro ? 'ro' : ''}"><div class="htitle">${esc(b.label)} <span class="hid">${hex(b.addr)}</span></div>${val(b.val, b.addr)}</div>`;
  }
  hh += '</div>';

  const viz = $('#py-viz');
  const keep = [viz.scrollLeft, viz.scrollTop];
  viz.innerHTML = `<div class="viz-inner"><svg class="arrows"></svg>${fh}${hh}</div>`;
  viz.scrollLeft = keep[0]; viz.scrollTop = keep[1];
  requestAnimationFrame(cDrawArrows);
}

function cDrawArrows() {
  const inner = $('#py-viz .viz-inner');
  if (!inner) return;
  const svg = inner.querySelector('svg.arrows');
  const base = inner.getBoundingClientRect();
  svg.setAttribute('width', inner.scrollWidth);
  svg.setAttribute('height', inner.scrollHeight);
  let paths = '';
  inner.querySelectorAll('[data-ptr]').forEach(dot => {
    const cands = [...inner.querySelectorAll(`[data-addr="${dot.dataset.ptr}"]`)];
    if (!cands.length) { dot.classList.add('dangling'); dot.title += ' (가리키는 곳이 화면에 없음)'; return; }
    let best = cands[0], bestA = Infinity;
    for (const c of cands) { const r = c.getBoundingClientRect(); const ar = r.width * r.height; if (ar < bestA) { bestA = ar; best = c; } }
    const a = dot.getBoundingClientRect(), b = best.getBoundingClientRect();
    const x1 = a.left + a.width / 2 - base.left, y1 = a.top + a.height / 2 - base.top;
    if (b.left > a.right + 20) {
      const x2 = b.left - base.left - 3, y2 = b.top - base.top + Math.min(16, b.height / 2);
      const dx = Math.max(45, Math.abs(x2 - x1) / 2);
      paths += `<path d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}"/>`;
    } else {
      const above = b.bottom < a.top + 4;
      const x2 = b.left + Math.min(b.width / 2, 30) - base.left;
      const y2 = (above ? b.bottom + 2 : b.top - 2) - base.top;
      paths += `<path d="M${x1},${y1} C${x1 + 70},${y1} ${x2},${y2 + (above ? 50 : -50)} ${x2},${y2}"/>`;
    }
  });
  svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#6366f1" stroke="none"/></marker></defs>' +
    paths.replace(/<path d/g, '<path marker-end="url(#ah)" d');
}
