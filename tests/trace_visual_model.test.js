'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = vm.createContext({ TextEncoder, TextDecoder });
for (const file of ['trace-model.js', 'trace-adapters.js', 'cinterp.js', 'trace-visual-model.js', 'trace-visual-layout.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const { normalizeTrace, visualModel: V, visualLayout: L } = context.CodeVisualizer;
const plain = value => JSON.parse(JSON.stringify(value));

// ---------- raw engine fixtures ----------
const int = v => ({ t: 'p', k: 'int', v: String(v) });
const none = text => ({ t: 'p', k: 'NoneType', v: text });
const ref = id => ({ t: 'r', id });
const obj = (tn, attrs) => ({ k: 'obj', tn, attrs, len: attrs.length });
const list = (items, kind = 'list') => ({ k: kind, tn: kind, items, len: items.length });
const rawStep = (frames, heap = []) => ({ line: 1, event: 'line', out: 0, frames, heap });

function only(language, raw) {
  const trace = normalizeTrace(language, { steps: [raw] });
  return trace.steps[0];
}

function cTrace(code) {
  const raw = vm.runInContext(`CInterp.trace(${JSON.stringify(code)}, '', 3000)`, context);
  assert.equal(raw.ok, true, raw.error?.msg);
  return normalizeTrace('c', raw);
}
// Last line snapshot inside main (its `return` step no longer lists locals).
const mainEnd = trace => trace.steps.filter(step => step.event === 'line' && step.frames.at(-1)?.name === 'main').at(-1);

function structureOf(step, kind, name) {
  const candidates = V.structureCandidates(step);
  const candidate = candidates.find(item => item.kind === kind && (!name || item.name === name));
  assert.ok(candidate, 'candidate ' + kind + ' ' + (name ?? '') + ' in ' + JSON.stringify(plain(candidates)));
  return V.buildStructure(step, candidate);
}

//        2
//       / \
//      1   3
//           \
//            4
const TREE_TOPOLOGY = {
  kind: 'tree',
  nodes: ['2', '1', '3', '4'],
  edges: [[0, 1, 'left', 'main'], [0, 2, 'right', 'main'], [2, 3, 'right', 'main']],
  ends: [[1, 'left', 'null'], [1, 'right', 'null'], [2, 'left', 'null'], [3, 'left', 'null'], [3, 'right', 'null']]
};

function pyTree(nullText = 'None', tn = 'Node') {
  const node = (v, l, r) => obj(tn, [['val', int(v)], ['left', l ?? none(nullText)], ['right', r ?? none(nullText)]]);
  return [[1, node(2, ref(2), ref(3))], [2, node(1)], [3, node(3, null, ref(4))], [4, node(4)]];
}

test('the same binary tree has the same topology in Python, Java and C', () => {
  const py = only('py', rawStep([{ fid: 1, name: '전역', vars: [['root', ref(1)]] }], pyTree()));
  const java = only('java', rawStep([{ fid: '1:main', name: 'Main.main', vars: [['root', ref(1)]] }], pyTree('null')));
  const c = mainEnd(cTrace(`#include <stdlib.h>
typedef struct Node { int val; struct Node *left; struct Node *right; } Node;
Node *mk(int v) { Node *n = malloc(sizeof(Node)); n->val = v; n->left = NULL; n->right = NULL; return n; }
int main() {
  Node *root = mk(2);
  root->left = mk(1);
  root->right = mk(3);
  root->right->right = mk(4);
  return 0;
}`));
  for (const step of [py, java, c]) {
    assert.deepEqual(plain(V.topology(structureOf(step, 'tree', 'root'))), TREE_TOPOLOGY);
  }
  // Layout: in-order columns, depth rows.
  const structure = structureOf(py, 'tree', 'root');
  const pos = L.tree(structure).pos;
  const [n2, n1, n3, n4] = structure.nodes.map(node => pos.get(node.key));
  assert.ok(n1.x < n2.x && n2.x < n3.x && n3.x < n4.x);
  assert.ok(n2.y < n1.y && n1.y === n3.y && n3.y < n4.y);
});

const LIST_TOPOLOGY = {
  kind: 'list',
  nodes: ['1', '2', '3'],
  edges: [[0, 1, 'next', 'main'], [1, 2, 'next', 'main'], [1, 0, 'prev', 'main'], [2, 1, 'prev', 'main']],
  ends: [[2, 'next', 'null'], [0, 'prev', 'null']]
};

function pyList(nullText = 'None') {
  const node = (v, prev, next) => obj('Node', [['val', int(v)], ['prev', prev ?? none(nullText)], ['next', next ?? none(nullText)]]);
  return [[1, node(1, null, ref(2))], [2, node(2, ref(1), ref(3))], [3, node(3, ref(2), null)]];
}

test('the same doubly linked list has the same topology in Python, Java and C', () => {
  const py = only('py', rawStep([{ fid: 1, name: '전역', vars: [['head', ref(1)], ['cur', ref(3)]] }], pyList()));
  const java = only('java', rawStep([{ fid: '1:main', name: 'Main.main', vars: [['head', ref(1)], ['cur', ref(3)]] }], pyList('null')));
  const c = mainEnd(cTrace(`#include <stdlib.h>
struct Node { int val; struct Node *prev; struct Node *next; };
int main() {
  struct Node *head = NULL, *tail = NULL;
  for (int i = 1; i <= 3; i++) {
    struct Node *n = malloc(sizeof(struct Node));
    n->val = i; n->prev = tail; n->next = NULL;
    if (tail) tail->next = n; else head = n;
    tail = n;
  }
  struct Node *cur = tail;
  return 0;
}`));
  for (const step of [py, java, c]) {
    const structure = structureOf(step, 'list', 'head');
    assert.deepEqual(plain(V.topology(structure)), LIST_TOPOLOGY);
    // `cur` labels the last node; the root is labelled by its own variable.
    const last = structure.nodes.at(-1).key;
    assert.ok(structure.pointers.get(last).includes('cur'));
    assert.ok(structure.pointers.get(structure.rootKey).includes('head'));
  }
});

test('numeric link fields, empty nodes and prev-only lists', () => {
  // `next` as an array index is not a link, even when it is 0.
  const indexList = only('py', rawStep([{ fid: 1, name: '전역', vars: [['n', ref(1)]] }],
    [[1, obj('Item', [['val', int(5)], ['next', int(0)]])]]));
  assert.equal(V.structureCandidates(indexList).length, 0);

  // A node whose links are all null is offered only as an explicit (single) choice.
  const empty = only('java', rawStep([{ fid: '1:main', name: 'Main.main', vars: [['t', ref(1)]] }],
    [[1, obj('TreeNode', [['val', int(1)], ['left', none('null')], ['right', none('null')]])]]));
  const [candidate] = V.structureCandidates(empty);
  assert.equal(candidate.single, true);
  assert.equal(V.buildStructure(empty, candidate).nodes.length, 1);

  // Only prev: traversal follows prev and says so.
  const back = only('py', rawStep([{ fid: 1, name: '전역', vars: [['tail', ref(2)]] }], [
    [1, obj('N', [['val', int(1)], ['prev', none('None')]])],
    [2, obj('N', [['val', int(2)], ['prev', ref(1)]])]
  ]));
  const structure = structureOf(back, 'list');
  assert.equal(structure.direction, 'prev');
  assert.deepEqual(plain(structure.nodes.map(node => node.label)), ['2', '1']);
});

test('records that support both shapes offer both, and links must be record links', () => {
  const both = only('py', rawStep([{ fid: 1, name: '전역', vars: [['x', ref(1)]] }], [
    [1, obj('N', [['val', int(1)], ['left', ref(2)], ['next', ref(2)]])],
    [2, obj('N', [['val', int(2)], ['left', none('None')], ['next', none('None')]])]
  ]));
  assert.deepEqual(plain(V.structureCandidates(both).map(item => item.kind)), ['tree', 'list']);

  const toList = only('py', rawStep([{ fid: 1, name: '전역', vars: [['x', ref(1)]] }], [
    [1, obj('N', [['left', ref(2)]])], [2, list([int(1)])]
  ]));
  assert.equal(V.structureCandidates(toList).length, 0);
});

test('cyclic lists and shared children are drawn once with extra edges', () => {
  const cycle = only('py', rawStep([{ fid: 1, name: '전역', vars: [['head', ref(1)]] }], [
    [1, obj('N', [['val', int(1)], ['next', ref(2)]])],
    [2, obj('N', [['val', int(2)], ['next', ref(3)]])],
    [3, obj('N', [['val', int(3)], ['next', ref(1)]])]
  ]));
  const ring = structureOf(cycle, 'list');
  assert.equal(ring.nodes.length, 3);
  assert.deepEqual(plain(ring.edges.at(-1)), { from: 'object:3', to: 'object:1', field: 'next', slot: 0, kind: 'next', extra: true });

  const shared = only('py', rawStep([{ fid: 1, name: '전역', vars: [['root', ref(1)]] }], [
    [1, obj('T', [['val', int(1)], ['left', ref(2)], ['right', ref(3)]])],
    [2, obj('T', [['val', int(2)], ['left', none('None')], ['right', ref(4)]])],
    [3, obj('T', [['val', int(3)], ['left', ref(4)], ['right', none('None')]])],
    [4, obj('T', [['val', int(4)], ['left', none('None')], ['right', none('None')]])]
  ]));
  const dag = structureOf(shared, 'tree');
  assert.equal(dag.nodes.length, 4);
  assert.equal(dag.edges.filter(edge => edge.to === 'object:4').length, 2);
  assert.equal(dag.edges.filter(edge => edge.extra).length, 1);
  assert.ok(L.tree(dag).pos.size === 4);
});

test('n-ary children, truncated children and unresolved links', () => {
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['root', ref(1)]] }], [
    [1, obj('T', [['name', { t: 'p', k: 'str', v: "'a'" }], ['children', ref(2)]])],
    [2, { k: 'list', tn: 'list', items: [ref(3), ref(4), ref(9)], len: 5 }],
    [3, obj('T', [['name', { t: 'p', k: 'str', v: "'b'" }], ['children', ref(5)]])],
    [4, obj('T', [['name', { t: 'p', k: 'str', v: "'c'" }], ['children', ref(5)]])],
    [5, list([])]
  ]));
  const tree = structureOf(step, 'tree');
  assert.deepEqual(plain(V.topology(tree)), {
    kind: 'tree', nodes: ["'a'", "'b'", "'c'"],
    edges: [[0, 1, 'children[0]', 'main'], [0, 2, 'children[1]', 'main']],
    ends: [[0, 'children', 'omitted'], [0, 'children[2]', 'unresolved']]
  });
  const pos = L.tree(tree).pos;
  const [a, b, c] = tree.nodes.map(node => pos.get(node.key));
  assert.equal(a.x, (b.x + c.x) / 2);
});

