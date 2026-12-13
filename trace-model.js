'use strict';

globalThis.CodeVisualizer ??= {};
CodeVisualizer.model = (() => {
  const cellPairs = [['r', 'c'], ['row', 'col'], ['i', 'j'], ['y', 'x'], ['x', 'y'], ['nr', 'nc'], ['ny', 'nx']];
  function visit(value, callback, address) {
    if (!value) return;
    callback(value, address);
    if (value.tag === 'sequence') {
      for (const item of value.items) visit(item.value, callback, item.address);
    } else if (value.tag === 'record') {
      for (const field of value.fields) visit(field.value, callback, field.address);
    } else if (value.tag === 'mapping') {
      for (const { key, value: item } of value.entries) {
        visit(key, callback);
        visit(item, callback);
      }
    }
  }

  function index(step) {
    const heap = new Map(step.heap.map(entry => [entry.id, entry]));
    const addresses = new Map();
    const add = (value, address) => {
      if (address === undefined) return;
      if (!addresses.has(address)) addresses.set(address, []);
      addresses.get(address).push(value);
    };
    for (const frame of step.frames) {
      for (const binding of frame.vars) visit(binding.value, add, binding.address);
    }
    for (const entry of step.heap) visit(entry.value, add, entry.address);
    return { heap, addresses };
  }

  function dereference(value, lookup, accepts = () => true) {
    if (!value) return undefined;
    if (value.tag === 'reference') {
      const target = lookup.heap.get(value.targetId)?.value;
      return target && accepts(target) ? target : undefined;
    }
    if (value.tag === 'pointer') return lookup.addresses.get(value.address)?.find(accepts);
    return accepts(value) ? value : undefined;
  }

  function summarize(value, lookup, seen = new Set(), depth = 0) {
    if (!value) return '';
    if (value.tag === 'reference') {
      const target = dereference(value, lookup);
      if (!target || seen.has(value.targetId)) return '#' + value.targetId.replace(/^object:/, '');
      return summarize(target, lookup, new Set([...seen, value.targetId]), depth);
    }
    if (value.text !== undefined) return value.text;
    if (depth >= 4) return '…';
    const short = item => summarize(item, lookup, seen, depth + 1);
    if (value.tag === 'sequence') {
      const [left, right] = ({ tuple: ['(', ')'], set: ['{', '}'] })[value.kind] || ['[', ']'];
      const body = value.items.slice(0, 8).map(item => short(item.value)).join(', ');
      const text = left + body + (value.length > Math.min(8, value.items.length) ? (body ? ', …' : '…') : '') + right;
      return value.type === 'deque' ? 'deque(' + text + ')' : text;
    }
    if (value.tag === 'mapping') {
      const body = value.entries.slice(0, 5).map(({ key, value: item }) => short(key) + ': ' + short(item)).join(', ');
      return '{' + body + (value.length > Math.min(5, value.entries.length) ? (body ? ', …' : '…') : '') + '}';
    }
    return (value.type || '값') + ' 객체';
  }

  function sameValue(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  return { visit, index, dereference, summarize, sameValue, cellPairs,
    calls: step => step.frames.filter(frame => frame.kind === 'call') };
})();
