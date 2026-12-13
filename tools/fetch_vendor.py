"""오프라인용 엔진 파일 받기: Pyodide(core) · sql.js → vendor/

    python tools/fetch_vendor.py            # 없는 파일만 받기
    python tools/fetch_vendor.py --force    # 모두 다시 받기
    python tools/fetch_vendor.py --only sqljs

- 버전과 CDN 주소는 assets.js 에 적힌 것을 그대로 읽는다 (한 곳에서만 관리)
- Pyodide 는 표준 라이브러리만 쓰는 데 필요한 최소 파일만 받는다
  (pyodide.js · pyodide.asm.js · pyodide.asm.wasm · python_stdlib.zip · pyodide-lock.json)
  numpy 같은 추가 패키지는 받지 않는다
- sql.js 는 sql-wasm.js · sql-wasm.wasm 과, file:// 로 열었을 때 쓰는 sql-wasm.wasm.b64.js(직접 만듦)
- 받은 파일은 모양(wasm/zip 머리, 버전)을 확인하고, 모두 끝나면 마지막에 vendor/vendor.js 를 만든다
  → 화면은 vendor.js 가 있을 때만 vendor/ 를 쓰므로, 받다 만 상태로 오프라인 모드가 켜지지 않는다
- vendor/ 는 .gitignore 에 들어 있다 (저장소에 올리지 않음)
"""
import argparse
import base64
import json
import os
import re
import sys
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_JS = os.path.join(ROOT, 'assets.js')
DEFAULT_DEST = os.path.join(ROOT, 'vendor')
USER_AGENT = 'code-visualizer-fetch-vendor/1'

PYODIDE_FILES = ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']
SQLJS_FILES = ['sql-wasm.js', 'sql-wasm.wasm']
SQL_B64_JS = 'sql-wasm.wasm.b64.js'


def parse_assets(text):
    """assets.js 의 CDN = { pyodide: { version, url }, sqljs: { version, url } } 읽기"""
    out = {}
    for name in ('pyodide', 'sqljs'):
        m = re.search(name + r"""\s*:\s*\{\s*version\s*:\s*'([0-9][\w.\-]*)'\s*,\s*url\s*:\s*'(https://[^']+/)'""", text)
        if not m:
            raise ValueError(f'assets.js 에서 {name} 버전/주소를 찾지 못했어요')
        out[name] = {'version': m.group(1), 'url': m.group(2)}
    return out


def check_file(name, data, version):
    """받은 파일이 그럴듯한지 확인. 이상하면 ValueError"""
    if not data:
        raise ValueError(f'{name}: 빈 파일')
    if name.endswith('.wasm'):
        if data[:4] != b'\0asm':
            raise ValueError(f'{name}: wasm 파일이 아니에요')
    elif name.endswith('.zip'):
        if data[:2] != b'PK':
            raise ValueError(f'{name}: zip 파일이 아니에요')
    elif name == 'pyodide-lock.json':
        try:
            info = json.loads(data.decode('utf-8'))['info']
        except (ValueError, KeyError, TypeError) as e:
            raise ValueError(f'{name}: 읽을 수 없는 JSON ({e})')
        if info.get('version') != version:
            raise ValueError(f'{name}: 버전이 {info.get("version")!r} 예요 ({version} 이어야 해요)')
    elif name == 'pyodide.js':
        if b'loadPyodide' not in data:
            raise ValueError(f'{name}: loadPyodide 가 없어요')
    elif name == 'sql-wasm.js':
        if b'initSqlJs' not in data:
            raise ValueError(f'{name}: initSqlJs 가 없어요')
    elif name.endswith('.js'):
        if data.lstrip()[:1] in (b'<',):
            raise ValueError(f'{name}: JS 대신 HTML 이 왔어요')


def b64_js(wasm_bytes):
    return ('/* tools/fetch_vendor.py 가 만든 파일: file:// 로 열었을 때 sql.js wasm 을 fetch 없이 쓰기 위함 */\n'
            'window.CV_SQL_WASM_B64 = "' + base64.b64encode(wasm_bytes).decode('ascii') + '";\n')