test('C: one address holding an array, its first struct and the struct field picks the record', () => {
  const step = mainEnd(cTrace(`#include <stdio.h>
struct Node { int val; struct Node *next; };
int main() {
  struct Node pool[3];
  for (int i = 0; i < 3; i++) { pool[i].val = i + 1; pool[i].next = i < 2 ? &pool[i + 1] : NULL; }
  struct Node *head = &pool[0];
  return 0;
}`));
  const structure = structureOf(step, 'list', 'head');
  assert.deepEqual(plain(structure.nodes.map(node => node.label)), ['1', '2', '3']);

  // Two different records at the same address are ambiguous, not guessed.
  const address = { addr: 64, val: { t: 'struct', tn: 'struct A', fields: [{ name: 'val', addr: 64, val: int(1) }] } };
  const clash = only('c', rawStep([{ fid: 1, name: 'main', vars: [
    { name: 'a', type: 'struct A', addr: 64, val: address.val },
    { name: 'b', type: 'struct B', addr: 64, val: { t: 'struct', tn: 'struct B', fields: [{ name: 'val', addr: 64, val: int(2) }] } },
    { name: 'p', type: 'struct A *', addr: 80, val: { t: 'struct', tn: 'struct H', fields: [
      { name: 'val', addr: 80, val: int(0) }, { name: 'next', addr: 84, val: { t: 'ptr', addr: 64, hex: '0x40' } }] } }
  ] }]));
  const state = V.resolveRecord(clash.frames[0].vars[2].value.fields[1].value, context.CodeVisualizer.model.index(clash)).state;
  assert.equal(state, 'ambiguous');
  const ends = structureOf(clash, 'list', 'p').ends;
  assert.equal(ends[0].state, 'ambiguous');
});

