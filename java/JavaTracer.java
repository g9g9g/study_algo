import com.sun.jdi.*;
import com.sun.jdi.connect.*;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * 사용자 Java 프로그램을 별도 JVM에서 실행하면서 JDI(디버거 인터페이스)로
 * 한 줄마다 스택 프레임·지역변수·객체 상태를 읽어 JSON 으로 출력한다.
 *
 * 사용법: java JavaTracer <classDir> <mainClass> <stdinFile> <maxSteps> <launcherDir> [recordFrom|-] [sampleEvery] [wallMs]
 *   recordFrom  : 이 줄 번호(숫자) 또는 메서드 이름("solve", "Main.solve")에 처음 닿을 때부터 기록. 그 전은 중단점만 걸고 빠르게 실행
 *   sampleEvery : N 단계마다 1개만 기록 (기본 1 = 모두)
 *   wallMs      : 전체 실행 시간 상한 (기본 15000)
 *
 * 실행 모드
 *   PRE  기록 전 (recordFrom 까지) — 스텝 요청 없음, 중단점만
 *   REC  기록 중 — 한 줄씩 스텝 + 사용자 메서드 return
 *   FF   빨리감기 — 한 줄에서 오래 머물면(한 줄 루프 · 긴 라이브러리 호출) 스텝을 끄고
 *        "지금 줄이 아닌 사용자 코드 줄" 에 중단점을 걸어 두었다가, 닿으면 다시 REC
 *   TRUNC 기록 끝 (maxSteps) — 스텝 없이 끝까지 실행하고 main 의 return 위치 중단점으로 마지막 상태만
 * 무응답 판정: 이벤트가 없을 때 main 스레드의 스택 위치를 짧게 샘플링해서 STALL_MS 동안 그대로면 멈춤,
 *             그와 별개로 전체 벽시계 상한 wallMs.
 */
public class JavaTracer {
    static final String[] EXCL = {"java.*", "javax.*", "sun.*", "jdk.*", "com.sun.*", "JTLauncher"};
    static final int LIMIT = 60;
    static final int MAX_OBJECTS = 150;
    static final long STALL_MS = 8000;       // 사용자 코드가 같은 자리에서 이만큼 안 움직이면 무한 루프로 본다
    static final long FF_IDLE_MS = 1000;     // 기록 중 이벤트 없이 이만큼 지나면 빨리감기
    static final long POLL_MS = 250;

    static final int MODE_PRE = 0, MODE_REC = 1, MODE_FF = 2, MODE_TRUNC = 3;
    static int mode = MODE_REC;

    static int maxSteps;
    static final List<String> steps = new ArrayList<>();
    static final StringBuffer stdout = new StringBuffer();
    static final Set<String> userClasses = new HashSet<>();
    static final Map<Long, Integer> ids = new HashMap<>();
    static String errorMsg = null;
    static int errorLine = 0;
    static int lastLine = 0;
    static VirtualMachine vm;
    static EventRequestManager erm;
    static boolean truncated = false;
    static int truncRecorded = 0;
    static final boolean DEBUG = System.getenv("JT_DEBUG") != null;
    static String mainClassName;

    // 기록 범위
    static String recordFrom = null;         // 원래 입력 (응답에 그대로)
    static int recordLine = -1;              // 숫자면 줄 번호
    static String recordClass = null, recordMethod = null;
    static boolean recordHit = false;
    static int sampleEvery = 1;
    static long seen = 0;                    // REC 중에 지나간 단계 수 (sampleEvery 계산용)
    static long wallMs = 15000;

    static ThreadReference mainThread;
    static Method mainMethod;
    static StepRequest stepReq;
    static MethodExitRequest mex;
    static final List<BreakpointRequest> fromBps = new ArrayList<>();
    static final List<BreakpointRequest> returnBps = new ArrayList<>();
    static final List<BreakpointRequest> leaveBps = new ArrayList<>();
    static Method ffMethod;
    static int ffLine;

