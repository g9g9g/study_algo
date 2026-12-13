# UI 3b 색상 마이그레이션

## 3b 적용 결과

3a 레이아웃과 거터 경로가 반영된 소스 위에 적용했다. 색을 바꿀 필요가 없는 곳은 기존 테마의 색을 컴포넌트 토큰으로 옮겼다. CSS 개별 규칙의 우선순위와 간격의 픽셀값을 유지했다. 아래 적용 결과 뒤의 인벤토리는 준비 당시의 줄 번호와 설계 대비 계산이다.

| 요소 | 테마 | 기존 → 적용 | 비교 바탕 또는 글자 | 대비 전 → 후 |
|---|---|---|---|---:|
| 방금 실행 기호 | 라이트 | `#34a853` → `#14532d` | `#e2f5e7` | 2.68:1 → 8.00:1 |
| 방금 실행 기호 | 다크 | `#34a853` → `#bbf7d0` | `#1d3b28` | 4.02:1 → 10.14:1 |
| 다음 실행·반환 기호 | 라이트 | `#d97706` → `#855900` | `#fff1b8` | 2.81:1 → 5.41:1 |
| 다음 실행·반환 기호 | 다크 | `#d97706` → `#fde68a` | `#4a3f12` | 3.28:1 → 8.39:1 |
| 오류 줄 기호 | 라이트 | `#dc2626` → `#991b1b` | `#fde2e2` | 3.94:1 → 6.79:1 |
| 오류 줄 기호 | 다크 | `#dc2626` → `#fca5a5` | `#4a1f1f` | 2.89:1 → 7.34:1 |
| 오류 줄·출력 경계 | 다크 | `#dc2626` → `#fca5a5` | `#4a1f1f` | 2.89:1 → 7.34:1 |
| 일반 버튼·선택·기록 입력 경계 | 라이트 | `#e2e5ee` → `#70788a` | `#ffffff` | 1.26:1 → 4.43:1 |
| 일반 버튼 hover 경계 | 라이트 | `#c4c8d6` → `#70788a` | `#f8f9fc` | 1.59:1 → 4.21:1 |
| 일반 버튼·선택·입력 경계 | 다크 | `#3a3a40` → `#8991a5` | `#232326` | 1.39:1 → 4.97:1 |
| 일반 버튼 hover 경계 | 다크 | `#4a4a52` → `#8991a5` | `#33333a` | 1.43:1 → 3.97:1 |
| 주 버튼·활성 보기·일부 배지 바탕과 흰 글자 | 다크 | `#6366f1` → `#5b5fe9` | `#ffffff` | 4.47:1 → 4.93:1 |
| 방금 실행 줄·견본 경계 | 라이트 | `#34a853` → `#237444` | `#e2f5e7` | 2.68:1 → 5.05:1 |
| 다음 실행 줄·견본·SQL 절 경계 | 라이트 | `#f5b301` → `#855900` | `#fff1b8` | 1.64:1 → 5.41:1 |
| 코드 타입 | 라이트 | `#267f99` → `#00556c` | `#fff1b8` | 4.05:1 → 7.36:1 |
| 코드 숫자 | 라이트 | `#098658` → `#07543b` | `#fff1b8` | 4.06:1 → 7.92:1 |
| 코드·SQL 키워드 | 다크 | `#569cd6` → `#9dc4ff` | `#4a3f12` | 3.54:1 → 5.85:1 |
| 코드 제어 구문 | 다크 | `#c586c0` → `#e3a6f0` | `#4a3f12` | 3.75:1 → 5.46:1 |
| 코드·SQL 문자열 | 다크 | `#ce9178` → `#ffbcaa` | `#4a3f12` | 3.95:1 → 6.48:1 |
| 코드 주석 | 다크 | `#6a9955` → `#add399` | `#4a3f12` | 3.13:1 → 6.24:1 |
| SQL 문자열 | 라이트 | `#b45309` → `#881f23` | `#fff1b8` | 4.43:1 → 8.17:1 |
| SQL 활성 칩 번호 | 라이트 | `#c7c9f5` → `#ffffff` | `#4f46e5` | 3.92:1 → 6.29:1 |
| SQL 진행 화살표 | 라이트 | `#b8bccb` → `#50596b` | `#fafbfd` | 1.83:1 → 6.80:1 |
| SQL 완료 배지 바탕과 흰 글자 | 라이트 | `#16a34a` → `#237444` | `#ffffff` | 3.30:1 → 5.75:1 |
| SQL NULL 값 | 라이트 | `#a1a1aa` → `#5f6673` (회색 유지, JOIN 보충 행 보라와 구분) | `#f5f3ff` | 2.34:1 → 5.25:1 |
| SQL 유지 행 기호 | 라이트 | `#16a34a` → `#14532d` | `#e7f8ee` | 2.99:1 → 8.27:1 |
| SQL 유지 행 기호 | 다크 | `#16a34a` → `#bbf7d0` | `#173323` | 4.15:1 → 11.29:1 |
| SQL 제외 행 글자 | 라이트 | `#b6b9c4` → `#643438` | `#fdeeee` | 1.74:1 → 8.92:1 |
| SQL 제외 행 기호 | 라이트 | `#dc2626` → `#643438` | `#fdeeee` | 4.29:1 → 8.92:1 |
| SQL 제외 행 기호 | 다크 | `#dc2626` → `#fecaca` | `#3d1d1d` | 3.12:1 → 10.43:1 |
| 메모리 ID | 라이트 | `#a5a8c0` → `#50596b` | `#ffffff` | 2.34:1 → 7.04:1 |
| 메모리 인덱스·행렬 머리글·자동완성 매개변수 | 라이트 | `#a3a8b8` → `#50596b` | `#ffffff` | 2.37:1 → 7.04:1 |
| 메모리 자료형·자동완성 설명 | 라이트 | `#9aa0b4` → `#50596b` | `#ffffff` | 2.61:1 → 7.04:1 |
| 메모리 주소 | 라이트 | `#b3b8c8` → `#50596b` | `#ffffff` | 1.98:1 → 7.04:1 |
| 메모리 16진수 | 라이트 | `#8b90a5` → `#50596b` | `#ffffff` | 3.17:1 → 7.04:1 |
| 메모리 미초기화 값 | 라이트 | `#c0c4d2` → `#50596b` | `#ffffff` | 1.74:1 → 7.04:1 |
| 메모리 인라인 괄호 | 라이트 | `#9ca3af` → `#50596b` | `#ffffff` | 2.54:1 → 7.04:1 |
| 자동완성 하단 | 라이트 | `#a3a8b8` → `#374151` | `#ffffff` | 2.37:1 → 10.31:1 |
| 메모리 포인터·타임라인 값 | 다크 | `#6366f1` → `#c7d2fe` | `#1f1f1f` | 3.69:1 → 11.05:1 |
| SQL 테이블 별칭 | 다크 | `#6366f1` → `#c7d2fe` | `#2a2b45` | 3.07:1 → 9.20:1 |
| 메모리 화살표 선(불투명도 0.85) | 다크 | `#6366f1` → `#818cf8` | `#232326` | 2.91:1 → 4.18:1 |
| 메모리 참조점·화살촉 | 다크 | `#6366f1` → `#818cf8` | `#1f1f1f` | 3.69:1 → 5.53:1 |
| 자료구조 노드·종단 경계 | 라이트 | `#9aa3c7` → `#70788a` | `#ffffff` | 2.49:1 → 4.43:1 |
| 자료구조 노드·종단 경계 | 다크 | `#5b6079` → `#8991a5` | `#26262b` | 2.43:1 → 4.77:1 |
| 자료구조 선택 경계·강조 간선 | 라이트 | `#f59e0b` → `#855900` | `#ffffff` | 2.15:1 → 6.13:1 |
| 에디터 괄호 | 라이트 | `#319331` → `#245522` | `#ffffff` | 3.93:1 → 8.76:1 |
| 호출 중단 글자 | 다크 | `#6ee7b7` → `#fecaca` | `#1f1f1f` | 10.81:1 → 11.39:1 |
| 도트 짝수 막대 글자 | 공통 | `#ffffff` → `#050509` | `#7c83f6` | 3.26:1 → 6.23:1 |
| 도트 홀수 막대 글자 | 공통 | `#ffffff` → `#050509` | `#6366f1` | 4.47:1 → 4.56:1 |
| 도트 변수 상자 값 | 공통 | `#ffffff` → `#0c0806` | `#a0703c` | 4.31:1 → 4.63:1 |
| 도트 미확인 셀 물음표 | 공통 | `#3c4066` → `#898fb8` | `#1a1c30` | 1.69:1 → 5.34:1 |
| 도트 오류 HUD 글자(오류 오버레이 후) | 공통 | `#ef4444` → `#fd8691` | `#2f1c2c` | 4.22:1 → 6.80:1 |

도트 오류 HUD 행은 같은 오류 오버레이를 글자와 배경에 합성한 실효색이다. 원래 글자 토큰은 `#ef4444`, 적용값은 `#ff8f9c`다. 벽과 이동 경로의 채움은 기존 팔레트에 따른 1.29:1, 1.55:1이다.

SQL `mark`의 직접 텍스트는 브라우저 기본 검정에서 테마 글자색 상속으로 바꿨다. 다크 강조 배경에서 2.01:1 → 7.05:1이다. 구문 토큰은 자식 요소에 계속 적용된다.

줄 번호와 단계 배지의 현재 값은 조사 시점에 이미 들어 있던 대비 보정값이다. 같은 색을 이관했고, SQL JOIN 보충 행과 범례는 같은 NULL 배경 토큰을 사용한다. 호출 중단은 다크의 공통 완료색에 덮이지 않게 했다.

### 브라우저 확인 항목

- 라이트/다크 전환 및 재로드에서 줄 번호, 단계 배지, 포커스 링, 다음 줄·오류 줄과 SQL `mark`를 확인한다.
- SQL JOIN의 NULL 보충 행·견본, WHERE 제외 행과 그룹 머리글을 비교한다. 그룹 필터와 행 상태 우선순위를 확인한다.
- C 연결 리스트에서 메모리 직접 경로와 `path.gutter`의 선과 화살촉을 확인한다. 자료구조에서 선택·방문·큐가 겹치는 정점과 타임라인의 공백을 확인한다.
- 도트 무대에서 빈 화면, 홀수·짝수 막대, 변수 상자, 미확인 셀과 오류 HUD를 확인한다. 재생 중 테마를 바꿔도 현재 단계·캐릭터 위치와 팔레트가 유지되는지 확인한다.
- 390px과 1440px 이상에서 기존 재생 도크와 메모리/자료구조 나란히 보기 배치를 비교한다.

## 준비 시점 인벤토리

### 토큰 설계

- `--t-*`를 새로 정의한다. 기존 `--pri`는 버튼 바탕, 작은 글자, 선과 포커스에 함께 쓰이고 `--line`도 장식 구분선과 조작 경계에 함께 쓰인다. 별도 이름을 두면 화면 단위로 이관하면서 해당 용도를 구분할 수 있다. 구 변수 삭제는 모든 참조를 옮긴 뒤 한다.
- `--t-bg`, `--t-panel`, `--t-raised`, `--t-input`, `--t-code`가 기본 표면이다. 입력 및 노드처럼 경계로 조작 대상을 식별하는 경우 `--t-boundary`를 쓴다. `--t-border`는 장식 구분선용이다.
- `--t-text`, `--t-secondary`, `--t-weak`는 밝거나 어두운 각 테마 표면 위에서 쓰는 글자다. `--t-inverse`, `--t-inverse-muted`는 상단 바 등 어두운 표면용이다. 채운 주 버튼과 옅은 강조 영역에는 각각 `primary-*`, `accent-*`를 쓴다.
- 실행됨, 다음 실행, 값 변경, 현재 호출, 방문, 큐, 오류, 경고, 성공, SQL NULL 보충·제외·유지 행 등은 각 역할에 `fg`, `bg`, `border`를 둔다. 상태를 함께 표시할 때는 방문 채움 + 큐 외곽선처럼 별도 표시 채널을 쓴다.
- 코드 색은 `--t-syntax-*`로 에디터, 재생 코드, SQL 구문에 공용한다. SQL 그룹은 데이터 범주이므로 `group-0..7`의 본문과 그룹 머리글을 각각 지정한다. `--dot-*`는 두 테마가 공유하는 도트 전용 원색과 합성색이다.
- 공유 간격은 2~24px, 글자 크기는 0.6875~2.5rem, 반지름은 3~12px 및 pill이다. 우선 패널 제목·버튼·보조문을 맞춘다. 코드 줄의 높이와 편집기 패딩은 JS 좌표 계산과 맞물리므로 해당 계산과 함께 별도로 이관한다.

## 토큰 대비