// ---------- graphs ----------
const edgeSet = graph => graph.edges.map(edge => [
  graph.vertices.find(item => item.id === edge.from).label,
  graph.vertices.find(item => item.id === edge.to).label, edge.count, edge.weight ?? null]);
const GRAPH_EDGES = [['0', '1', 1, null], ['0', '2', 1, null], ['1', '2', 1, null], ['2', '0', 1, null]];

function graphOf(step, mode, name) {
  const candidates = V.graphCandidates(step);
  const candidate = candidates.find(item => item.mode === mode && (!name || item.name === name));
  assert.ok(candidate, mode + ' in ' + JSON.stringify(plain(candidates)));
  return V.buildGraph(step, candidate);
}

test('the same graph from Python dict/list, Java Map/List/array and C arrays', () => {
  const py = only('py', rawStep([{ fid: 1, name: '전역', vars: [['graph', ref(1)], ['adj', ref(2)]] }], [
    [1, { k: 'dict', tn: 'dict', len: 3, pairs: [[int(0), ref(3)], [int(1), ref(4)], [int(2), ref(5)]] }],
    [2, list([ref(3), ref(4), ref(5)])],
    [3, list([int(1), int(2)])], [4, list([int(2)])], [5, list([int(0)])]
  ]));
  assert.deepEqual(plain(edgeSet(graphOf(py, 'map', 'graph'))), GRAPH_EDGES);
  assert.deepEqual(plain(edgeSet(graphOf(py, 'list', 'adj'))), GRAPH_EDGES);

  const java = only('java', rawStep([{ fid: '1:main', name: 'Main.main', vars: [['g', ref(1)], ['m', ref(6)]] }], [
    [1, { k: 'dict', tn: 'HashMap', label: 'HashMap', len: 3, pairs: [[int(0), ref(3)], [int(1), ref(4)], [int(2), ref(5)]] }],
    [3, { k: 'list', tn: 'ArrayList', items: [int(1), int(2)], len: 2 }],
    [4, { k: 'list', tn: 'ArrayList', items: [int(2)], len: 1 }],
    [5, { k: 'list', tn: 'ArrayList', items: [int(0)], len: 1 }],
    [6, { k: 'list', tn: 'int[][]', items: [ref(7), ref(8), ref(9)], len: 3 }],
    [7, { k: 'list', tn: 'int[]', items: [int(0), int(1), int(1)], len: 3 }],
    [8, { k: 'list', tn: 'int[]', items: [int(0), int(0), int(1)], len: 3 }],
    [9, { k: 'list', tn: 'int[]', items: [int(1), int(0), int(0)], len: 3 }]
  ]));
  assert.deepEqual(plain(edgeSet(graphOf(java, 'map', 'g'))), GRAPH_EDGES);
  assert.deepEqual(plain(edgeSet(graphOf(java, 'matrix', 'm'))), GRAPH_EDGES);

  const c = mainEnd(cTrace(`#include <stdlib.h>
struct E { int to; struct E *next; };
int main() {
  int adj[3][3] = {{0, 1, 1}, {0, 0, 1}, {1, 0, 0}};
  struct E *head[3] = {NULL, NULL, NULL};
  int from[4] = {0, 0, 1, 2}, to[4] = {2, 1, 2, 0};
  for (int k = 0; k < 4; k++) {
    struct E *e = malloc(sizeof(struct E));
    e->to = to[k]; e->next = head[from[k]]; head[from[k]] = e;
  }
  return 0;
}`));
  assert.deepEqual(plain(edgeSet(graphOf(c, 'matrix', 'adj'))), GRAPH_EDGES);
  // Linked rows exist only as an explicit choice.
  const linked = V.graphCandidates(c).find(item => item.name === 'head');
  assert.equal(linked.mode, 'linked');
  assert.equal(linked.explicit, true);
  assert.deepEqual(plain(edgeSet(V.buildGraph(c, linked))), GRAPH_EDGES);
});

