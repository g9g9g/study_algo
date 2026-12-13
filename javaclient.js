'use strict';
/* Java: 로컬 서버(server.py)의 /api/java 로 보내서 JDI 추적 결과를 받는다 */

const JAVA_EXAMPLES = [
  { name: '배열 합계와 최댓값', stdin: '', code:
`public class Main {
    public static void main(String[] args) {
        int[] arr = {4, 8, 15, 16, 23};
        int sum = 0;
        int max = arr[0];
        for (int i = 0; i < arr.length; i++) {
            sum += arr[i];
            if (arr[i] > max) max = arr[i];
        }
        System.out.println("합계: " + sum + ", 최댓값: " + max);
    }
}
` },
  { name: '버블 정렬', stdin: '', code:
`public class Main {
    public static void main(String[] args) {
        int[] a = {5, 2, 9, 1, 6};
        for (int i = 0; i < a.length - 1; i++) {
            for (int j = 0; j < a.length - 1 - i; j++) {
                if (a[j] > a[j + 1]) {
                    int t = a[j];
                    a[j] = a[j + 1];
                    a[j + 1] = t;
                }
            }
        }
        System.out.println(java.util.Arrays.toString(a));
    }
}
` },
  { name: '재귀 — 팩토리얼 (호출 스택)', stdin: '', code:
`public class Main {
    static int fact(int n) {
        if (n <= 1) return 1;
        return n * fact(n - 1);
    }

    public static void main(String[] args) {
        int r = fact(4);
        System.out.println(r);
    }
}
` },
  { name: '재귀 — 피보나치 (호출 트리)', stdin: '', code:
`public class Main {
    static int fib(int n) {
        if (n < 2) return n;
        return fib(n - 1) + fib(n - 2);
    }

    public static void main(String[] args) {
        System.out.println(fib(4));
    }
}
` },
  { name: 'DFS — 재귀 그래프 탐색', stdin: '', code:
`public class Main {
    static int[][] graph = {{1, 2}, {0, 3, 4}, {0, 4}, {1}, {1, 2}};
    static boolean[] visited = new boolean[5];

    static void dfs(int u) {
        visited[u] = true;
        System.out.print(u + " ");
        for (int v : graph[u]) {
            if (!visited[v]) dfs(v);
        }
    }

    public static void main(String[] args) {
        dfs(0);
    }
}
` },
  { name: '클래스와 객체 (생성자, this)', stdin: '', code:
`class Account {
    String owner;
    int balance;

    Account(String owner, int balance) {
        this.owner = owner;
        this.balance = balance;
    }

    void deposit(int amount) {
        balance += amount;
    }
}

public class Main {
    public static void main(String[] args) {
        Account a = new Account("Kim", 1000);
        Account b = a;
        b.deposit(500);
        System.out.println(a.owner + ": " + a.balance);
    }
}
` },
  { name: '상속과 오버라이딩 (정처기 단골)', stdin: '', code:
`class Parent {
    int x = 10;
    void show() {
        System.out.println("Parent " + x);
    }
}

class Child extends Parent {
    int x = 20;
    @Override
    void show() {
        System.out.println("Child " + x);
    }
}

public class Main {
    public static void main(String[] args) {
        Parent p = new Child();
        p.show();
        System.out.println(p.x);
    }
}
` },
  { name: 'static 변수 (모든 객체가 공유)', stdin: '', code:
`class Counter {
    static int total = 0;
    int mine = 0;

    void inc() {
        total++;
        mine++;
    }
}

public class Main {
    public static void main(String[] args) {
        Counter c1 = new Counter();
        Counter c2 = new Counter();
        c1.inc();
        c1.inc();
        c2.inc();
        System.out.println(c1.mine + " " + c2.mine + " " + Counter.total);
    }
}
` },
  { name: 'ArrayList / HashMap', stdin: '', code:
`import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        names.add("Kim");
        names.add("Lee");
        names.add("Park");
        Map<String, Integer> len = new HashMap<>();
        for (String n : names) {
            len.put(n, n.length());
        }
        names.remove(0);
        System.out.println(names + " " + len);
    }
}
` },
  { name: '2차원 배열', stdin: '', code:
`public class Main {
    public static void main(String[] args) {
        int[][] grid = new int[3][4];
        for (int r = 0; r < 3; r++) {
            for (int c = 0; c < 4; c++) {
                grid[r][c] = r * 4 + c;
            }
        }
        System.out.println(grid[2][3]);
    }
}
` },
  { name: '이진 탐색 트리 (재귀 삽입)', stdin: '', code:
`public class Main {
    static class Node {
        int val;
        Node left, right;
        Node(int val) { this.val = val; }
    }

    static Node insert(Node node, int val) {
        if (node == null) return new Node(val);
        if (val < node.val) node.left = insert(node.left, val);
        else node.right = insert(node.right, val);
        return node;
    }

    public static void main(String[] args) {
        Node root = null;
        int[] values = {5, 3, 8, 1, 4, 9};
        for (int x : values) root = insert(root, x);
        System.out.println(root.left.right.val);
    }
}
` },
  { name: 'BFS — 인접 리스트 그래프', stdin: '', code:
`import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<List<Integer>> graph = new ArrayList<>();
        for (int i = 0; i < 6; i++) graph.add(new ArrayList<>());
        int[][] edges = {{0, 1}, {0, 2}, {1, 3}, {2, 3}, {2, 4}, {4, 5}};
        for (int[] e : edges) {
            graph.get(e[0]).add(e[1]);
            graph.get(e[1]).add(e[0]);
        }
        boolean[] visited = new boolean[6];
        Queue<Integer> q = new ArrayDeque<>();
        q.add(0);
        visited[0] = true;
        while (!q.isEmpty()) {
            int cur = q.poll();
            System.out.print(cur + " ");
            for (int next : graph.get(cur)) {
                if (!visited[next]) {
                    visited[next] = true;
                    q.add(next);
                }
            }
        }
    }
}
` },
  { name: '입력 받기 (Scanner)', stdin: '5\n3 1 4 1 5', code:
`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int total = 0;
        for (int i = 0; i < n; i++) {
            total += sc.nextInt();
        }
        System.out.println("합계: " + total);
    }
}
` },
  { name: '프로그래머스 스타일 — solution 메서드', stdin: '[1, 5, 2, 6, 3, 7, 4], [[2, 5, 3], [4, 4, 1], [1, 7, 3]]', code:
`import java.util.Arrays;

class Solution {
    public int[] solution(int[] array, int[][] commands) {
        int[] answer = new int[commands.length];
        for (int c = 0; c < commands.length; c++) {
            int[] part = Arrays.copyOfRange(array, commands[c][0] - 1, commands[c][1]);
            Arrays.sort(part);
            answer[c] = part[commands[c][2] - 1];
        }
        return answer;
    }
}
` },
];

