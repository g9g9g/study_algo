"""코드 시각화 도구 로컬 서버.

- 정적 파일(index.html 등)을 제공하고
- POST /api/java 로 받은 Java 코드를 컴파일 → JavaTracer(JDI)로 한 줄씩 추적해서 JSON 으로 돌려준다.

실행: python server.py  (기본 포트 8765)
"""
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading

ROOT = os.path.dirname(os.path.abspath(__file__))
JAVA_SRC = os.path.join(ROOT, 'java')
JAVA_BUILD = os.path.join(ROOT, 'java', 'build')
PORT = int(os.environ.get('PORT', '8765'))
MAX_STEPS = 1000            # 기본 기록 단계 수
MAX_STEPS_LIMIT = 5000      # 요청 maxSteps 상한
SAMPLE_EVERY_LIMIT = 10000  # 요청 sampleEvery 상한
TRACE_WALL_SECONDS = 15     # 추적기 전체 실행 시간 상한 (무한 루프 판정의 최후 기준)
MAX_REQUEST_BYTES = 1024 * 1024
_RECORD_FROM = re.compile(r'[0-9]{1,7}|[A-Za-z_$][\w$]{0,99}(?:\.[A-Za-z_$][\w$]{0,99})?')
_build_lock = threading.Lock()
_java_slot = threading.Lock()


def find_tool(name):
    exe = name + ('.exe' if os.name == 'nt' else '')
    home = os.environ.get('JAVA_HOME')
    if home and os.path.exists(os.path.join(home, 'bin', exe)):
        return os.path.join(home, 'bin', exe)
    return shutil.which(name)


def run(cmd, timeout=60, stdin_bytes=None):
    p = subprocess.run(cmd, input=stdin_bytes, capture_output=True, timeout=timeout)
    return p.returncode, p.stdout.decode('utf-8', 'replace'), p.stderr.decode('utf-8', 'replace')


def ensure_tracer():
    """JavaTracer / JTLauncher 를 (필요하면) 컴파일한다."""
    javac = find_tool('javac')
    if not javac:
        raise RuntimeError('javac 를 찾을 수 없어요. JDK(17 이상)를 설치하고 PATH 또는 JAVA_HOME 을 설정해 주세요.')
    with _build_lock:
        srcs = [os.path.join(JAVA_SRC, f) for f in ('JavaTracer.java', 'JTLauncher.java')]
        outs = [os.path.join(JAVA_BUILD, f) for f in ('JavaTracer.class', 'JTLauncher.class')]
        if all(os.path.exists(o) for o in outs) and \
                min(os.path.getmtime(o) for o in outs) > max(os.path.getmtime(s) for s in srcs):
            return
        os.makedirs(JAVA_BUILD, exist_ok=True)
        code, out, err = run([javac, '-J-Duser.language=en', '-encoding', 'UTF-8', '-d', JAVA_BUILD] + srcs)
        if code != 0:
            raise RuntimeError('추적기 컴파일 실패:\n' + err + out)


def kill_tree(p):
    """추적기와 그 아래에서 돌던 사용자 프로그램 JVM 까지 모두 종료"""
    try:
        if os.name == 'nt':
            subprocess.run(['taskkill', '/F', '/T', '/PID', str(p.pid)], capture_output=True)
        else:
            p.kill()
    except Exception:  # noqa: BLE001
        pass
    try:
        p.communicate(timeout=5)
    except Exception:  # noqa: BLE001
        pass


_JAVA_LITERAL = re.compile(r'//[^\r\n]*|/\*.*?\*/|""".*?(?<!\\)"""|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', re.S)
_JAVA_NAME = r'[\w$]+'
_JAVA_DECLARATION = re.compile(
    rf'(?<![\w$.])(?P<type>class|enum|record|interface)\s+(?P<name>{_JAVA_NAME})'
    rf'|(?<![\w$])void\s+main\s*\(\s*(?:final\s+)?(?:java\s*\.\s*lang\s*\.\s*)?String\s*'
    rf'(?:\[\s*\]\s*{_JAVA_NAME}|\.\.\.\s*{_JAVA_NAME}|{_JAVA_NAME}\s*\[\s*\])\s*\)'
    r'|[{};()]'
)