test('square 0/1 grids offer matrix first, then list; names only reorder', () => {
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['grid', ref(1)], ['adj', ref(4)]] }], [
    [1, list([ref(2), ref(3)])], [2, list([int(0), int(1)])], [3, list([int(1), int(0)])],
    [4, list([ref(5), ref(6)])], [5, list([int(1)])], [6, list([])]
  ]));
  const candidates = V.graphCandidates(step);
  assert.deepEqual(plain(candidates.map(item => item.name + ':' + item.mode)), ['adj:list', 'grid:matrix', 'grid:list']);
  const matrix = graphOf(step, 'matrix', 'grid');
  assert.equal(matrix.symmetric, true);
  assert.equal(V.undirectedEdges(matrix).length, 1);
});

test('weights, asymmetry, isolated vertices, self loops, duplicates, truncation and range', () => {
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['w', ref(1)], ['g', ref(5)], ['cut', ref(10)]] }], [
    [1, list([ref(2), ref(3), ref(4)])],
    [2, list([int(0), int(5), int(0)])], [3, list([int(0), int(0), int(0)])], [4, list([int(2), { t: 'p', k: 'bool', v: 'True' }, int(0)])],
    [5, list([ref(6), ref(7), ref(8), ref(9)])],
    [6, list([int(0), int(1), int(1)])], [7, list([])], [8, list([int(7), int(-1)])], [9, list([])],
    [10, { k: 'list', tn: 'list', items: [ref(11)], len: 2 }],
    [11, { k: 'list', tn: 'list', items: [int(1)], len: 2 }]
  ]));
  const weighted = graphOf(step, 'matrix', 'w');
  assert.deepEqual(plain(edgeSet(weighted)), [['0', '1', 1, '5'], ['2', '0', 1, '2'], ['2', '1', 1, null]]);
  assert.equal(weighted.weighted, true);
  assert.equal(weighted.symmetric, false);

  const g = graphOf(step, 'list', 'g');
  assert.deepEqual(plain(edgeSet(g)), [['0', '0', 1, null], ['0', '1', 2, null]]);
  assert.equal(g.notes.outOfRange, 2);
  assert.equal(g.vertices.length, 4);

  const cut = graphOf(step, 'list', 'cut');
  assert.equal(cut.notes.partial, true);
  assert.equal(cut.vertices.length, 2);
  assert.equal(cut.vertices[0].partial, true);
  assert.equal(cut.vertices[1].partial, true);
  assert.equal(cut.vertices[1].source, null);
});

