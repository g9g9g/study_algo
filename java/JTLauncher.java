import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/** 사용자 main 을 실행하는 래퍼. 출력은 버퍼 없이 바로 내보내고, 잡히지 않은 예외는 uncaught()로 알린다. */
public class JTLauncher {
    public static void main(String[] args) throws Exception {
        System.setOut(new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8"));
        System.setErr(new PrintStream(new FileOutputStream(FileDescriptor.err), true, "UTF-8"));
        Class<?> c = Class.forName(args[0]);
        Method m = c.getDeclaredMethod("main", String[].class);
        m.setAccessible(true);
        try {
            m.invoke(null, (Object) new String[0]);
        } catch (InvocationTargetException e) {
            Throwable t = e.getCause();
            int line = 0;
            for (StackTraceElement s : t.getStackTrace()) {
                String cn = s.getClassName();
                if (!(cn.startsWith("java.") || cn.startsWith("jdk.") || cn.startsWith("sun.") || cn.equals("JTLauncher"))) {
                    line = s.getLineNumber();
                    break;
                }
            }
            String msg = t.getClass().getSimpleName() + (t.getMessage() != null ? ": " + t.getMessage() : "");
            uncaught(msg, line);
        }
    }

    static void uncaught(String msg, int line) {
        // 추적기가 이 메서드에 중단점을 건다
    }
}
