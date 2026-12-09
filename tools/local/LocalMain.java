import com.ibraprogram.arcade.PadServer;
import java.io.*;
public class LocalMain {
  public static void main(String[] a) throws Exception {
    final File root = new File(a[0]);
    PadServer s = new PadServer(p -> { File f = new File(root, p); return f.isFile() ? new FileInputStream(f) : null; }, "dev");
    System.out.println("port " + s.start(8080) + " ip " + PadServer.getLanIp());
    Thread.sleep(Long.MAX_VALUE);
  }
}
