"""실행.bat 도우미 — 포트 확인 · 서버가 준비되면 브라우저 열기

    python tools/launcher.py check 8765   # 종료 코드 0 = 비어 있음, 1 = 이 도구 서버가 이미 실행 중, 2 = 다른 프로그램이 사용 중
    python tools/launcher.py open 8765    # /api/health 가 응답할 때까지 기다렸다가 브라우저 열기
"""
import json
import socket
import sys
import time
import urllib.request
import webbrowser

FREE, OURS, BUSY = 0, 1, 2


def health(port, timeout=1.0):
    """이 도구의 server.py 가 그 포트에서 응답하면 True"""
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/health', timeout=timeout) as r:  # noqa: S310
            return r.status == 200 and json.loads(r.read().decode('utf-8')).get('ok') is True
    except Exception:  # noqa: BLE001
        return False


def port_open(port, timeout=0.5):
    """누군가 그 포트에서 연결을 받고 있으면 True"""
    try:
        with socket.create_connection(('127.0.0.1', port), timeout=timeout):
            return True
    except OSError:
        return False


def can_bind(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        s.bind(('127.0.0.1', port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def check(port):
    if port_open(port):
        return OURS if health(port) else BUSY
    return FREE if can_bind(port) else BUSY


def wait_and_open(port, limit=30.0, opener=webbrowser.open, sleep=time.sleep, clock=time.monotonic):
    url = f'http://localhost:{port}'
    end = clock() + limit
    while clock() < end:
        if health(port, timeout=0.5):
            opener(url)
            return True
        sleep(0.2)
    print(f'[launcher] {int(limit)}초 안에 서버가 응답하지 않아 브라우저를 열지 못했어요. 직접 {url} 을 열어 주세요.')
    return False


def main(argv):
    if len(argv) < 2 or argv[0] not in ('check', 'open') or not argv[1].isdigit():
        print(__doc__)
        return 64
    port = int(argv[1])
    if argv[0] == 'check':
        # 안내 문구는 여기서 출력한다 (실행.bat 안의 한글 echo 는 chcp 65001 에서 cmd 가 잘못 읽는 경우가 있어서)
        result = check(port)
        if result == OURS:
            print(f'코드 시각화 도구가 이미 http://localhost:{port} 에서 실행 중이에요. 브라우저만 열게요.')
        elif result == BUSY:
            print()
            print(f'[!] 포트 {port} 를 다른 프로그램이 쓰고 있어서 서버를 켤 수 없어요.')
            print('    - 그 프로그램을 끄고 다시 실행하거나')
            print('    - 명령 프롬프트에서 다른 포트로 실행하세요:  set PORT=8766  다음에  실행.bat')
            print()
        return result
    return 0 if wait_and_open(port) else 1


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.exit(main(sys.argv[1:]))
