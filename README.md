# 코드 시각화 도구

내가 쓴 **알고리즘 코드(Python · C · Java)**와 **SQL**이 실제로 어떻게 실행되는지 단계별로 보여주는 브라우저 프로그램이에요.

## 실행 방법
- `실행.bat` 더블클릭 → 브라우저에서 http://localhost:8765 이 열려요
  - Python(3.x)이 설치되어 있어야 해요 (`server.py`를 실행해요)
  - Java를 쓰려면 JDK 17 이상이 필요해요 (`java`, `javac`가 PATH 또는 JAVA_HOME에 있어야 해요)
- `index.html`을 브라우저로 바로 열어도 Python · C · SQL은 동작해요 (Java만 안 돼요)
- 처음에 인터넷에서 Python 엔진(Pyodide)과 SQLite 엔진(sql.js)을 내려받아요

## 알고리즘 탭 — 언어 선택: Python / C / Java
공통: 한 줄씩 실행하면서 변수, 함수 호출 스택(재귀), 배열·리스트·객체를 그림으로 보여줘요.
- 방금 바뀐 값은 노란색, `i`·`j`·`lo`·`hi`·`mid` 같은 인덱스 변수는 배열 칸 아래 ▲ 로 표시
- 2차원 배열은 표로 보여주고 `[r][c]`·`[i][j]` 현재 칸을 강조
- 입력값 칸 → Python `input()`, C `scanf`, Java `Scanner` 로 읽힘
- 단축키: `←` `→` 이전/다음, `Space` 재생, 코드 줄 클릭 → 그 줄이 실행되는 단계로 이동
- **🌙 다크 테마**: 위쪽 바 오른쪽 버튼으로 라이트/다크 전환 (다크는 VS Code Dark+ 색, 선택은 다음에 열 때도 유지)
- **언어 순서**: Java · C · Python — 처음엔 Java, 그 뒤로는 마지막에 쓰던 언어로 열려요
- **VS Code 색 에디터** (알고리즘·SQL 입력창, 재생 화면 모두)
  - VS Code 밝은 테마처럼 글자색으로 구분: 제어문(`if for return`) 보라 · 자료형/선언(`int def class`) 파랑 · 함수 갈색 · 클래스 청록 · 변수 남색 · 문자열 빨강 · 숫자 초록 · 주석 녹색
  - 괄호는 겹친 깊이마다 파랑 → 초록 → 갈색, 커서 옆 괄호는 짝과 함께 표시, 짝이 없으면 빨간 물결 밑줄
  - `;` (Python은 블록 끝 `:`) 빨간 글자 · 들여쓰기 단계마다 얇은 세로 안내선
- **자동완성**: 입력하면 후보 목록이 떠요 — `↑↓` 선택, `Enter`/`Tab` 넣기, `Esc` 닫기, `Ctrl+Space` 직접 열기
  - 내 코드의 변수·함수 이름, 키워드, 라이브러리 함수, 단축어가 같이 나와요
  - `.` 을 치면 그 변수 타입에 맞는 메서드 목록 (Java `sc.`→`nextInt()`, `list.`→`add()`, 배열→`length` · Python `q.`→`popleft()` · C `p->`→구조체 필드)
- **단축어**: 단어를 쓰고 `Tab` → 코드로 펼쳐져요 (에디터 아래에 목록이 보여요)
  - Java: `sout` → `System.out.println();`, `sop`, `souf`, `psvm`/`main`, `fori`, `forj`, `iter`(for-each), `sc`(Scanner), `nint`, `cls`(Main 뼈대)
  - C: `pf` → `printf("\n");`, `sf` → `scanf("%d", &);`, `fori`, `forj`, `main`, `inc`, `st`
  - Python: `pr` → `print()`, `fori`, `inp`, `inl`, `defn`, `ifm`

### 🎮 도트 무대 (재생 화면 오른쪽 위 버튼)
- 실행한 뒤 **🎮 도트 무대**를 누르면 같은 단계를 픽셀아트 게임 화면으로 보여줘요
- **2차원 배열**: 격자 맵 위를 캐릭터가 `[i][j]`(코드에서 가장 많이 쓴 인덱스)를 따라 걸어가고, 지나간 칸은 초록 발자국이 남아요. 맵이 크면 카메라가 캐릭터를 따라가요
- **1차원 배열**: 값 크기만큼 기둥을 세우고, 인덱스 변수(`i`, `j`, `mid`, `lo`, `hi` …)마다 다른 색 캐릭터가 아래에 서요. 자리를 바꾸면 기둥이 점프해서 이동해요
- **배열이 없으면**: 변수 상자 사이를 캐릭터가 오가며 방금 바뀐 값을 가리켜요
- 오른쪽 **STACK 탑**: 함수를 부를 때마다 블록이 쌓이고(재귀면 `FACT N=4`, `FACT N=3` …), 돌아오면 빠져요
- `print` 하면 캐릭터가 말풍선으로 말해요 · 오류가 나면 화면이 빨개져요