    public static void main(String[] args) throws Exception {
        String classDir = args[0], mainClass = args[1], stdinFile = args[2];
        maxSteps = Integer.parseInt(args[3]);
        String launcherDir = args[4];
        if (args.length > 5 && !args[5].equals("-") && !args[5].isEmpty()) {
            recordFrom = args[5];
            if (recordFrom.matches("[0-9]+")) recordLine = Integer.parseInt(recordFrom);
            else {
                int dot = recordFrom.lastIndexOf('.');
                recordMethod = dot >= 0 ? recordFrom.substring(dot + 1) : recordFrom;
                recordClass = dot >= 0 ? recordFrom.substring(0, dot) : null;
            }
            mode = MODE_PRE;
        }
        if (args.length > 6) sampleEvery = Math.max(1, Integer.parseInt(args[6]));
        if (args.length > 7) wallMs = Math.max(1000, Long.parseLong(args[7]));
        mainClassName = mainClass;
        File[] files = new File(classDir).listFiles();
        if (files != null) for (File f : files) if (f.getName().endsWith(".class")) userClasses.add(f.getName().substring(0, f.getName().length() - 6));

        LaunchingConnector lc = Bootstrap.virtualMachineManager().defaultConnector();
        Map<String, Connector.Argument> ca = lc.defaultArguments();
        ca.get("main").setValue("JTLauncher " + mainClass);
        ca.get("options").setValue("-cp \"" + classDir + File.pathSeparator + launcherDir + "\" -Dfile.encoding=UTF-8 -Xmx256m -Xss8m");
        vm = lc.launch(ca);
        Process proc = vm.process();
        startWorker("stdin", () -> {
            try (OutputStream os = proc.getOutputStream()) {
                Files.copy(Paths.get(stdinFile), os);
            } catch (IOException ignored) { }
        });
        Thread output = startWorker("stdout", () -> drainOut(proc.getInputStream()));
        InputStream err = proc.getErrorStream();
        startWorker("stderr", () -> {
            try { err.transferTo(OutputStream.nullOutputStream()); } catch (IOException ignored) { }
        });

        erm = vm.eventRequestManager();
        // 사용자 클래스가 로드될 때마다 알림 (main 중단점 · recordFrom 중단점 · 빨리감기 중단점을 거기에 건다)
        for (String cn : userClasses) {
            ClassPrepareRequest cpr = erm.createClassPrepareRequest();
            cpr.addClassFilter(cn);
            cpr.enable();
        }
        ClassPrepareRequest cpr2 = erm.createClassPrepareRequest();
        cpr2.addClassFilter("JTLauncher");
        cpr2.enable();

        EventQueue q = vm.eventQueue();
        boolean done = false;
        final long start = System.currentTimeMillis();
        long lastEvent = start, lastProgress = start;
        String lastSig = null;
        while (!done) {
            long now = System.currentTimeMillis();
            if (now - start > wallMs || now - lastProgress > STALL_MS) {
                boolean wall = now - start > wallMs;
                String kept = truncated ? " (처음 " + truncRecorded + "단계까지는 기록돼 있어요)." : ".";
                errorMsg = wall
                    ? "전체 실행 시간이 " + (wallMs / 1000) + "초를 넘어서 멈췄어요. 무한 루프이거나 반복이 너무 많아요" + kept
                    : "실행 시간이 너무 오래 걸려서 멈췄어요. 무한 루프이거나 반복이 너무 많아요" + kept;
                errorLine = currentUserLine();
                try { vm.exit(0); } catch (Exception ignored) { }
                break;
            }
            EventSet es;
            try {
                es = q.remove(POLL_MS);
            } catch (VMDisconnectedException e) { break; }
            if (es == null) {
                // 이벤트 없음: main 스레드가 실제로 움직이는지 샘플링하고, 기록 중이면 빨리감기로
                if (mainThread == null) continue;
                String sig = null;
                try {
                    mainThread.suspend();
                    try {
                        sig = signature(mainThread);
                        if (mode == MODE_REC && System.currentTimeMillis() - lastEvent >= FF_IDLE_MS) enterFastForward();
                    } finally {
                        mainThread.resume();
                    }
                } catch (VMDisconnectedException e) {
                    break;
                } catch (Exception ignored) { }
                if (sig != null && !sig.equals(lastSig)) { lastSig = sig; lastProgress = System.currentTimeMillis(); }
                continue;
            }
            lastEvent = lastProgress = System.currentTimeMillis();
            lastSig = null;
            for (Event ev : es) {
                if (DEBUG) System.err.println("[ev] mode=" + mode + " " + ev + " steps=" + steps.size());
                try {
                    if (ev instanceof ClassPrepareEvent) {
                        ReferenceType rt = ((ClassPrepareEvent) ev).referenceType();
                        if (rt.name().equals("JTLauncher")) {
                            for (Method m : rt.methodsByName("uncaught")) erm.createBreakpointRequest(m.location()).enable();
                            continue;
                        }
                        if (rt.name().equals(mainClass)) {
                            for (Method m : rt.methodsByName("main", "([Ljava/lang/String;)V")) {
                                if (m.isStatic() && m.location() != null) erm.createBreakpointRequest(m.location()).enable();
                            }
                        }
                        if (mode == MODE_PRE) addFromBps(rt);
                        if (mode == MODE_FF) addLeaveBps(rt);
                    } else if (ev instanceof BreakpointEvent) {
                        BreakpointEvent be = (BreakpointEvent) ev;
                        ThreadReference th = be.thread();
                        EventRequest req = be.request();
                        Location loc = be.location();
                        if (loc.declaringType().name().equals("JTLauncher")) {
                            StackFrame f = th.frame(0);
                            List<Value> av = f.getArgumentValues();
                            errorMsg = ((StringReference) av.get(0)).value();
                            errorLine = ((IntegerValue) av.get(1)).value();
                            stopStepping();
                            clearBps(fromBps); clearBps(leaveBps); clearBps(returnBps);
                            continue;
                        }
                        if (fromBps.contains(req)) {
                            // recordFrom 에 처음 닿음 → 여기서부터 기록
                            if (mode != MODE_PRE) continue;
                            clearBps(fromBps);
                            setBps(returnBps, false);
                            recordHit = true;
                            if (mainThread == null) mainThread = th;
                            mode = MODE_REC;
                            record(th, loc, "line", null, false);
                            startStepping(th);
                        } else if (leaveBps.contains(req)) {
                            // 빨리감기 중 다른 사용자 코드 줄에 닿음 → 다시 한 줄씩
                            if (mode != MODE_FF) continue;
                            clearBps(leaveBps);
                            mode = MODE_REC;
                            record(th, loc, "line", null, false);
                            startStepping(th);
                        } else if (returnBps.contains(req)) {
                            // 기록 밖(PRE / TRUNC)에서 main 이 끝나는 순간: 마지막 상태 하나
                            if (mode == MODE_PRE || mode == MODE_TRUNC) {
                                snap(th, loc, "return", null, -1);
                                setBps(returnBps, false);
                            }
                        } else {
                            // main 첫 줄
                            req.disable();
                            if (mainThread == null) mainThread = th;
                            mainMethod = loc.method();
                            makeReturnBps(mainMethod);
                            if (mode == MODE_PRE) setBps(returnBps, true);
                            else if (recordFrom == null && steps.isEmpty() && stepReq == null) {
                                record(th, loc, "line", null, false);
                                startStepping(th);
                            }
                        }
                    } else if (ev instanceof StepEvent) {
                        StepEvent se = (StepEvent) ev;
                        if (se.location().lineNumber() > 0) record(se.thread(), se.location(), "line", null, false);
                    } else if (ev instanceof MethodExitEvent) {
                        MethodExitEvent me = (MethodExitEvent) ev;
                        if (mode == MODE_REC && me.location().lineNumber() > 0 && isUser(me.location().declaringType().name())) {
                            Value rv = me.returnValue();
                            Method mm = me.method();
                            boolean isMainExit = mm.equals(mainMethod);
                            // 표본 기록(sampleEvery)이어도 main 이 끝나는 순간은 항상 남긴다
                            record(me.thread(), me.location(), "return", rv instanceof VoidValue ? null : rv, isMainExit);
                        }
                    } else if (ev instanceof VMDeathEvent || ev instanceof VMDisconnectEvent) {
                        done = true;
                    }
                } catch (VMDisconnectedException e) {
                    done = true;
                } catch (Exception e) {
                    // 한 이벤트 처리 실패는 건너뛴다
                    if (DEBUG) e.printStackTrace();
                }
            }
            if (!truncated && mode == MODE_REC && steps.size() >= maxSteps) {
                // 기록은 멈추고 끝까지 실행: 스텝·return 요청을 끄고(라이브러리도 JIT 속도로), main 의 return 위치만 잡는다
                truncated = true;
                truncRecorded = steps.size();
                mode = MODE_TRUNC;
                stopStepping();
                clearBps(leaveBps);
                setBps(returnBps, true);
            }
            if (done) break;
            try { es.resume(); } catch (VMDisconnectedException e) { break; }
        }
        if (errorMsg != null) { try { vm.dispose(); } catch (Exception ignored) { } }
        try {
            if (!proc.waitFor(3, java.util.concurrent.TimeUnit.SECONDS)) { proc.destroyForcibly(); proc.waitFor(3, java.util.concurrent.TimeUnit.SECONDS); }
        } catch (Exception ignored) { }
        output.join(3000);
        if (output.isAlive() && errorMsg == null) {
            errorMsg = "표준 출력을 모두 읽지 못했어요.";
            errorLine = lastLine;
        }

        StringBuilder sb = new StringBuilder();
        sb.append("{\"ok\":").append(errorMsg == null).append(",\"error\":");
        if (errorMsg == null) sb.append("null");
        else sb.append("{\"msg\":").append(js(errorMsg)).append(",\"line\":").append(errorLine).append("}");
        sb.append(",\"steps\":[").append(String.join(",", steps)).append("],\"out\":").append(js(stdout.toString()));
        if (truncated) sb.append(",\"truncated\":{\"recorded\":").append(truncRecorded).append(",\"executed\":-1}");
        // 기록 전 구간을 건너뛰었으면 (executed -1 = 건너뛴 단계 수는 세지 않음)
        if (recordFrom != null) sb.append(",\"skipped\":{\"recordFrom\":").append(js(recordFrom)).append(",\"hit\":").append(recordHit).append(",\"executed\":-1}");
        if (sampleEvery > 1) sb.append(",\"sampled\":{\"every\":").append(sampleEvery).append(",\"seen\":").append(seen).append("}");
        sb.append("}");
        PrintStream ps = new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8");
        ps.print(sb);
        ps.flush();
        System.exit(0);
    }

