import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.util.Arrays;
import java.util.Base64;
import org.jetbrains.kotlin.cli.jvm.K2JVMCompiler;

import static java.nio.charset.StandardCharsets.UTF_8;

/**
 * Keeps the Kotlin compiler loaded between runs (see src/lib/kotlin-daemon.ts).
 * Started as a single source file: java -cp kotlin-compiler.jar KotlinCompileServer.java
 *
 * One request per line on stdin: the compiler arguments, each in Base64, separated
 * by tabs. One answer per line on stdout: the exit code's name, a space and the
 * compiler messages in Base64. The server ends when stdin is closed.
 */
public class KotlinCompileServer {
    public static void main(String[] ignored) throws IOException {
        PrintStream protocol = new PrintStream(new FileOutputStream(FileDescriptor.out), true, UTF_8);
        // Nothing else may write into the protocol
        System.setOut(System.err);
        var in = new BufferedReader(new InputStreamReader(System.in, UTF_8));
        protocol.println("ready");

        for (String line; (line = in.readLine()) != null; ) {
            String[] args = Arrays.stream(line.split("\t"))
                .map(a -> new String(Base64.getDecoder().decode(a), UTF_8))
                .toArray(String[]::new);
            var messages = new ByteArrayOutputStream();
            String result;
            try (var out = new PrintStream(messages, true, UTF_8)) {
                try {
                    result = new K2JVMCompiler().exec(out, args).name();
                } catch (Throwable t) {
                    t.printStackTrace(out);
                    result = "CRASHED";
                }
            }
            protocol.println(result + " " + Base64.getEncoder().encodeToString(messages.toByteArray()));
        }
        System.exit(0);
    }
}