### 🔎 자료구조 보기 (메모리 그림 · 도트 무대 아래 접이식 패널)
- 패널을 펼치면 **지금 단계**의 자료구조를 따로 그려요. 접어 두면 분석을 하지 않아서 재생이 느려지지 않아요
- **🌳 트리 · 연결 리스트 탭**: `left`/`right`·`children` 필드가 있으면 트리(위→아래), `next`/`prev` 필드가 있으면 연결 리스트(가로, `prev`는 아래쪽 청록 화살표)로 그려요
  - Python 객체 · Java 객체 · C 구조체(포인터·`malloc`)를 똑같이 다뤄요. `None`/`null`/`NULL`만 빈 링크로 보고, 숫자 `0`이나 인덱스 필드는 링크로 보지 않아요
  - 변수 이름(`head`, `cur`, `tail` …)이 가리키는 노드 위에 표시 · 방금 바뀐 노드는 노란색 · 순환이나 공유된 노드로 가는 링크는 점선
  - 링크가 하나도 없는 노드 하나짜리는 자동으로 고르지 않아요(위 선택 상자에서 직접 고를 수 있어요). 노드를 클릭하면 필드 값이 아래에 나와요
- **🕸 그래프 탭**: 인접 리스트(`[[1, 2], [0], …]`, `{1: [2, 3], …}`, `Map<Integer, List<Integer>>`)와 인접 행렬(정사각 0/1 · 숫자 = 가중치)을 원형으로 그려요
  - 정사각 0/1 배열은 행렬/리스트 두 해석 중 고를 수 있고, 간선이 대칭이면 **무방향으로 보기**를 켤 수 있어요
  - `visited`/`seen` 은 초록(방문), `q`/`queue`/`stack` 안의 정점은 굵은 테두리, `node`·`cur`·`v` 같은 변수는 정점 위 글자로 표시
  - 중복 간선은 `×2`, 자기 자신으로 가는 간선은 고리, 기록이 잘린 행은 점선 테두리(빈 칸을 0으로 채우지 않아요) · 정점을 클릭하면 이웃과 원본 행(`graph[2]`)을 보여줘요
  - C의 `struct E *head[N]` 같은 "연결 리스트 행"은 선택 상자에서 직접 골랐을 때만 그래프로 읽어요
- 탭 위에서 `←` `→`는 탭 전환이고, 패널 안의 `Space`/`Enter`는 재생을 건드리지 않아요

### Python
- 브라우저 속 실제 Python(Pyodide)에서 실행해요

### C (브라우저 안의 교육용 C 인터프리터)
- 변수마다 **타입과 메모리 주소**를 보여주고, 포인터는 가리키는 곳으로 **화살표**를 그려요
- `malloc` 블록은 오른쪽 힙에, `char *s = "..."` 문자열 상수는 "읽기 전용"으로 표시
- `static` 지역 변수, 구조체/`->`, `typedef`, `enum`, `#define` 매크로, `switch` fall-through 지원
- 실제 C처럼 오류를 잡아줘요: NULL 역참조, 배열 범위 초과, 문자열 상수 수정, free 후 접근, double free, `scanf`에 `&` 빠뜨림
- 함수 포인터와 `qsort`/`bsearch` 지원, `int dp[1001][1001]` 같은 큰 전역 배열 OK (전역 32MB · 스택 8MB · 힙 약 23MB)
- 지원 안 함: `goto`, 지정 초기화(`.x = 1`), `#ifdef` 같은 조건부 컴파일, C++
- 크기: char 1, short 2, int 4, long 8, float 4, double 8, 포인터 8바이트 (64비트 기준)

### Java (이 PC의 JDK로 실제 실행)
- `server.py`가 코드를 컴파일하고, 디버거(JDI)로 한 줄씩 멈추면서 상태를 읽어와요
- `this`, `static` 필드(모든 객체가 공유), 상속된 필드(같은 이름이면 `Parent.x`/`Child.x`로 구분)를 보여줘요
- 배열, `ArrayList`, `LinkedList`, `ArrayDeque`, `HashMap`, `HashSet`, `TreeMap`, `StringBuilder` 내용을 그대로 보여줘요
- `public static void main`이 있는 클래스부터 실행해요 (`package` 줄은 무시)
- 한 줄에 반복문을 다 쓰면(`for (...) a[i] = i;`) 그 줄 안의 반복은 한 단계로 보여요