    /* ---------------- 출력 ---------------- */
    static Thread startWorker(String name, Runnable task) {
        Thread worker = new Thread(task, name);
        worker.setDaemon(true);
        worker.start();
        return worker;
    }

    static void drainOut(InputStream stream) {
        boolean pendingCR = false;
        try (Reader reader = new InputStreamReader(stream, StandardCharsets.UTF_8)) {
            char[] buf = new char[8192];
            int n;
            while ((n = reader.read(buf)) != -1) {
                StringBuilder chunk = new StringBuilder(n);
                for (int i = 0; i < n; i++) {
                    char c = buf[i];
                    if (pendingCR && c != '\n') chunk.append('\r');
                    pendingCR = c == '\r';
                    if (!pendingCR) chunk.append(c);
                }
                stdout.append(chunk);
            }
        } catch (IOException ignored) { }
        if (pendingCR) stdout.append('\r');
    }

    /* ---------------- 한 단계 기록 ---------------- */
    static boolean isUser(String cn) { return userClasses.contains(cn); }
    static String simple(String cn) { int i = cn.lastIndexOf('.'); return i >= 0 ? cn.substring(i + 1) : cn; }

    /** REC 중 한 단계. sampleEvery 면 N 개 중 첫 번째만 남긴다 (force = main 끝처럼 꼭 남길 단계) */
    static void record(ThreadReference th, Location loc, String event, Value ret, boolean force) throws Exception {
        if (mode != MODE_REC || truncated || steps.size() >= maxSteps) return;
        seen++;
        if (!force && sampleEvery > 1 && (seen - 1) % sampleEvery != 0) return;
        snap(th, loc, event, ret, sampleEvery > 1 ? seen : -1);
    }

