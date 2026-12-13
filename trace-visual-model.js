'use strict';

globalThis.CodeVisualizer ??= {};
// Structure (tree / linked list) and graph analysis over one normalized Step.
// Pure functions only: no DOM, no engine payloads. Everything is bounded by LIMITS.
CodeVisualizer.visualModel = (() => {
  const { index, sameValue, summarize } = CodeVisualizer.model;
  const LIMITS = { nodes: 300, vertices: 400, chain: 400, candidates: 40 };
  const TREE_FIELDS = ['left', 'right'];
  const LIST_FIELDS = ['next', 'prev'];
  const LABEL_FIELDS = /^(val|value|data|key|item|id|name|v|x)$/;
  const GRAPH_NAME = /graph|adj|edge|^g$|^gr$|matrix|neighbo/i;

  const isRecord = value => value?.tag === 'record';
  const isSequence = value => value?.tag === 'sequence';
  const isNull = value => value?.tag === 'scalar' && value.kind === 'NoneType';
  // Values that stand for "a link we cannot see": uninitialized C memory, Java's
  // object cap marker, or values the engine did not store.
  const isUnknown = value => value?.tag === 'opaque' ||
    (value?.tag === 'scalar' && (value.kind === 'garbage' || (value.kind === 'func' && value.text === '…')));
  const isLinkish = value => value?.tag === 'reference' || value?.tag === 'pointer' || isNull(value) || isUnknown(value);
  const field = (record, name) => record.fields.find(item => item.name === name);
  const truncated = value => value.length !== undefined && value.items.length < value.length;

  // ---------- link resolution ----------

  /** -> { state: 'ok', record, key } | { state: 'null' | 'unresolved' | 'ambiguous' | 'invalid' } */
  function resolveRecord(value, lookup, inlineKey) {
    if (!value) return { state: 'unresolved' };
    if (isNull(value)) return { state: 'null' };
    if (isUnknown(value)) return { state: 'unresolved' };
    if (value.tag === 'reference') {
      const target = lookup.heap.get(value.targetId)?.value;
      if (!target) return { state: 'unresolved' };
      return isRecord(target) ? { state: 'ok', record: target, key: value.targetId } : { state: 'invalid' };
    }
    if (value.tag === 'pointer') {
      const all = lookup.addresses.get(value.address);
      if (!all?.length) return { state: 'unresolved' };
      // The same C address can hold an array, its first element, and a struct whose
      // first field lives there too; only records are link targets.
      const records = [];
      for (const item of all) if (isRecord(item) && !records.some(other => sameValue(other, item))) records.push(item);
      if (!records.length) return { state: 'invalid' };
      if (records.length > 1) return { state: 'ambiguous' };
      return { state: 'ok', record: records[0], key: 'address:' + value.address };
    }
    if (isRecord(value)) return { state: 'ok', record: value, key: inlineKey };
    return { state: 'invalid' };
  }

  function resolveSequence(value, lookup) {
    if (!value) return undefined;
    if (value.tag === 'reference') {
      const target = lookup.heap.get(value.targetId)?.value;
      return isSequence(target) ? target : undefined;
    }
    if (value.tag === 'pointer') {
      return lookup.addresses.get(value.address)?.find(isSequence);
    }
    return isSequence(value) ? value : undefined;
  }

  function resolveMapping(value, lookup) {
    if (value?.tag === 'reference') {
      const target = lookup.heap.get(value.targetId)?.value;
      return target?.tag === 'mapping' ? target : undefined;
    }
    return value?.tag === 'mapping' ? value : undefined;
  }

  // ---------- binding scan ----------

  /** Current frame first, then global/static frames, then the outer call frames (innermost first). */
  function bindings(step) {
    const frames = step.frames;
    const calls = frames.filter(frame => frame.kind === 'call');
    const current = calls.at(-1);
    const ordered = [];
    if (current) ordered.push([current, 'current']);
    for (const frame of frames) if (frame.kind !== 'call') ordered.push([frame, 'global']);
    for (let i = calls.length - 2; i >= 0; i--) ordered.push([calls[i], 'outer']);
    const list = [];
    for (const [frame, scope] of ordered) {
      for (const binding of frame.vars) {
        if (binding.name === 'this' || binding.name === 'self') continue;
        list.push({ frame, scope, binding, slot: frame.name + '/' + binding.name,
          inlineKey: binding.address === undefined ? 'path:' + frame.id + '/' + binding.name : 'address:' + binding.address });
      }
    }
    return list;
  }

  // ---------- (a) trees and linked lists ----------

  /** Which structure kinds a record supports, and whether a link was confirmed. */
  function recordShape(record, lookup) {
    const linkState = names => {
      let present = 0, confirmed = 0;
      for (const name of names) {
        const item = field(record, name);
        if (!item) continue;
        present++;
        // A number (even 0) or an index field is never a link.
        const state = isLinkish(item.value) ? resolveRecord(item.value, lookup).state : 'invalid';
        if (state === 'invalid') return { present, confirmed, invalid: true };
        if (state === 'ok') confirmed++;
      }
      return { present, confirmed, invalid: false };
    };
    const shapes = [];
    const tree = linkState(TREE_FIELDS);
    const children = field(record, 'children');
    let child = { present: 0, confirmed: 0, invalid: false };
    if (children) {
      const sequence = isNull(children.value) ? null : resolveSequence(children.value, lookup);
      if (isNull(children.value)) child = { present: 1, confirmed: 0, invalid: false };
      else if (sequence && sequence.items.every(item => (isLinkish(item.value) || isRecord(item.value)) &&
          resolveRecord(item.value, lookup, 'inline').state !== 'invalid')) {
        const confirmed = sequence.items.filter(item => resolveRecord(item.value, lookup, 'inline').state === 'ok').length;
        child = { present: 1, confirmed, invalid: false };
      } else {
        child = { present: 1, confirmed: 0, invalid: true };
      }
    }
    if (tree.present + child.present && !tree.invalid && !child.invalid) {
      shapes.push({ kind: 'tree', confirmed: tree.confirmed + child.confirmed });
    }
    const list = linkState(LIST_FIELDS);
    if (list.present && !list.invalid) {
      shapes.push({ kind: 'list', direction: field(record, 'next') ? 'next' : 'prev', confirmed: list.confirmed });
    }
    return shapes;
  }

  function structureCandidates(step, lookup = index(step)) {
    const seen = new Set(), result = [];
    for (const entry of bindings(step)) {
      const root = resolveRecord(entry.binding.value, lookup, entry.inlineKey);
      if (root.state !== 'ok') continue;
      for (const shape of recordShape(root.record, lookup)) {
        const id = entry.slot + '#' + shape.kind;
        if (seen.has(id)) continue;
        seen.add(id);
        result.push({ id, kind: shape.kind, direction: shape.direction, name: entry.binding.name,
          frameName: entry.frame.name, scope: entry.scope, single: shape.confirmed === 0,
          rootKey: root.key, type: root.record.type });
        if (result.length >= LIMITS.candidates) return result;
      }
    }
    return result;
  }

  function findBinding(step, candidate) {
    const slot = candidate.id.slice(0, candidate.id.lastIndexOf('#'));
    return bindings(step).find(entry => entry.slot === slot);
  }

  function nodeOf(key, record, lookup, linkNames) {
    const fields = [];
    for (const item of record.fields) {
      if (linkNames.has(item.name)) continue;
      fields.push({ name: item.name, text: summarize(item.value, lookup) });
    }
    const labelField = fields.find(item => LABEL_FIELDS.test(item.name)) ??
      fields.find((item, i) => record.fields.find(f => f.name === item.name)?.value.tag === 'scalar') ?? fields[0];
    return { key, type: record.type, label: labelField ? labelField.text : '', fields };
  }

  /**
   * Bounded traversal from the candidate's root.
   * nodes: [{ key, type, label, fields }] (first is the root)
   * edges: [{ from, to, field, slot, kind: 'tree'|'child'|'next'|'prev', extra }]  extra = cycle/shared (drawn dashed)
   * ends:  [{ from, field, slot, state: 'null'|'unresolved'|'ambiguous'|'outside'|'omitted', count? }]
   */
  function buildStructure(step, candidate, lookup = index(step), limits = LIMITS) {
    const entry = findBinding(step, candidate);
    if (!entry) return null;
    const root = resolveRecord(entry.binding.value, lookup, entry.inlineKey);
    if (root.state !== 'ok') return null;
    const linkNames = new Set(candidate.kind === 'tree' ? [...TREE_FIELDS, 'children'] : LIST_FIELDS);
    const nodes = [], edges = [], ends = [];
    const byKey = new Map();
    let omitted = 0;
    const add = (key, record) => {
      const node = nodeOf(key, record, lookup, linkNames);
      byKey.set(key, node);
      nodes.push(node);
      return node;
    };
    add(root.key, root.record);
    const records = new Map([[root.key, root.record]]);

    if (candidate.kind === 'tree') {
      const stack = [root.key];
      while (stack.length) {
        const key = stack.pop();
        const record = records.get(key);
        const links = [];
        for (const [slot, name] of TREE_FIELDS.entries()) {
          const item = field(record, name);
          if (item) links.push({ name, slot, value: item.value, address: item.address });
        }
        const children = field(record, 'children');
        if (children) {
          const sequence = resolveSequence(children.value, lookup);
          if (sequence) {
            sequence.items.forEach((item, i) => links.push({ name: 'children[' + i + ']', slot: i, child: true,
              value: item.value, inline: item.address === undefined ? key + '/children[' + i + ']' : 'address:' + item.address }));
            if (truncated(sequence)) ends.push({ from: key, field: 'children', slot: sequence.items.length,
              state: 'omitted', count: sequence.length - sequence.items.length });
          } else if (!isNull(children.value)) {
            ends.push({ from: key, field: 'children', slot: 0, state: 'unresolved' });
          }
        }
        const fresh = [];
        for (const link of links) {
          const target = resolveRecord(link.value, lookup, link.inline);
          if (target.state !== 'ok') {
            ends.push({ from: key, field: link.name, slot: link.slot, state: target.state });
            continue;
          }
          const kind = link.child ? 'child' : 'tree';
          if (byKey.has(target.key)) {
            edges.push({ from: key, to: target.key, field: link.name, slot: link.slot, kind, extra: true });
            continue;
          }
          if (nodes.length >= limits.nodes) {
            omitted++;
            ends.push({ from: key, field: link.name, slot: link.slot, state: 'omitted', count: 1 });
            continue;
          }
          add(target.key, target.record);
          records.set(target.key, target.record);
          edges.push({ from: key, to: target.key, field: link.name, slot: link.slot, kind, extra: false });
          fresh.push(target.key);
        }
        for (let i = fresh.length - 1; i >= 0; i--) stack.push(fresh[i]);
      }
    } else {
      const forward = candidate.direction ?? 'next';
      const backward = forward === 'next' ? 'prev' : 'next';
      const chain = [root.key];
      let key = root.key;
      while (true) {
        const item = field(records.get(key), forward);
        if (!item) break;
        const target = resolveRecord(item.value, lookup);
        if (target.state !== 'ok') {
          ends.push({ from: key, field: forward, slot: 0, state: target.state });
          break;
        }
        if (byKey.has(target.key)) {
          edges.push({ from: key, to: target.key, field: forward, slot: 0, kind: forward, extra: true });
          break;
        }
        if (nodes.length >= Math.min(limits.nodes, limits.chain)) {
          omitted = 1;
          ends.push({ from: key, field: forward, slot: 0, state: 'omitted', count: null });
          break;
        }
        add(target.key, target.record);
        records.set(target.key, target.record);
        edges.push({ from: key, to: target.key, field: forward, slot: 0, kind: forward, extra: false });
        chain.push(target.key);
        key = target.key;
      }
      // The other direction is drawn only between nodes we already placed.
      chain.forEach((nodeKey, i) => {
        const item = field(records.get(nodeKey), backward);
        if (!item) return;
        const target = resolveRecord(item.value, lookup);
        if (target.state !== 'ok') {
          ends.push({ from: nodeKey, field: backward, slot: 1, state: target.state });
          return;
        }
        if (!byKey.has(target.key)) {
          ends.push({ from: nodeKey, field: backward, slot: 1, state: 'outside' });
          return;
        }
        const expected = chain[i - 1];
        edges.push({ from: nodeKey, to: target.key, field: backward, slot: 1, kind: backward,
          extra: target.key !== expected });
      });
    }

    // Variables that point at placed nodes (head, cur, tail, …), current frame + globals + the root's frame.
    const pointers = new Map();
    for (const item of bindings(step)) {
      if (item.scope === 'outer' && item.frame !== entry.frame) continue;
      const target = resolveRecord(item.binding.value, lookup, item.inlineKey);
      if (target.state !== 'ok' || !byKey.has(target.key)) continue;
      if (!pointers.has(target.key)) pointers.set(target.key, []);
      const names = pointers.get(target.key);
      if (!names.includes(item.binding.name)) names.push(item.binding.name);
    }
    return { kind: candidate.kind, direction: candidate.direction, rootKey: root.key, nodes, edges, ends,
      omitted, pointers };
  }

  /** Keys of nodes that are new or whose non-link fields differ from the previous structure. */
  function structureChanges(previous, current) {
    const changed = new Set();
    if (!previous || !current) return changed;
    const old = new Map(previous.nodes.map(node => [node.key, node]));
    for (const node of current.nodes) {
      const before = old.get(node.key);
      if (!before || JSON.stringify(before.fields) !== JSON.stringify(node.fields)) changed.add(node.key);
    }
    return changed;
  }

  /** ID-free canonical form: nodes numbered in placement order. Used by tests and caches. */
  function topology(structure) {
    const order = new Map(structure.nodes.map((node, i) => [node.key, i]));
    return {
      kind: structure.kind,
      nodes: structure.nodes.map(node => node.label),
      edges: structure.edges.map(edge => [order.get(edge.from), order.get(edge.to), edge.field, edge.extra ? 'extra' : 'main']),
      ends: structure.ends.map(end => [order.get(end.from), end.field, end.state])
    };
  }

  // ---------- (b) graphs ----------

  const finiteNumber = value => value?.tag === 'scalar' && ['int', 'float', 'bool'].includes(value.kind) &&
    Number.isFinite(value.number);
  const intVertex = value => value?.tag === 'scalar' && value.kind === 'int' && Number.isSafeInteger(value.number);
  const vertexKey = value => value.kind + ':' + value.text;

  function rowsOf(outer, lookup) {
    if (!isSequence(outer) || outer.kind === 'set') return null;
    const rows = [];
    for (const item of outer.items) {
      const row = resolveSequence(item.value, lookup);
      if (!row) return null;
      rows.push(row);
    }
    return rows;
  }

  function matrixShape(outer, rows) {
    const n = outer.length ?? outer.items.length;
    if (!n || !rows.length) return null;
    let binary = true, zero = false;
    for (const row of rows) {
      if ((row.length ?? row.items.length) !== n) return null;
      for (const item of row.items) {
        if (!finiteNumber(item.value)) return null;
        const number = item.value.number;
        if (number !== 0 && number !== 1) binary = false;
        if (number === 0) zero = true;
      }
    }
    return { binary, zero };
  }

  /** Graph interpretations available for a binding. */
  function graphCandidates(step, lookup = index(step)) {
    const seen = new Set(), result = [];
    const push = (entry, mode, extra) => {
      const id = entry.slot + '#' + mode;
      if (seen.has(id)) return;
      seen.add(id);
      const named = GRAPH_NAME.test(entry.binding.name);
      result.push({ id, mode, name: entry.binding.name, frameName: entry.frame.name, scope: entry.scope,
        named, explicit: mode === 'linked', score: (named ? 10 : 0) + (extra.score ?? 0) - result.length * 0.01 });
    };
    for (const entry of bindings(step)) {
      if (result.length >= LIMITS.candidates) break;
      const value = entry.binding.value;
      const mapping = resolveMapping(value, lookup);
      if (mapping) {
        if (mapping.entries.length && mapping.entries.every(({ key, value: item }) => key.tag === 'scalar' &&
            key.kind !== 'NoneType' && resolveSequence(item, lookup)?.items.every(cell => cell.value.tag === 'scalar' &&
            cell.value.kind !== 'NoneType'))) {
          push(entry, 'map', { score: 3 });
        }
        continue;
      }
      const outer = resolveSequence(value, lookup);
      if (!outer || outer.kind === 'set' || outer.isChar) continue;
      const rows = rowsOf(outer, lookup);
      if (rows) {
        const shape = matrixShape(outer, rows);
        const listOk = rows.every(row => row.items.every(cell => intVertex(cell.value)));
        const matrixFirst = shape && (shape.binary || !listOk);
        if (shape && matrixFirst) push(entry, 'matrix', { score: shape.binary && shape.zero ? 2 : 1 });
        if (listOk && rows.length) push(entry, 'list', { score: rows.some(row => row.items.length) ? 2 : 0 });
        if (shape && !matrixFirst) push(entry, 'matrix', { score: 0 });
        continue;
      }
      // C: array of pointers to linked "edge" nodes. Only offered for explicit choice.
      if (outer.items.length && outer.items.every(item => isNull(item.value) || item.value.tag === 'pointer' ||
          item.value.tag === 'reference')) {
        const sample = outer.items.map(item => resolveRecord(item.value, lookup)).find(item => item.state === 'ok');
        if (sample && field(sample.record, 'next') && vertexField(sample.record)) push(entry, 'linked', { score: -5 });
      }
    }
    return result.sort((a, b) => b.score - a.score);
  }

  function vertexField(record) {
    const ints = record.fields.filter(item => item.name !== 'next' && intVertex(item.value));
    return ints.find(item => /^(v|to|dest|vertex|node|id|data|val|value)$/.test(item.name)) ?? ints[0];
  }

  /**
   * vertices: [{ id, label, source, partial? }] in stable order
   * edges:    [{ from, to, count, weight? }] (directed)
   */
  function buildGraph(step, candidate, lookup = index(step), limits = LIMITS) {
    const entry = bindings(step).find(item => item.slot === candidate.id.slice(0, candidate.id.lastIndexOf('#')));
    if (!entry) return null;
    const vertices = [], byId = new Map(), edgeMap = new Map();
    const notes = { partial: false, outOfRange: 0, omittedVertices: 0, unresolvedRows: 0 };
    const vertex = (id, label, source) => {
      if (byId.has(id)) return byId.get(id);
      if (vertices.length >= limits.vertices) { notes.omittedVertices++; return null; }
      const item = { id, label, source, neighbors: [] };
      byId.set(id, item);
      vertices.push(item);
      return item;
    };
    const edge = (from, to, weight) => {
      if (!from || !to) return;
      const key = from.id + '\u0000' + to.id;
      const found = edgeMap.get(key);
      if (found) { found.count++; return; }
      edgeMap.set(key, { from: from.id, to: to.id, count: 1, ...(weight === undefined ? {} : { weight }) });
      from.neighbors.push(to.id);
    };
    const name = candidate.name;
    const value = entry.binding.value;

    if (candidate.mode === 'map') {
      const mapping = resolveMapping(value, lookup);
      if (!mapping) return null;
      if (mapping.entries.length < (mapping.length ?? mapping.entries.length)) notes.partial = true;
      for (const { key } of mapping.entries) vertex(vertexKey(key), key.text, name + '[' + key.text + ']');
      for (const { key, value: item } of mapping.entries) {
        const row = resolveSequence(item, lookup);
        if (!row) { notes.unresolvedRows++; continue; }
        const from = byId.get(vertexKey(key));
        if (truncated(row)) { notes.partial = true; if (from) from.partial = true; }
        for (const cell of row.items) edge(from, vertex(vertexKey(cell.value), cell.value.text, null));
      }
    } else if (candidate.mode === 'list' || candidate.mode === 'matrix') {
      const outer = resolveSequence(value, lookup);
      const rows = outer && rowsOf(outer, lookup);
      if (!rows) return null;
      const n = outer.length ?? outer.items.length;
      if (rows.length < n) notes.partial = true;
      for (let i = 0; i < n; i++) {
        vertex('int:' + i, String(i), i < rows.length ? name + '[' + i + ']' : null);
      }
      rows.forEach((row, i) => {
        const from = byId.get('int:' + i);
        if (truncated(row)) { notes.partial = true; if (from) from.partial = true; }
        if (candidate.mode === 'list') {
          for (const cell of row.items) {
            const to = cell.value.number;
            if (!intVertex(cell.value) || to < 0 || to >= n) { notes.outOfRange++; continue; }
            edge(from, byId.get('int:' + to));
          }
        } else {
          row.items.forEach((cell, j) => {
            const number = cell.value.number;
            if (!number) return;
            const weight = cell.value.kind === 'bool' || number === 1 ? undefined : cell.value.text;
            edge(from, byId.get('int:' + j), weight);
          });
        }
      });
      if (rows.length < n) for (let i = rows.length; i < n; i++) if (byId.get('int:' + i)) byId.get('int:' + i).partial = true;
    } else if (candidate.mode === 'linked') {
      const outer = resolveSequence(value, lookup);
      if (!outer) return null;
      const n = outer.length ?? outer.items.length;
      if (outer.items.length < n) notes.partial = true;
      for (let i = 0; i < n; i++) vertex('int:' + i, String(i), i < outer.items.length ? name + '[' + i + ']' : null);
      outer.items.forEach((item, i) => {
        const from = byId.get('int:' + i);
        let link = resolveRecord(item.value, lookup);
        const seen = new Set();
        while (link.state === 'ok' && !seen.has(link.key) && seen.size < limits.chain) {
          seen.add(link.key);
          const target = vertexField(link.record);
          const to = target?.value.number;
          if (to === undefined || to < 0 || to >= n) notes.outOfRange++;
          else edge(from, byId.get('int:' + to));
          const next = field(link.record, 'next');
          link = next ? resolveRecord(next.value, lookup) : { state: 'null' };
        }
        if (link.state !== 'null' && link.state !== 'ok') { notes.unresolvedRows++; notes.partial = true; }
      });
    } else {
      return null;
    }
    const edges = [...edgeMap.values()];
    const symmetric = edges.every(item => {
      const back = edgeMap.get(item.to + '\u0000' + item.from);
      return back && back.count === item.count && back.weight === item.weight;
    });
    return { mode: candidate.mode, vertices, edges, symmetric, notes,
      weighted: edges.some(item => item.weight !== undefined) };
  }

  /** Undirected view: pairs of symmetric edges merged into one (from < to in vertex order). */
  function undirectedEdges(graph) {
    const order = new Map(graph.vertices.map((item, i) => [item.id, i]));
    return graph.edges.filter(item => order.get(item.from) <= order.get(item.to));
  }

  /** Vertex highlights from well-known variable names (visited / queue / current vertex). */
  function graphMarks(step, graph, lookup = index(step)) {
    const marks = new Map();
    const mark = (id, kind, label) => {
      if (!graph.vertices.some(item => item.id === id)) return;
      if (!marks.has(id)) marks.set(id, { visited: false, queued: false, names: [] });
      const item = marks.get(id);
      if (kind === 'name') { if (!item.names.includes(label)) item.names.push(label); }
      else item[kind] = true;
    };
    const numeric = graph.mode !== 'map';
    for (const entry of bindings(step)) {
      if (entry.scope === 'outer') continue;
      const { name, value } = entry.binding;
      if (value.tag === 'scalar' && /^(node|cur|curr|now|here|u|v|nxt|next|nb|start|src)$/.test(name)) {
        mark(numeric ? 'int:' + value.number : vertexKey(value), 'name', name);
        continue;
      }
      const sequence = resolveSequence(value, lookup);
      if (!sequence) continue;
      const kind = /visit|seen|done|check/i.test(name) ? 'visited' : /^(q|queue|dq|deq|deque|stack|st|frontier)$/i.test(name) ? 'queued' : null;
      if (!kind) continue;
      const flags = kind === 'visited' && sequence.kind !== 'set' &&
        sequence.items.every(item => item.value.tag === 'scalar' && item.value.kind === 'bool');
      const live = kind === 'queued' ? queueWindow(sequence, entry.frame) : null;
      sequence.items.forEach((item, i) => {
        if (live && !live.has(i)) return;
        if (flags || (numeric && kind === 'visited' && sequence.items.length === graph.vertices.length &&
            sequence.items.every(cell => cell.value.number === 0 || cell.value.number === 1) && sequence.kind !== 'set' && sequence.kind !== 'deque')) {
          if (item.value.number) mark('int:' + i, kind);
        } else if (item.value.tag === 'scalar') {
          mark(numeric ? 'int:' + item.value.number : vertexKey(item.value), kind);
        }
      });
    }
    return marks;
  }

  /**
   * Array queues managed by index variables in the same frame (C `queue[rear++] = v`,
   * `cur = queue[front++]`): only [front, rear) is live; with front/rear starting at -1
   * (`queue[++rear]`) the live part is (front, rear]. A circular queue wraps around.
   * Returns null when there are no such index variables (the whole container is the queue).
   */
  function queueWindow(sequence, frame) {
    if (sequence.kind !== 'array' && sequence.kind !== 'list') return null;
    const ints = new Map();
    for (const { name, value } of frame.vars) {
      if (value.tag === 'scalar' && value.kind === 'int' && Number.isSafeInteger(value.number)) ints.set(name, value.number);
    }
    const front = ints.get('front') ?? ints.get('head') ?? ints.get('qf') ?? ints.get('f');
    const rear = ints.get('rear') ?? ints.get('tail') ?? ints.get('back') ?? ints.get('qr') ?? ints.get('r');
    if (front === undefined || rear === undefined) return null;
    const length = sequence.length ?? sequence.items.length;
    const [from, to] = front < 0 || rear < 0 ? [front + 1, rear + 1] : [front, rear];
    const live = new Set();
    if (from <= to) for (let i = Math.max(0, from); i < Math.min(to, length); i++) live.add(i);
    else {
      for (let i = Math.max(0, from); i < length; i++) live.add(i);
      for (let i = 0; i < Math.min(to, length); i++) live.add(i);
    }
    return live;
  }

  // ---------- small LRU shared by a session ----------

  function createCache(size = 8) {
    const map = new Map();
    return {
      get(key) {
        if (!map.has(key)) return undefined;
        const value = map.get(key);
        map.delete(key);
        map.set(key, value);
        return value;
      },
      set(key, value) {
        map.delete(key);
        map.set(key, value);
        while (map.size > size) map.delete(map.keys().next().value);
        return value;
      },
      clear: () => map.clear(),
      get size() { return map.size; }
    };
  }

  return { LIMITS, resolveRecord, bindings, structureCandidates, buildStructure, structureChanges, topology,
    graphCandidates, buildGraph, undirectedEdges, graphMarks, createCache };
})();