### 단계가 많을 때
- 처음 1000단계(C는 2000단계)까지만 한 줄씩 기록하고, 나머지는 **기록 없이 끝까지 실행**해요 → 출력과 마지막 상태는 그대로 볼 수 있어요
- 8~10초 넘게 끝나지 않으면 무한 루프로 보고 멈춰요
- Python·C는 백그라운드(Web Worker)에서 실행돼서 실행 중에도 화면이 멈추지 않아요. **■ 중지** 버튼(또는 `Esc`)으로 언제든 끊을 수 있고, 15초 안에 안 끝나면 자동으로 끊어요
  - 중지하면 그때까지의 단계는 남지 않아요. Python은 중지한 뒤 엔진을 다시 준비해요(몇 초)
  - 브라우저가 Worker를 막으면 예전처럼 화면에서 바로 실행해요(이때는 중지 버튼이 안 나와요)
- 그래도 흐름을 이해하려면 문제의 작은 예제 입력을 넣는 게 제일 좋아요

### 백준 · 프로그래머스 코드 그대로 넣기
- **백준**: 코드를 그대로 붙여 넣고, 예제 입력을 입력값 칸에 넣으면 돼요 (Java는 `class Main`, `BufferedReader`도 OK)
- **프로그래머스**: `solution` 함수만 있는 코드를 넣으면 자동으로 **프로그래머스 모드**가 돼요
  - 입력값 칸에 입출력 예의 인자를 쉼표로 적어요. 예) `[1, 5, 2, 6], [[2, 5, 3]]` 또는 `"ab", 3`
  - 끝에 `solution(...)` 을 부르고 결과를 출력하는 코드가 자동으로 붙어요 (Python·Java)

## SQL 탭
- SELECT를 **실제 실행 순서**대로 FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT 단계로 나눠 중간 결과 표를 보여줘요
- WHERE/HAVING에서 걸러지는 행·그룹, GROUP BY 묶음, 조인에서 NULL로 채워진 행 등을 색으로 구분해요
- UNION/INTERSECT/EXCEPT(MINUS), UPDATE/DELETE/INSERT 전후 비교도 지원해요
- SQLite 기반: `NVL`, `NVL2`, `DECODE`, `DUAL`, `MINUS`는 오라클처럼 쓸 수 있게 맞췄고, `ROWNUM`과 `(+)` 조인은 안 돼요

## 파일 구성
- `index.html` 화면 · `style.css` 스타일 · `common.js` 공통(에디터, 탭, 테마)
- `py.js` 알고리즘 탭 연결 (실행 → 정규화 → 재생) — 실제 일은 아래 `trace-*.js` 들이 나눠서 해요
- `trace-editor.js` 언어 선택 · 예제 · 코드 에디터 · 프로그래머스 모드 입력
- `trace-runner-ui.js` Python·C·Java 실행 (Worker · 중지 · 시간 초과 화면) · `runner.js` Web Worker 관리 (Worker를 못 쓰면 메인 스레드로)
- `python-tracer.js` Python 추적기(sys.settrace) + Python 예제
- `trace-adapters.js` 엔진별 결과(Python·C·Java)를 공통 Trace 형식으로 정규화 · `trace-model.js` 공통 Trace 조회(주소/ID 색인, 역참조, 요약)
- `trace-player.js` 단계 재생(슬라이더·단축키·설명·출력) · `trace-memory-view.js` 메모리 그림(변수·객체·포인터 화살표)
- `trace-visual-model.js` 트리·연결 리스트·그래프 감지와 모델 · `trace-visual-layout.js` 좌표 계산 · `trace-visual-view.js` 🔎 자료구조 보기 패널(탭)
- `dotview.js` 🎮 도트 무대
- `cinterp.js` C 인터프리터 · `cview.js` C 예제
- `javaclient.js` Java 예제 + 서버 호출 · `java/JavaTracer.java`, `java/JTLauncher.java` JDI 추적기
- `server.py` 로컬 서버 (정적 파일 + `/api/java`) · `sqlviz.js` SQL 단계별 시각화
- `tests/` 테스트 — `node --test tests` (JS) · `python -m unittest discover tests` (Java 추적기 · 서버)