def java_entry_point(code):
    source = _JAVA_LITERAL.sub(lambda m: ' ' * len(m.group()), code)
    scopes = []
    pending_type = None
    parentheses = 0
    declaration_start = 0
    main_class = public_type = None
    for token in _JAVA_DECLARATION.finditer(source):
        value = token.group()
        if value == '(':
            parentheses += 1
        elif value == ')':
            parentheses -= 1
        elif parentheses:
            continue
        elif token.group('type') and (not scopes or scopes[-1]):
            name = token.group('name')
            if scopes:
                name = scopes[-1] + '$' + name
            elif re.search(r'\bpublic\b', source[declaration_start:token.start()]):
                public_type = name
            pending_type = name
        elif value == '{':
            scopes.append(pending_type)
            pending_type = None
            declaration_start = token.end()
        elif value == '}':
            if scopes:
                scopes.pop()
            declaration_start = token.end()
        elif value == ';':
            pending_type = None
            declaration_start = token.end()
        elif not main_class and scopes and scopes[-1]:
            modifiers = source[declaration_start:token.start()]
            if re.search(r'(?<![\w$])static(?![\w$])', modifiers):
                main_class = scopes[-1]
    return main_class, public_type


def find_main_class(code):
    return java_entry_point(code)[0]


def parse_trace_options(req):
    """요청의 선택 필드 → trace_java 키워드 인자. 잘못되면 ValueError.

    - recordFrom : 줄 번호(1 이상 정수 또는 숫자 문자열) 또는 메서드 이름("solve", "Main.solve")
    - maxSteps   : 기록할 단계 수 (1 ~ MAX_STEPS_LIMIT)
    - sampleEvery: N 단계마다 1개 기록 (1 ~ SAMPLE_EVERY_LIMIT)
    """
    opts = {}
    rf = req.get('recordFrom')
    if rf is not None:
        if isinstance(rf, bool) or not isinstance(rf, (int, str)):
            raise ValueError('recordFrom')
        rf = str(rf).strip()
        if not _RECORD_FROM.fullmatch(rf) or (rf.isdigit() and int(rf) < 1):
            raise ValueError('recordFrom')
        opts['record_from'] = rf
    for key, name, limit in (('maxSteps', 'max_steps', MAX_STEPS_LIMIT), ('sampleEvery', 'sample_every', SAMPLE_EVERY_LIMIT)):
        v = req.get(key)
        if v is None:
            continue
        if isinstance(v, bool) or not isinstance(v, int) or not 1 <= v <= limit:
            raise ValueError(key)
        opts[name] = v
    return opts


