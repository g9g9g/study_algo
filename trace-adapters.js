'use strict';

globalThis.CodeVisualizer ??= {};
// Engine payloads stay unchanged. Everything after this boundary uses UTF-16
// stdout offsets, ordered frame bindings, and address/ID lookups per snapshot.
CodeVisualizer.normalizeTrace = (() => {
  const objectId = id => 'object:' + id;
  const sourceLine = line => line > 0 ? line : null;

  function scalar(raw) {
    const text = raw.v;
    let number = raw.n;
    if (raw.k === 'int') {
      const integer = Number(text.replace(/L$/, ''));
      if (Number.isSafeInteger(integer) && /^-?\d+L?$/.test(text)) number = integer;
    } else if (raw.k === 'float') {
      const decimal = Number(text.replace(/f$/, ''));
      if (Number.isFinite(decimal)) number = decimal;
    } else if (raw.k === 'bool') {
      number = /^true$/i.test(text) ? 1 : 0;
    }
    return { tag: 'scalar', kind: raw.k, text, ...(number === undefined ? {} : { number }) };
  }

  function value(raw) {
    if (raw == null) return { tag: 'opaque', text: '…' };
    if (raw.t === 'p') return scalar(raw);
    if (raw.t === 'r') return { tag: 'reference', targetId: objectId(raw.id) };
    if (raw.t === 'ptr') return { tag: 'pointer', address: raw.addr, text: raw.hex };
    if (raw.t === 'arr') {
      return { tag: 'sequence', kind: 'array', length: raw.len, elementType: raw.et,
        isChar: raw.isChar, items: raw.items.map(item => ({ address: item.addr, value: value(item.val) })) };
    }
    if (raw.t === 'struct') {
      return { tag: 'record', type: raw.tn, fields: raw.fields.map(binding) };
    }
    if (raw.k === 'obj') {
      return { tag: 'record', type: raw.tn, fields: raw.attrs.map(binding) };
    }
    if (raw.k === 'dict') {
      return { tag: 'mapping', type: raw.tn, length: raw.len,
        entries: raw.pairs.map(([key, item]) => ({ key: value(key), value: value(item) })) };
    }
    if (raw.items) {
      return { tag: 'sequence', kind: raw.k, type: raw.tn, length: raw.len,
        items: raw.items.map(item => ({ value: value(item) })) };
    }
    return { tag: 'opaque', text: raw.repr ?? raw.tn ?? '…', type: raw.tn };
  }

  function binding(raw) {
    if (Array.isArray(raw)) return { name: raw[0], value: value(raw[1]) };
    const { name, type, addr: address, static: isStatic, val } = raw;
    return { name, value: value(val), ...(type === undefined ? {} : { type }),
      ...(address === undefined ? {} : { address }), ...(isStatic ? { static: true } : {}) };
  }

  function heapEntry(raw) {
    if (Array.isArray(raw)) {
      const [id, item] = raw;
      return { id: objectId(id), value: value(item), ...(item?.label ? { label: item.label } : {}) };
    }
    return { id: 'address:' + raw.addr, address: raw.addr, label: raw.label,
      value: value(raw.val), ...(raw.ro ? { readonly: true } : {}) };
  }

  function outputOffsets(language, stdout, steps) {
    if (language !== 'py') return offset => Math.min(stdout.length, Math.max(0, offset));
    const wanted = [...new Set(steps.map(step => Math.max(0, step.out ?? 0)))].sort((a, b) => a - b);
    const offsets = new Map();
    let units = 0, points = 0;
    for (const offset of wanted) {
      while (points < offset && units < stdout.length) {
        units += stdout.codePointAt(units) > 0xffff ? 2 : 1;
        points++;
      }
      offsets.set(offset, units);
    }
    return offset => offsets.get(Math.max(0, offset));
  }

  return (language, raw) => {
    const stdout = raw.out ?? '';
    const source = raw.steps ?? [];
    const outputOffset = outputOffsets(language, stdout, source);
    const steps = source.map(step => {
      const message = step.msg ?? step.exc;
      return {
        line: sourceLine(step.line), event: step.event, stdoutEnd: outputOffset(step.out ?? 0),
        frames: step.frames.map(frame => ({
          id: String(frame.fid),
          kind: (language === 'py' && frame.name === '전역') || (language === 'c' && frame.fid === 'g')
            ? 'global' : language === 'java' && frame.fid === 'static' ? 'static' : 'call',
          name: frame.name, vars: frame.vars.map(binding)
        })),
        heap: step.heap.map(heapEntry),
        ...(step.ret == null ? {} : { returnValue: value(step.ret) }),
        ...(message === undefined ? {} : { message }),
        ...(step.seq == null ? {} : { seq: step.seq })
      };
    });
    const trace = { schemaVersion: 1, language, steps, stdout };
    // 기록 범위: skipped = 시작 위치 전 구간 (executed -1 = 센 적 없음), sampled = N 단계마다 1개 (단계의 seq = 기록 시작 후 몇 번째)
    const before = raw.skipped ? (raw.skipped.executed < 0 ? null : raw.skipped.executed) : 0;
    if (raw.skipped) {
      const hit = !!raw.skipped.hit;
      trace.recordFrom = { target: String(raw.skipped.recordFrom), hit, skipped: before };
      if (steps[0] && (!hit || before !== 0)) {
        steps[0].gapBefore = { skipped: before, reason: 'recordFrom', target: trace.recordFrom.target, hit };
      }
    }
    if (raw.sampled) trace.sampling = { every: raw.sampled.every, seen: raw.sampled.seen };
    if (raw.truncated) {
      const { recorded, executed } = raw.truncated;
      trace.truncation = { recorded, executed: executed < 0 ? null : executed };
      // 기록을 멈춘 뒤 건너뛴 단계 = 전체 − 시작 전 − 기록 구간에서 지나간 단계 (옵션이 없으면 executed − recorded)
      const passed = raw.sampled ? raw.sampled.seen : recorded;
      if (steps[recorded]) {
        steps[recorded].gapBefore = { skipped: executed < 0 || before == null ? null : executed - before - passed };
      }
    }
    if (raw.fatal || raw.error) {
      const kind = raw.fatal ? 'fatal' : raw.syntax ? 'syntax' : 'runtime';
      const line = sourceLine(raw.error?.line);
      const message = raw.fatal ?? raw.error.msg;
      trace.error = { kind, message, line };
      if (kind === 'runtime' && steps.at(-1)?.event !== 'error' && !raw.error.inSteps) {
        const last = steps.at(-1);
        steps.push({ line: line ?? last?.line ?? null, event: 'error',
          frames: last?.frames ?? [], heap: last?.heap ?? [], stdoutEnd: stdout.length, message });
      }
    }
    return trace;
  };
})();