/** opts: { recordFrom, maxSteps, sampleEvery } — 기록 범위. 값이 있는 것만 요청에 싣는다 (없으면 예전과 같은 요청) */
async function javaTrace(code, stdin, opts = {}) {
  if (location.protocol === 'file:') {
    return { ok: false, fatal: 'Java는 로컬 서버로 열었을 때만 실행돼요. 폴더의 실행.bat 을 더블클릭해서 http://localhost:8765 로 열어 주세요.' };
  }
  let r;
  try {
    r = await fetch('/api/java', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(javaRequestBody(code, stdin, opts)) });
  } catch (e) {
    return { ok: false, fatal: '로컬 서버에 연결하지 못했어요. 실행.bat(server.py)으로 열었는지 확인해 주세요.' };
  }
  if (!r.ok) {
    return { ok: false, fatal: r.status === 404 || r.status === 501
      ? 'Java 실행은 server.py 가 필요해요. 실행.bat 으로 다시 열어 주세요.'
      : `서버 오류 (${r.status})` };
  }
  return r.json();
}

function javaRequestBody(code, stdin, opts = {}) {
  const body = { code, stdin };
  for (const key of ['recordFrom', 'maxSteps', 'sampleEvery']) {
    if (opts[key] != null) body[key] = opts[key];
  }
  return body;
}