    /* ---------------- 실행 모드 전환 ---------------- */
    static void startStepping(ThreadReference th) {
        if (stepReq != null) { try { erm.deleteEventRequest(stepReq); } catch (Exception ignored) { } }
        stepReq = erm.createStepRequest(th, StepRequest.STEP_LINE, StepRequest.STEP_INTO);
        for (String x : EXCL) stepReq.addClassExclusionFilter(x);
        stepReq.enable();
        if (mex == null) {
            mex = erm.createMethodExitRequest();
            for (String x : EXCL) mex.addClassExclusionFilter(x);
            mex.addThreadFilter(th);
        }
        mex.enable();
    }

    /** 스텝 · return 요청 끄기 — 켜져 있으면 VM 이 인터프리터로만 돌아서 라이브러리 호출이 아주 느려진다 */
    static void stopStepping() {
        erm.deleteEventRequests(new ArrayList<>(erm.stepRequests()));
        stepReq = null;
        if (mex != null) mex.disable();
    }

    static void clearBps(List<BreakpointRequest> list) {
        if (!list.isEmpty()) { try { erm.deleteEventRequests(new ArrayList<>(list)); } catch (Exception ignored) { } }
        list.clear();
    }

    static void setBps(List<BreakpointRequest> list, boolean on) { for (BreakpointRequest b : list) b.setEnabled(on); }

    static List<ReferenceType> userTypes() {
        List<ReferenceType> out = new ArrayList<>();
        for (String cn : userClasses) for (ReferenceType rt : vm.classesByName(cn)) if (rt.isPrepared()) out.add(rt);
        return out;
    }

    /** recordFrom 위치(줄 번호 / 메서드) 에 중단점 */
    static void addFromBps(ReferenceType rt) {
        try {
            if (recordLine > 0) {
                for (Location l : rt.locationsOfLine(recordLine)) fromBps.add(enabledBp(l, null));
            } else if (recordClass == null || simple(rt.name()).replace('$', '.').equals(recordClass) ||
                    rt.name().endsWith("$" + recordClass) || rt.name().equals(recordClass)) {
                for (Method m : rt.methodsByName(recordMethod)) {
                    if (m.location() != null && !m.isAbstract() && !m.isNative()) fromBps.add(enabledBp(m.location(), null));
                }
            }
        } catch (AbsentInformationException ignored) { }
    }

    static BreakpointRequest enabledBp(Location l, ThreadReference th) {
        BreakpointRequest b = erm.createBreakpointRequest(l);
        if (th != null) b.addThreadFilter(th);
        b.enable();
        return b;
    }

    /**
     * 빨리감기: 기록 중인데 이벤트 없이 오래 걸림(한 줄 루프, 긴 라이브러리 호출).
     * 스텝·return 요청을 끄고, 지금 줄(맨 위 사용자 프레임)이 아닌 모든 사용자 코드 줄에 중단점을 건다.
     * 그 중 하나에 닿으면 다시 한 줄씩 기록한다. (main 스레드가 멈춘 상태에서 부른다)
     */
    static void enterFastForward() throws Exception {
        Location cur = null;
        for (StackFrame f : mainThread.frames()) {
            Location l = f.location();
            if (isUser(l.declaringType().name())) { cur = l; break; }
        }
        if (cur == null) return;
        stopStepping();
        ffMethod = cur.method();
        ffLine = cur.lineNumber();
        mode = MODE_FF;
        for (ReferenceType rt : userTypes()) addLeaveBps(rt);
        if (DEBUG) System.err.println("[ff] at " + cur + " bps=" + leaveBps.size());
    }