def trace_java(code, stdin, record_from=None, max_steps=None, sample_every=None):
    java = find_tool('java')
    if not java:
        return {'ok': False, 'fatal': 'java 를 찾을 수 없어요. JDK(17 이상)를 설치해 주세요.'}
    try:
        ensure_tracer()
    except Exception as e:  # noqa: BLE001
        return {'ok': False, 'fatal': str(e)}

    # package 선언은 지운다 (줄 수는 유지)
    code = re.sub(r'^(\s*)package\s+[\w.]+\s*;', lambda m: m.group(1), code, flags=re.M)
    main_cls, public_type = java_entry_point(code)
    if not main_cls:
        return {'ok': False, 'syntax': True, 'error': {'line': 1, 'msg': 'public static void main(String[] args) 메서드가 있는 클래스가 필요해요.'}, 'steps': [], 'out': ''}
    file_name = (public_type or 'TraceSource') + '.java'

    work = tempfile.mkdtemp(prefix='cv_java_')
    try:
        src_dir = os.path.join(work, 'src')
        cls_dir = os.path.join(work, 'classes')
        os.makedirs(src_dir)
        os.makedirs(cls_dir)
        src = os.path.join(src_dir, file_name)
        with open(src, 'w', encoding='utf-8', newline='\n') as f:
            f.write(code)
        rc, out, err = run([find_tool('javac'), '-J-Duser.language=en', '-encoding', 'UTF-8', '-g', '-d', cls_dir, src])
        if rc != 0:
            text = (err or out).replace('\r\n', '\n')
            errs = re.findall(r'\.java:(\d+): error: (.*)', text)
            if errs:
                line = int(errs[0][0])
                msg = '\n'.join(f'{l}번째 줄: {m}' for l, m in errs[:5])
            else:
                line, msg = 0, text.strip()[:800]
            return {'ok': False, 'syntax': True, 'error': {'line': line, 'msg': '컴파일 오류\n' + msg}, 'steps': [], 'out': ''}
        stdin_file = os.path.join(work, 'stdin.txt')
        with open(stdin_file, 'w', encoding='utf-8', newline='\n') as f:
            f.write(stdin or '')
        steps = min(max(int(max_steps or MAX_STEPS), 1), MAX_STEPS_LIMIT)
        every = min(max(int(sample_every or 1), 1), SAMPLE_EVERY_LIMIT)
        cmd = [java, '-Dfile.encoding=UTF-8', '-cp', JAVA_BUILD, 'JavaTracer', cls_dir, main_cls, stdin_file, str(steps), JAVA_BUILD,
               record_from or '-', str(every), str(int(TRACE_WALL_SECONDS * 1000))]
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        hard_limit = TRACE_WALL_SECONDS + 45   # 추적기가 스스로 못 멈출 때(JVM 기동·종료 지연 등)만
        try:
            ob, eb = p.communicate(timeout=hard_limit)
        except subprocess.TimeoutExpired:
            kill_tree(p)
            return {'ok': False, 'fatal': f'실행 시간이 너무 오래 걸려서({hard_limit}초) 멈췄어요.'}
        out, err = ob.decode('utf-8', 'replace'), eb.decode('utf-8', 'replace')
        try:
            result = json.loads(out)
            if result['ok'] and not result['steps']:
                skipped = result.get('skipped')
                if skipped and not skipped.get('hit'):
                    result['ok'] = False
                    result['error'] = {'line': 0, 'msg': f'기록 시작 위치({record_from})에 한 번도 닿지 않았어요.'}
                    return result
                return {'ok': False, 'fatal': f'{main_cls}.main(String[]) 실행을 추적하지 못했어요.'}
            return result
        except json.JSONDecodeError:
            return {'ok': False, 'fatal': '추적기 실행 실패:\n' + (err or out)[:1500]}
    finally:
        shutil.rmtree(work, ignore_errors=True)


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows 레지스트리 MIME 설정에 휘둘리지 않게 (wasm 은 application/wasm 이어야 바로 컴파일된다)
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript',
                      '.json': 'application/json', '.zip': 'application/zip'}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        # vendor/<엔진>/ (tools/fetch_vendor.py 로 받은 엔진 파일, 버전별로 고정) 은 캐시해도 된다. vendor.js 는 제외
        vendor = self.command in ('GET', 'HEAD') and re.match(r'/vendor/[^/?]+/', self.path) is not None
        self.send_header('Cache-Control', 'max-age=86400' if vendor else 'no-store')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write('[server] ' + (fmt % args) + '\n')

    def _json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/health':
            return self._json({'ok': True, 'java': bool(find_tool('java') and find_tool('javac'))})
        return super().do_GET()

    def do_POST(self):
        if self.path != '/api/java':
            return self._json({'ok': False, 'fatal': 'not found'}, 404)
        self.close_connection = True
        port = self.server.server_port
        hosts = {f'localhost:{port}', f'127.0.0.1:{port}'}
        if port == 80:
            hosts.update({'localhost', '127.0.0.1'})
        host = self.headers.get_all('Host', [])
        origin = self.headers.get_all('Origin', [])
        if (len(host) != 1 or host[0].lower() not in hosts or
                (origin and (len(origin) != 1 or origin[0].lower() != 'http://' + host[0].lower()))):
            return self._json({'ok': False, 'fatal': '허용되지 않은 Host 또는 Origin이에요.'}, 403)
        content_types = self.headers.get_all('Content-Type', [])
        if len(content_types) != 1 or self.headers.get_content_type() != 'application/json':
            return self._json({'ok': False, 'fatal': 'Content-Type은 application/json이어야 해요.'}, 415)
        lengths = self.headers.get_all('Content-Length', [])
        if (self.headers.get_all('Transfer-Encoding') or len(lengths) != 1 or
                not re.fullmatch(r'[0-9]+', lengths[0])):
            return self._json({'ok': False, 'fatal': '유효한 Content-Length가 필요해요.'}, 400)
        length = lengths[0].lstrip('0')
        if len(length) > len(str(MAX_REQUEST_BYTES)) or int(length or '0') > MAX_REQUEST_BYTES:
            return self._json({'ok': False, 'fatal': '요청 크기는 1 MiB 이하여야 해요.'}, 413)
        n = int(length or '0')
        self.connection.settimeout(5)
        try:
            body = self.rfile.read(n)
            if len(body) != n:
                raise ValueError('Incomplete request body')
            req = json.loads(body.decode('utf-8'))
            if not isinstance(req, dict):
                raise ValueError('Expected a JSON object')
            code, stdin = req.get('code', ''), req.get('stdin', '')
            if not isinstance(code, str) or not isinstance(stdin, str):
                raise ValueError('Expected strings for code and stdin')
            code.encode('utf-8')
            stdin.encode('utf-8')
            opts = parse_trace_options(req)
        except TimeoutError:
            return self._json({'ok': False, 'fatal': '요청 본문 읽기 시간이 초과됐어요.'}, 408)
        except (ValueError, RecursionError):
            return self._json({'ok': False, 'fatal': '잘못된 요청'}, 400)
        if not _java_slot.acquire(blocking=False):
            return self._json({'ok': False, 'fatal': '이미 Java 코드가 실행 중이에요.'}, 429)
        try:
            # 선택 필드가 없으면 예전과 똑같이 호출
            result = trace_java(code, stdin, **opts) if opts else trace_java(code, stdin)
        finally:
            _java_slot.release()
        self._json(result)


if __name__ == '__main__':
    os.chdir(ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    print(f'코드 시각화 도구: http://localhost:{PORT}  (끄려면 Ctrl+C)')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
