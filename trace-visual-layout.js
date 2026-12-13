'use strict';

globalThis.CodeVisualizer ??= {};
// Coordinates for the structure / graph panel. Pure: input models, output numbers.
CodeVisualizer.visualLayout = (() => {
  const NODE = { w: 62, h: 32, gapX: 16, gapY: 42, pad: 24 };

  /**
   * Trees: binary nodes (left/right slots) use in-order x so a lone right child
   * still sits to the right; n-ary children are centered over their subtree.
   * Only the first-discovery ("main") edges shape the tree; extra edges are drawn on top.
   */
  function tree(structure) {
    const children = new Map(structure.nodes.map(node => [node.key, []]));
    let binary = false;
    for (const edge of structure.edges) {
      if (edge.extra) continue;
      children.get(edge.from).push(edge);
      if (edge.kind === 'tree') binary = true;
    }
    for (const list of children.values()) list.sort((a, b) => a.slot - b.slot || (a.kind === 'tree' ? -1 : 1));
    const pos = new Map();
    let column = 0, depthMax = 0;
    // Iterative to stay safe on degenerate (list-shaped) trees.
    const stack = [{ key: structure.rootKey, depth: 0, phase: 0 }];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const kids = children.get(frame.key) ?? [];
      depthMax = Math.max(depthMax, frame.depth);
      if (binary && kids.every(edge => edge.kind === 'tree')) {
        const left = kids.find(edge => edge.slot === 0), right = kids.find(edge => edge.slot === 1);
        if (frame.phase === 0) {
          frame.phase = 1;
          if (left) { stack.push({ key: left.to, depth: frame.depth + 1, phase: 0 }); continue; }
        }
        if (frame.phase === 1) {
          frame.phase = 2;
          pos.set(frame.key, { x: column++, y: frame.depth });
          if (right) { stack.push({ key: right.to, depth: frame.depth + 1, phase: 0 }); continue; }
        }
        stack.pop();
        continue;
      }
      if (frame.phase < kids.length) {
        stack.push({ key: kids[frame.phase++].to, depth: frame.depth + 1, phase: 0 });
        continue;
      }
      stack.pop();
      if (!kids.length) pos.set(frame.key, { x: column++, y: frame.depth });
      else {
        const xs = kids.map(edge => pos.get(edge.to).x);
        pos.set(frame.key, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: frame.depth });
      }
    }
    return finish(pos, column, depthMax + 1);
  }

  /** Linked lists: one row in chain order (the order nodes were placed). */
  function list(structure) {
    const pos = new Map();
    structure.nodes.forEach((node, i) => pos.set(node.key, { x: i, y: 0 }));
    return finish(pos, structure.nodes.length + 1, 1, 44);
  }

  function finish(grid, columns, rows, gapX = NODE.gapX) {
    const pos = new Map();
    for (const [key, { x, y }] of grid) {
      pos.set(key, { x: NODE.pad + x * (NODE.w + gapX) + NODE.w / 2, y: NODE.pad + 14 + y * (NODE.h + NODE.gapY) + NODE.h / 2 });
    }
    return { pos, width: NODE.pad * 2 + Math.max(1, columns) * (NODE.w + gapX),
      height: NODE.pad * 2 + 14 + rows * (NODE.h + NODE.gapY) - NODE.gapY, node: NODE };
  }

  /** Stable circular placement: same vertex ID order -> same coordinates. */
  function circle(ids, radius = 18) {
    const n = ids.length;
    const ring = n <= 1 ? 0 : Math.max(90, (n * (radius * 2 + 30)) / (2 * Math.PI));
    const size = Math.ceil(ring * 2 + radius * 2 + 64);
    const center = size / 2;
    const pos = new Map();
    ids.forEach((id, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, n);
      pos.set(id, { x: center + ring * Math.cos(angle), y: center + ring * Math.sin(angle) });
    });
    return { pos, width: size, height: size, radius, center };
  }

  /** Remembers layouts by topology signature so unchanged shapes keep their coordinates. */
  function createLayoutCache(size = 16) {
    const map = new Map();
    return (signature, make) => {
      if (map.has(signature)) {
        const value = map.get(signature);
        map.delete(signature);
        map.set(signature, value);
        return value;
      }
      const value = make();
      map.set(signature, value);
      while (map.size > size) map.delete(map.keys().next().value);
      return value;
    };
  }

  const structureSignature = structure => structure.kind + '|' + structure.rootKey + '|' +
    structure.edges.map(edge => edge.from + '>' + edge.to + ':' + edge.field + (edge.extra ? '*' : '')).join(',') +
    '|' + structure.nodes.map(node => node.key).join(',');

  // ---------- edge geometry ----------

  /** Point where the segment from the box center toward (tx, ty) leaves a w×h box. */
  function boxExit(cx, cy, w, h, tx, ty) {
    const dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const scale = 1 / Math.max(Math.abs(dx) / (w / 2), Math.abs(dy) / (h / 2));
    return { x: cx + dx * scale, y: cy + dy * scale };
  }

  function circleExit(cx, cy, r, tx, ty) {
    const dx = tx - cx, dy = ty - cy, length = Math.hypot(dx, dy) || 1;
    return { x: cx + (dx / length) * r, y: cy + (dy / length) * r };
  }

  /** SVG path between two circles; `bend` > 0 curves to the left of the direction of travel. */
  function arc(a, b, r, bend = 0) {
    if (!bend) {
      const s = circleExit(a.x, a.y, r, b.x, b.y), t = circleExit(b.x, b.y, r + 2, a.x, a.y);
      return { d: `M${s.x.toFixed(1)},${s.y.toFixed(1)} L${t.x.toFixed(1)},${t.y.toFixed(1)}`,
        mid: { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 } };
    }
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / length) * bend, cy = my + (dx / length) * bend;
    const s = circleExit(a.x, a.y, r, cx, cy), t = circleExit(b.x, b.y, r + 2, cx, cy);
    return { d: `M${s.x.toFixed(1)},${s.y.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${t.x.toFixed(1)},${t.y.toFixed(1)}`,
      mid: { x: (s.x + 2 * cx + t.x) / 4, y: (s.y + 2 * cy + t.y) / 4 } };
  }

  /** Self loop drawn outside the circle, away from the layout center. */
  function loop(p, r, center) {
    const angle = Math.atan2(p.y - center, p.x - center);
    const out = (delta, distance) => ({ x: p.x + Math.cos(angle + delta) * distance, y: p.y + Math.sin(angle + delta) * distance });
    const s = out(-0.5, r), t = out(0.5, r + 2), c1 = out(-0.9, r * 3), c2 = out(0.9, r * 3);
    return { d: `M${s.x.toFixed(1)},${s.y.toFixed(1)} C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${t.x.toFixed(1)},${t.y.toFixed(1)}`,
      mid: out(0, r * 2.6) };
  }

  return { NODE, tree, list, circle, createLayoutCache, structureSignature, boxExit, circleExit, arc, loop };
})();