    static void addLeaveBps(ReferenceType rt) {
        try {
            for (Location l : rt.allLineLocations()) {
                if (l.lineNumber() <= 0 || (l.method().equals(ffMethod) && l.lineNumber() == ffLine)) continue;
                leaveBps.add(enabledBp(l, mainThread));
            }
        } catch (AbsentInformationException ignored) { }
    }

    /** main 의 return 명령 위치마다 (꺼 둔) 중단점 — 기록 밖에서 main 이 끝나는 순간을 MethodExit 없이 잡기 위해 */
    static void makeReturnBps(Method m) {
        clearBps(returnBps);
        List<Location> locs = new ArrayList<>();
        try {
            byte[] code = m.bytecodes();
            for (int i = 0; i < code.length; ) {
                int op = code[i] & 0xff;
                if (op >= 0xac && op <= 0xb1) { Location l = m.locationOfCodeIndex(i); if (l != null) locs.add(l); }
                i += insnLength(code, i, op);
            }
        } catch (Exception e) {
            locs.clear();
        }
        if (locs.isEmpty()) {
            // 바이트코드를 못 읽으면 마지막 줄 위치로 근사
            try {
                Location last = null;
                for (Location l : m.allLineLocations()) if (last == null || l.lineNumber() > last.lineNumber()) last = l;
                if (last != null) locs.add(last);
            } catch (AbsentInformationException ignored) { }
        }
        for (Location l : locs) {
            BreakpointRequest b = erm.createBreakpointRequest(l);
            b.setEnabled(false);
            returnBps.add(b);
        }
    }

    /** JVM 명령 길이 (바이트) */
    static int insnLength(byte[] b, int i, int op) {
        switch (op) {
            case 0x10: case 0x12: case 0x15: case 0x16: case 0x17: case 0x18: case 0x19:
            case 0x36: case 0x37: case 0x38: case 0x39: case 0x3a: case 0xa9: case 0xbc:
                return 2;
            case 0x11: case 0x13: case 0x14: case 0x84: case 0xa7: case 0xa8:
            case 0xb2: case 0xb3: case 0xb4: case 0xb5: case 0xb6: case 0xb7: case 0xb8:
            case 0xbb: case 0xbd: case 0xc0: case 0xc1: case 0xc6: case 0xc7:
                return 3;
            case 0xc5: return 4;
            case 0xb9: case 0xba: case 0xc8: case 0xc9: return 5;
            case 0xc4: return (b[i + 1] & 0xff) == 0x84 ? 6 : 4;          // wide
            case 0xaa: {                                                   // tableswitch
                int p = (i + 4) & ~3;
                int lo = int32(b, p + 4), hi = int32(b, p + 8);
                return p + 12 + (hi - lo + 1) * 4 - i;
            }
            case 0xab: {                                                   // lookupswitch
                int p = (i + 4) & ~3;
                return p + 8 + int32(b, p + 4) * 8 - i;
            }
            default:
                return op >= 0x99 && op <= 0xa6 ? 3 : 1;                   // if* 계열 3, 나머지 1
        }
    }

    static int int32(byte[] b, int p) {
        return ((b[p] & 0xff) << 24) | ((b[p + 1] & 0xff) << 16) | ((b[p + 2] & 0xff) << 8) | (b[p + 3] & 0xff);
    }

    /** 진행 여부 판단용: 맨 위 프레임이 사용자 코드면 "메서드:줄", 라이브러리면 "메서드@바이트코드 위치" */
    static String signature(ThreadReference th) throws Exception {
        List<StackFrame> fs = th.frames();
        StringBuilder sb = new StringBuilder().append(fs.size()).append('|');
        if (!fs.isEmpty()) {
            Location l = fs.get(0).location();
            if (isUser(l.declaringType().name())) sb.append(l.method()).append(':').append(l.lineNumber());
            else sb.append(l.method()).append('@').append(l.codeIndex());
        }
        return sb.toString();
    }

    /** 오류를 낼 때 가리킬 줄: main 스레드의 맨 위 사용자 프레임 (모르면 마지막 기록 줄) */
    static int currentUserLine() {
        if (mainThread == null) return lastLine;
        try {
            mainThread.suspend();
            try {
                for (StackFrame f : mainThread.frames()) {
                    Location l = f.location();
                    if (isUser(l.declaringType().name()) && l.lineNumber() > 0) return l.lineNumber();
                }
            } finally {
                mainThread.resume();
            }
        } catch (Exception ignored) { }
        return lastLine;
    }