8비트 sRGB를 채널별로 선형화한 뒤 상대 휘도 \(L = 0.2126R + 0.7152G + 0.0722B\)를 계산했다. 대비는 \((L_{밝음}+0.05)/(L_{어두움}+0.05)\)이다. 판정은 반올림 전 값에 적용한다. 일반 글자는 4.5:1, 큰 글자(24 CSS px 또는 굵은 18.67 CSS px 이상)와 식별에 필요한 경계·포커스·그래픽은 3:1을 사용한다. 장식 구분선, 숨겨진 요소 및 비활성 UI는 통계에서 제외한다. [WCAG 2.2 텍스트 대비](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [비텍스트 대비](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

기존 줄 번호 → `weak/code`, 단계 배지 → `accent-fg/accent-bg`, SQL NULL 보충 행 → `null-fg/null-bg`에 대응한다. 본문 표와 상세 표는 해당 조합을 포함한다.

아래 수치는 새 토큰을 불투명하게 그렸을 때의 결과다. 한 행에 여러 조합이 있으면 요약 표에 테마별 최솟값을 표시한다. 적용 후 브라우저에서 상속, 캐스케이드, 투명도와 포커스 인접색을 확인한다.

| 용도 | 전경 역할 | 배경 역할 | 기준 | 라이트 최저 | 다크 최저 |
|---|---|---|---:|---:|---:|
| text | `text` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg` | 4.5:1 | 12.45:1 | 10.14:1 |
| secondary | `secondary` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg` | 4.5:1 | 8.19:1 | 7.59:1 |
| weak | `weak` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg` | 4.5:1 | 5.60:1 | 6.09:1 |
| accent-fg | `accent-fg` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg` | 4.5:1 | 7.90:1 | 7.73:1 |
| executed 본문 | `executed-fg` | `executed-bg`, `panel`, `raised` | 4.5:1 | 8.00:1 | 11.01:1 |
| executed 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `executed-bg` | 4.5:1 | 6.19:1 | 7.05:1 |
| executed 경계 | `executed-border` | `executed-bg`, `panel`, `code`, `raised` | 3:1 | 5.05:1 | 8.66:1 |
| next 본문 | `next-fg` | `next-bg`, `panel`, `raised` | 4.5:1 | 7.65:1 | 10.71:1 |
| next 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `next-bg` | 4.5:1 | 6.21:1 | 7.04:1 |
| next 경계 | `next-border` | `next-bg`, `panel`, `code`, `raised` | 3:1 | 5.41:1 | 7.99:1 |
| change 본문 | `change-fg` | `change-bg`, `panel`, `raised` | 4.5:1 | 6.90:1 | 9.43:1 |
| change 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `change-bg` | 4.5:1 | 5.60:1 | 6.20:1 |
| change 경계 | `change-border` | `change-bg`, `panel`, `code`, `raised` | 3:1 | 4.88:1 | 7.04:1 |
| call 본문 | `call-fg` | `call-bg`, `panel`, `raised` | 4.5:1 | 8.77:1 | 9.84:1 |
| call 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `call-bg` | 4.5:1 | 6.22:1 | 7.22:1 |
| call 경계 | `call-border` | `call-bg`, `panel`, `code`, `raised` | 3:1 | 5.61:1 | 7.40:1 |
| visited 본문 | `visited-fg` | `visited-bg`, `panel`, `raised` | 4.5:1 | 8.30:1 | 11.02:1 |
| visited 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `visited-bg` | 4.5:1 | 6.41:1 | 7.05:1 |
| visited 경계 | `visited-border` | `visited-bg`, `panel`, `code`, `raised` | 3:1 | 5.23:1 | 8.67:1 |
| queued 본문 | `queued-fg` | `queued-bg`, `panel`, `raised` | 4.5:1 | 8.49:1 | 9.42:1 |
| queued 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `queued-bg` | 4.5:1 | 5.77:1 | 7.07:1 |
| queued 경계 | `queued-border` | `queued-bg`, `panel`, `code`, `raised` | 3:1 | 5.49:1 | 7.43:1 |
| error 본문 | `error-fg` | `error-bg`, `panel`, `raised` | 4.5:1 | 6.79:1 | 10.10:1 |
| error 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `error-bg` | 4.5:1 | 5.75:1 | 7.72:1 |
| error 경계 | `error-border` | `error-bg`, `panel`, `code`, `raised` | 3:1 | 5.28:1 | 7.70:1 |
| warning 본문 | `warning-fg` | `warning-bg`, `panel`, `raised` | 4.5:1 | 8.46:1 | 10.59:1 |
| warning 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `warning-bg` | 4.5:1 | 6.36:1 | 7.57:1 |
| warning 경계 | `warning-border` | `warning-bg`, `panel`, `code`, `raised` | 3:1 | 6.60:1 | 8.50:1 |
| success 본문 | `success-fg` | `success-bg`, `panel`, `raised` | 4.5:1 | 8.27:1 | 11.29:1 |
| success 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `success-bg` | 4.5:1 | 6.39:1 | 7.23:1 |
| success 경계 | `success-border` | `success-bg`, `panel`, `code`, `raised` | 3:1 | 5.22:1 | 8.88:1 |
| null 본문 | `null-fg` | `null-bg`, `panel`, `raised` | 4.5:1 | 9.99:1 | 10.61:1 |
| null 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `null-bg` | 4.5:1 | 6.42:1 | 7.79:1 |
| null 경계 | `null-border` | `null-bg`, `panel`, `code`, `raised` | 3:1 | 6.48:1 | 7.98:1 |
| excluded 본문 | `excluded-fg` | `excluded-bg`, `panel`, `raised` | 4.5:1 | 8.92:1 | 9.87:1 |
| excluded 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `excluded-bg` | 4.5:1 | 6.25:1 | 7.54:1 |
| excluded 경계 | `excluded-border` | `excluded-bg`, `panel`, `code`, `raised` | 3:1 | 6.13:1 | 7.52:1 |
| keep 본문 | `keep-fg` | `keep-bg`, `panel`, `raised` | 4.5:1 | 8.27:1 | 11.29:1 |
| keep 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `keep-bg` | 4.5:1 | 6.39:1 | 7.23:1 |
| keep 경계 | `keep-border` | `keep-bg`, `panel`, `code`, `raised` | 3:1 | 5.22:1 | 8.88:1 |
| return 본문 | `return-fg` | `return-bg`, `panel`, `raised` | 4.5:1 | 8.13:1 | 11.57:1 |
| return 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `return-bg` | 4.5:1 | 6.61:1 | 7.61:1 |
| return 경계 | `return-border` | `return-bg`, `panel`, `code`, `raised` | 3:1 | 5.75:1 | 8.63:1 |
| info 본문 | `info-fg` | `info-bg`, `panel`, `raised` | 4.5:1 | 8.87:1 | 10.78:1 |
| info 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `info-bg` | 4.5:1 | 6.61:1 | 7.55:1 |
| info 경계 | `info-border` | `info-bg`, `panel`, `code`, `raised` | 3:1 | 5.57:1 | 7.93:1 |
| sort 본문 | `sort-fg` | `sort-bg`, `panel`, `raised` | 4.5:1 | 8.02:1 | 11.25:1 |
| sort 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `sort-bg` | 4.5:1 | 6.51:1 | 7.40:1 |
| sort 경계 | `sort-border` | `sort-bg`, `panel`, `code`, `raised` | 3:1 | 5.67:1 | 8.39:1 |
| life 본문 | `life-fg` | `life-bg`, `panel`, `raised` | 4.5:1 | 8.77:1 | 10.08:1 |
| life 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `life-bg` | 4.5:1 | 6.22:1 | 7.40:1 |
| life 경계 | `life-border` | `life-bg`, `panel`, `code`, `raised` | 3:1 | 5.61:1 | 7.02:1 |
| snippet 본문 | `snippet-fg` | `snippet-bg`, `panel`, `raised` | 4.5:1 | 7.79:1 | 10.71:1 |
| snippet 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `snippet-bg` | 4.5:1 | 6.32:1 | 7.04:1 |
| snippet 경계 | `snippet-border` | `snippet-bg`, `panel`, `code`, `raised` | 3:1 | 5.50:1 | 7.99:1 |
| completion-keyword 본문 | `completion-keyword-fg` | `completion-keyword-bg`, `panel`, `raised` | 4.5:1 | 8.21:1 | 10.55:1 |
| completion-keyword 안의 기본·보조 텍스트 | `text`, `secondary`, `weak` | `completion-keyword-bg` | 4.5:1 | 5.99:1 | 7.70:1 |
| completion-keyword 경계 | `completion-keyword-border` | `completion-keyword-bg`, `panel`, `code`, `raised` | 3:1 | 6.71:1 | 8.04:1 |
| 구문 keyword | `syntax-keyword` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 8.26:1 | 6.46:1 |
| 구문 control | `syntax-control` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 7.37:1 | 6.03:1 |
| 구문 function | `syntax-function` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 6.92:1 | 8.72:1 |
| 구문 type | `syntax-type` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 6.64:1 | 7.91:1 |
| 구문 variable | `syntax-variable` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 10.10:1 | 8.24:1 |
| 구문 constant | `syntax-constant` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 7.34:1 | 7.40:1 |
| 구문 string | `syntax-string` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 7.36:1 | 7.15:1 |
| 구문 number | `syntax-number` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 7.13:1 | 8.54:1 |
| 구문 comment | `syntax-comment` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 6.22:1 | 6.89:1 |
| 구문 bracket-1 | `syntax-bracket-1` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 8.26:1 | 9.27:1 |
| 구문 bracket-2 | `syntax-bracket-2` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 6.96:1 | 6.26:1 |
| 구문 bracket-3 | `syntax-bracket-3` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 7.18:1 | 7.57:1 |
| 구문 invalid | `syntax-invalid` | `code`, `hover`, `executed-bg`, `next-bg`, `error-bg`, `return-bg`, `change-bg`, `selection`, `accent-bg` | 4.5:1 | 6.03:1 | 6.68:1 |
| inverse | `inverse` | `bar` | 4.5:1 | 15.99:1 | 18.63:1 |
| inverse-muted | `inverse-muted` | `bar` | 4.5:1 | 11.95:1 | 13.92:1 |
| inverse | `inverse` | `bar-hover` | 4.5:1 | 11.82:1 | 12.66:1 |
| inverse-muted | `inverse-muted` | `bar-hover` | 4.5:1 | 8.83:1 | 9.46:1 |
| inverse | `inverse` | `bar-active` | 4.5:1 | 9.64:1 | 11.70:1 |
| inverse-muted | `inverse-muted` | `bar-active` | 4.5:1 | 7.21:1 | 8.74:1 |
| primary-fg | `primary-fg` | `primary-bg` | 4.5:1 | 7.90:1 | 6.29:1 |
| primary-fg | `primary-fg` | `primary-hover` | 4.5:1 | 9.93:1 | 7.90:1 |
| inverse | `inverse` | `danger-bg` | 4.5:1 | 6.47:1 | 6.47:1 |
| inverse | `inverse` | `danger-hover` | 4.5:1 | 8.31:1 | 8.31:1 |
| inverse | `inverse` | `range-bg` | 4.5:1 | 5.47:1 | 5.47:1 |
| console-fg | `console-fg` | `console-bg` | 4.5:1 | 14.33:1 | 14.33:1 |
| SQL 그룹 0 | `text`, `weak` | `group-0-bg`, `group-0-head` | 4.5:1 | 4.72:1 | 5.90:1 |
| SQL 그룹 1 | `text`, `weak` | `group-1-bg`, `group-1-head` | 4.5:1 | 5.49:1 | 5.38:1 |
| SQL 그룹 2 | `text`, `weak` | `group-2-bg`, `group-2-head` | 4.5:1 | 5.20:1 | 5.57:1 |
| SQL 그룹 3 | `text`, `weak` | `group-3-bg`, `group-3-head` | 4.5:1 | 5.09:1 | 6.31:1 |
| SQL 그룹 4 | `text`, `weak` | `group-4-bg`, `group-4-head` | 4.5:1 | 5.31:1 | 5.51:1 |
| SQL 그룹 5 | `text`, `weak` | `group-5-bg`, `group-5-head` | 4.5:1 | 6.05:1 | 5.06:1 |
| SQL 그룹 6 | `text`, `weak` | `group-6-bg`, `group-6-head` | 4.5:1 | 5.07:1 | 6.05:1 |
| SQL 그룹 7 | `text`, `weak` | `group-7-bg`, `group-7-head` | 4.5:1 | 5.59:1 | 5.07:1 |
| 포커스 | `focus` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg`, `executed-bg`, `next-bg`, `change-bg`, `call-bg`, `visited-bg`, `queued-bg`, `error-bg`, `warning-bg`, `success-bg`, `null-bg`, `excluded-bg`, `keep-bg`, `return-bg`, `info-bg`, `sort-bg`, `life-bg`, `snippet-bg`, `completion-keyword-bg` | 3:1 | 6.28:1 | 5.78:1 |
| 상단 포커스 | `focus-inverse` | `bar`, `bar-hover`, `bar-active` | 3:1 | 6.47:1 | 7.84:1 |
| 컨트롤·노드 경계 | `boundary` | `bg`, `panel`, `raised`, `input`, `code`, `code-chip`, `hover`, `readonly`, `selection`, `accent-bg`, `change-bg`, `visited-bg`, `queued-bg` | 3:1 | 3.52:1 | 3.65:1 |
| 버튼 경계 | `primary-border`, `danger-border` | `panel`, `raised` | 3:1 | 6.25:1 | 7.76:1 |
| 토스트 상태 경계 | `inverse-success`, `inverse-warning`, `inverse-error` | `bar` | 3:1 | 8.42:1 | 9.82:1 |
| 상단 컨트롤 경계 | `focus-inverse` | `bar`, `bar-hover`, `bar-active` | 3:1 | 6.47:1 | 7.84:1 |
| 단계 배지 경계 | `accent-border` | `accent-bg`, `panel` | 3:1 | 5.61:1 | 7.02:1 |
| 변경 애니메이션 | `text`, `weak`, `syntax-string`, `syntax-number`, `syntax-control`, `syntax-variable` | `change-flash` | 4.5:1 | 5.15:1 | 5.14:1 |
| SQL NULL 값 | `null-fg` | `null-bg`, `panel`, `keep-bg`, `excluded-bg`, `sort-bg`, `group-0-bg`, `group-1-bg`, `group-2-bg`, `group-3-bg`, `group-4-bg`, `group-5-bg`, `group-6-bg`, `group-7-bg` | 4.5:1 | 9.72:1 | 9.35:1 |
| 상단 알림 | `inverse-muted` | `bar` | 4.5:1 | 11.95:1 | 13.92:1 |
| 선·화살촉·현재 위치 | `edge`, `edge-alt`, `edge-extra`, `cursor` | `panel`, `raised`, `accent-bg`, `life-bg`, `visited-bg`, `change-bg` | 3:1 | 4.35:1 | 5.89:1 |
| 큐와 방문 중첩 | `queued-border` | `visited-bg`, `queued-bg`, `panel` | 3:1 | 5.49:1 | 7.40:1 |
| 큰 본문 | `text` | `bg`, `panel`, `raised` | 3:1 | 14.24:1 | 13.60:1 |

### 조합별 계산값

토큰 이름의 공통 접두사는 `--t-`다. 각 셀은 라이트 / 다크 순이다.

<details>
<summary>text · text</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `bg` 14.24:1 / 15.62:1 · `panel` 15.66:1 / 14.50:1 · `raised` 15.12:1 / 13.60:1 · `input` 15.66:1 / 14.67:1 · `code` 15.66:1 / 14.67:1 · `code-chip` 14.00:1 / 12.39:1 · `hover` 13.99:1 / 11.49:1 · `readonly` 14.95:1 / 13.09:1 · `selection` 12.45:1 / 10.14:1 · `accent-bg` 13.82:1 / 12.32:1 |

</details>

<details>
<summary>secondary · secondary</summary>

| 전경 | 배경과 대비 |
|---|---|
| `secondary` | `bg` 9.38:1 / 11.69:1 · `panel` 10.31:1 / 10.85:1 · `raised` 9.95:1 / 10.18:1 · `input` 10.31:1 / 10.98:1 · `code` 10.31:1 / 10.98:1 · `code-chip` 9.22:1 / 9.27:1 · `hover` 9.21:1 / 8.60:1 · `readonly` 9.84:1 / 9.80:1 · `selection` 8.19:1 / 7.59:1 · `accent-bg` 9.10:1 / 9.22:1 |

</details>

<details>
<summary>weak · weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `weak` | `bg` 6.41:1 / 9.38:1 · `panel` 7.04:1 / 8.71:1 · `raised` 6.80:1 / 8.17:1 · `input` 7.04:1 / 8.81:1 · `code` 7.04:1 / 8.81:1 · `code-chip` 6.30:1 / 7.44:1 · `hover` 6.29:1 / 6.90:1 · `readonly` 6.73:1 / 7.86:1 · `selection` 5.60:1 / 6.09:1 · `accent-bg` 6.22:1 / 7.40:1 |

</details>

<details>
<summary>accent-fg · accent-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `accent-fg` | `bg` 9.04:1 / 11.90:1 · `panel` 9.93:1 / 11.05:1 · `raised` 9.59:1 / 10.37:1 · `input` 9.93:1 / 11.18:1 · `code` 9.93:1 / 11.18:1 · `code-chip` 8.89:1 / 9.44:1 · `hover` 8.87:1 / 8.76:1 · `readonly` 9.49:1 / 9.97:1 · `selection` 7.90:1 / 7.73:1 · `accent-bg` 8.77:1 / 9.39:1 |

</details>

<details>
<summary>executed 본문 · executed-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `executed-fg` | `executed-bg` 8.00:1 / 11.01:1 · `panel` 9.11:1 / 13.60:1 · `raised` 8.80:1 / 12.76:1 |

</details>

<details>
<summary>executed 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `executed-bg` 13.75:1 / 11.74:1 |
| `secondary` | `executed-bg` 9.06:1 / 8.78:1 |
| `weak` | `executed-bg` 6.19:1 / 7.05:1 |

</details>

<details>
<summary>executed 경계 · executed-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `executed-border` | `executed-bg` 5.05:1 / 8.66:1 · `panel` 5.75:1 / 10.70:1 · `code` 5.75:1 / 10.82:1 · `raised` 5.55:1 / 10.04:1 |

</details>

<details>
<summary>next 본문 · next-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `next-fg` | `next-bg` 7.65:1 / 10.71:1 · `panel` 8.67:1 / 13.24:1 · `raised` 8.37:1 / 12.42:1 |

</details>

<details>
<summary>next 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `next-bg` 13.81:1 / 11.73:1 |
| `secondary` | `next-bg` 9.09:1 / 8.78:1 |
| `weak` | `next-bg` 6.21:1 / 7.04:1 |

</details>

<details>
<summary>next 경계 · next-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `next-border` | `next-bg` 5.41:1 / 7.99:1 · `panel` 6.13:1 / 9.87:1 · `code` 6.13:1 / 9.99:1 · `raised` 5.92:1 / 9.26:1 |

</details>

<details>
<summary>change 본문 · change-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `change-fg` | `change-bg` 6.90:1 / 9.43:1 · `panel` 8.67:1 / 13.24:1 · `raised` 8.37:1 / 12.42:1 |

</details>

<details>
<summary>change 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `change-bg` 12.45:1 / 10.33:1 |
| `secondary` | `change-bg` 8.20:1 / 7.73:1 |
| `weak` | `change-bg` 5.60:1 / 6.20:1 |

</details>

<details>
<summary>change 경계 · change-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `change-border` | `change-bg` 4.88:1 / 7.04:1 · `panel` 6.13:1 / 9.87:1 · `code` 6.13:1 / 9.99:1 · `raised` 5.92:1 / 9.26:1 |

</details>

<details>
<summary>call 본문 · call-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `call-fg` | `call-bg` 8.77:1 / 9.84:1 · `panel` 9.93:1 / 11.87:1 · `raised` 9.59:1 / 11.14:1 |

</details>

<details>
<summary>call 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `call-bg` 13.82:1 / 12.02:1 |
| `secondary` | `call-bg` 9.10:1 / 9.00:1 |
| `weak` | `call-bg` 6.22:1 / 7.22:1 |

</details>

<details>
<summary>call 경계 · call-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `call-border` | `call-bg` 5.61:1 / 7.40:1 · `panel` 6.36:1 / 8.93:1 · `code` 6.36:1 / 9.03:1 · `raised` 6.14:1 / 8.38:1 |

</details>

<details>
<summary>visited 본문 · visited-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `visited-fg` | `visited-bg` 8.30:1 / 11.02:1 · `panel` 9.11:1 / 13.60:1 · `raised` 8.80:1 / 12.76:1 |

</details>

<details>
<summary>visited 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `visited-bg` 14.26:1 / 11.75:1 |
| `secondary` | `visited-bg` 9.39:1 / 8.79:1 |
| `weak` | `visited-bg` 6.41:1 / 7.05:1 |

</details>

<details>
<summary>visited 경계 · visited-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `visited-border` | `visited-bg` 5.23:1 / 8.67:1 · `panel` 5.75:1 / 10.70:1 · `code` 5.75:1 / 10.82:1 · `raised` 5.55:1 / 10.04:1 |

</details>

<details>
<summary>queued 본문 · queued-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `queued-fg` | `queued-bg` 8.49:1 / 9.42:1 · `panel` 10.36:1 / 11.60:1 · `raised` 10.00:1 / 10.88:1 |

</details>

<details>
<summary>queued 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `queued-bg` 12.83:1 / 11.78:1 |
| `secondary` | `queued-bg` 8.45:1 / 8.82:1 |
| `weak` | `queued-bg` 5.77:1 / 7.07:1 |

</details>

<details>
<summary>queued 경계 · queued-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `queued-border` | `queued-bg` 5.49:1 / 7.43:1 · `panel` 6.70:1 / 9.14:1 · `code` 6.70:1 / 9.24:1 · `raised` 6.47:1 / 8.58:1 |

</details>

<details>
<summary>error 본문 · error-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `error-fg` | `error-bg` 6.79:1 / 10.10:1 · `panel` 8.31:1 / 11.39:1 · `raised` 8.03:1 / 10.69:1 |

</details>

<details>
<summary>error 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `error-bg` 12.79:1 / 12.86:1 |
| `secondary` | `error-bg` 8.42:1 / 9.62:1 |
| `weak` | `error-bg` 5.75:1 / 7.72:1 |

</details>

<details>
<summary>error 경계 · error-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `error-border` | `error-bg` 5.28:1 / 7.70:1 · `panel` 6.47:1 / 8.68:1 · `code` 6.47:1 / 8.78:1 · `raised` 6.25:1 / 8.15:1 |

</details>

<details>
<summary>warning 본문 · warning-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `warning-fg` | `warning-bg` 8.46:1 / 10.59:1 · `panel` 9.37:1 / 12.18:1 · `raised` 9.05:1 / 11.42:1 |

</details>

<details>
<summary>warning 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `warning-bg` 14.13:1 / 12.61:1 |
| `secondary` | `warning-bg` 9.30:1 / 9.44:1 |
| `weak` | `warning-bg` 6.36:1 / 7.57:1 |

</details>

<details>
<summary>warning 경계 · warning-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `warning-border` | `warning-bg` 6.60:1 / 8.50:1 · `panel` 7.31:1 / 9.77:1 · `code` 7.31:1 / 9.89:1 · `raised` 7.06:1 / 9.17:1 |

</details>

<details>
<summary>success 본문 · success-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `success-fg` | `success-bg` 8.27:1 / 11.29:1 · `panel` 9.11:1 / 13.60:1 · `raised` 8.80:1 / 12.76:1 |

</details>

<details>
<summary>success 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `success-bg` 14.21:1 / 12.04:1 |
| `secondary` | `success-bg` 9.35:1 / 9.01:1 |
| `weak` | `success-bg` 6.39:1 / 7.23:1 |

</details>

<details>
<summary>success 경계 · success-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `success-border` | `success-bg` 5.22:1 / 8.88:1 · `panel` 5.75:1 / 10.70:1 · `code` 5.75:1 / 10.82:1 · `raised` 5.55:1 / 10.04:1 |

</details>

<details>
<summary>null 본문 · null-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `null-fg` | `null-bg` 9.99:1 / 10.61:1 · `panel` 10.95:1 / 11.87:1 · `raised` 10.58:1 / 11.14:1 |

</details>

<details>
<summary>null 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `null-bg` 14.27:1 / 12.97:1 |
| `secondary` | `null-bg` 9.40:1 / 9.70:1 |
| `weak` | `null-bg` 6.42:1 / 7.79:1 |

</details>

<details>
<summary>null 경계 · null-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `null-border` | `null-bg` 6.48:1 / 7.98:1 · `panel` 7.10:1 / 8.93:1 · `code` 7.10:1 / 9.03:1 · `raised` 6.86:1 / 8.38:1 |

</details>

<details>
<summary>excluded 본문 · excluded-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `excluded-fg` | `excluded-bg` 8.92:1 / 9.87:1 · `panel` 10.05:1 / 11.39:1 · `raised` 9.70:1 / 10.69:1 |

</details>

<details>
<summary>excluded 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `excluded-bg` 13.90:1 / 12.56:1 |
| `secondary` | `excluded-bg` 9.15:1 / 9.40:1 |
| `weak` | `excluded-bg` 6.25:1 / 7.54:1 |

</details>

<details>
<summary>excluded 경계 · excluded-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `excluded-border` | `excluded-bg` 6.13:1 / 7.52:1 · `panel` 6.91:1 / 8.68:1 · `code` 6.91:1 / 8.78:1 · `raised` 6.67:1 / 8.15:1 |

</details>

<details>
<summary>keep 본문 · keep-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `keep-fg` | `keep-bg` 8.27:1 / 11.29:1 · `panel` 9.11:1 / 13.60:1 · `raised` 8.80:1 / 12.76:1 |

</details>

<details>
<summary>keep 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `keep-bg` 14.21:1 / 12.04:1 |
| `secondary` | `keep-bg` 9.35:1 / 9.01:1 |
| `weak` | `keep-bg` 6.39:1 / 7.23:1 |

</details>

<details>
<summary>keep 경계 · keep-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `keep-border` | `keep-bg` 5.22:1 / 8.88:1 · `panel` 5.75:1 / 10.70:1 · `code` 5.75:1 / 10.82:1 · `raised` 5.55:1 / 10.04:1 |

</details>

<details>
<summary>return 본문 · return-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `return-fg` | `return-bg` 8.13:1 / 11.57:1 · `panel` 8.67:1 / 13.24:1 · `raised` 8.37:1 / 12.42:1 |

</details>

<details>
<summary>return 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `return-bg` 14.69:1 / 12.68:1 |
| `secondary` | `return-bg` 9.67:1 / 9.49:1 |
| `weak` | `return-bg` 6.61:1 / 7.61:1 |

</details>

<details>
<summary>return 경계 · return-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `return-border` | `return-bg` 5.75:1 / 8.63:1 · `panel` 6.13:1 / 9.87:1 · `code` 6.13:1 / 9.99:1 · `raised` 5.92:1 / 9.26:1 |

</details>

<details>
<summary>info 본문 · info-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `info-fg` | `info-bg` 8.87:1 / 10.78:1 · `panel` 9.46:1 / 12.42:1 · `raised` 9.13:1 / 11.65:1 |

</details>

<details>
<summary>info 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `info-bg` 14.69:1 / 12.58:1 |
| `secondary` | `info-bg` 9.67:1 / 9.41:1 |
| `weak` | `info-bg` 6.61:1 / 7.55:1 |

</details>

<details>
<summary>info 경계 · info-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `info-border` | `info-bg` 5.57:1 / 7.93:1 · `panel` 5.93:1 / 9.14:1 · `code` 5.93:1 / 9.24:1 · `raised` 5.73:1 / 8.58:1 |

</details>

<details>
<summary>sort 본문 · sort-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `sort-fg` | `sort-bg` 8.02:1 / 11.25:1 · `panel` 8.67:1 / 13.24:1 · `raised` 8.37:1 / 12.42:1 |

</details>

<details>
<summary>sort 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `sort-bg` 14.47:1 / 12.33:1 |
| `secondary` | `sort-bg` 9.53:1 / 9.22:1 |
| `weak` | `sort-bg` 6.51:1 / 7.40:1 |

</details>

<details>
<summary>sort 경계 · sort-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `sort-border` | `sort-bg` 5.67:1 / 8.39:1 · `panel` 6.13:1 / 9.87:1 · `code` 6.13:1 / 9.99:1 · `raised` 5.92:1 / 9.26:1 |

</details>

<details>
<summary>life 본문 · life-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `life-fg` | `life-bg` 8.77:1 / 10.08:1 · `panel` 9.93:1 / 11.87:1 · `raised` 9.59:1 / 11.14:1 |

</details>

<details>
<summary>life 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `life-bg` 13.82:1 / 12.32:1 |
| `secondary` | `life-bg` 9.10:1 / 9.22:1 |
| `weak` | `life-bg` 6.22:1 / 7.40:1 |

</details>

<details>
<summary>life 경계 · life-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `life-border` | `life-bg` 5.61:1 / 7.02:1 · `panel` 6.36:1 / 8.27:1 · `code` 6.36:1 / 8.36:1 · `raised` 6.14:1 / 7.76:1 |

</details>

<details>
<summary>snippet 본문 · snippet-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `snippet-fg` | `snippet-bg` 7.79:1 / 10.71:1 · `panel` 8.67:1 / 13.24:1 · `raised` 8.37:1 / 12.42:1 |

</details>

<details>
<summary>snippet 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `snippet-bg` 14.06:1 / 11.73:1 |
| `secondary` | `snippet-bg` 9.26:1 / 8.78:1 |
| `weak` | `snippet-bg` 6.32:1 / 7.04:1 |

</details>

<details>
<summary>snippet 경계 · snippet-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `snippet-border` | `snippet-bg` 5.50:1 / 7.99:1 · `panel` 6.13:1 / 9.87:1 · `code` 6.13:1 / 9.99:1 · `raised` 5.92:1 / 9.26:1 |

</details>

<details>
<summary>completion-keyword 본문 · completion-keyword-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `completion-keyword-fg` | `completion-keyword-bg` 8.21:1 / 10.55:1 · `panel` 9.65:1 / 11.92:1 · `raised` 9.32:1 / 11.19:1 |

</details>

<details>
<summary>completion-keyword 안의 기본·보조 텍스트 · text, secondary, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `completion-keyword-bg` 13.32:1 / 12.83:1 |
| `secondary` | `completion-keyword-bg` 8.77:1 / 9.60:1 |
| `weak` | `completion-keyword-bg` 5.99:1 / 7.70:1 |

</details>

<details>
<summary>completion-keyword 경계 · completion-keyword-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `completion-keyword-border` | `completion-keyword-bg` 6.71:1 / 8.04:1 · `panel` 7.88:1 / 9.09:1 · `code` 7.88:1 / 9.19:1 · `raised` 7.62:1 / 8.53:1 |

</details>

<details>
<summary>구문 keyword · syntax-keyword</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-keyword` | `code` 10.39:1 / 9.35:1 · `hover` 9.28:1 / 7.32:1 · `executed-bg` 9.13:1 / 7.48:1 · `next-bg` 9.17:1 / 7.48:1 · `error-bg` 8.49:1 / 8.19:1 · `return-bg` 9.75:1 / 8.08:1 · `change-bg` 8.26:1 / 6.58:1 · `selection` 8.26:1 / 6.46:1 · `accent-bg` 9.17:1 / 7.85:1 |

</details>

<details>
<summary>구문 control · syntax-control</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-control` | `code` 9.27:1 / 8.72:1 · `hover` 8.29:1 / 6.83:1 · `executed-bg` 8.15:1 / 6.97:1 · `next-bg` 8.18:1 / 6.97:1 · `error-bg` 7.58:1 / 7.64:1 · `return-bg` 8.70:1 / 7.53:1 · `change-bg` 7.38:1 / 6.14:1 · `selection` 7.37:1 / 6.03:1 · `accent-bg` 8.19:1 / 7.32:1 |

</details>

<details>
<summary>구문 function · syntax-function</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-function` | `code` 8.70:1 / 12.60:1 · `hover` 7.77:1 / 9.87:1 · `executed-bg` 7.64:1 / 10.08:1 · `next-bg` 7.68:1 / 10.08:1 · `error-bg` 7.11:1 / 11.05:1 · `return-bg` 8.16:1 / 10.89:1 · `change-bg` 6.92:1 / 8.88:1 · `selection` 6.92:1 / 8.72:1 · `accent-bg` 7.68:1 / 10.58:1 |

</details>

<details>
<summary>구문 type · syntax-type</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-type` | `code` 8.35:1 / 11.43:1 · `hover` 7.46:1 / 8.96:1 · `executed-bg` 7.33:1 / 9.15:1 · `next-bg` 7.36:1 / 9.14:1 · `error-bg` 6.82:1 / 10.02:1 · `return-bg` 7.83:1 / 9.88:1 · `change-bg` 6.64:1 / 8.05:1 · `selection` 6.64:1 / 7.91:1 · `accent-bg` 7.37:1 / 9.60:1 |

</details>

<details>
<summary>구문 variable · syntax-variable</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-variable` | `code` 12.70:1 / 11.92:1 · `hover` 11.35:1 / 9.34:1 · `executed-bg` 11.16:1 / 9.54:1 · `next-bg` 11.20:1 / 9.53:1 · `error-bg` 10.37:1 / 10.45:1 · `return-bg` 11.91:1 / 10.30:1 · `change-bg` 10.10:1 / 8.40:1 · `selection` 10.10:1 / 8.24:1 · `accent-bg` 11.21:1 / 10.01:1 |

</details>

<details>
<summary>구문 constant · syntax-constant</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-constant` | `code` 9.23:1 / 10.70:1 · `hover` 8.25:1 / 8.39:1 · `executed-bg` 8.11:1 / 8.57:1 · `next-bg` 8.14:1 / 8.56:1 · `error-bg` 7.54:1 / 9.38:1 · `return-bg` 8.66:1 / 9.25:1 · `change-bg` 7.34:1 / 7.54:1 · `selection` 7.34:1 / 7.40:1 · `accent-bg` 8.15:1 / 8.99:1 |

</details>

<details>
<summary>구문 string · syntax-string</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-string` | `code` 9.26:1 / 10.34:1 · `hover` 8.28:1 / 8.10:1 · `executed-bg` 8.14:1 / 8.28:1 · `next-bg` 8.17:1 / 8.27:1 · `error-bg` 7.57:1 / 9.06:1 · `return-bg` 8.69:1 / 8.94:1 · `change-bg` 7.37:1 / 7.29:1 · `selection` 7.36:1 / 7.15:1 · `accent-bg` 8.18:1 / 8.68:1 |

</details>

<details>
<summary>구문 number · syntax-number</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-number` | `code` 8.97:1 / 12.35:1 · `hover` 8.02:1 / 9.67:1 · `executed-bg` 7.88:1 / 9.88:1 · `next-bg` 7.92:1 / 9.87:1 · `error-bg` 7.33:1 / 10.82:1 · `return-bg` 8.42:1 / 10.67:1 · `change-bg` 7.14:1 / 8.70:1 · `selection` 7.13:1 / 8.54:1 · `accent-bg` 7.92:1 / 10.37:1 |

</details>

<details>
<summary>구문 comment · syntax-comment</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-comment` | `code` 7.83:1 / 9.97:1 · `hover` 6.99:1 / 7.81:1 · `executed-bg` 6.88:1 / 7.98:1 · `next-bg` 6.91:1 / 7.97:1 · `error-bg` 6.39:1 / 8.74:1 · `return-bg` 7.34:1 / 8.61:1 · `change-bg` 6.23:1 / 7.02:1 · `selection` 6.22:1 / 6.89:1 · `accent-bg` 6.91:1 / 8.37:1 |

</details>

<details>
<summary>구문 bracket-1 · syntax-bracket-1</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-bracket-1` | `code` 10.39:1 / 13.41:1 · `hover` 9.28:1 / 10.51:1 · `executed-bg` 9.13:1 / 10.73:1 · `next-bg` 9.17:1 / 10.73:1 · `error-bg` 8.49:1 / 11.76:1 · `return-bg` 9.75:1 / 11.59:1 · `change-bg` 8.26:1 / 9.45:1 · `selection` 8.26:1 / 9.27:1 · `accent-bg` 9.17:1 / 11.26:1 |

</details>

<details>
<summary>구문 bracket-2 · syntax-bracket-2</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-bracket-2` | `code` 8.76:1 / 9.06:1 · `hover` 7.83:1 / 7.10:1 · `executed-bg` 7.69:1 / 7.25:1 · `next-bg` 7.73:1 / 7.24:1 · `error-bg` 7.15:1 / 7.94:1 · `return-bg` 8.22:1 / 7.83:1 · `change-bg` 6.97:1 / 6.38:1 · `selection` 6.96:1 / 6.26:1 · `accent-bg` 7.73:1 / 7.61:1 |

</details>

<details>
<summary>구문 bracket-3 · syntax-bracket-3</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-bracket-3` | `code` 9.04:1 / 10.94:1 · `hover` 8.07:1 / 8.57:1 · `executed-bg` 7.94:1 / 8.76:1 · `next-bg` 7.97:1 / 8.75:1 · `error-bg` 7.38:1 / 9.59:1 · `return-bg` 8.48:1 / 9.46:1 · `change-bg` 7.19:1 / 7.71:1 · `selection` 7.18:1 / 7.57:1 · `accent-bg` 7.98:1 / 9.19:1 |

</details>

<details>
<summary>구문 invalid · syntax-invalid</summary>

| 전경 | 배경과 대비 |
|---|---|
| `syntax-invalid` | `code` 7.58:1 / 9.66:1 · `hover` 6.78:1 / 7.57:1 · `executed-bg` 6.66:1 / 7.73:1 · `next-bg` 6.69:1 / 7.72:1 · `error-bg` 6.19:1 / 8.46:1 · `return-bg` 7.11:1 / 8.35:1 · `change-bg` 6.03:1 / 6.80:1 · `selection` 6.03:1 / 6.68:1 · `accent-bg` 6.70:1 / 8.11:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `bar` 15.99:1 / 18.63:1 |

</details>

<details>
<summary>inverse-muted · inverse-muted</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse-muted` | `bar` 11.95:1 / 13.92:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `bar-hover` 11.82:1 / 12.66:1 |

</details>

<details>
<summary>inverse-muted · inverse-muted</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse-muted` | `bar-hover` 8.83:1 / 9.46:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `bar-active` 9.64:1 / 11.70:1 |

</details>

<details>
<summary>inverse-muted · inverse-muted</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse-muted` | `bar-active` 7.21:1 / 8.74:1 |

</details>

<details>
<summary>primary-fg · primary-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `primary-fg` | `primary-bg` 7.90:1 / 6.29:1 |

</details>

<details>
<summary>primary-fg · primary-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `primary-fg` | `primary-hover` 9.93:1 / 7.90:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `danger-bg` 6.47:1 / 6.47:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `danger-hover` 8.31:1 / 8.31:1 |

</details>

<details>
<summary>inverse · inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse` | `range-bg` 5.47:1 / 5.47:1 |

</details>

<details>
<summary>console-fg · console-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `console-fg` | `console-bg` 14.33:1 / 14.33:1 |

</details>

<details>
<summary>SQL 그룹 0 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-0-bg` 14.00:1 / 12.76:1 · `group-0-head` 10.50:1 / 9.83:1 |
| `weak` | `group-0-bg` 6.30:1 / 7.66:1 · `group-0-head` 4.72:1 / 5.90:1 |

</details>

<details>
<summary>SQL 그룹 1 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-1-bg` 14.86:1 / 12.43:1 · `group-1-head` 12.21:1 / 8.96:1 |
| `weak` | `group-1-bg` 6.68:1 / 7.46:1 · `group-1-head` 5.49:1 / 5.38:1 |

</details>

<details>
<summary>SQL 그룹 2 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-2-bg` 14.75:1 / 12.12:1 · `group-2-head` 11.57:1 / 9.27:1 |
| `weak` | `group-2-bg` 6.63:1 / 7.28:1 · `group-2-head` 5.20:1 / 5.57:1 |

</details>

<details>
<summary>SQL 그룹 3 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-3-bg` 14.34:1 / 13.12:1 · `group-3-head` 11.33:1 / 10.52:1 |
| `weak` | `group-3-bg` 6.45:1 / 7.88:1 · `group-3-head` 5.09:1 / 6.31:1 |

</details>

<details>
<summary>SQL 그룹 4 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-4-bg` 14.69:1 / 12.71:1 · `group-4-head` 11.80:1 / 9.18:1 |
| `weak` | `group-4-bg` 6.61:1 / 7.63:1 · `group-4-head` 5.31:1 / 5.51:1 |

</details>

<details>
<summary>SQL 그룹 5 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-5-bg` 15.14:1 / 11.42:1 · `group-5-head` 13.45:1 / 8.42:1 |
| `weak` | `group-5-bg` 6.81:1 / 6.86:1 · `group-5-head` 6.05:1 / 5.06:1 |

</details>

<details>
<summary>SQL 그룹 6 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-6-bg` 14.27:1 / 12.97:1 · `group-6-head` 11.28:1 / 10.08:1 |
| `weak` | `group-6-bg` 6.42:1 / 7.79:1 · `group-6-head` 5.07:1 / 6.05:1 |

</details>

<details>
<summary>SQL 그룹 7 · text, weak</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `group-7-bg` 15.01:1 / 11.97:1 · `group-7-head` 12.42:1 / 8.44:1 |
| `weak` | `group-7-bg` 6.75:1 / 7.19:1 · `group-7-head` 5.59:1 / 5.07:1 |

</details>

<details>
<summary>포커스 · focus</summary>

| 전경 | 배경과 대비 |
|---|---|
| `focus` | `bg` 7.19:1 / 8.91:1 · `panel` 7.90:1 / 8.27:1 · `raised` 7.63:1 / 7.76:1 · `input` 7.90:1 / 8.36:1 · `code` 7.90:1 / 8.36:1 · `code-chip` 7.07:1 / 7.07:1 · `hover` 7.06:1 / 6.55:1 · `readonly` 7.55:1 / 7.46:1 · `selection` 6.28:1 / 5.78:1 · `accent-bg` 6.98:1 / 7.02:1 · `executed-bg` 6.94:1 / 6.69:1 · `next-bg` 6.97:1 / 6.69:1 · `change-bg` 6.29:1 / 5.89:1 · `call-bg` 6.98:1 / 6.86:1 · `visited-bg` 7.20:1 / 6.70:1 · `queued-bg` 6.48:1 / 6.72:1 · `error-bg` 6.46:1 / 7.33:1 · `warning-bg` 7.13:1 / 7.19:1 · `success-bg` 7.17:1 / 6.87:1 · `null-bg` 7.21:1 / 7.39:1 · `excluded-bg` 7.02:1 / 7.16:1 · `keep-bg` 7.17:1 / 6.87:1 · `return-bg` 7.41:1 / 7.23:1 · `info-bg` 7.41:1 / 7.17:1 · `sort-bg` 7.31:1 / 7.03:1 · `life-bg` 6.98:1 / 7.02:1 · `snippet-bg` 7.10:1 / 6.69:1 · `completion-keyword-bg` 6.72:1 / 7.31:1 |

</details>

<details>
<summary>상단 포커스 · focus-inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `focus-inverse` | `bar` 10.72:1 / 12.49:1 · `bar-hover` 7.92:1 / 8.49:1 · `bar-active` 6.47:1 / 7.84:1 |

</details>

<details>
<summary>컨트롤·노드 경계 · boundary</summary>

| 전경 | 배경과 대비 |
|---|---|
| `boundary` | `bg` 4.03:1 / 5.63:1 · `panel` 4.43:1 / 5.23:1 · `raised` 4.28:1 / 4.90:1 · `input` 4.43:1 / 5.28:1 · `code` 4.43:1 / 5.28:1 · `code-chip` 3.96:1 / 4.47:1 · `hover` 3.96:1 / 4.14:1 · `readonly` 4.23:1 / 4.72:1 · `selection` 3.52:1 / 3.65:1 · `accent-bg` 3.91:1 / 4.44:1 · `change-bg` 3.52:1 / 3.72:1 · `visited-bg` 4.03:1 / 4.23:1 · `queued-bg` 3.63:1 / 4.24:1 |

</details>

<details>
<summary>버튼 경계 · primary-border, danger-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `primary-border` | `panel` 7.90:1 / 8.27:1 · `raised` 7.63:1 / 7.76:1 |
| `danger-border` | `panel` 6.47:1 / 8.68:1 · `raised` 6.25:1 / 8.15:1 |

</details>

<details>
<summary>토스트 상태 경계 · inverse-success, inverse-warning, inverse-error</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse-success` | `bar` 11.39:1 / 13.27:1 |
| `inverse-warning` | `bar` 11.09:1 / 12.92:1 |
| `inverse-error` | `bar` 8.42:1 / 9.82:1 |

</details>

<details>
<summary>상단 컨트롤 경계 · focus-inverse</summary>

| 전경 | 배경과 대비 |
|---|---|
| `focus-inverse` | `bar` 10.72:1 / 12.49:1 · `bar-hover` 7.92:1 / 8.49:1 · `bar-active` 6.47:1 / 7.84:1 |

</details>

<details>
<summary>단계 배지 경계 · accent-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `accent-border` | `accent-bg` 5.61:1 / 7.02:1 · `panel` 6.36:1 / 8.27:1 |

</details>

<details>
<summary>변경 애니메이션 · text, weak, syntax-string, syntax-number, syntax-control, syntax-variable</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `change-flash` 11.44:1 / 8.65:1 |
| `weak` | `change-flash` 5.15:1 / 5.19:1 |
| `syntax-string` | `change-flash` 6.77:1 / 6.10:1 |
| `syntax-number` | `change-flash` 6.56:1 / 7.28:1 |
| `syntax-control` | `change-flash` 6.78:1 / 5.14:1 |
| `syntax-variable` | `change-flash` 9.28:1 / 7.03:1 |

</details>

<details>
<summary>SQL NULL 값 · null-fg</summary>

| 전경 | 배경과 대비 |
|---|---|
| `null-fg` | `null-bg` 9.99:1 / 10.61:1 · `panel` 10.95:1 / 11.87:1 · `keep-bg` 9.94:1 / 9.86:1 · `excluded-bg` 9.72:1 / 10.28:1 · `sort-bg` 10.13:1 / 10.09:1 · `group-0-bg` 9.80:1 / 10.45:1 · `group-1-bg` 10.40:1 / 10.18:1 · `group-2-bg` 10.32:1 / 9.92:1 · `group-3-bg` 10.03:1 / 10.74:1 · `group-4-bg` 10.28:1 / 10.41:1 · `group-5-bg` 10.59:1 / 9.35:1 · `group-6-bg` 9.99:1 / 10.61:1 · `group-7-bg` 10.50:1 / 9.80:1 |

</details>

<details>
<summary>상단 알림 · inverse-muted</summary>

| 전경 | 배경과 대비 |
|---|---|
| `inverse-muted` | `bar` 11.95:1 / 13.92:1 |

</details>

<details>
<summary>선·화살촉·현재 위치 · edge, edge-alt, edge-extra, cursor</summary>

| 전경 | 배경과 대비 |
|---|---|
| `edge` | `panel` 7.90:1 / 8.27:1 · `raised` 7.63:1 / 7.76:1 · `accent-bg` 6.98:1 / 7.02:1 · `life-bg` 6.98:1 / 7.02:1 · `visited-bg` 7.20:1 / 6.70:1 · `change-bg` 6.29:1 / 5.89:1 |
| `edge-alt` | `panel` 5.47:1 / 11.14:1 · `raised` 5.29:1 / 10.45:1 · `accent-bg` 4.83:1 / 9.46:1 · `life-bg` 4.83:1 / 9.46:1 · `visited-bg` 4.98:1 / 9.03:1 · `change-bg` 4.35:1 / 7.94:1 |
| `edge-extra` | `panel` 6.98:1 / 9.32:1 · `raised` 6.74:1 / 8.75:1 · `accent-bg` 6.17:1 / 7.92:1 · `life-bg` 6.17:1 / 7.92:1 · `visited-bg` 6.36:1 / 7.55:1 · `change-bg` 5.56:1 / 6.64:1 |
| `cursor` | `panel` 6.47:1 / 8.68:1 · `raised` 6.25:1 / 8.15:1 · `accent-bg` 5.71:1 / 7.38:1 · `life-bg` 5.71:1 / 7.38:1 · `visited-bg` 5.89:1 / 7.04:1 · `change-bg` 5.15:1 / 6.19:1 |

</details>

<details>
<summary>큐와 방문 중첩 · queued-border</summary>

| 전경 | 배경과 대비 |
|---|---|
| `queued-border` | `visited-bg` 6.10:1 / 7.40:1 · `queued-bg` 5.49:1 / 7.43:1 · `panel` 6.70:1 / 9.14:1 |

</details>

<details>
<summary>큰 본문 · text</summary>

| 전경 | 배경과 대비 |
|---|---|
| `text` | `bg` 14.24:1 / 15.62:1 · `panel` 15.66:1 / 14.50:1 · `raised` 15.12:1 / 13.60:1 |

</details>

### 도트 팔레트와 예외

두 테마에서 아래 대비는 같다. 바탕이 가변인 라벨과 오류 오버레이는 대표 합성 조합을 표시했다. 도트 무대에서 중요한 상태는 같은 단계의 DOM 텍스트나 외부 텍스트 요약에서도 확인할 수 있어야 한다.

| 전경 토큰 | 배경 토큰 또는 합성 바탕 | 기준 | 양쪽 테마 | 판정 |
|---|---|---:|---:|---|
| `--dot-text` | `--dot-sky` | 4.5:1 | 13.23:1 | 통과 |
| `--dot-muted` | `--dot-sky` | 4.5:1 | 5.00:1 | 통과 |
| `--dot-muted` | `--dot-hud-bg` | 4.5:1 | 5.70:1 | 통과 |
| `--dot-highlight` | `--dot-hud-bg` | 4.5:1 | 11.56:1 | 통과 |
| `--dot-hud-return` | `--dot-hud-bg` | 4.5:1 | 12.61:1 | 통과 |
| `--dot-hud-reference` | `--dot-hud-bg` | 4.5:1 | 9.82:1 | 통과 |
| `--dot-hud-error` | `--dot-hud-bg` | 4.5:1 | 4.70:1 | 통과 |
| `--dot-range-error` | `--dot-sky` | 4.5:1 | 8.19:1 | 통과 |
| `--dot-text` | `--dot-wall` | 4.5:1 | 6.37:1 | 통과 |
| `--dot-text` | `--dot-trail` | 4.5:1 | 5.30:1 | 통과 |
| `--dot-ink` | `--dot-highlight` | 4.5:1 | 10.96:1 | 통과 |
| `--dot-white` | `--dot-bar-even` | 4.5:1 | 3.26:1 | 미달 |
| `--dot-white` | `--dot-bar-odd` | 4.5:1 | 4.47:1 | 미달 |
| `--dot-white` | `--dot-crate-bg` | 4.5:1 | 4.31:1 | 미달 |
| `--dot-crate-label-fg` | `--dot-crate-label-bg` | 4.5:1 | 5.55:1 | 통과 |
| `--dot-white` | `--dot-stack-frame` | 4.5:1 | 4.76:1 | 통과 |
| `--dot-ink` | `--dot-stack-top` | 4.5:1 | 7.81:1 | 통과 |
| `--dot-unknown-text` | `--dot-unknown` | 4.5:1 | 1.69:1 | 미달 |
| `--dot-ink` | `--dot-white` | 4.5:1 | 16.78:1 | 통과 |
| `--dot-bubble-error-fg` | `--dot-bubble-error-bg` | 4.5:1 | 6.80:1 | 통과 |
| `--dot-wall` | `--dot-floor` | 3:1 | 1.29:1 | 미달 |
| `--dot-trail` | `--dot-floor` | 3:1 | 1.55:1 | 미달 |
| `--dot-highlight` | `--dot-floor` | 3:1 | 6.32:1 | 통과 |
| `--dot-ghost-text` | `--dot-label-bg` `#584707` | 4.5:1 | 4.90:1 | 통과 |
| `--dot-hud-error` | `--dot-hud-bg + error-overlay` `#2f1c2c` | 4.5:1 | 4.22:1 | 미달 |

## 권장 적용 순서

1. 3a 반영 후 색상 관련 선택자와 마크업을 재확인하고 `tokens.css`를 `style.css` 앞에 로드한다. 테마 초기화의 `html.dark`와 기존 저장값을 이용한다.
2. 줄 번호·단계 배지·포커스·SQL NULL 행과 견본을 먼저 옮긴다. `mark`는 브라우저 기본 글자색이 개입하므로 `color: inherit` 또는 상태 글자색을 명시하고 하위 구문색도 확인한다.
3. 공통 표면·텍스트·버튼을 옮기고 라이트/다크 선언을 정리한다. 다크의 범용 `button`·`textarea`와 컴포넌트 선택자가 덮어쓰는 경우를 확인한다. 상태 테두리는 안쪽 채움과 바깥쪽 인접 표면 모두에서 확인한다.
4. 코드·메모리·자료구조·호출 트리·타임라인·SQL 상태를 이관한다. 방문+큐, 변경+선택, 이전+현재 호출, SQL 그룹 머리글과 NULL·제외·정렬·변경 셀 중첩을 확인한다. 우선순위와 기존 `!important`는 먼저 파악하고, SQL 그룹·자동완성 아이콘의 색상 필터는 명시적 토큰 적용 시 제거한다.
5. 도트 CSS와 캔버스 팔레트를 함께 교체한다. 두 테마에서 레이아웃 전환·단계 이동·테마 전환 직후를 확인한다. 모든 소비자가 전환되면 별도 정리에서 구 변수와 중복 다크 선언을 정리한다.

### Canvas와 SVG

캔버스는 CSS `var(--dot-...)`를 색 문자열로 해석하지 않는다. 캔버스나 무대가 연결되고 토큰 스타일이 로드된 뒤, 캔버스에서 상속된 계산값을 한 번 읽는다. 예시는 필요한 역할을 늘릴 수 있는 최소 형태다.

```js
function readDotPalette(canvas) {
  const computed = getComputedStyle(canvas);
  const sky = computed.getPropertyValue("--dot-sky").trim();
  const text = computed.getPropertyValue("--dot-text").trim();
  return { sky: sky || "#20223a", text: text || "#e8ecff" };
}

// Cache the result in the stage state, then use the concrete colors.
const palette = readDotPalette(canvas);
ctx.fillStyle = palette.sky;
```

`getComputedStyle` 호출은 픽셀 루프·애니메이션 프레임 바깥에 둔다. 상수 `DC`, 스프라이트 6종의 기본색/밝은색, HUD, 배열·스택 상자를 같은 팔레트 객체에서 해석한다. 변경 가능한 토큰을 소비할 때는 `html.dark` 적용 후 캐시 갱신 → 다시 그리기 순서를 보장한다. 현재 테마 이벤트는 `common.js`에서 클래스 변경 후 `resize`를 발행한다. 반투명 레이어와 `ctx.globalAlpha`의 적용 순서도 유지한다.

SVG는 DOM CSS를 상속하므로 메모리 마커의 `fill="#6366f1"`를 클래스 기반 `fill: var(--t-edge)`로 옮기고 선과 화살촉을 통일한다. 자료구조 SVG의 마커와 타임라인은 이미 클래스를 쓴다. 강조 선의 마커도 해당 선의 색 역할을 공유하도록 맞춘다.

### 적용 시 확인할 지점

- 줄 번호와 구문·메모리 값 색은 상태 배경 위에서도 읽혀야 한다. 재생 코드 줄과 `kbd`의 불투명도, 비활성 버튼, 현재 호출과 선택 상태를 브라우저에서 확인한다.
- 포인터·화살표·타임라인 선은 얇고 일부에 불투명도가 적용된다. 정보가 있는 희미한 정점·간선과 `.tl-life`는 색 또는 선 모양으로 구분 가능하게 하고, 표의 명목 대비를 실제 합성색으로 다시 계산한다.
- 범례 견본의 바탕·전경·경계를 실제 상태와 공유한다. NULL 셀과 JOIN의 NULL 보충 행은 별개 정보이므로 색과 문구를 각각 확인한다.
- `html.dark .ct-ret` 같은 범용 다크 선언과 `.cl:hover`의 우선순위를 확인한다. 다크 입력 배경과 투명 텍스트 오버레이, 선택·캐럿을 함께 확인한다.
- 도트의 밝은 막대·상자와 벽/바닥 등은 유지한 기존 색에서 대비 미달이 남는다. 오류 오버레이와 변경 셀의 `globalAlpha`는 프레임에 따라 픽셀 대비를 바꾼다.

## JS·HTML 사용처

| 파일·위치 | 현재 색 또는 전달 경로 | 이관 대응 |
|---|---|---|
| `trace-memory-view.js:288` | SVG 마커의 `#6366f1` | `--t-edge` |
| `trace-memory-view.js:109` | 인라인 `border:0` | 경계 제거 유지 |
| `trace-visual-view.js:200, 220, 319, 487` | SVG 선·화살촉 클래스 | `.vp-edge`와 `.vp-head` CSS 매핑 참조 |
| `trace-history-view.js:259, 262, 272, 275, 276, 279, 280` | 타임라인 SVG 클래스 | 동명의 CSS 매핑 참조 |
| `trace-player.js:256, 311, 363` | 기록 공백의 인라인 좌표 또는 단계 표시 | `.gap-track i`·`.stepno` CSS 매핑 참조 |
| `sqlviz.js:269, 384, 402, 416, 421, 432, 443, 444, 445, 448, 478, 493, 507, 508, 509, 510, 540, 580, 599` | SQL 행·범례·설명 클래스 | SQL CSS 매핑 참조. `.sql-null-swatch`와 보충 행은 `--t-null-bg` 공유 |
| `common.js:58, 453` | 측정용 투명 경계 또는 테마 클래스 | 투명 경계 유지 및 토큰 캐시 갱신 기준 |
| `index.html:7` | 테마 초기화 및 스타일 로드 | 기존 클래스 사용, 토큰 스타일을 먼저 로드 |
| `share.js:124, 127, 128, 133, 136, 160` | 숨김용 불투명도 또는 토스트 클래스 | 토스트 CSS 매핑 참조 |
| `trace-editor.js:415, 416, 417` | 인라인 좌표와 크기 | 기록 시작 표시 CSS 매핑 참조 |

### 도트 캔버스 상세

| 파일·줄 | 현재 색 또는 전달 경로 → 토큰 | 용도 |
|---|---|---|
| `dotview.js:45` | `if (opts.shadow) dotText(ctx, str, x + sc, y + sc, opts.shadow, { scale: sc });` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:46` | `ctx.fillStyle = color;` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:62` | `#3b82f6` → `--dot-sprite-blue` · `#dbeafe` → `--dot-sprite-blue-light` · `#ec4899` → `--dot-sprite-pink` · `#fce7f3` → `--dot-sprite-pink-light` · `#22c55e` → `--dot-sprite-green` · `#dcfce7` → `--dot-sprite-green-light` | 팔레트 정의 |
| `dotview.js:63` | `#f59e0b` → `--dot-sprite-amber` · `#fef3c7` → `--dot-sprite-amber-light` · `#8b5cf6` → `--dot-sprite-purple` · `#ede9fe` → `--dot-sprite-purple-light` · `#14b8a6` → `--dot-sprite-teal` · `#ccfbf1` → `--dot-sprite-teal-light` | 팔레트 정의 |
| `dotview.js:66` | `#1e1b2e` → `--dot-ink` · `#111` → `--dot-eye` · `#fff` → `--dot-white` · `#facc15` → `--dot-highlight` | 팔레트 정의 |
| `dotview.js:67` | `ctx.globalAlpha = alpha;` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:72` | `ctx.fillStyle = map[ch];` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:76` | `ctx.globalAlpha = 1;` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:424` | `#20223a` → `--dot-sky` · `#262a46` → `--dot-sky-grid` · `#2e3354` → `--dot-grid` · `#3a4170` → `--dot-floor` · `#343b66` → `--dot-floor-alt` · `#e8ecff` → `--dot-text` · `#8a90b8` → `--dot-muted` | 팔레트 정의 |
| `dotview.js:425` | `#facc15` → `--dot-highlight` · `#2f6b5a` → `--dot-trail` · `#6b4f3a` → `--dot-wall` · `#86624a` → `--dot-wall-light` · `#1a1c30` → `--dot-unknown` · `#ef4444` → `--dot-hud-error` | 팔레트 정의 |
| `dotview.js:443` | `DC.sky` → `--dot-sky` | Canvas fillStyle |
| `dotview.js:445` | `DC.sky2` → `--dot-sky-grid` | Canvas fillStyle |
| `dotview.js:450` | `#000` → `--dot-shadow` | 픽셀 글자 |
| `dotview.js:450` | `DC.txt` → `--dot-text` | 픽셀 그리기 |
| `dotview.js:465` | `#151729` → `--dot-hud-bg` | Canvas fillStyle |
| `dotview.js:466` | `DC.hl` → `--dot-highlight` | 픽셀 그리기 |
| `dotview.js:469` | `#86efac` → `--dot-hud-return` | 픽셀 글자 |
| `dotview.js:470` | `DC.red` → `--dot-hud-error` | 픽셀 그리기 |
| `dotview.js:474` | `#93c5fd` → `--dot-hud-reference` | 픽셀 글자 |
| `dotview.js:476` | `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:486` | `rgba(239,68,68,.12)` → `--dot-error-overlay` | Canvas fillStyle |
| `dotview.js:535` | `#3c4066` → `--dot-unknown-text` | Canvas fillStyle |
| `dotview.js:535` | `DC.unknown` → `--dot-unknown` | Canvas fillStyle |
| `dotview.js:538` | `DC.wall` → `--dot-wall` · `DC.trail` → `--dot-trail` · `DC.floor` → `--dot-floor` · `DC.floor2` → `--dot-floor-alt` | Canvas fillStyle |
| `dotview.js:540` | `DC.wall2` → `--dot-wall-light` | Canvas fillStyle |
| `dotview.js:542` | `DC.hl` → `--dot-highlight` | Canvas fillStyle |
| `dotview.js:548` | `#1e1b2e` → `--dot-ink` | 픽셀 글자 |
| `dotview.js:548` | `DC.txt` → `--dot-text` | 픽셀 그리기 |
| `dotview.js:553` | `DC.sky` → `--dot-sky` | Canvas fillStyle |
| `dotview.js:554` | `DC.hl` → `--dot-highlight` · `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:555` | `DC.hl` → `--dot-highlight` · `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:569` | `rgba(0,0,0,.65)` → `--dot-label-bg` | Canvas fillStyle |
| `dotview.js:570` | `#c4b5fd` → `--dot-ghost-text` · `#fff` → `--dot-white` | 픽셀 글자 |
| `dotview.js:577` | `#fca5a5` → `--dot-range-error` | 픽셀 글자 |
| `dotview.js:607` | `#2b2f52` → `--dot-rail` | Canvas fillStyle |
| `dotview.js:612` | `DC.unknown` → `--dot-unknown` | Canvas fillStyle |
| `dotview.js:616` | `#6366f1` → `--dot-bar-odd` · `#7c83f6` → `--dot-bar-even` | Canvas fillStyle |
| `dotview.js:616` | `DC.hl` → `--dot-highlight` | Canvas fillStyle |
| `dotview.js:618` | `rgba(255,255,255,.25)` → `--dot-bevel-light` | Canvas fillStyle |
| `dotview.js:619` | `rgba(0,0,0,.25)` → `--dot-bevel-shadow` | Canvas fillStyle |
| `dotview.js:621` | `DC.txt` → `--dot-text` | 픽셀 그리기 |
| `dotview.js:622` | `#1e1b2e` → `--dot-ink` · `#fff` → `--dot-white` | 픽셀 글자 |
| `dotview.js:627` | `DC.hl` → `--dot-highlight` · `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:641` | `if (c.label) dotText(ctx, c.label, x + Math.round(4.5 * ss), y + 10 * ss + 2, c.pal.l, { center: true });` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:645` | `#fca5a5` → `--dot-range-error` | 픽셀 글자 |
| `dotview.js:659` | `#5b3a1e` → `--dot-crate-border` | Canvas fillStyle |
| `dotview.js:660` | `#a0703c` → `--dot-crate-bg` | Canvas fillStyle |
| `dotview.js:660` | `DC.hl` → `--dot-highlight` | Canvas fillStyle |
| `dotview.js:661` | `#5b3a1e` → `--dot-crate-border` | Canvas fillStyle |
| `dotview.js:662` | `#fde68a` → `--dot-crate-change` · `#c08a4a` → `--dot-crate-label-bg` | Canvas fillStyle |
| `dotview.js:663` | `#2b1a0c` → `--dot-crate-label-fg` | 픽셀 글자 |
| `dotview.js:664` | `#1e1b2e` → `--dot-ink` · `#fff` → `--dot-white` | 픽셀 글자 |
| `dotview.js:666` | `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:680` | `#1a1c30` → `--dot-unknown` | Canvas fillStyle |
| `dotview.js:681` | `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:689` | `#f59e0b` → `--dot-stack-top` · `#64748b` → `--dot-stack-frame` | Canvas fillStyle |
| `dotview.js:691` | `#fcd34d` → `--dot-stack-top-light` · `#94a3b8` → `--dot-stack-frame-light` | Canvas fillStyle |
| `dotview.js:695` | `#1e1b2e` → `--dot-ink` · `#fff` → `--dot-white` | 픽셀 글자 |
| `dotview.js:697` | `DC.hl` → `--dot-highlight` | 픽셀 그리기 |
| `dotview.js:699` | `#f59e0b` → `--dot-stack-top` | Canvas fillStyle |
| `dotview.js:701` | `ctx.globalAlpha = 1;` | 계산된 도트 팔레트 색 전달 또는 기존 합성 유지 |
| `dotview.js:707` | `#151729` → `--dot-hud-bg` | Canvas fillStyle |
| `dotview.js:715` | `DC.dim` → `--dot-muted` | 픽셀 그리기 |
| `dotview.js:717` | `#2b2f52` → `--dot-rail` | Canvas fillStyle |
| `dotview.js:717` | `DC.hl` → `--dot-highlight` | Canvas fillStyle |
| `dotview.js:718` | `#1e1b2e` → `--dot-ink` | 픽셀 글자 |
| `dotview.js:718` | `DC.txt` → `--dot-text` | 픽셀 그리기 |

## CSS 선언별 마이그레이션 표

동일 줄에 여러 선언이 있으면 속성별로 기재했다. 새 상태 전경·배경·테두리 중 현재 선언에 없는 역할은 교체 단계에서 필요한 경우 추가한다. `transparent`는 합성 동작을 유지한다. 색상값이 없는 `none`·`inherit`과 위치/치수 선언은 색상 교체 대상에서 제외했다.

| 파일·줄 | 선택자 | 속성 | 현재 색 | 토큰 |
|---|---|---|---|---|
| `style.css:2` | `:root` | `--bg` | `#f3f4f8` | `--t-bg` |
| `style.css:3` | `:root` | `--panel` | `#ffffff` | `--t-panel` |
| `style.css:4` | `:root` | `--line` | `#e2e5ee` | `--t-border` |
| `style.css:5` | `:root` | `--text` | `#1f2330` | `--t-text` |
| `style.css:6` | `:root` | `--muted` | `#6b7280` | `--t-weak` |
| `style.css:7` | `:root` | `--pri` | `#4f46e5` | `--t-accent-border` |
| `style.css:8` | `:root` | `--pri-weak` | `#eef0ff` | `--t-accent-bg` |
| `style.css:9` | `:root` | `--line-number` | `#606775` | `--t-weak` |
| `style.css:10` | `:root` | `--step-number` | `#4338ca` | `--t-accent-fg` |
| `style.css:11` | `:root` | `--focus-ring` | `#4338ca` | `--t-focus` |
| `style.css:12` | `:root` | `--sql-null-row` | `#f5f3ff` | `--t-null-bg` |
| `style.css:13` | `:root` | `--next` | `#fff1b8` | `--t-next-bg` |
| `style.css:14` | `:root` | `--next-bd` | `#f5b301` | `--t-next-border` |
| `style.css:15` | `:root` | `--prev` | `#e2f5e7` | `--t-executed-bg` |
| `style.css:16` | `:root` | `--err` | `#fde2e2` | `--t-error-bg` |
| `style.css:17` | `:root` | `--chg` | `#ffe39a` | `--t-change-bg` |
| `style.css:18` | `:root` | `--keep` | `#e7f8ee` | `--t-keep-bg` |
| `style.css:19` | `:root` | `--drop` | `#fdeeee` | `--t-excluded-bg` |
| `style.css:26` | `body` | `background` | `var(--bg)` | `--t-bg` |
| `style.css:26` | `body` | `color` | `var(--text)` | `--t-text` |
| `style.css:30` | `code` | `background` | `#f1f2f7` | `--t-code-chip` |
| `style.css:33` | `.muted` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:37` | `.topbar` | `background` | `#1e1b4b` | `--t-bar` |
| `style.css:37` | `.topbar` | `color` | `#fff` | `--t-inverse` |
| `style.css:39` | `.logo` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:41` | `.tab` | `background` | `transparent` | `transparent 유지` |
| `style.css:41` | `.tab` | `color` | `#c7c9f5` | `--t-inverse-muted` |
| `style.css:42` | `.tab:hover` | `color` | `#fff` | `--t-inverse` |
| `style.css:43` | `.tab.active` | `background` | `rgba(255,255,255,.15)` | `--t-bar-active` |
| `style.css:43` | `.tab.active` | `color` | `#fff` | `--t-inverse` |
| `style.css:46` | `.run-feedback:has(> :not(:empty, .hidden))` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:48` | `.run-feedback .busy::before` | `border` | `var(--pri)` | `--t-accent-border` |
| `style.css:48` | `.run-feedback .busy::before` | `border-top-color` | `transparent` | `transparent 유지` |
| `style.css:49` | `.run-feedback .ok` | `color` | `#166534` | `--t-success-fg` |
| `style.css:50` | `.run-feedback .bad` | `color` | `#b91c1c` | `--t-error-fg` |
| `style.css:53` | `html.dark .run-feedback .ok` | `color` | `#86efac` | `--t-success-fg` |
| `style.css:54` | `html.dark .run-feedback .bad` | `color` | `#fca5a5` | `--t-error-fg` |
| `style.css:63` | `.panel` | `background` | `var(--panel)` | `--t-panel` |
| `style.css:63` | `.panel` | `border` | `var(--line)` | `--t-border` |
| `style.css:65` | `.panel-title` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:65` | `.panel-title` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:71` | `.toolbar` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:71` | `.toolbar` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:87` | `button, select` | `border` | `var(--line)` | `--t-boundary` |
| `style.css:87` | `button, select` | `background` | `#fff` | `--t-input` |
| `style.css:87` | `button, select` | `color` | `var(--text)` | `--t-text` |
| `style.css:91` | `button:focus-visible, select:focus-visible, input:focus-visible` | `outline` | `var(--focus-ring)` | `--t-focus` |
| `style.css:93` | `.topbar button:focus-visible` | `outline-color` | `#c7d2fe` | `--t-focus-inverse` |
| `style.css:94` | `button:hover` | `border-color` | `#c4c8d6` | `--t-boundary` |
| `style.css:94` | `button:hover` | `background` | `#f8f9fc` | `--t-hover` |
| `style.css:96` | `button.primary` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:96` | `button.primary` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:96` | `button.primary` | `border-color` | `var(--pri)` | `--t-primary-border` |
| `style.css:97` | `button.primary:hover` | `background` | `#4338ca` | `--t-primary-hover` |
| `style.css:98` | `button.danger` | `background` | `#dc2626` | `--t-danger-bg` |
| `style.css:98` | `button.danger` | `color` | `#fff` | `--t-inverse` |
| `style.css:98` | `button.danger` | `border-color` | `#dc2626` | `--t-danger-border` |
| `style.css:99` | `button.danger:hover` | `background` | `#b91c1c` | `--t-danger-hover` |
| `style.css:99` | `button.danger:hover` | `border-color` | `#b91c1c` | `--t-danger-border` |
| `style.css:104` | `.small-editor` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:106` | `.gutter` | `color` | `var(--line-number)` | `--t-weak` |
| `style.css:106` | `.gutter` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:107` | `.gutter` | `border-right` | `var(--line)` | `--t-border` |
| `style.css:111` | `.editor textarea` | `color` | `var(--text)` | `--t-text` |
| `style.css:111` | `.editor textarea` | `background` | `#fff` | `--t-code` |
| `style.css:115` | `.editor textarea:focus-visible, .stdin:focus-visible` | `outline` | `var(--focus-ring)` | `--t-focus` |
| `style.css:117` | `.hint` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:117` | `.hint` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:117` | `.hint` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:121` | `.cl` | `border-left` | `transparent` | `transparent 유지` |
| `style.css:122` | `.cl:hover` | `background` | `#f6f7fb` | `--t-hover` |
| `style.css:123` | `.cl .ln` | `color` | `var(--line-number)` | `--t-weak` |
| `style.css:126` | `.cl.prev` | `background` | `var(--prev)` | `--t-executed-bg` |
| `style.css:126` | `.cl.prev` | `border-left-color` | `#34a853` | `--t-executed-border` |
| `style.css:127` | `.cl.prev .mk::before` | `color` | `#34a853` | `--t-executed-fg` |
| `style.css:128` | `.cl.next, .cl.ret` | `background` | `var(--next)` | `--t-next-bg` |
| `style.css:128` | `.cl.next, .cl.ret` | `border-left-color` | `var(--next-bd)` | `--t-next-border` |
| `style.css:129` | `.cl.next .mk::before` | `color` | `#d97706` | `--t-next-fg` |
| `style.css:130` | `.cl.ret .mk::before` | `color` | `#d97706` | `--t-next-fg` |
| `style.css:131` | `.cl.err` | `background` | `var(--err)` | `--t-error-bg` |
| `style.css:131` | `.cl.err` | `border-left-color` | `#dc2626` | `--t-error-border` |
| `style.css:132` | `.cl.err .mk::before` | `color` | `#dc2626` | `--t-error-fg` |
| `style.css:133` | `.legend` | `color` | `var(--text)` | `--t-text` |
| `style.css:133` | `.legend` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:135` | `.lg-prev` | `background` | `var(--prev)` | `--t-executed-bg` |
| `style.css:135` | `.lg-prev` | `border` | `#34a853` | `--t-executed-border` |
| `style.css:136` | `.lg-next` | `background` | `var(--next)` | `--t-next-bg` |
| `style.css:136` | `.lg-next` | `border` | `var(--next-bd)` | `--t-next-border` |
| `style.css:138` | `.t-kw` | `color` | `#0000ff` | `--t-syntax-keyword` |
| `style.css:139` | `.t-ctl` | `color` | `#af00db` | `--t-syntax-control` |
| `style.css:140` | `.t-fn, .t-bi` | `color` | `#795e26` | `--t-syntax-function` |
| `style.css:141` | `.t-type` | `color` | `#267f99` | `--t-syntax-type` |
| `style.css:142` | `.t-var` | `color` | `#001080` | `--t-syntax-variable` |
| `style.css:143` | `.t-const` | `color` | `#0070c1` | `--t-syntax-constant` |
| `style.css:144` | `.t-str` | `color` | `#a31515` | `--t-syntax-string` |
| `style.css:145` | `.t-num` | `color` | `#098658` | `--t-syntax-number` |
| `style.css:146` | `.t-com` | `color` | `#008000` | `--t-syntax-comment` |
| `style.css:152` | `#py-slider` | `accent-color` | `var(--pri)` | `--t-accent-border` |
| `style.css:158` | `.gap-track i` | `border-left` | `var(--muted)` | `--t-weak` |
| `style.css:163` | `.player:focus-visible, .cl:focus-visible, .sql-nav:focus-visible, .tblwrap:focus-visible, .tl-chart:focus-visible` | `outline` | `var(--focus-ring)` | `--t-focus` |
| `style.css:166` | `.stepno` | `background` | `var(--pri-weak)` | `--t-accent-bg` |
| `style.css:166` | `.stepno` | `color` | `var(--step-number)` | `--t-accent-fg` |
| `style.css:170` | `.placeholder` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:174` | `.viz-inner svg.arrows path` | `stroke` | `#6366f1` | `--t-edge` |
| `style.css:176` | `.colhead` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:177` | `.frame` | `border` | `var(--line)` | `--t-border` |
| `style.css:177` | `.frame` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:178` | `.frame.current` | `border-color` | `var(--pri)` | `--t-call-border` |
| `style.css:178` | `.frame.current` | `background` | `#fff` | `--t-call-bg` |
| `style.css:178` | `.frame.current` | `box-shadow` | `var(--pri-weak)` | `--t-call-bg` |
| `style.css:179` | `.fname` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:180` | `.badge` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:180` | `.badge` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:182` | `table.vars td` | `border-bottom` | `#eceef4` | `--t-boundary` |
| `style.css:184` | `table.vars td.vn` | `color` | `#374151` | `--t-secondary` |
| `style.css:186` | `tr.changed td` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:187` | `tr.retrow td` | `background` | `#fff7e6` | `--t-return-bg` |
| `style.css:188` | `tr.retrow td.vn` | `color` | `#b45309` | `--t-return-fg` |
| `style.css:189` | `.novars` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:190` | `@keyframes flash › from` | `background` | `#ffd24d` | `--t-change-flash` |
| `style.css:192` | `.k-str` | `color` | `#b45309` | `--t-syntax-string` |
| `style.css:193` | `.k-int, .k-float` | `color` | `#0f766e` | `--t-syntax-number` |
| `style.css:194` | `.k-bool, .k-NoneType` | `color` | `#7c3aed` | `--t-syntax-control` |
| `style.css:195` | `.k-func` | `color` | `#6b7280` | `--t-weak` |
| `style.css:196` | `.k-tuple` | `color` | `#1d4ed8` | `--t-syntax-variable` |
| `style.css:197` | `.ref-dot` | `background` | `#6366f1` | `--t-edge` |
| `style.css:199` | `.hobj` | `border` | `var(--line)` | `--t-border` |
| `style.css:199` | `.hobj` | `background` | `#fff` | `--t-panel` |
| `style.css:200` | `.hobj.new` | `box-shadow` | `#ffe7a1` | `--t-change-border` |
| `style.css:201` | `.htitle` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:202` | `.htitle .hid` | `color` | `#a5a8c0` | `--t-weak` |
| `style.css:205` | `.cell .idx` | `color` | `#a3a8b8` | `--t-weak` |
| `style.css:206` | `.cell .cv` | `border` | `#c9cde0` | `--t-boundary` |
| `style.css:206` | `.cell .cv` | `background` | `#fff` | `--t-input` |
| `style.css:207` | `.cell.changed .cv` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:208` | `.cell.pointed .cv` | `border-color` | `var(--pri)` | `--t-accent-border` |
| `style.css:208` | `.cell.pointed .cv` | `box-shadow` | `var(--pri)` | `--t-accent-border` |
| `style.css:209` | `.cell .ptr` | `color` | `var(--pri)` | `--t-accent-fg` |
| `style.css:213` | `.empty` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:214` | `.more` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:216` | `table.kv td` | `border` | `#dfe2ec` | `--t-boundary` |
| `style.css:217` | `table.kv td.k` | `background` | `#f6f7fb` | `--t-raised` |
| `style.css:218` | `table.kv tr.changed td` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:220` | `table.matrix th` | `color` | `#a3a8b8` | `--t-weak` |
| `style.css:221` | `table.matrix td` | `border` | `#c9cde0` | `--t-boundary` |
| `style.css:222` | `table.matrix td.changed` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:223` | `table.matrix td.focus` | `box-shadow` | `var(--pri)` | `--t-accent-border` |
| `style.css:225` | `.inl .ic` | `border` | `#c9cde0` | `--t-boundary` |
| `style.css:225` | `.inl .ic` | `background` | `#fff` | `--t-input` |
| `style.css:226` | `.inl .br` | `color` | `#9ca3af` | `--t-weak` |
| `style.css:227` | `.inl .ic.changed` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:231` | `.console pre` | `background` | `#111827` | `--t-console-bg` |
| `style.css:231` | `.console pre` | `color` | `#e5e7eb` | `--t-console-fg` |
| `style.css:232` | `.errbox` | `border` | `#fecaca` | `--t-error-border` |
| `style.css:232` | `.errbox` | `background` | `#fef2f2` | `--t-error-bg` |
| `style.css:232` | `.errbox` | `color` | `#991b1b` | `--t-error-fg` |
| `style.css:235` | `.sql-head` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:235` | `.sql-head` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:237` | `.querybox mark` | `background` | `var(--next)` | `--t-next-bg` |
| `style.css:237` | `.querybox mark` | `box-shadow` | `var(--next-bd)` | `--t-next-border` |
| `style.css:238` | `.q-kw` | `color` | `#7c3aed` | `--t-syntax-keyword` |
| `style.css:239` | `.q-str` | `color` | `#b45309` | `--t-syntax-string` |
| `style.css:240` | `.q-num` | `color` | `#0f766e` | `--t-syntax-number` |
| `style.css:241` | `.order-ref` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:243` | `.chip` | `background` | `#fff` | `--t-input` |
| `style.css:243` | `.chip` | `border` | `var(--line)` | `--t-boundary` |
| `style.css:244` | `.chip .n` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:245` | `.chip.active` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:245` | `.chip.active` | `border-color` | `var(--pri)` | `--t-primary-border` |
| `style.css:245` | `.chip.active` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:246` | `.chip.active .n` | `color` | `#c7c9f5` | `--t-primary-fg` |
| `style.css:247` | `.chip.done` | `background` | `var(--pri-weak)` | `--t-accent-bg` |
| `style.css:247` | `.chip.done` | `border-color` | `#c7caf7` | `--t-accent-border` |
| `style.css:248` | `.chip-arrow` | `color` | `#b8bccb` | `--t-weak` |
| `style.css:255` | `.step-title .snum` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:255` | `.step-title .snum` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:256` | `.final-badge` | `background` | `#16a34a` | `--t-success-bg` |
| `style.css:256` | `.final-badge` | `color` | `#fff` | `--t-success-fg` |
| `style.css:257` | `.step-desc` | `color` | `#374151` | `--t-secondary` |
| `style.css:258` | `.okc` | `color` | `#15803d` | `--t-success-fg` |
| `style.css:259` | `.noc` | `color` | `#b91c1c` | `--t-error-fg` |
| `style.css:260` | `.tip` | `background` | `#f0f9ff` | `--t-info-bg` |
| `style.css:260` | `.tip` | `border` | `#bae6fd` | `--t-info-border` |
| `style.css:260` | `.tip` | `color` | `#075985` | `--t-info-fg` |
| `style.css:265` | `.tcap .alias` | `background` | `var(--pri-weak)` | `--t-accent-bg` |
| `style.css:265` | `.tcap .alias` | `color` | `var(--pri)` | `--t-accent-fg` |
| `style.css:267` | `table.rt th` | `background` | `#eef0f6` | `--t-raised` |
| `style.css:267` | `table.rt th` | `border` | `#dde0ea` | `--t-boundary` |
| `style.css:268` | `table.rt td` | `border` | `#e5e7ef` | `--t-boundary` |
| `style.css:269` | `table.rt td.lead, table.rt th.lead` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:270` | `table.rt tr.keep td` | `background` | `var(--keep)` | `--t-keep-bg` |
| `style.css:271` | `table.rt tr.keep td.lead` | `color` | `#16a34a` | `--t-keep-fg` |
| `style.css:272` | `table.rt tr.drop td` | `background` | `var(--drop)` | `--t-excluded-bg` |
| `style.css:272` | `table.rt tr.drop td` | `color` | `#b6b9c4` | `--t-excluded-fg` |
| `style.css:273` | `table.rt tr.drop td.lead` | `color` | `#dc2626` | `--t-excluded-fg` |
| `style.css:274` | `table.rt tr.target td` | `background` | `var(--next)` | `--t-next-bg` |
| `style.css:275` | `table.rt tr.newrow td` | `background` | `#dcfce7` | `--t-success-bg` |
| `style.css:276` | `table.rt tr.nullpad td, .swatch.sql-null-swatch` | `background` | `var(--sql-null-row)` | `--t-null-bg` |
| `style.css:277` | `table.rt td.chg` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:278` | `table.rt th.sortcol` | `background` | `#fde68a` | `--t-sort-bg` |
| `style.css:279` | `table.rt td.sortcol` | `background` | `#fffbeb` | `--t-sort-bg` |
| `style.css:280` | `table.rt th.gcol` | `background` | `#c7d2fe` | `--t-accent-bg` |
| `style.css:281` | `.null` | `color` | `#a1a1aa` | `--t-null-fg` |
| `style.css:282` | `.norows` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:284` | `tr.g0 td` | `background` | `#eef2ff` | `--t-group-0-bg` |
| `style.css:284` | `tr.g1 td` | `background` | `#ecfdf5` | `--t-group-1-bg` |
| `style.css:284` | `tr.g2 td` | `background` | `#fff7ed` | `--t-group-2-bg` |
| `style.css:284` | `tr.g3 td` | `background` | `#fdf2f8` | `--t-group-3-bg` |
| `style.css:285` | `tr.g4 td` | `background` | `#f0f9ff` | `--t-group-4-bg` |
| `style.css:285` | `tr.g5 td` | `background` | `#fefce8` | `--t-group-5-bg` |
| `style.css:285` | `tr.g6 td` | `background` | `#f5f3ff` | `--t-group-6-bg` |
| `style.css:285` | `tr.g7 td` | `background` | `#f0fdfa` | `--t-group-7-bg` |
| `style.css:286` | `tr.ghead.g0 td` | `background` | `#c7d2fe` | `--t-group-0-head` |
| `style.css:286` | `tr.ghead.g1 td` | `background` | `#a7f3d0` | `--t-group-1-head` |
| `style.css:286` | `tr.ghead.g2 td` | `background` | `#fed7aa` | `--t-group-2-head` |
| `style.css:286` | `tr.ghead.g3 td` | `background` | `#fbcfe8` | `--t-group-3-head` |
| `style.css:287` | `tr.ghead.g4 td` | `background` | `#bae6fd` | `--t-group-4-head` |
| `style.css:287` | `tr.ghead.g5 td` | `background` | `#fef08a` | `--t-group-5-head` |
| `style.css:287` | `tr.ghead.g6 td` | `background` | `#ddd6fe` | `--t-group-6-head` |
| `style.css:287` | `tr.ghead.g7 td` | `background` | `#99f6e4` | `--t-group-7-head` |
| `style.css:288` | `.sql-nav` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:288` | `.sql-nav` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:295` | `.legend-inline` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:297` | `.vt` | `color` | `#9aa0b4` | `--t-weak` |
| `style.css:298` | `.vt b` | `color` | `#b45309` | `--t-syntax-string` |
| `style.css:299` | `.vaddr` | `color` | `#b3b8c8` | `--t-weak` |
| `style.css:300` | `.hex` | `color` | `#8b90a5` | `--t-weak` |
| `style.css:301` | `.ref-dot.dangling` | `background` | `#dc2626` | `--t-error-border` |
| `style.css:302` | `.k-garbage` | `color` | `#c0c4d2` | `--t-weak` |
| `style.css:303` | `.k-char` | `color` | `#b45309` | `--t-syntax-string` |
| `style.css:304` | `.strline` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:307` | `.sidx` | `color` | `#a3a8b8` | `--t-weak` |
| `style.css:308` | `.hobj.ro` | `background` | `#fafaf5` | `--t-readonly` |
| `style.css:323` | `.swatch` | `border` | `#d4d4d8` | `--t-boundary` |
| `style.css:326` | `.sniphint` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:326` | `.sniphint` | `border-top` | `#eceef4` | `--t-border` |
| `style.css:327` | `.sniphint code` | `background` | `#f1f2f7` | `--t-code-chip` |
| `style.css:327` | `.sniphint code` | `color` | `#4f46e5` | `--t-accent-fg` |
| `style.css:328` | `.sniphint kbd` | `background` | `#fff` | `--t-input` |
| `style.css:328` | `.sniphint kbd` | `border` | `#d5d8e3` | `--t-border` |
| `style.css:329` | `.sniphint.on` | `background` | `#eef2ff` | `--t-accent-bg` |
| `style.css:329` | `.sniphint.on` | `color` | `#3730a3` | `--t-accent-fg` |
| `style.css:333` | `.ac` | `background` | `#fff` | `--t-panel` |
| `style.css:333` | `.ac` | `border` | `#d5d8e3` | `--t-boundary` |
| `style.css:333` | `.ac` | `box-shadow` | `rgba(20, 24, 40, .18)` | `--t-popup-shadow` |
| `style.css:336` | `.ac-it.sel` | `background` | `#e0e7ff` | `--t-selection` |
| `style.css:337` | `.ac-it:hover:not(.sel)` | `background` | `#f3f4f8` | `--t-hover` |
| `style.css:338` | `.ac-ic` | `background` | `#eef0f6` | `--t-code-chip` |
| `style.css:338` | `.ac-ic` | `color` | `#6b7086` | `--t-weak` |
| `style.css:339` | `.ac-ic.k-snip` | `background` | `#fef3c7` | `--t-snippet-bg` |
| `style.css:339` | `.ac-ic.k-snip` | `color` | `#b45309` | `--t-snippet-fg` |
| `style.css:340` | `.ac-ic.k-id` | `background` | `#dcfce7` | `--t-success-bg` |
| `style.css:340` | `.ac-ic.k-id` | `color` | `#15803d` | `--t-success-fg` |
| `style.css:341` | `.ac-ic.k-m, .ac-ic.k-fn` | `background` | `#ede9fe` | `--t-call-bg` |
| `style.css:341` | `.ac-ic.k-m, .ac-ic.k-fn` | `color` | `#6d28d9` | `--t-call-fg` |
| `style.css:342` | `.ac-ic.k-f` | `background` | `#e0f2fe` | `--t-info-bg` |
| `style.css:342` | `.ac-ic.k-f` | `color` | `#0369a1` | `--t-info-fg` |
| `style.css:343` | `.ac-ic.k-kw` | `background` | `#fce7f3` | `--t-completion-keyword-bg` |
| `style.css:343` | `.ac-ic.k-kw` | `color` | `#be185d` | `--t-completion-keyword-fg` |
| `style.css:344` | `.ac-lb` | `color` | `#1f2333` | `--t-weak` |
| `style.css:345` | `.ac-lb b` | `color` | `#4f46e5` | `--t-accent-fg` |
| `style.css:346` | `.ac-par` | `color` | `#a3a8b8` | `--t-weak` |
| `style.css:347` | `.ac-dt` | `color` | `#9aa0b4` | `--t-weak` |
| `style.css:348` | `.ac-foot` | `border-top` | `#eceef4` | `--t-border` |
| `style.css:348` | `.ac-foot` | `color` | `#a3a8b8` | `--t-secondary` |
| `style.css:348` | `.ac-foot` | `background` | `#fff` | `--t-panel` |
| `style.css:349` | `.gapnote` | `background` | `#fff7ed` | `--t-warning-bg` |
| `style.css:349` | `.gapnote` | `color` | `#9a3412` | `--t-warning-fg` |
| `style.css:349` | `.gapnote` | `border` | `#fed7aa` | `--t-warning-border` |
| `style.css:350` | `.progtag` | `background` | `#ecfdf5` | `--t-success-bg` |
| `style.css:350` | `.progtag` | `color` | `#047857` | `--t-success-fg` |
| `style.css:350` | `.progtag` | `border` | `#a7f3d0` | `--t-success-border` |
| `style.css:353` | `.vizmode` | `border` | `#d5d8e3` | `--t-boundary` |
| `style.css:354` | `.vizmode button` | `background` | `#fff` | `--t-input` |
| `style.css:354` | `.vizmode button` | `color` | `#6b7086` | `--t-weak` |
| `style.css:355` | `.vizmode button.on` | `background` | `#4f46e5` | `--t-primary-bg` |
| `style.css:355` | `.vizmode button.on` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:357` | `.dotstage` | `background` | `#20223a` | `--dot-sky` |
| `style.css:360` | `.dot-bubble` | `background` | `#fff` | `--dot-white` |
| `style.css:360` | `.dot-bubble` | `color` | `#1e1b2e` | `--dot-ink` |
| `style.css:360` | `.dot-bubble` | `border` | `#1e1b2e` | `--dot-ink` |
| `style.css:360` | `.dot-bubble` | `box-shadow` | `#000` | `--dot-shadow` |
| `style.css:361` | `.dot-bubble::after` | `background` | `#fff` | `--dot-white` |
| `style.css:361` | `.dot-bubble::after` | `border-right` | `#1e1b2e` | `--dot-ink` |
| `style.css:361` | `.dot-bubble::after` | `border-bottom` | `#1e1b2e` | `--dot-ink` |
| `style.css:362` | `.dot-bubble.err` | `background` | `#fee2e2` | `--dot-bubble-error-bg` |
| `style.css:362` | `.dot-bubble.err` | `color` | `#991b1b` | `--dot-bubble-error-fg` |
| `style.css:362` | `.dot-bubble.err` | `border-color` | `#991b1b` | `--dot-bubble-error-fg` |
| `style.css:363` | `.dot-bubble.err::after` | `background` | `#fee2e2` | `--dot-bubble-error-bg` |
| `style.css:363` | `.dot-bubble.err::after` | `border-color` | `#991b1b` | `--dot-bubble-error-fg` |
| `style.css:367` | `.ed-wrap` | `background` | `#fff` | `--t-code` |
| `style.css:368` | `.ed-wrap .ed-ta` | `background` | `transparent` | `transparent 유지` |
| `style.css:368` | `.ed-wrap .ed-ta` | `color` | `transparent` | `transparent 유지` |
| `style.css:368` | `.ed-wrap .ed-ta` | `caret-color` | `#1f2330` | `--t-text` |
| `style.css:368` | `.ed-wrap .ed-ta` | `-webkit-text-fill-color` | `transparent` | `transparent 유지` |
| `style.css:369` | `.ed-wrap .ed-ta::selection` | `background` | `rgba(79, 70, 229, .22)` | `--t-selection` |
| `style.css:369` | `.ed-wrap .ed-ta::selection` | `color` | `transparent` | `transparent 유지` |
| `style.css:371` | `.ed-hl` | `color` | `var(--text)` | `--t-text` |
| `style.css:371` | `.ed-hl` | `background` | `transparent` | `transparent 유지` |
| `style.css:375` | `.ed-cur` | `background` | `transparent` | `transparent 유지` |
| `style.css:375` | `.ed-cur` | `border-top` | `#eeeeee` | `--t-border` |
| `style.css:375` | `.ed-cur` | `border-bottom` | `#eeeeee` | `--t-border` |
| `style.css:378` | `.ig` | `box-shadow` | `#d3d3d3` | `--t-border` |
| `style.css:379` | `.ed-wrap.focused .ig` | `box-shadow` | `#cfcfd8` | `--t-border` |
| `style.css:381` | `.rb0, .rb3` | `color` | `#0431fa` | `--t-syntax-bracket-1` |
| `style.css:381` | `.rb1, .rb4` | `color` | `#319331` | `--t-syntax-bracket-2` |
| `style.css:381` | `.rb2, .rb5` | `color` | `#7b3814` | `--t-syntax-bracket-3` |
| `style.css:382` | `.rb-bad` | `color` | `#e51400` | `--t-syntax-invalid` |
| `style.css:382` | `.rb-bad` | `text-decoration` | `#e51400` | `--t-syntax-invalid` |
| `style.css:383` | `.rb.bm` | `box-shadow` | `#b9b9b9` | `--t-success-border` |
| `style.css:383` | `.rb.bm` | `background` | `rgba(0, 100, 0, .08)` | `--t-success-bg` |
| `style.css:385` | `.semi` | `color` | `#e51400` | `--t-syntax-invalid` |
| `style.css:388` | `.themebtn` | `background` | `rgba(255,255,255,.12)` | `--t-bar-hover` |
| `style.css:388` | `.themebtn` | `border` | `rgba(255,255,255,.2)` | `--t-focus-inverse` |
| `style.css:388` | `.themebtn` | `color` | `#e0e1ff` | `--t-inverse-muted` |
| `style.css:389` | `.themebtn:hover` | `background` | `rgba(255,255,255,.22)` | `--t-bar-hover` |
| `style.css:389` | `.themebtn:hover` | `border-color` | `rgba(255,255,255,.35)` | `--t-focus-inverse` |
| `style.css:389` | `.themebtn:hover` | `color` | `#fff` | `--t-inverse` |
| `style.css:394` | `html.dark` | `--bg` | `#181818` | `--t-bg` |
| `style.css:394` | `html.dark` | `--panel` | `#1f1f1f` | `--t-panel` |
| `style.css:394` | `html.dark` | `--line` | `#2f2f33` | `--t-border` |
| `style.css:394` | `html.dark` | `--text` | `#d4d4d4` | `--t-text` |
| `style.css:394` | `html.dark` | `--muted` | `#9a9aa3` | `--t-weak` |
| `style.css:395` | `html.dark` | `--pri` | `#6366f1` | `--t-accent-border` |
| `style.css:395` | `html.dark` | `--pri-weak` | `#2a2b45` | `--t-accent-bg` |
| `style.css:396` | `html.dark` | `--line-number` | `#a8aebe` | `--t-weak` |
| `style.css:397` | `html.dark` | `--step-number` | `#b4b6ff` | `--t-accent-fg` |
| `style.css:398` | `html.dark` | `--focus-ring` | `#a5b4fc` | `--t-focus` |
| `style.css:399` | `html.dark` | `--sql-null-row` | `#2a2440` | `--t-null-bg` |
| `style.css:400` | `html.dark` | `--next` | `#4a3f12` | `--t-next-bg` |
| `style.css:400` | `html.dark` | `--next-bd` | `#d4a300` | `--t-next-border` |
| `style.css:400` | `html.dark` | `--prev` | `#1d3b28` | `--t-executed-bg` |
| `style.css:400` | `html.dark` | `--err` | `#4a1f1f` | `--t-error-bg` |
| `style.css:401` | `html.dark` | `--chg` | `#6b5410` | `--t-change-bg` |
| `style.css:401` | `html.dark` | `--keep` | `#173323` | `--t-keep-bg` |
| `style.css:401` | `html.dark` | `--drop` | `#3d1d1d` | `--t-excluded-bg` |
| `style.css:403` | `html.dark .topbar` | `background` | `#111122` | `--t-bar` |
| `style.css:404` | `html.dark code` | `background` | `#2b2b30` | `--t-code-chip` |
| `style.css:404` | `html.dark code` | `color` | `#d4d4d4` | `--t-text` |
| `style.css:405` | `html.dark button` | `background` | `#2a2a2e` | `--t-input` |
| `style.css:405` | `html.dark button` | `border-color` | `#3a3a40` | `--t-boundary` |
| `style.css:405` | `html.dark button` | `color` | `#d4d4d4` | `--t-text` |
| `style.css:406` | `html.dark button:hover` | `background` | `#33333a` | `--t-hover` |
| `style.css:406` | `html.dark button:hover` | `border-color` | `#4a4a52` | `--t-boundary` |
| `style.css:407` | `html.dark button.primary` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:407` | `html.dark button.primary` | `border-color` | `var(--pri)` | `--t-primary-border` |
| `style.css:407` | `html.dark button.primary` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:408` | `html.dark button.primary:hover` | `background` | `#4f46e5` | `--t-primary-hover` |
| `style.css:409` | `html.dark button.danger` | `background` | `#dc2626` | `--t-danger-bg` |
| `style.css:409` | `html.dark button.danger` | `border-color` | `#dc2626` | `--t-danger-border` |
| `style.css:409` | `html.dark button.danger` | `color` | `#fff` | `--t-inverse` |
| `style.css:410` | `html.dark button.danger:hover` | `background` | `#b91c1c` | `--t-danger-hover` |
| `style.css:411` | `html.dark .tab, html.dark .themebtn` | `background` | `transparent` | `transparent 유지` |
| `style.css:411` | `html.dark .tab, html.dark .themebtn` | `border-color` | `transparent` | `transparent 유지` |
| `style.css:412` | `html.dark .tab.active` | `background` | `rgba(255,255,255,.15)` | `--t-bar-active` |
| `style.css:413` | `html.dark .themebtn` | `border-color` | `rgba(255,255,255,.2)` | `--t-focus-inverse` |
| `style.css:414` | `html.dark select, html.dark input, html.dark textarea` | `background` | `#1e1e1e` | `--t-input` |
| `style.css:414` | `html.dark select, html.dark input, html.dark textarea` | `color` | `#d4d4d4` | `--t-text` |
| `style.css:414` | `html.dark select, html.dark input, html.dark textarea` | `border-color` | `#3a3a40` | `--t-boundary` |
| `style.css:416` | `html.dark .gutter` | `background` | `#1e1e1e` | `--t-raised` |
| `style.css:416` | `html.dark .gutter` | `border-color` | `#2b2b2b` | `--t-border` |
| `style.css:417` | `html.dark .ed-wrap, html.dark .editor textarea` | `background` | `#1e1e1e` | `--t-code` |
| `style.css:418` | `html.dark .ed-wrap .ed-ta` | `caret-color` | `#aeafad` | `--t-text` |
| `style.css:418` | `html.dark .ed-wrap .ed-ta` | `background` | `transparent` | `transparent 유지` |
| `style.css:419` | `html.dark .ed-wrap .ed-ta::selection` | `background` | `rgba(38, 79, 120, .9)` | `--t-selection` |
| `style.css:420` | `html.dark .ed-hl` | `color` | `#d4d4d4` | `--t-text` |
| `style.css:421` | `html.dark .ed-cur` | `border-color` | `#2c2c2c` | `--t-border` |
| `style.css:422` | `html.dark .ig` | `box-shadow` | `#404040` | `--t-border` |
| `style.css:423` | `html.dark .codeview` | `background` | `#1e1e1e` | `--t-code` |
| `style.css:424` | `html.dark .cl:hover` | `background` | `#2a2d2e` | `--t-hover` |
| `style.css:425` | `html.dark .t-kw` | `color` | `#569cd6` | `--t-syntax-keyword` |
| `style.css:426` | `html.dark .t-ctl` | `color` | `#c586c0` | `--t-syntax-control` |
| `style.css:427` | `html.dark .t-fn, html.dark .t-bi` | `color` | `#dcdcaa` | `--t-syntax-function` |
| `style.css:428` | `html.dark .t-type` | `color` | `#4ec9b0` | `--t-syntax-type` |
| `style.css:429` | `html.dark .t-var` | `color` | `#9cdcfe` | `--t-syntax-variable` |
| `style.css:430` | `html.dark .t-const` | `color` | `#4fc1ff` | `--t-syntax-constant` |
| `style.css:431` | `html.dark .t-str` | `color` | `#ce9178` | `--t-syntax-string` |
| `style.css:432` | `html.dark .t-num` | `color` | `#b5cea8` | `--t-syntax-number` |
| `style.css:433` | `html.dark .t-com` | `color` | `#6a9955` | `--t-syntax-comment` |
| `style.css:434` | `html.dark .rb0, html.dark .rb3` | `color` | `#ffd700` | `--t-syntax-bracket-1` |
| `style.css:434` | `html.dark .rb1, html.dark .rb4` | `color` | `#da70d6` | `--t-syntax-bracket-2` |
| `style.css:434` | `html.dark .rb2, html.dark .rb5` | `color` | `#179fff` | `--t-syntax-bracket-3` |
| `style.css:435` | `html.dark .rb-bad, html.dark .semi` | `color` | `#f48771` | `--t-syntax-invalid` |
| `style.css:436` | `html.dark .rb-bad` | `text-decoration-color` | `#f48771` | `--t-syntax-invalid` |
| `style.css:437` | `html.dark .rb.bm` | `box-shadow` | `#888` | `--t-success-border` |
| `style.css:437` | `html.dark .rb.bm` | `background` | `rgba(0, 100, 0, .25)` | `--t-success-bg` |
| `style.css:438` | `html.dark .q-kw` | `color` | `#569cd6` | `--t-syntax-keyword` |
| `style.css:438` | `html.dark .q-str` | `color` | `#ce9178` | `--t-syntax-string` |
| `style.css:438` | `html.dark .q-num` | `color` | `#b5cea8` | `--t-syntax-number` |
| `style.css:440` | `html.dark .hint, html.dark .sniphint` | `background` | `#1b1b1d` | `--t-raised` |
| `style.css:440` | `html.dark .hint, html.dark .sniphint` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:441` | `html.dark .sniphint kbd` | `background` | `#2a2a2e` | `--t-input` |
| `style.css:441` | `html.dark .sniphint kbd` | `border-color` | `#444` | `--t-border` |
| `style.css:441` | `html.dark .sniphint kbd` | `color` | `#ccc` | `--t-secondary` |
| `style.css:442` | `html.dark .sniphint.on` | `background` | `#262844` | `--t-accent-bg` |
| `style.css:442` | `html.dark .sniphint.on` | `color` | `#c7d2fe` | `--t-accent-fg` |
| `style.css:443` | `html.dark .ac, html.dark .ac-list` | `background` | `#252526` | `--t-panel` |
| `style.css:443` | `html.dark .ac, html.dark .ac-list` | `border-color` | `#454545` | `--t-boundary` |
| `style.css:443` | `html.dark .ac, html.dark .ac-list` | `color` | `#ccc` | `--t-secondary` |
| `style.css:444` | `html.dark .ac-it.sel` | `background` | `#04395e` | `--t-selection` |
| `style.css:445` | `html.dark .ac-it:hover:not(.sel)` | `background` | `#2a2d2e` | `--t-hover` |
| `style.css:446` | `html.dark .ac-lb` | `color` | `#d4d4d4` | `--t-weak` |
| `style.css:446` | `html.dark .ac-lb b` | `color` | `#4fc1ff` | `--t-accent-fg` |
| `style.css:449` | `html.dark table.vars td` | `border-color` | `#2e2e33` | `--t-boundary` |
| `style.css:450` | `html.dark table.vars td.vn` | `color` | `#c8c8d0` | `--t-secondary` |
| `style.css:451` | `html.dark tr.retrow td` | `background` | `#3a2e12` | `--t-return-bg` |
| `style.css:452` | `html.dark .k-str, html.dark .k-char` | `color` | `#ce9178` | `--t-syntax-string` |
| `style.css:453` | `html.dark .k-int, html.dark .k-float` | `color` | `#b5cea8` | `--t-syntax-number` |
| `style.css:454` | `html.dark .k-bool, html.dark .k-NoneType` | `color` | `#569cd6` | `--t-syntax-control` |
| `style.css:455` | `html.dark .k-tuple` | `color` | `#9cdcfe` | `--t-syntax-variable` |
| `style.css:456` | `html.dark table.kv td, html.dark table.matrix td, html.dark .inl .ic` | `border-color` | `#3a3a42` | `--t-boundary` |
| `style.css:456` | `html.dark table.kv td, html.dark table.matrix td, html.dark .inl .ic` | `background` | `#1e1e1e` | `--t-input` |
| `style.css:457` | `html.dark table.kv td.k` | `background` | `#26262b` | `--t-raised` |
| `style.css:458` | `html.dark .hobj, html.dark .frame, html.dark .hobj.ro` | `background` | `#232326` | `--t-raised` |
| `style.css:458` | `html.dark .hobj, html.dark .frame, html.dark .hobj.ro` | `border-color` | `#3a3a42` | `--t-border` |
| `style.css:459` | `html.dark .errbox` | `background` | `#3a1c1c` | `--t-error-bg` |
| `style.css:459` | `html.dark .errbox` | `border-color` | `#6b2a2a` | `--t-error-border` |
| `style.css:459` | `html.dark .errbox` | `color` | `#fca5a5` | `--t-error-fg` |
| `style.css:460` | `html.dark .step-desc` | `color` | `#c8c8d0` | `--t-secondary` |
| `style.css:461` | `html.dark .tip` | `background` | `#10263a` | `--t-info-bg` |
| `style.css:461` | `html.dark .tip` | `border-color` | `#1e4a6e` | `--t-info-border` |
| `style.css:461` | `html.dark .tip` | `color` | `#9cd3ff` | `--t-info-fg` |
| `style.css:462` | `html.dark .gapnote` | `background` | `#3a2410` | `--t-warning-bg` |
| `style.css:462` | `html.dark .gapnote` | `border-color` | `#6b3f1a` | `--t-warning-border` |
| `style.css:462` | `html.dark .gapnote` | `color` | `#fdba74` | `--t-warning-fg` |
| `style.css:463` | `html.dark .progtag` | `background` | `#133126` | `--t-success-bg` |
| `style.css:463` | `html.dark .progtag` | `border-color` | `#1f5c43` | `--t-border` |
| `style.css:463` | `html.dark .progtag` | `color` | `#6ee7b7` | `--t-success-fg` |
| `style.css:464` | `html.dark .vizmode` | `border-color` | `#3a3a40` | `--t-boundary` |
| `style.css:465` | `html.dark .vizmode button` | `background` | `#2a2a2e` | `--t-input` |
| `style.css:465` | `html.dark .vizmode button` | `color` | `#aaa` | `--t-weak` |
| `style.css:466` | `html.dark .vizmode button.on` | `background` | `var(--pri)` | `--t-primary-bg` |
| `style.css:466` | `html.dark .vizmode button.on` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:468` | `html.dark table.rt th` | `background` | `#2a2a30` | `--t-raised` |
| `style.css:468` | `html.dark table.rt th` | `border-color` | `#3a3a42` | `--t-boundary` |
| `style.css:469` | `html.dark table.rt td` | `border-color` | `#33333a` | `--t-boundary` |
| `style.css:470` | `html.dark table.rt tr.newrow td` | `background` | `#173323` | `--t-success-bg` |
| `style.css:471` | `html.dark table.rt th.sortcol` | `background` | `#5c4a10` | `--t-sort-bg` |
| `style.css:471` | `html.dark table.rt td.sortcol` | `background` | `#2e2810` | `--t-sort-bg` |
| `style.css:472` | `html.dark table.rt th.gcol` | `background` | `#34386b` | `--t-accent-bg` |
| `style.css:475` | `html.dark tr.g0 td` | `background` | `#23264a` | `--t-group-0-bg` |
| `style.css:475` | `html.dark tr.g1 td` | `background` | `#163027` | `--t-group-1-bg` |
| `style.css:475` | `html.dark tr.g2 td` | `background` | `#3a2a18` | `--t-group-2-bg` |
| `style.css:475` | `html.dark tr.g3 td` | `background` | `#3a1e30` | `--t-group-3-bg` |
| `style.css:476` | `html.dark tr.g4 td` | `background` | `#132c3c` | `--t-group-4-bg` |
| `style.css:476` | `html.dark tr.g5 td` | `background` | `#34321a` | `--t-group-5-bg` |
| `style.css:476` | `html.dark tr.g6 td` | `background` | `#2a2440` | `--t-group-6-bg` |
| `style.css:476` | `html.dark tr.g7 td` | `background` | `#133330` | `--t-group-7-bg` |
| `style.css:477` | `html.dark tr.ghead td` | `color` | `#fff` | `--t-text` |
| `style.css:478` | `html.dark .panel-title, html.dark .toolbar, html.dark .sql-head, html.dark .sql-nav` | `background` | `#232326` | `--t-raised` |
| `style.css:478` | `html.dark .panel-title, html.dark .toolbar, html.dark .sql-head, html.dark .sql-nav` | `color` | `var(--text)` | `--t-text` |
| `style.css:481` | `html.dark .frame` | `background` | `#232326` | `--t-raised` |
| `style.css:482` | `html.dark .frame.current` | `background` | `#1e1e22` | `--t-call-bg` |
| `style.css:483` | `html.dark .chip` | `background` | `#2a2a2e` | `--t-input` |
| `style.css:483` | `html.dark .chip` | `color` | `var(--text)` | `--t-text` |
| `style.css:484` | `html.dark .chip.active` | `background` | `#4338ca` | `--t-primary-bg` |
| `style.css:484` | `html.dark .chip.active` | `color` | `#fff` | `--t-primary-fg` |
| `style.css:485` | `html.dark .cell .cv` | `border-color` | `#3a3a42` | `--t-boundary` |
| `style.css:486` | `html.dark .ac` | `background` | `#252526` | `--t-panel` |
| `style.css:486` | `html.dark .ac` | `border-color` | `#454545` | `--t-boundary` |
| `style.css:486` | `html.dark .ac` | `color` | `#ccc` | `--t-secondary` |
| `style.css:487` | `html.dark .ac-foot` | `border-color` | `#333` | `--t-border` |
| `style.css:488` | `html.dark .hobj` | `background` | `#232326` | `--t-panel` |
| `style.css:491` | `.vp-tabs` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:492` | `.vp-tab` | `border` | `transparent` | `transparent 유지` |
| `style.css:492` | `.vp-tab` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:493` | `.vp-tab.on` | `border-color` | `var(--line)` | `--t-accent-border` |
| `style.css:493` | `.vp-tab.on` | `background` | `var(--panel)` | `--t-panel` |
| `style.css:493` | `.vp-tab.on` | `color` | `var(--text)` | `--t-text` |
| `style.css:494` | `.vp-tab:focus-visible, .vp-node:focus-visible, .vp-vertex:focus-visible` | `outline` | `var(--pri)` | `--t-focus` |
| `style.css:497` | `.vp-label` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:499` | `.vp-check` | `color` | `var(--text)` | `--t-text` |
| `style.css:500` | `.vp-check.off` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:501` | `.vp-hint` | `color` | `#b45309` | `--t-warning-fg` |
| `style.css:502` | `.vp-stage` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:502` | `.vp-stage` | `background` | `var(--panel)` | `--t-panel` |
| `style.css:503` | `.vp-empty` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:504` | `.vp-info` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:504` | `.vp-info` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:506` | `.vp-detail` | `color` | `var(--text)` | `--t-text` |
| `style.css:508` | `.vp-detail td` | `border` | `var(--line)` | `--t-border` |
| `style.css:509` | `.vp-detail td.k` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:511` | `.vp-edge` | `stroke` | `#6366f1` | `--t-edge` |
| `style.css:512` | `.vp-edge.alt` | `stroke` | `#0d9488` | `--t-edge-alt` |
| `style.css:513` | `.vp-edge.extra` | `stroke` | `#a855f7` | `--t-edge-extra` |
| `style.css:514` | `.vp-edge.hot` | `stroke` | `#f59e0b` | `--t-change-border` |
| `style.css:516` | `.vp-head` | `fill` | `#6366f1` | `--t-edge` |
| `style.css:517` | `.vp-head.alt` | `fill` | `#0d9488` | `--t-edge-alt` |
| `style.css:518` | `.vp-head.extra` | `fill` | `#a855f7` | `--t-edge-extra` |
| `style.css:519` | `.vp-elabel` | `fill` | `#6d28d9` | `--t-call-fg` |
| `style.css:519` | `.vp-elabel` | `stroke` | `var(--panel)` | `--t-panel` |
| `style.css:520` | `.vp-node rect, .vp-vertex circle` | `fill` | `#fff` | `--t-raised` |
| `style.css:520` | `.vp-node rect, .vp-vertex circle` | `stroke` | `#9aa3c7` | `--t-boundary` |
| `style.css:522` | `.vp-node.root rect` | `stroke` | `var(--pri)` | `--t-edge` |
| `style.css:523` | `.vp-node.changed rect` | `fill` | `var(--chg)` | `--t-change-bg` |
| `style.css:525` | `.vp-node.sel rect, .vp-vertex.sel circle` | `stroke` | `#f59e0b` | `--t-change-border` |
| `style.css:526` | `.vp-nlabel` | `fill` | `var(--text)` | `--t-text` |
| `style.css:527` | `.vp-ptr` | `fill` | `var(--pri)` | `--t-accent-fg` |
| `style.css:528` | `.vp-stub` | `stroke` | `#9aa3c7` | `--t-boundary` |
| `style.css:529` | `.vp-stub.unresolved` | `stroke` | `#dc2626` | `--t-error-border` |
| `style.css:531` | `.vp-endtext` | `fill` | `var(--muted)` | `--t-weak` |
| `style.css:532` | `.vp-endtext.unresolved` | `fill` | `#dc2626` | `--t-error-fg` |
| `style.css:533` | `.vp-vertex.visited circle` | `fill` | `#dcfce7` | `--t-visited-bg` |
| `style.css:533` | `.vp-vertex.visited circle` | `stroke` | `#16a34a` | `--t-visited-border` |
| `style.css:534` | `.vp-vertex.queued circle` | `stroke` | `#2563eb` | `--t-queued-border` |
| `style.css:536` | `.vp-vertex.isolated:not(.visited) circle` | `fill` | `#f3f4f8` | `--t-readonly` |
| `style.css:538` | `html.dark .vp-tab.on` | `background` | `var(--panel)` | `--t-panel` |
| `style.css:539` | `html.dark .vp-edge` | `stroke` | `#818cf8` | `--t-edge` |
| `style.css:540` | `html.dark .vp-head` | `fill` | `#818cf8` | `--t-edge` |
| `style.css:541` | `html.dark .vp-edge.alt` | `stroke` | `#2dd4bf` | `--t-edge-alt` |
| `style.css:542` | `html.dark .vp-head.alt` | `fill` | `#2dd4bf` | `--t-edge-alt` |
| `style.css:543` | `html.dark .vp-edge.extra` | `stroke` | `#c084fc` | `--t-edge-extra` |
| `style.css:544` | `html.dark .vp-head.extra` | `fill` | `#c084fc` | `--t-edge-extra` |
| `style.css:545` | `html.dark .vp-elabel` | `fill` | `#c4b5fd` | `--t-call-fg` |
| `style.css:546` | `html.dark .vp-node rect, html.dark .vp-vertex circle` | `fill` | `#26262b` | `--t-raised` |
| `style.css:546` | `html.dark .vp-node rect, html.dark .vp-vertex circle` | `stroke` | `#5b6079` | `--t-boundary` |
| `style.css:547` | `html.dark .vp-node.root rect` | `stroke` | `#818cf8` | `--t-edge` |
| `style.css:548` | `html.dark .vp-node.changed rect` | `fill` | `var(--chg)` | `--t-change-bg` |
| `style.css:549` | `html.dark .vp-ptr` | `fill` | `#a5b4fc` | `--t-accent-fg` |
| `style.css:550` | `html.dark .vp-stub` | `stroke` | `#5b6079` | `--t-boundary` |
| `style.css:551` | `html.dark .vp-vertex.visited circle` | `fill` | `#173323` | `--t-visited-bg` |
| `style.css:551` | `html.dark .vp-vertex.visited circle` | `stroke` | `#34d399` | `--t-visited-border` |
| `style.css:552` | `html.dark .vp-vertex.queued circle` | `stroke` | `#60a5fa` | `--t-queued-border` |
| `style.css:553` | `html.dark .vp-vertex.isolated:not(.visited) circle` | `fill` | `#1b1b1f` | `--t-readonly` |
| `style.css:554` | `html.dark .vp-hint` | `color` | `#fbbf24` | `--t-warning-fg` |
| `style.css:558` | `.ct-row` | `border-left` | `transparent` | `transparent 유지` |
| `style.css:559` | `.ct-row:hover` | `background` | `var(--pri-weak)` | `--t-hover` |
| `style.css:560` | `.ct-row:focus-visible` | `outline` | `var(--pri)` | `--t-focus` |
| `style.css:561` | `.ct-row.active` | `border-left-color` | `var(--pri)` | `--t-accent-border` |
| `style.css:561` | `.ct-row.active` | `background` | `#f3f4ff` | `--t-accent-bg` |
| `style.css:562` | `.ct-row.cur` | `background` | `var(--next)` | `--t-call-bg` |
| `style.css:562` | `.ct-row.cur` | `border-left-color` | `var(--next-bd)` | `--t-call-border` |
| `style.css:563` | `.ct-row.done .ct-name, .ct-row.done .ct-args` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:564` | `.ct-toggle` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:566` | `.ct-name` | `color` | `#795e26` | `--t-syntax-function` |
| `style.css:568` | `.ct-args` | `color` | `var(--text)` | `--t-text` |
| `style.css:569` | `.ct-badge` | `color` | `#7c3aed` | `--t-accent-fg` |
| `style.css:569` | `.ct-badge` | `background` | `#f3e8ff` | `--t-accent-bg` |
| `style.css:570` | `.ct-badge.gap` | `color` | `#9a3412` | `--t-warning-fg` |
| `style.css:570` | `.ct-badge.gap` | `background` | `#fff7ed` | `--t-warning-bg` |
| `style.css:571` | `.ct-ret` | `color` | `#047857` | `--t-success-fg` |
| `style.css:572` | `.ct-ret.vanished, .ct-ret.open, .ct-ret.cut` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:573` | `.ct-ret.aborted` | `color` | `#dc2626` | `--t-error-fg` |
| `style.css:574` | `.ct-more` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:574` | `.ct-more` | `border` | `var(--line)` | `--t-border` |
| `style.css:575` | `.ct-steps` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:580` | `.tl-value` | `color` | `var(--pri)` | `--t-accent-fg` |
| `style.css:581` | `.tl-remove` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:582` | `.tl-chart` | `border` | `var(--line)` | `--t-border` |
| `style.css:582` | `.tl-chart` | `background` | `var(--panel)` | `--t-panel` |
| `style.css:583` | `.tl-life` | `fill` | `var(--pri-weak)` | `--t-life-bg` |
| `style.css:584` | `.tl-line` | `stroke` | `#4f46e5` | `--t-edge` |
| `style.css:585` | `.tl-gap` | `stroke` | `var(--muted)` | `--t-weak` |
| `style.css:586` | `.tl-cursor` | `stroke` | `#dc2626` | `--t-cursor` |
| `style.css:587` | `.tl-dot` | `fill` | `#dc2626` | `--t-cursor` |
| `style.css:588` | `.tl-axis` | `fill` | `var(--muted)` | `--t-weak` |
| `style.css:589` | `html.dark .ct-row.active` | `background` | `#23253d` | `--t-accent-bg` |
| `style.css:590` | `html.dark .ct-row.cur` | `background` | `var(--next)` | `--t-call-bg` |
| `style.css:591` | `html.dark .ct-name` | `color` | `#dcdcaa` | `--t-syntax-function` |
| `style.css:592` | `html.dark .ct-badge` | `background` | `#3b2a55` | `--t-accent-bg` |
| `style.css:592` | `html.dark .ct-badge` | `color` | `#d8b4fe` | `--t-accent-fg` |
| `style.css:593` | `html.dark .ct-badge.gap` | `background` | `#3a2410` | `--t-warning-bg` |
| `style.css:593` | `html.dark .ct-badge.gap` | `color` | `#fdba74` | `--t-warning-fg` |
| `style.css:594` | `html.dark .ct-ret` | `color` | `#6ee7b7` | `--t-success-fg` |
| `style.css:595` | `html.dark .tl-line` | `stroke` | `#818cf8` | `--t-edge` |
| `style.css:596` | `html.dark .tl-cursor, html.dark .tl-dot` | `stroke` | `#f87171` | `--t-cursor` |
| `style.css:596` | `html.dark .tl-cursor, html.dark .tl-dot` | `fill` | `#f87171` | `--t-cursor` |
| `style.css:603` | `.key-change` | `background` | `var(--chg)` | `--t-change-bg` |
| `style.css:603` | `.key-change` | `border` | `var(--next-bd)` | `--t-change-border` |
| `style.css:604` | `.key-call` | `background` | `var(--pri-weak)` | `--t-call-bg` |
| `style.css:604` | `.key-call` | `border` | `var(--focus-ring)` | `--t-call-border` |
| `style.css:605` | `.key-visited` | `background` | `var(--prev)` | `--t-visited-bg` |
| `style.css:605` | `.key-visited` | `border` | `#34a853` | `--t-visited-border` |
| `style.css:606` | `.key-queued` | `border` | `var(--focus-ring)` | `--t-queued-border` |
| `style.css:608` | `.vars tr.changed .vn, .cell.changed .cv, table.matrix td.changed, .inl .ic.changed, table.kv tr.changed td:first-child` | `box-shadow` | `var(--next-bd)` | `--t-change-border` |
| `style.css:610` | `.cv-toast` | `background` | `#1e1b4b` | `--t-bar` |
| `style.css:610` | `.cv-toast` | `color` | `#fff` | `--t-inverse` |
| `style.css:610` | `.cv-toast` | `box-shadow` | `rgba(0,0,0,.25)` | `--t-toast-shadow` |
| `style.css:612` | `.cv-toast.ok` | `border-left` | `#86efac` | `--t-inverse-success` |
| `style.css:613` | `.cv-toast.warn` | `border-left` | `#fcd34d` | `--t-inverse-warning` |
| `style.css:614` | `.cv-toast.bad` | `border-left` | `#fca5a5` | `--t-inverse-error` |
| `style.css:615` | `.cv-toast .muted` | `color` | `#c7c9f5` | `--t-inverse-muted` |
| `style.css:616` | `html.dark .cv-toast` | `background` | `#2a2a2e` | `--t-bar` |
| `style.css:616` | `html.dark .cv-toast` | `color` | `#e5e5e5` | `--t-inverse-muted` |
| `style.css:616` | `html.dark .cv-toast` | `border` | `#3a3a40` | `--t-focus-inverse` |
| `style.css:617` | `html.dark .cv-toast .muted` | `color` | `#a1a1aa` | `--t-inverse-muted` |
| `style.css:620` | `.runopts` | `border-bottom` | `var(--line)` | `--t-border` |
| `style.css:620` | `.runopts` | `background` | `#fafbfd` | `--t-raised` |
| `style.css:623` | `.runopts > summary::before` | `color` | `var(--muted)` | `--t-weak` |
| `style.css:626` | `.runopts .ro-sum` | `color` | `var(--muted)` | `--t-info-fg` |
| `style.css:627` | `.runopts.on .ro-sum` | `color` | `#0f766e` | `--t-info-fg` |
| `style.css:630` | `.runopts input` | `border` | `var(--line)` | `--t-boundary` |
| `style.css:630` | `.runopts input` | `background` | `#fff` | `--t-input` |
| `style.css:630` | `.runopts input` | `color` | `var(--text)` | `--t-text` |
| `style.css:633` | `.runopts input.bad` | `border-color` | `#dc2626` | `--t-error-border` |
| `style.css:633` | `.runopts input.bad` | `box-shadow` | `rgba(220, 38, 38, .15)` | `--t-error-border` |
| `style.css:638` | `.rf-mark` | `background` | `#0f766e` | `--t-range-bg` |
| `style.css:638` | `.rf-mark` | `color` | `#fff` | `--t-inverse` |
| `style.css:640` | `.rf-ghost` | `background` | `rgba(13, 148, 136, .14)` | `--t-info-bg` |
| `style.css:640` | `.rf-ghost` | `color` | `#115e59` | `--t-info-fg` |
| `style.css:643` | `.cl .ln:hover` | `color` | `#115e59` | `--t-info-fg` |
| `style.css:644` | `.cl.rf .ln` | `background` | `#0f766e` | `--t-range-bg` |
| `style.css:644` | `.cl.rf .ln` | `color` | `#fff` | `--t-inverse` |
| `style.css:645` | `html.dark .runopts` | `background` | `#232326` | `--t-raised` |
| `style.css:646` | `html.dark .runopts input` | `background` | `#1e1e1e` | `--t-input` |
| `style.css:646` | `html.dark .runopts input` | `border-color` | `#3a3a40` | `--t-boundary` |
| `style.css:646` | `html.dark .runopts input` | `color` | `var(--text)` | `--t-text` |
| `style.css:647` | `html.dark .runopts.on .ro-sum, html.dark .rf-ghost, html.dark .cl .ln:hover` | `color` | `#5eead4` | `--t-info-fg` |
| `style.css:648` | `html.dark .rf-mark, html.dark .cl.rf .ln` | `background` | `#0f766e` | `--t-range-bg` |
| `style.css:648` | `html.dark .rf-mark, html.dark .cl.rf .ln` | `color` | `#fff` | `--t-inverse` |
| `style.css:649` | `html.dark .rf-ghost` | `background` | `rgba(45, 212, 191, .16)` | `--t-info-bg` |
| `style.css:657` | `#py-view-together.on` | `background` | `var(--pri-weak)` | `--t-accent-bg` |
| `style.css:657` | `#py-view-together.on` | `color` | `var(--step-number)` | `--t-accent-fg` |
| `style.css:657` | `#py-view-together.on` | `border-color` | `var(--pri)` | `--t-accent-border` |
| `style.css:660` | `.split #py-memory` | `border-right` | `var(--line)` | `--t-border` |
| `style.css:666` | `.viz:focus-visible, .vp-stage:focus-visible, #py-out-body:focus-visible` | `outline` | `var(--focus-ring)` | `--t-focus` |
| `style.css:671` | `#py-out-status` | `color` | `var(--step-number)` | `--t-accent-fg` |
| `style.css:672` | `.console.has-error` | `border-color` | `#dc2626` | `--t-error-border` |
| `style.css:673` | `.console.has-error .console-toolbar` | `background` | `var(--err)` | `--t-error-bg` |
| `style.css:674` | `.console.has-error #py-out-status` | `color` | `#991b1b` | `--t-error-fg` |
| `style.css:675` | `html.dark .console.has-error #py-out-status` | `color` | `#fca5a5` | `--t-error-fg` |
| `style.css:683` | `#py-out-preview` | `border-block` | `#111827` | `--t-console-bg` |
| `style.css:710` | `.playback-dock` | `border-top` | `var(--line)` | `--t-border` |
| `style.css:710` | `.playback-dock` | `background` | `var(--panel)` | `--t-panel` |
