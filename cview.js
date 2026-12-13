'use strict';
/* =====================================================================
 *  C 메모리 그림 — 스택 프레임(변수·주소) / malloc 블록 / 포인터 화살표
 * ===================================================================== */

const C_EXAMPLES = [
  { name: '포인터 기초 — swap 함수', stdin: '', code:
`#include <stdio.h>

void swap(int *a, int *b) {
    int temp = *a;
    *a = *b;
    *b = temp;
}

int main() {
    int x = 10, y = 20;
    swap(&x, &y);
    printf("x=%d, y=%d\\n", x, y);
    return 0;
}
` },
  { name: '배열과 포인터 연산 (정처기 단골)', stdin: '', code:
`#include <stdio.h>

int main() {
    int arr[5] = {10, 20, 30, 40, 50};
    int *p = arr;
    printf("%d\\n", *p);
    printf("%d\\n", *(p + 2));
    p++;
    printf("%d\\n", *p + 1);
    printf("%d\\n", p[2]);
    return 0;
}
` },
  { name: '버블 정렬', stdin: '', code:
`#include <stdio.h>

int main() {
    int a[5] = {5, 2, 9, 1, 6};
    int n = 5;
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {
                int t = a[j];
                a[j] = a[j + 1];
                a[j + 1] = t;
            }
        }
    }
    for (int i = 0; i < n; i++) printf("%d ", a[i]);
    return 0;
}
` },
  { name: '재귀 — 팩토리얼 (호출 스택)', stdin: '', code:
`#include <stdio.h>

int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

int main() {
    int r = fact(4);
    printf("%d\\n", r);
    return 0;
}
` },
  { name: '재귀 — 피보나치 (호출 트리)', stdin: '', code:
`#include <stdio.h>

int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

int main() {
    printf("%d\\n", fib(4));
    return 0;
}
` },
  { name: 'DFS — 재귀 그래프 탐색', stdin: '', code:
`#include <stdio.h>

int adj[5][5] = {
    {0, 1, 1, 0, 0},
    {1, 0, 0, 1, 1},
    {1, 0, 0, 0, 1},
    {0, 1, 0, 0, 0},
    {0, 1, 1, 0, 0}
};
int visited[5];

void dfs(int u) {
    visited[u] = 1;
    printf("%d ", u);
    for (int v = 0; v < 5; v++) {
        if (adj[u][v] && !visited[v]) dfs(v);
    }
}

int main() {
    dfs(0);
    return 0;
}
` },
  { name: 'static 변수 (정처기 단골)', stdin: '', code:
`#include <stdio.h>

int counter() {
    static int count = 0;
    int local = 0;
    count++;
    local++;
    return count * 10 + local;
}

int main() {
    for (int i = 0; i < 3; i++) {
        printf("%d\\n", counter());
    }
    return 0;
}
` },
  { name: '문자열 뒤집기 (char 배열)', stdin: '', code:
`#include <stdio.h>
#include <string.h>

int main() {
    char s[] = "HELLO";
    int n = strlen(s);
    for (int i = 0; i < n / 2; i++) {
        char t = s[i];
        s[i] = s[n - 1 - i];
        s[n - 1 - i] = t;
    }
    printf("%s\\n", s);
    return 0;
}
` },
  { name: '구조체 배열과 -> 연산자', stdin: '', code:
`#include <stdio.h>

struct Student {
    char name[8];
    int score;
};

int main() {
    struct Student s[3] = {{"Kim", 90}, {"Lee", 75}, {"Park", 85}};
    struct Student *p = s;
    int sum = 0;
    for (int i = 0; i < 3; i++) {
        sum += (p + i)->score;
    }
    printf("평균: %d\\n", sum / 3);
    return 0;
}
` },
  { name: '2차원 배열', stdin: '', code:
`#include <stdio.h>

int main() {
    int a[3][3] = {{1, 2, 3}, {4, 5, 6}, {7, 8, 9}};
    int sum = 0;
    for (int i = 0; i < 3; i++) {
        sum += a[i][i];
    }
    printf("대각선 합: %d\\n", sum);
    return 0;
}
` },
  { name: '연결 리스트 (malloc)', stdin: '', code:
`#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int data;
    struct Node *next;
} Node;

int main() {
    Node *head = NULL;
    for (int i = 3; i >= 1; i--) {
        Node *n = (Node *)malloc(sizeof(Node));
        n->data = i * 10;
        n->next = head;
        head = n;
    }
    for (Node *p = head; p != NULL; p = p->next) {
        printf("%d ", p->data);
    }
    return 0;
}
` },
  { name: '이진 탐색 트리 (malloc, 재귀)', stdin: '', code:
`#include <stdio.h>
#include <stdlib.h>

typedef struct Node {
    int val;
    struct Node *left;
    struct Node *right;
} Node;

Node *insert(Node *node, int val) {
    if (node == NULL) {
        Node *n = (Node *)malloc(sizeof(Node));
        n->val = val;
        n->left = NULL;
        n->right = NULL;
        return n;
    }
    if (val < node->val) node->left = insert(node->left, val);
    else node->right = insert(node->right, val);
    return node;
}

int main() {
    int a[6] = {5, 3, 8, 1, 4, 9};
    Node *root = NULL;
    for (int i = 0; i < 6; i++) root = insert(root, a[i]);
    printf("%d\\n", root->left->right->val);
    return 0;
}
` },
  { name: 'BFS — 인접 행렬 그래프', stdin: '', code:
`#include <stdio.h>

int main() {
    int adj[5][5] = {
        {0, 1, 1, 0, 0},
        {1, 0, 0, 1, 0},
        {1, 0, 0, 1, 1},
        {0, 1, 1, 0, 0},
        {0, 0, 1, 0, 0}
    };
    int visited[5] = {0};
    int queue[5], front = 0, rear = 0;
    queue[rear++] = 0;
    visited[0] = 1;
    while (front < rear) {
        int cur = queue[front++];
        printf("%d ", cur);
        for (int v = 0; v < 5; v++) {
            if (adj[cur][v] && !visited[v]) {
                visited[v] = 1;
                queue[rear++] = v;
            }
        }
    }
    return 0;
}
` },
  { name: 'switch 의 break 빠짐 (fall-through)', stdin: '', code:
`#include <stdio.h>

int main() {
    int n = 2, sum = 0;
    switch (n) {
        case 1: sum += 1;
        case 2: sum += 2;
        case 3: sum += 3;
            break;
        default: sum += 100;
    }
    printf("%d\\n", sum);
    return 0;
}
` },
  { name: '입력 받기 (scanf)', stdin: '5\n3 1 4 1 5', code:
`#include <stdio.h>

int main() {
    int n, x, total = 0;
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &x);
        total += x;
    }
    printf("합계: %d, 평균: %.2f\\n", total, (double)total / n);
    return 0;
}
` },
];