    static void snap(ThreadReference th, Location loc, String event, Value ret, long seq) throws Exception {
        int outputOffset = stdout.length();
        lastLine = loc.lineNumber();
        Map<Integer, String> heap = new LinkedHashMap<>();
        StringBuilder sb = new StringBuilder();
        sb.append("{\"line\":").append(loc.lineNumber()).append(",\"event\":\"").append(event).append("\",\"frames\":[");
        List<String> frameJson = new ArrayList<>();

        String st = staticsFrame(heap);
        if (st != null) frameJson.add(st);

        List<StackFrame> frames = new ArrayList<>(th.frames());
        Collections.reverse(frames);
        int depth = 0;
        for (StackFrame f : frames) {
            Location l = f.location();
            String cn = l.declaringType().name();
            if (!isUser(cn)) continue;
            depth++;
            Method m = l.method();
            String name = m.isConstructor() ? "new " + simple(cn) : m.isStaticInitializer() ? simple(cn) + " (static 초기화)" : simple(cn) + "." + m.name();
            StringBuilder fs = new StringBuilder();
            fs.append("{\"name\":").append(js(name)).append(",\"fid\":").append(js(depth + ":" + name)).append(",\"vars\":[");
            List<String> vars = new ArrayList<>();
            if (!m.isStatic()) {
                ObjectReference self = f.thisObject();
                if (self != null) vars.add("[" + js("this") + "," + enc(self, heap) + "]");
            }
            try {
                List<LocalVariable> lvs = f.visibleVariables();
                Map<LocalVariable, Value> vals = f.getValues(lvs);
                for (LocalVariable lv : lvs) {
                    if (lv.isArgument() && m.name().equals("main") && m.isStatic()) continue;
                    vars.add("[" + js(lv.name()) + "," + enc(vals.get(lv), heap) + "]");
                }
            } catch (AbsentInformationException ignored) { }
            fs.append(String.join(",", vars)).append("]}");
            frameJson.add(fs.toString());
        }
        sb.append(String.join(",", frameJson)).append("]");
        if (ret != null || event.equals("return")) {
            if (ret != null) sb.append(",\"ret\":").append(enc(ret, heap));
        }
        sb.append(",\"heap\":[");
        List<String> hs = new ArrayList<>();
        for (Map.Entry<Integer, String> e : heap.entrySet()) hs.add("[" + e.getKey() + "," + e.getValue() + "]");
        sb.append(String.join(",", hs)).append("]");
        sb.append(",\"out\":").append(outputOffset);
        if (seq > 0) sb.append(",\"seq\":").append(seq);   // sampleEvery 일 때: 전체 중 몇 번째 단계인지
        sb.append("}");
        steps.add(sb.toString());
    }

    static String staticsFrame(Map<Integer, String> heap) {
        List<String> vars = new ArrayList<>();
        List<String> names = new ArrayList<>(userClasses);
        Collections.sort(names);
        for (String cn : names) {
            for (ReferenceType rt : vm.classesByName(cn)) {
                if (!rt.isPrepared()) continue;
                for (Field fd : rt.fields()) {
                    if (!fd.isStatic() || fd.isSynthetic()) continue;
                    if (fd.name().equals("$VALUES") || fd.name().startsWith("$")) continue;
                    if (rt instanceof ClassType && ((ClassType) rt).isEnum() && fd.isEnumConstant()) continue;
                    String label = names.size() > 1 || cn.contains("$") ? simple(cn).replace('$', '.') + "." + fd.name() : fd.name();
                    vars.add("[" + js(label) + "," + enc(rt.getValue(fd), heap) + "]");
                }
            }
        }
        if (vars.isEmpty()) return null;
        return "{\"name\":\"static\",\"fid\":\"static\",\"vars\":[" + String.join(",", vars) + "]}";
    }

    /* ---------------- 값 인코딩 ---------------- */
    static String prim(String v, String k) { return "{\"t\":\"p\",\"v\":" + js(v) + ",\"k\":\"" + k + "\"}"; }
    static Value field(ObjectReference o, String name) {
        Field f = o.referenceType().fieldByName(name);
        return f == null ? null : o.getValue(f);
    }
    static int sid(long uid) {
        Integer v = ids.get(uid);
        if (v == null) { v = ids.size() + 1; ids.put(uid, v); }
        return v;
    }
    static final Set<String> BOXED = new HashSet<>(Arrays.asList(
        "java.lang.Integer", "java.lang.Long", "java.lang.Short", "java.lang.Byte",
        "java.lang.Double", "java.lang.Float", "java.lang.Character", "java.lang.Boolean"));

