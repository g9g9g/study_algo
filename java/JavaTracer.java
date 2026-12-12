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
 * 사용법: java JavaTracer <classDir> <mainClass> <stdinFile> <maxSteps> <launcherDir>
 */
public class JavaTracer {
    static final String[] EXCL = {"java.*", "javax.*", "sun.*", "jdk.*", "com.sun.*", "JTLauncher"};
    static final int LIMIT = 60;
    static final int MAX_OBJECTS = 150;

    static int maxSteps;
    static final List<String> steps = new ArrayList<>();
    static final StringBuffer stdout = new StringBuffer();
    static final Set<String> userClasses = new HashSet<>();
    static final Map<Long, Integer> ids = new HashMap<>();
    static String errorMsg = null;
    static int errorLine = 0;
    static int lastLine = 0;
    static VirtualMachine vm;
    static boolean truncated = false;
    static final boolean DEBUG = System.getenv("JT_DEBUG") != null;
    static long executed = 0;
    static String mainClassName;
    static long deadline = Long.MAX_VALUE;

    public static void main(String[] args) throws Exception {
        String classDir = args[0], mainClass = args[1], stdinFile = args[2];
        maxSteps = Integer.parseInt(args[3]);
        String launcherDir = args[4];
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

        EventRequestManager erm = vm.eventRequestManager();
        ClassPrepareRequest cpr = erm.createClassPrepareRequest();
        cpr.addClassFilter(mainClass);
        cpr.enable();
        ClassPrepareRequest cpr2 = erm.createClassPrepareRequest();
        cpr2.addClassFilter("JTLauncher");
        cpr2.enable();

        EventQueue q = vm.eventQueue();
        MethodExitRequest mex = null;
        boolean done = false;
        while (!done) {
            EventSet es;
            try {
                // 이벤트가 8초 동안 없으면(한 줄 안에서 도는 무한 루프 등) 멈춘다. 기록을 멈춘 뒤에는 최대 10초
                long wait = Math.max(1, Math.min(deadline, System.currentTimeMillis() + 8000) - System.currentTimeMillis());
                es = q.remove(wait);
            } catch (VMDisconnectedException e) { break; }
            if (es == null) {
                // 기록을 멈춘 뒤 너무 오래 걸림 → 무한 루프로 보고 종료
                errorMsg = "실행 시간이 너무 오래 걸려서 멈췄어요. 무한 루프이거나 반복이 너무 많아요" + (truncated ? " (처음 " + maxSteps + "단계까지는 기록돼 있어요)." : ".");
                errorLine = lastLine;
                try { vm.exit(0); } catch (Exception ignored) { }
                break;
            }
            for (Event ev : es) {
                if (DEBUG) System.err.println("[ev] " + ev + " steps=" + steps.size());
                try {
                    if (ev instanceof ClassPrepareEvent) {
                        ReferenceType rt = ((ClassPrepareEvent) ev).referenceType();
                        if (rt.name().equals("JTLauncher")) {
                            for (Method m : rt.methodsByName("uncaught")) erm.createBreakpointRequest(m.location()).enable();
                        } else {
                            for (Method m : rt.methodsByName("main", "([Ljava/lang/String;)V")) {
                                if (m.isStatic() && m.location() != null) erm.createBreakpointRequest(m.location()).enable();
                            }
                        }
                    } else if (ev instanceof BreakpointEvent) {
                        BreakpointEvent be = (BreakpointEvent) ev;
                        ThreadReference th = be.thread();
                        if (be.location().declaringType().name().equals("JTLauncher")) {
                            StackFrame f = th.frame(0);
                            List<Value> av = f.getArgumentValues();
                            errorMsg = ((StringReference) av.get(0)).value();
                            errorLine = ((IntegerValue) av.get(1)).value();
                            erm.deleteEventRequests(new ArrayList<>(erm.stepRequests()));
                            if (mex != null) mex.disable();
                            continue;
                        }
                        be.request().disable();
                        record(th, be.location(), "line", null);
                        StepRequest sr = erm.createStepRequest(th, StepRequest.STEP_LINE, StepRequest.STEP_INTO);
                        for (String x : EXCL) sr.addClassExclusionFilter(x);
                        sr.enable();
                        mex = erm.createMethodExitRequest();
                        for (String x : EXCL) mex.addClassExclusionFilter(x);
                        mex.addThreadFilter(th);
                        mex.enable();
                    } else if (ev instanceof StepEvent) {
                        StepEvent se = (StepEvent) ev;
                        if (se.location().lineNumber() > 0) { executed++; record(se.thread(), se.location(), "line", null); }
                    } else if (ev instanceof MethodExitEvent) {
                        MethodExitEvent me = (MethodExitEvent) ev;
                        if (me.location().lineNumber() > 0 && isUser(me.location().declaringType().name())) {
                            Value rv = me.returnValue();
                            if (truncated) {
                                // 기록을 멈춘 뒤에는 main 이 끝나는 순간만 남긴다
                                Method mm = me.method();
                                if (mm.name().equals("main") && mm.isStatic() && me.location().declaringType().name().equals(mainClassName))
                                    snap(me.thread(), me.location(), "return", null);
                            } else {
                                executed++;
                                record(me.thread(), me.location(), "return", rv instanceof VoidValue ? null : rv);
                            }
                        }
                    } else if (ev instanceof VMDeathEvent || ev instanceof VMDisconnectEvent) {
                        done = true;
                    }
                } catch (VMDisconnectedException e) {
                    done = true;
                } catch (Exception e) {
                    // 한 이벤트 처리 실패는 건너뛴다
                }
            }
            if (!truncated && steps.size() >= maxSteps) {
                // 기록은 멈추고 끝까지 실행: 한 줄씩 멈추는 요청을 지우고, main 끝만 잡는다
                truncated = true;
                erm.deleteEventRequests(new ArrayList<>(erm.stepRequests()));
                if (mex != null) {
                    mex.disable();
                    MethodExitRequest last = erm.createMethodExitRequest();
                    last.addClassFilter(mainClassName);
                    last.enable();
                    mex = last;
                }
                deadline = System.currentTimeMillis() + 10000;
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
        if (truncated) sb.append(",\"truncated\":{\"recorded\":").append(maxSteps).append(",\"executed\":-1}");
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

    static void record(ThreadReference th, Location loc, String event, Value ret) throws Exception {
        if (truncated || steps.size() >= maxSteps) return;
        snap(th, loc, event, ret);
    }

    static void snap(ThreadReference th, Location loc, String event, Value ret) throws Exception {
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
        sb.append(",\"out\":").append(outputOffset).append("}");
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
            for (ReferenceType t : chain) {
                for (Field f : t.fields()) {
                    if (f.isStatic() || f.isSynthetic()) continue;
                    String nm = nameCount.get(f.name()) > 1 ? simple(t.name()) + "." + f.name() : f.name();
                    attrs.add("[" + js(nm) + "," + enc(o.getValue(f), heap) + "]");
                }
            }
            return "{\"k\":\"obj\",\"tn\":" + js(sn.replace('$', '.')) + ",\"attrs\":[" + String.join(",", attrs) + "],\"len\":" + attrs.size() + "}";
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
        for (Value b : table.getValues()) {
            ObjectReference e = (ObjectReference) b;
            while (e != null && out.size() < 500) { out.add(new Value[]{field(e, "key"), field(e, "value")}); e = (ObjectReference) field(e, "next"); }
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
        List<Value> bytes = val.getValues();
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
