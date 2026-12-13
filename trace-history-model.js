'use strict';

globalThis.CodeVisualizer ??= {};
// Call activations and per-variable value histories over a whole normalized Trace.
// Built incrementally (advance) so a long trace never blocks one frame; queries after
// the build cost O(log n) or O(stack depth), never O(steps).
CodeVisualizer.historyModel = (() => {
  const { calls, index, summarize } = CodeVisualizer.model;

  // ---------- (c) call activations ----------

  /**
   * activation: { index, id, frameId, name, parent, depth, children, enter, last, exit,
   *   end: 'returned'|'vanished'|'cut'|'open'|'aborted'|null, returnStep, returnValue, raised,
   *   recursion: 'direct'|'mutual'|null, afterGap, segment, argsStep }
   * exit = first step where the activation is no longer on the stack (steps.length if it lasted to the end).
   */
  function createCallHistory(trace) {
    const steps = trace.steps, n = steps.length;
    const activations = [];
    const topAt = new Int32Array(n).fill(-1);
    let active = [], processed = 0, segment = 0, gapStep = -1, finalized = false;

    function finish(activation, exit, end) {
      activation.exit = exit;
      activation.end = end;
    }

    function advance(budget = Infinity) {
      while (processed < n && budget-- > 0) {
        const i = processed, step = steps[i];
        if (step.gapBefore && i > 0) {
          // Unrecorded steps in between: we cannot know which calls ended or started.
          for (const activation of active) finish(activation, i, activation.returnStep != null ? 'returned' : 'cut');
          active = [];
          segment++;
          gapStep = i;
        }
        const stack = calls(step);
        let k = 0;
        // A frame that already returned never continues, even if the next frame reuses its ID
        // (Java IDs are depth+name, so consecutive siblings look identical).
        while (k < active.length && k < stack.length && active[k].frameId === stack[k].id &&
               active[k].name === stack[k].name && active[k].returnStep == null) k++;
        for (let j = active.length - 1; j >= k; j--) {
          finish(active[j], i, active[j].returnStep != null ? 'returned' : 'vanished');
        }
        active.length = k;
        for (let j = k; j < stack.length; j++) {
          const parent = active[j - 1] ?? null;
          const activation = {
            index: activations.length, id: stack[j].id + '@' + i + '#' + activations.length,
            frameId: stack[j].id, name: stack[j].name, parent: parent ? parent.index : null, depth: j,
            children: [], enter: i, last: i, exit: null, end: null, returnStep: null, returnValue: undefined,
            raised: false, recursion: null, afterGap: i === gapStep, segment, argsStep: i
          };
          if (parent) {
            parent.children.push(activation.index);
            if (parent.name === activation.name) activation.recursion = 'direct';
            else {
              for (let up = activations[parent.parent]; up; up = up.parent == null ? null : activations[up.parent]) {
                if (up.name === activation.name) { activation.recursion = 'mutual'; break; }
              }
            }
          }
          activations.push(activation);
          active.push(activation);
        }
        for (const activation of active) activation.last = i;
        if (step.event === 'return' && active.length) {
          const top = active[active.length - 1];
          top.returnStep = i;
          top.returnValue = step.returnValue;
          // Python reports a frame left by an exception as exception → return(None).
          if (i > 0 && steps[i - 1].event === 'exception' && topAt[i - 1] === top.index) top.raised = true;
        }
        topAt[i] = active.length ? active[active.length - 1].index : -1;
        processed++;
      }
      if (processed === n && !finalized) {
        finalized = true;
        for (const activation of active) {
          finish(activation, n, activation.returnStep != null ? 'returned' : trace.error ? 'aborted' : 'open');
        }
        active = [];
      }
      return finalized;
    }

    /** Stack at step i, outer → inner. */
    function stackAt(i) {
      const path = [];
      for (let at = i < processed ? topAt[i] : -1; at >= 0; at = activations[at].parent ?? -1) path.push(activations[at]);
      return path.reverse();
    }

    /** Activations entered at or before step i (they are created in enter order). */
    function visibleCount(i) {
      let lo = 0, hi = activations.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (activations[mid].enter <= i) lo = mid + 1; else hi = mid;
      }
      return lo;
    }

    return {
      activations, topAt, advance, stackAt, visibleCount,
      get processed() { return processed; },
      get done() { return finalized; },
      get total() { return n; }
    };
  }

  /** What an activation looks like at step i. */
  function statusAt(activation, i) {
    if (i < activation.enter) return 'future';
    if (activation.exit == null || i < activation.exit) return activation.returnStep === i ? 'returning' : 'active';
    return activation.end ?? 'active';
  }

  function argsText(trace, activation, limit = 3) {
    const frame = calls(trace.steps[activation.argsStep])[activation.depth];
    if (!frame) return '';
    const vars = frame.vars.filter(binding => binding.name !== 'this' && binding.name !== 'self').slice(0, limit);
    if (!vars.length) return '';
    const needsLookup = vars.some(binding => binding.value.tag !== 'scalar');
    const lookup = needsLookup ? index(trace.steps[activation.argsStep]) : null;
    return vars.map(binding => binding.name + '=' + clip(summarize(binding.value, lookup), 14)).join(', ');
  }

  function returnText(trace, activation) {
    if (activation.returnValue === undefined) return null;
    const value = activation.returnValue;
    return clip(summarize(value, value.tag === 'scalar' ? null : index(trace.steps[activation.returnStep])), 24);
  }

  const clip = (text, n) => text.length > n ? text.slice(0, n - 1) + '…' : text;

  // ---------- (d) variable value timelines ----------

  /** { number } for plottable values, { text } for values shown only as text, null for absent. */
  function numericValue(value, allowBool = false) {
    if (!value || value.tag !== 'scalar') return value ? { text: value.text ?? '…' } : null;
    if (value.kind === 'bool') return allowBool ? { number: value.number } : { text: value.text };
    if ((value.kind === 'int' || value.kind === 'float') && Number.isFinite(value.number)) {
      if (value.kind === 'int' && !Number.isSafeInteger(value.number)) return { text: value.text };
      return { number: value.number };
    }
    return { text: value.text };
  }

  const plottable = (value, allowBool) => numericValue(value, allowBool)?.number !== undefined;

  /** Frame for a series spec at step i (null when the variable's frame is not on the stack). */
  function frameFor(spec, step, history, i) {
    if (spec.scope === 'call') {
      const activation = history.activations[spec.activation];
      if (!activation || i < activation.enter || (activation.exit != null && i >= activation.exit)) return null;
      const frame = calls(step)[activation.depth];
      return frame && frame.id === activation.frameId ? frame : null;
    }
    return step.frames.find(frame => frame.kind === spec.frameKind && frame.id === spec.frameId) ?? null;
  }

  const seriesKey = spec => (spec.scope === 'call' ? 'a' + spec.activation : spec.frameKind + ':' + spec.frameId) +
    '/' + spec.name + (spec.bool ? '/bool' : '');

  /**
   * Runs of equal consecutive samples: { start, end, value: number|null, text, breakBefore }.
   * value null = no plottable value (absent, non-numeric, imprecise). breakBefore marks
   * a recording gap or an address change (a different declaration with the same name).
   */
  function buildSeries(trace, history, spec) {
    const steps = trace.steps;
    let from = 0, to = steps.length - 1;
    if (spec.scope === 'call') {
      const activation = history.activations[spec.activation];
      if (!activation) return null;
      from = activation.enter;
      to = Math.min(to, (activation.exit ?? steps.length) - 1);
    }
    to = Math.min(to, history.processed - 1);
    const runs = [];
    let lastAddress, min = Infinity, max = -Infinity;
    for (let i = from; i <= to; i++) {
      const step = steps[i];
      const binding = frameFor(spec, step, history, i)?.vars.find(item => item.name === spec.name);
      const sample = binding ? numericValue(binding.value, spec.bool) : null;
      const breakBefore = i > from && (!!step.gapBefore ||
        (binding?.address !== undefined && lastAddress !== undefined && binding.address !== lastAddress));
      if (binding?.address !== undefined) lastAddress = binding.address;
      const value = sample?.number ?? null;
      const text = sample ? (sample.number !== undefined ? binding.value.text : sample.text) : null;
      if (value !== null) { min = Math.min(min, value); max = Math.max(max, value); }
      const last = runs[runs.length - 1];
      if (last && !breakBefore && last.end === i - 1 && last.value === value && last.text === text) last.end = i;
      else runs.push({ start: i, end: i, value, text, breakBefore });
    }
    return { spec, from, to, runs, min: min === Infinity ? null : min, max: max === -Infinity ? null : max };
  }

  /** Run covering step i (binary search), or null. */
  function valueAt(series, i) {
    const runs = series.runs;
    let lo = 0, hi = runs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (runs[mid].end < i) lo = mid + 1;
      else if (runs[mid].start > i) hi = mid - 1;
      else return runs[mid];
    }
    return null;
  }

  /**
   * Step-shaped polyline segments for steps [x0, x1] in at most ~4 points per pixel bucket.
   * Each bucket keeps first, min, max and last in time order so one-step spikes survive.
   * Segments never join across absent values, gaps or address changes.
   */
  function downsample(series, x0, x1, buckets) {
    const segments = [];
    let current = null, previousEnd = null;
    for (const run of series.runs) {
      if (run.end < x0 || run.start > x1) { previousEnd = run.end; continue; }
      if (run.value === null || run.breakBefore || previousEnd !== run.start - 1) current = null;
      previousEnd = run.end;
      if (run.value === null) continue;
      if (!current) { current = []; segments.push(current); }
      const s = Math.max(run.start, x0), e = Math.min(run.end, x1);
      current.push({ x: s, y: run.value }, { x: e + 1, y: run.value });
    }
    const span = x1 - x0 + 1;
    if (span <= buckets * 2) return segments;
    return segments.map(points => {
      const out = [];
      let bucket = null, group = [];
      const flush = () => {
        if (!group.length) return;
        let lo = group[0], hi = group[0];
        for (const point of group) { if (point.y < lo.y) lo = point; if (point.y > hi.y) hi = point; }
        const keep = [group[0], lo, hi, group[group.length - 1]];
        const seen = new Set();
        for (const point of keep.sort((a, b) => a.x - b.x)) if (!seen.has(point)) { seen.add(point); out.push(point); }
        group = [];
      };
      for (const point of points) {
        const b = Math.floor(((point.x - x0) * buckets) / span);
        if (b !== bucket) { flush(); bucket = b; }
        group.push(point);
      }
      flush();
      return out;
    });
  }

  /** Nearest recorded step for an x position inside a chart of `width` px showing [x0, x1]. */
  function stepAtX(x, width, x0, x1) {
    const ratio = Math.min(1, Math.max(0, x / Math.max(1, width)));
    return Math.min(x1, Math.max(x0, Math.floor(x0 + ratio * (x1 - x0 + 1))));
  }

  /** Variables that can be pinned at step i (call frames need the call history up to i). */
  function timelineCandidates(trace, history, i) {
    const step = trace.steps[i];
    const stack = history.stackAt(i);
    const list = [];
    let depth = 0;
    for (const frame of step.frames) {
      let spec = null, owner;
      if (frame.kind === 'call') {
        const activation = stack[depth++];
        if (!activation || activation.frameId !== frame.id) continue;
        spec = { scope: 'call', activation: activation.index };
        owner = activation;
      } else {
        spec = { scope: 'global', frameKind: frame.kind, frameId: frame.id };
      }
      for (const binding of frame.vars) {
        const value = binding.value;
        if (value.tag !== 'scalar') continue;
        if (plottable(value)) list.push({ spec: { ...spec, name: binding.name }, frame, owner, name: binding.name, bool: false });
        else if (value.kind === 'bool') list.push({ spec: { ...spec, name: binding.name, bool: true }, frame, owner, name: binding.name, bool: true });
      }
    }
    return list;
  }

  return { createCallHistory, statusAt, argsText, returnText, numericValue, seriesKey, buildSeries, valueAt,
    downsample, stepAtX, timelineCandidates };
})();