    static String enc(Value v, Map<Integer, String> heap) {
        if (v == null) return prim("null", "NoneType");
        if (v instanceof BooleanValue) return prim(String.valueOf(((BooleanValue) v).value()), "bool");
        if (v instanceof CharValue) return prim("'" + ((CharValue) v).value() + "'", "str");
        if (v instanceof DoubleValue) return prim(String.valueOf(((DoubleValue) v).value()), "float");
        if (v instanceof FloatValue) return prim(String.valueOf(((FloatValue) v).value()) + "f", "float");
        if (v instanceof LongValue) return prim(String.valueOf(((LongValue) v).value()) + "L", "int");
        if (v instanceof PrimitiveValue) return prim(v.toString(), "int");
        if (v instanceof StringReference) return prim(quote(((StringReference) v).value()), "str");
        ObjectReference o = (ObjectReference) v;
        String tn = o.referenceType().name();
        if (BOXED.contains(tn)) {
            String inner = enc(field(o, "value"), heap);
            return inner;
        }
        if (o.referenceType() instanceof ClassType && ((ClassType) o.referenceType()).isEnum()) {
            Value nm = field(o, "name");
            return prim(simple(tn).replace('$', '.') + "." + (nm instanceof StringReference ? ((StringReference) nm).value() : "?"), "func");
        }
        int id = sid(o.uniqueID());
        if (!heap.containsKey(id)) {
            if (heap.size() >= MAX_OBJECTS) return prim("…", "func");
            heap.put(id, "null");
            heap.put(id, build(o, heap));
        }
        return "{\"t\":\"r\",\"id\":" + id + "}";
    }

    static String list(String kind, String tn, String label, List<String> items, int len) {
        return "{\"k\":\"" + kind + "\",\"tn\":" + js(tn) + (label != null ? ",\"label\":" + js(label) : "") +
            ",\"items\":[" + String.join(",", items) + "],\"len\":" + len + "}";
    }

    static String build(ObjectReference o, Map<Integer, String> heap) {
        String tn = o.referenceType().name();
        String sn = simple(tn);
        try {
            if (o instanceof ArrayReference) {
                ArrayReference a = (ArrayReference) o;
                int n = a.length();
                List<String> items = new ArrayList<>();
                if (n > 0) for (Value x : a.getValues(0, Math.min(n, LIMIT))) items.add(enc(x, heap));
                return list("list", sn, sn + " 배열", items, n);
            }
            switch (tn) {
                case "java.util.ArrayList": case "java.util.Vector": case "java.util.Stack": {
                    int size = ((IntegerValue) field(o, tn.equals("java.util.ArrayList") ? "size" : "elementCount")).value();
                    ArrayReference data = (ArrayReference) field(o, "elementData");
                    List<String> items = new ArrayList<>();
                    for (int i = 0; i < Math.min(size, LIMIT); i++) items.add(enc(data.getValue(i), heap));
                    return list("list", sn, sn, items, size);
                }
                case "java.util.LinkedList": {
                    int size = ((IntegerValue) field(o, "size")).value();
                    List<String> items = new ArrayList<>();
                    ObjectReference node = (ObjectReference) field(o, "first");
                    while (node != null && items.size() < LIMIT) { items.add(enc(field(node, "item"), heap)); node = (ObjectReference) field(node, "next"); }
                    return list("list", sn, sn, items, size);
                }
                case "java.util.ArrayDeque": {
                    ArrayReference el = (ArrayReference) field(o, "elements");
                    int head = ((IntegerValue) field(o, "head")).value(), tail = ((IntegerValue) field(o, "tail")).value();
                    int cap = el.length();
                    List<String> items = new ArrayList<>();
                    int cnt = 0;
                    for (int i = head; i != tail && cap > 0; i = (i + 1) % cap) { if (items.size() < LIMIT) items.add(enc(el.getValue(i), heap)); cnt++; }
                    return list("list", sn, sn, items, cnt);
                }
                case "java.util.PriorityQueue": {
                    int size = ((IntegerValue) field(o, "size")).value();
                    ArrayReference q = (ArrayReference) field(o, "queue");
                    List<String> items = new ArrayList<>();
                    for (int i = 0; i < Math.min(size, LIMIT); i++) items.add(enc(q.getValue(i), heap));
                    return list("list", sn, sn + " (힙 배열 순서)", items, size);
                }
                case "java.util.HashMap": case "java.util.LinkedHashMap": case "java.util.TreeMap":
                case "java.util.HashSet": case "java.util.LinkedHashSet": case "java.util.TreeSet": {
                    boolean isSet = tn.endsWith("Set");
                    ObjectReference map = isSet ? (ObjectReference) field(o, tn.equals("java.util.TreeSet") ? "m" : "map") : o;
                    List<Value[]> entries = new ArrayList<>();
                    collectEntries(map, entries);
                    if (isSet) {
                        List<String> items = new ArrayList<>();
                        for (Value[] e : entries) if (items.size() < LIMIT) items.add(enc(e[0], heap));
                        return list("set", sn, sn, items, entries.size());
                    }
                    List<String> pairs = new ArrayList<>();
                    for (Value[] e : entries) if (pairs.size() < LIMIT) pairs.add("[" + enc(e[0], heap) + "," + enc(e[1], heap) + "]");
                    return "{\"k\":\"dict\",\"tn\":" + js(sn) + ",\"label\":" + js(sn) + ",\"pairs\":[" + String.join(",", pairs) + "],\"len\":" + entries.size() + "}";
                }
                case "java.lang.StringBuilder": case "java.lang.StringBuffer": {
                    return "{\"k\":\"other\",\"tn\":" + js(sn) + ",\"repr\":" + js(quote(sbText(o))) + "}";
                }
            }
            if (!isUser(tn)) return "{\"k\":\"other\",\"tn\":" + js(sn) + ",\"repr\":" + js(tn.contains("$$Lambda") ? "람다 객체" : sn + " 객체") + "}";
            // 사용자 클래스 인스턴스: 부모 클래스 필드부터
            List<ReferenceType> chain = new ArrayList<>();
            ReferenceType rt = o.referenceType();
            while (rt instanceof ClassType && !rt.name().equals("java.lang.Object")) { chain.add(0, rt); rt = ((ClassType) rt).superclass(); }
            Map<String, Integer> nameCount = new HashMap<>();
            for (ReferenceType t : chain) for (Field f : t.fields()) if (!f.isStatic() && !f.isSynthetic()) nameCount.merge(f.name(), 1, Integer::sum);
            List<String> attrs = new ArrayList<>();
            int total = 0;
            for (ReferenceType t : chain) {
                for (Field f : t.fields()) {
                    if (f.isStatic() || f.isSynthetic()) continue;
                    total++;
                    if (attrs.size() >= LIMIT) continue;      // 필드도 LIMIT 개까지만 (len 은 전체 개수)
                    String nm = nameCount.get(f.name()) > 1 ? simple(t.name()) + "." + f.name() : f.name();
                    attrs.add("[" + js(nm) + "," + enc(o.getValue(f), heap) + "]");
                }
            }
            return "{\"k\":\"obj\",\"tn\":" + js(sn.replace('$', '.')) + ",\"attrs\":[" + String.join(",", attrs) + "],\"len\":" + total + "}";
        } catch (Exception e) {
            return "{\"k\":\"other\",\"tn\":" + js(sn) + ",\"repr\":" + js(sn + " 객체") + "}";
        }
    }