def vendor_js(engines):
    """engines: {name: version} → vendor/vendor.js 내용"""
    info = {name: {'version': ver, 'dir': f'vendor/{name}/'} for name, ver in sorted(engines.items())}
    return ('/* tools/fetch_vendor.py 가 만든 파일 — 받아 둔 엔진 목록 (assets.js 가 읽어요) */\n'
            'window.CV_VENDOR = ' + json.dumps(info, ensure_ascii=False) + ';\n')


def download(url, timeout=120):
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 (https 고정 주소)
        return r.read()


def write_atomic(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix='.part-')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def existing_engines(dest):
    """지금 vendor.js 에 적힌 엔진 {name: version}"""
    try:
        with open(os.path.join(dest, 'vendor.js'), encoding='utf-8') as f:
            m = re.search(r'window\.CV_VENDOR = (\{.*\});', f.read())
        return {k: v['version'] for k, v in json.loads(m.group(1)).items()} if m else {}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}


def fetch_engine(name, spec, dest, force=False, fetch=download, log=print):
    files = PYODIDE_FILES if name == 'pyodide' else SQLJS_FILES
    folder = os.path.join(dest, name)
    total = 0
    for fname in files:
        path = os.path.join(folder, fname)
        data = None
        if not force and os.path.exists(path):
            with open(path, 'rb') as f:
                data = f.read()
            try:
                check_file(fname, data, spec['version'])
                log(f'  = {name}/{fname} (이미 있음, {len(data):,} 바이트)')
            except ValueError:
                data = None
        if data is None:
            url = spec['url'] + fname
            log(f'  ↓ {url}')
            data = fetch(url)
            check_file(fname, data, spec['version'])
            write_atomic(path, data)
            log(f'    {len(data):,} 바이트')
        total += len(data)
        if fname == 'sql-wasm.wasm':
            write_atomic(os.path.join(folder, SQL_B64_JS), b64_js(data).encode('utf-8'))
    return total


def main(argv=None, fetch=download, log=print):
    ap = argparse.ArgumentParser(description='오프라인용 Pyodide · sql.js 파일을 vendor/ 에 받아요')
    ap.add_argument('--only', choices=['pyodide', 'sqljs'], help='한 엔진만 받기')
    ap.add_argument('--force', action='store_true', help='이미 있는 파일도 다시 받기')
    ap.add_argument('--dest', default=DEFAULT_DEST, help='받을 폴더 (기본: 저장소의 vendor/)')
    ap.add_argument('--assets', default=ASSETS_JS, help=argparse.SUPPRESS)
    args = ap.parse_args(argv)

    with open(args.assets, encoding='utf-8') as f:
        specs = parse_assets(f.read())
    names = [args.only] if args.only else ['pyodide', 'sqljs']
    dest = os.path.abspath(args.dest)

    engines = {k: v for k, v in existing_engines(dest).items() if k in specs and specs[k]['version'] == v and k not in names}
    vjs = os.path.join(dest, 'vendor.js')
    if os.path.exists(vjs):
        os.remove(vjs)   # 받는 동안은 화면이 vendor 를 쓰지 않도록
    failed = []
    for name in names:
        spec = specs[name]
        log(f'[{name} {spec["version"]}]')
        try:
            size = fetch_engine(name, spec, dest, force=args.force, fetch=fetch, log=log)
            engines[name] = spec['version']
            log(f'  → 완료 ({size / 1024 / 1024:.1f} MB)')
        except Exception as e:  # noqa: BLE001
            failed.append(name)
            log(f'  ✗ 실패: {e}')
    if engines:
        write_atomic(vjs, vendor_js(engines).encode('utf-8'))
        log(f'vendor/vendor.js 작성: {", ".join(f"{k} {v}" for k, v in sorted(engines.items()))}')
    if failed:
        log('받지 못한 엔진: ' + ', '.join(failed) + ' (인터넷 연결을 확인하고 다시 실행해 주세요)')
        return 1
    log('끝! 이제 실행.bat 으로 열면 인터넷 없이도 Python · SQL 이 돌아가요.')
    return 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.exit(main())