test('map graphs compare keys with their types and include neighbor-only vertices', () => {
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['graph', ref(1)], ['visited', ref(3)], ['node', int(1)]] }], [
    [1, { k: 'dict', tn: 'dict', len: 2, pairs: [[int(1), ref(2)], [{ t: 'p', k: 'str', v: "'1'" }, ref(2)]] }],
    [2, list([int(9)])],
    [3, { k: 'set', tn: 'set', items: [int(1)], len: 1 }]
  ]));
  const graph = graphOf(step, 'map', 'graph');
  assert.deepEqual(plain(graph.vertices.map(item => item.id)), ['int:1', "str:'1'", 'int:9']);
  assert.equal(graph.vertices[2].source, null);
  const marks = V.graphMarks(step, graph);
  assert.equal(marks.get('int:1').visited, true);
  assert.deepEqual(plain(marks.get('int:1').names), ['node']);
});

test('non-graph values are not graph candidates', () => {
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['arr', ref(1)], ['words', ref(2)], ['n', int(3)]] }], [
    [1, list([int(1), int(2)])], [2, list([ref(3)])], [3, list([{ t: 'p', k: 'str', v: "'x'" }])]
  ]));
  assert.equal(V.graphCandidates(step).length, 0);
});

test('layouts: circle positions are stable and the caches are bounded LRUs', () => {
  const a = L.circle(['int:0', 'int:1', 'int:2']);
  const b = L.circle(['int:0', 'int:1', 'int:2']);
  assert.deepEqual([...a.pos.values()], [...b.pos.values()]);
  let made = 0;
  const layouts = L.createLayoutCache(2);
  layouts('x', () => ++made);
  layouts('x', () => ++made);
  layouts('y', () => ++made);
  layouts('z', () => ++made);
  layouts('x', () => ++made);
  assert.equal(made, 4);
  const cache = V.createCache(2);
  cache.set(1, 'a'); cache.set(2, 'b'); cache.get(1); cache.set(3, 'c');
  assert.equal(cache.get(2), undefined);
  assert.equal(cache.get(1), 'a');
  assert.equal(cache.size, 2);
});