    static void collectEntries(ObjectReference map, List<Value[]> out) {
        String tn = map.referenceType().name();
        if (tn.equals("java.util.TreeMap")) { inorder((ObjectReference) field(map, "root"), out); return; }
        if (tn.equals("java.util.LinkedHashMap")) {
            ObjectReference e = (ObjectReference) field(map, "head");
            while (e != null && out.size() < 500) { out.add(new Value[]{field(e, "key"), field(e, "value")}); e = (ObjectReference) field(e, "after"); }
            return;
        }
        ArrayReference table = (ArrayReference) field(map, "table");
        if (table == null) return;
        // 버킷 배열은 조금씩 읽는다 (큰 HashMap 에서 매 단계 표 전체를 가져오지 않도록)
        int n = table.length();
        for (int start = 0; start < n && out.size() < 500; start += 1024) {
            for (Value b : table.getValues(start, Math.min(1024, n - start))) {
                ObjectReference e = (ObjectReference) b;
                while (e != null && out.size() < 500) { out.add(new Value[]{field(e, "key"), field(e, "value")}); e = (ObjectReference) field(e, "next"); }
            }
        }
    }
    static void inorder(ObjectReference n, List<Value[]> out) {
        if (n == null || out.size() >= 500) return;
        inorder((ObjectReference) field(n, "left"), out);
        out.add(new Value[]{field(n, "key"), field(n, "value")});
        inorder((ObjectReference) field(n, "right"), out);
    }
    static String sbText(ObjectReference o) {
        ArrayReference val = (ArrayReference) field(o, "value");
        int count = ((IntegerValue) field(o, "count")).value();
        Value coderV = field(o, "coder");
        int coder = coderV instanceof ByteValue ? ((ByteValue) coderV).value() : 0;
        StringBuilder sb = new StringBuilder();
        if (val == null) return "";
        // quote() 가 80자에서 자르므로 앞쪽 81자 분량만 읽는다
        int want = Math.min(count, 81) * (coder == 0 ? 1 : 2);
        List<Value> bytes = want > 0 ? val.getValues(0, Math.min(want, val.length())) : new ArrayList<>();
        if (coder == 0) for (int i = 0; i < count && i < bytes.size(); i++) sb.append((char) (((ByteValue) bytes.get(i)).value() & 0xff));
        else for (int i = 0; i < count && 2 * i + 1 < bytes.size(); i++) {
            int lo = ((ByteValue) bytes.get(2 * i)).value() & 0xff, hi = ((ByteValue) bytes.get(2 * i + 1)).value() & 0xff;
            sb.append((char) (lo | (hi << 8)));
        }
        return sb.toString();
    }

    static String quote(String s) {
        if (s.length() > 80) s = s.substring(0, 79) + "…";
        return "\"" + s.replace("\\", "\\\\").replace("\n", "\\n").replace("\t", "\\t").replace("\"", "\\\"") + "\"";
    }
    static String js(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.append("\"").toString();
    }
}
