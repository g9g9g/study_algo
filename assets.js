'use strict';
/* =====================================================================
 *  외부 엔진(Pyodide · sql.js) 주소 결정 + 필요할 때 비동기로 불러오기
 *
 *  - vendor/ 에 받아 둔 파일이 있으면 먼저 쓰고(오프라인 실행), 없으면 CDN
 *    · vendor/vendor.js 는 tools/fetch_vendor.py 가 모든 파일을 받은 뒤 마지막에 만든다
 *      → index.html 이 이 파일을 먼저 읽어 window.CV_VENDOR 를 채운다 (없으면 404, 무시)
 *    · 버전이 아래 CDN 버전과 다르면 vendor 를 쓰지 않는다 (fetch_vendor.py 도 이 파일에서 버전을 읽는다)
 *  - file:// 로 열면 브라우저가 fetch 로 로컬 파일을 못 읽으므로
 *    · Pyodide 는 CDN 을 쓴다 (엔진 파일 여러 개를 fetch 해야 해서)
 *    · sql.js 는 vendor 의 base64 로 감싼 wasm(sql-wasm.wasm.b64.js)을 <script> 로 읽어 쓴다
 *  - 예전처럼 <script> 로 미리 받지 않고, 처음 쓸 때 받는다
 *    · loadPyodide() 는 전역 대리 함수: 처음 부르면 pyodide.js 를 받아 진짜 함수로 넘긴다
 *    · CvAssets.loadSqlJs() 는 sql.js 를 받아 초기화한 SQL 객체를 돌려준다
 * ===================================================================== */

const CvAssets = (() => {
  const CDN = {
    pyodide: { version: '0.27.2', url: 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/' },
    sqljs: { version: '1.10.3', url: 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/' },
  };
  const loc = typeof location !== 'undefined' ? location : null;
  const isFile = !!loc && loc.protocol === 'file:';
  const vendorInfo = (typeof window !== 'undefined' && window.CV_VENDOR && typeof window.CV_VENDOR === 'object') ? window.CV_VENDOR : null;

  /** vendor 에 이 엔진이 (같은 버전으로) 있으면 그 폴더의 절대 주소, 없으면 null */
  function vendorBase(name) {
    const v = vendorInfo && vendorInfo[name];
    if (!v || typeof v.dir !== 'string' || v.version !== CDN[name].version || !loc) return null;
    try { return new URL(v.dir.replace(/\/?$/, '/'), loc.href).href; } catch (e) { return null; }
  }

  /** 엔진 파일 폴더 주소 (끝이 /) — 워커에도 그대로 넘기므로 항상 절대 주소 */
  function base(name) {
    const v = vendorBase(name);
    if (v && !(isFile && name === 'pyodide')) return v;
    return CDN[name].url;
  }

  const scripts = {};
  function loadScript(url) {
    if (!scripts[url]) {
      scripts[url] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => { delete scripts[url]; s.remove(); reject(new Error('스크립트를 불러오지 못했어요: ' + url)); };
        document.head.appendChild(s);
      });
    }
    return scripts[url];
  }

  /* ---------- Pyodide: 메인 스레드용 대리 loadPyodide (워커는 runner.js 가 importScripts) ---------- */
  const pyBase = base('pyodide');
  if (typeof window !== 'undefined' && typeof window.loadPyodide !== 'function') {
    const shim = async (opts = {}) => {
      try { await loadScript(pyBase + 'pyodide.js'); } catch (e) { throw new Error('Pyodide 스크립트를 불러오지 못했어요 (인터넷 연결 확인)'); }
      const real = window.loadPyodide;
      if (typeof real !== 'function' || real === shim) throw new Error('Pyodide 스크립트를 불러오지 못했어요 (인터넷 연결 확인)');
      return real({ indexURL: pyBase, ...opts });
    };
    window.loadPyodide = shim;
  }

  /* ---------- sql.js ---------- */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function initSqlFrom(dir, embedded) {
    await loadScript(dir + 'sql-wasm.js');
    if (typeof window.initSqlJs !== 'function') throw new Error('sql.js 스크립트가 비어 있어요');
    const cfg = { locateFile: f => dir + f };
    if (embedded) {
      await loadScript(dir + 'sql-wasm.wasm.b64.js');
      if (typeof window.CV_SQL_WASM_B64 !== 'string') throw new Error('sql.js wasm 파일이 없어요');
      cfg.wasmBinary = b64ToBytes(window.CV_SQL_WASM_B64);
    }
    return window.initSqlJs(cfg);
  }

  let sqlP = null;
  function loadSqlJs() {
    if (!sqlP) {
      sqlP = (async () => {
        const v = vendorBase('sqljs');
        if (v) {
          try { return await initSqlFrom(v, isFile); } catch (e) { console.warn('[assets] vendor 의 sql.js 를 못 써서 CDN 으로 받아요:', e); }
        }
        try { return await initSqlFrom(CDN.sqljs.url, false); } catch (e) {
          throw new Error('sql.js 를 불러오지 못했어요 (인터넷 연결 확인)');
        }
      })();
      sqlP.catch(() => { sqlP = null; });
    }
    return sqlP;
  }

  return {
    CDN,
    pyodideBase: () => pyBase,
    sqljsBase: () => base('sqljs'),
    usingVendor: name => base(name) !== CDN[name].url,
    loadScript,
    loadSqlJs,
  };
})();