test('structure traversal stops at the node limit and reports what it left out', () => {
  const heap = [];
  for (let i = 1; i <= 20; i++) heap.push([i, obj('N', [['val', int(i)], ['next', i < 20 ? ref(i + 1) : none('None')]])]);
  const step = only('py', rawStep([{ fid: 1, name: '전역', vars: [['head', ref(1)]] }], heap));
  const [candidate] = V.structureCandidates(step);
  const structure = V.buildStructure(step, candidate, undefined, { ...V.LIMITS, nodes: 5 });
  assert.equal(structure.nodes.length, 5);
  assert.equal(structure.ends.at(-1).state, 'omitted');
  const changes = V.structureChanges(V.buildStructure(step, candidate), structure);
  assert.equal(changes.size, 0);
});

test('array queues with front/rear indices only mark the live window', () => {
  const cArray = values => ({ t: 'arr', len: values.length, et: 'int', items: values.map((v, i) => ({ addr: 400 + i * 4, val: int(v) })) });
  const row = values => ({ t: 'arr', len: values.length, et: 'int', items: values.map(v => ({ val: int(v) })) });
  const step = (front, rear, queue) => only('c', rawStep([{ fid: 1, name: 'main', vars: [
    { name: 'adj', addr: 100, val: { t: 'arr', len: 4, items: [0, 1, 2, 3].map(() => ({ val: row([0, 1, 1, 1]) })) } },
    { name: 'queue', addr: 400, val: cArray(queue) },
    { name: 'front', addr: 500, val: int(front) },
    { name: 'rear', addr: 504, val: int(rear) }
  ] }]));
  const queued = s => {
    const graph = graphOf(s, 'matrix', 'adj');
    return [...V.graphMarks(s, graph)].filter(([, mark]) => mark.queued).map(([id]) => id).sort();
  };
  // queue[rear++] = v / cur = queue[front++]: [front, rear)
  assert.deepEqual(plain(queued(step(1, 3, [0, 1, 2, 3]))), ['int:1', 'int:2']);
  // queue[++rear] with front = rear = -1 at the start: (front, rear]
  assert.deepEqual(plain(queued(step(-1, 1, [0, 3, 2, 1]))), ['int:0', 'int:3']);
  // circular: front > rear wraps around
  assert.deepEqual(plain(queued(step(3, 1, [2, 0, 0, 1]))), ['int:1', 'int:2']);
  // without index variables the whole container counts
  const plainQueue = only('py', rawStep([{ fid: 1, name: '전역', vars: [['adj', ref(1)], ['q', ref(4)]] }], [
    [1, list([ref(2), ref(3)])], [2, list([int(1)])], [3, list([int(0)])], [4, list([int(0), int(1)], 'list')]
  ]));
  const graph = graphOf(plainQueue, 'list', 'adj');
  assert.equal([...V.graphMarks(plainQueue, graph).values()].filter(mark => mark.queued).length, 2);
});
