package com.ibraprogram.arcade;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * IBRA ARCADE — خادم الربط بين التلفزيون والموبايلات.
 * جافا خالصة بدون مكتبات حتى تشتغل على أي أندرويد (وتنفحص على الحاسبة).
 *
 *  - يقدّم الملفات (واجهة التلفزيون، صفحة الجويستك، الألعاب) من مصدر الملفات.
 *  - WebSocket على /ws : التلفزيون role=tv ، الموبايل role=pad .
 *  - كل موبايل ياخذ رقم لاعب 1..4 ويرجعله نفس الرقم إذا انقطع ورجع.
 *  - رسائل الموبايل تروح للتلفزيون مع رقم اللاعب، ورسائل التلفزيون تروح للموبايلات.
 */
public class PadServer {

    public interface AssetSource {
        /** يرجع null إذا الملف مو موجود */
        InputStream open(String path) throws IOException;
    }

    public static final int MAX_PLAYERS = 4;
    private static final String WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private final AssetSource assets;
    private final String version;
    private ServerSocket server;
    private volatile boolean running;
    private int port;

    private final List<Conn> tvs = Collections.synchronizedList(new ArrayList<Conn>());
    private final Conn[] players = new Conn[MAX_PLAYERS + 1];
    private final String[] playerIds = new String[MAX_PLAYERS + 1];
    private final String[] playerNames = new String[MAX_PLAYERS + 1];

    public PadServer(AssetSource assets, String version) {
        this.assets = assets;
        this.version = version;
    }

    /** يحاول المنفذ المطلوب وإذا محجوز يجرب اللي بعده */
    public int start(int preferredPort) throws IOException {
        IOException last = null;
        for (int p = preferredPort; p < preferredPort + 20; p++) {
            try {
                ServerSocket s = new ServerSocket();
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(p));
                server = s;
                port = p;
                break;
            } catch (IOException e) {
                last = e;
            }
        }
        if (server == null) throw last;
        running = true;
        Thread t = new Thread(new Runnable() {
            public void run() { acceptLoop(); }
        }, "ibra-arcade-accept");
        t.setDaemon(true);
        t.start();
        return port;
    }

    public int getPort() { return port; }

    public void stop() {
        running = false;
        try { if (server != null) server.close(); } catch (IOException ignored) { }
        synchronized (tvs) { for (Conn c : tvs) c.close(); }
        synchronized (players) { for (Conn c : players) if (c != null) c.close(); }
    }

    private void acceptLoop() {
        while (running) {
            try {
                final Socket s = server.accept();
                Thread t = new Thread(new Runnable() {
                    public void run() { handle(s); }
                }, "ibra-arcade-conn");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (!running) return;
            }
        }
    }

    // ------------------------------------------------------------ HTTP

    private void handle(Socket s) {
        try {
            s.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();
            while (true) {
                String requestLine = readLine(in);
                if (requestLine == null || requestLine.isEmpty()) break;
                Map<String, String> headers = new HashMap<String, String>();
                String line;
                while ((line = readLine(in)) != null && !line.isEmpty()) {
                    int i = line.indexOf(':');
                    if (i > 0) headers.put(line.substring(0, i).trim().toLowerCase(), line.substring(i + 1).trim());
                }
                String[] parts = requestLine.split(" ");
                if (parts.length < 2) break;
                String method = parts[0];
                String target = parts[1];
                String path = target;
                String query = "";
                int q = target.indexOf('?');
                if (q >= 0) { path = target.substring(0, q); query = target.substring(q + 1); }
                path = URLDecoder.decode(path, "UTF-8");

                if (path.equals("/ws") && "websocket".equalsIgnoreCase(headers.get("upgrade"))) {
                    handleWebSocket(s, in, out, headers, parseQuery(query));
                    return;
                }
                boolean keepAlive = !"close".equalsIgnoreCase(headers.get("connection"));
                serveHttp(out, method, path, headers);
                if (!keepAlive) break;
            }
        } catch (IOException ignored) {
        } finally {
            try { s.close(); } catch (IOException ignored) { }
        }
    }

    private void serveHttp(OutputStream out, String method, String path, Map<String, String> headers) throws IOException {
        if (path.equals("/info")) {
            String json = "{\"ip\":\"" + getLanIp() + "\",\"port\":" + port + ",\"version\":\"" + esc(version) + "\"}";
            sendBytes(out, 200, "OK", "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8), method, null);
            return;
        }
        // الروابط النسبية بالصفحات تحتاج المسار ينتهي بـ /
        if (path.equals("/") || path.equals("/pad")) { redirect(out, "/pad/"); return; }
        if (path.equals("/tv")) { redirect(out, "/tv/"); return; }
        if (path.endsWith("/")) path = path + "index.html";
        if (path.contains("..")) { sendText(out, 403, "Forbidden", method); return; }

        InputStream file = assets.open(path.substring(1));
        if (file == null) { sendText(out, 404, "Not Found", method); return; }
        byte[] data;
        try { data = readAll(file); } finally { file.close(); }
        sendBytes(out, 200, "OK", mime(path), data, method, headers.get("range"));
    }

    private void redirect(OutputStream out, String to) throws IOException {
        String h = "HTTP/1.1 302 Found\r\nLocation: " + to + "\r\nContent-Length: 0\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\n";
        synchronized (out) { out.write(h.getBytes(StandardCharsets.UTF_8)); out.flush(); }
    }

    private void sendText(OutputStream out, int code, String msg, String method) throws IOException {
        sendBytes(out, code, msg, "text/plain; charset=utf-8", msg.getBytes(StandardCharsets.UTF_8), method, null);
    }

    private void sendBytes(OutputStream out, int code, String msg, String type, byte[] data, String method, String range) throws IOException {
        int start = 0, end = data.length - 1;
        if (range != null && code == 200 && range.startsWith("bytes=") && data.length > 0) {
            try {
                String r = range.substring(6).split(",")[0].trim();
                int dash = r.indexOf('-');
                String a = r.substring(0, dash), b = r.substring(dash + 1);
                if (a.isEmpty()) { start = Math.max(0, data.length - Integer.parseInt(b)); }
                else { start = Integer.parseInt(a); if (!b.isEmpty()) end = Math.min(end, Integer.parseInt(b)); }
                if (start > end || start >= data.length) { start = 0; end = data.length - 1; }
                else { code = 206; msg = "Partial Content"; }
            } catch (Exception e) { start = 0; end = data.length - 1; }
        }
        int len = data.length == 0 ? 0 : end - start + 1;
        StringBuilder h = new StringBuilder();
        h.append("HTTP/1.1 ").append(code).append(' ').append(msg).append("\r\n");
        h.append("Content-Type: ").append(type).append("\r\n");
        h.append("Content-Length: ").append(len).append("\r\n");
        h.append("Accept-Ranges: bytes\r\n");
        if (code == 206) h.append("Content-Range: bytes ").append(start).append('-').append(end).append('/').append(data.length).append("\r\n");
        h.append("Cache-Control: no-cache\r\n");
        h.append("Access-Control-Allow-Origin: *\r\n");
        h.append("Connection: keep-alive\r\n\r\n");
        synchronized (out) {
            out.write(h.toString().getBytes(StandardCharsets.UTF_8));
            if (!"HEAD".equals(method) && len > 0) out.write(data, start, len);
            out.flush();
        }
    }

    // ------------------------------------------------------------ WebSocket

    private void handleWebSocket(Socket s, InputStream in, OutputStream out, Map<String, String> headers, Map<String, String> q) throws IOException {
        String key = headers.get("sec-websocket-key");
        if (key == null) return;
        String accept;
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-1");
            accept = Base64Lite.encode(sha.digest((key + WS_GUID).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { return; }
        String resp = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n";
        out.write(resp.getBytes(StandardCharsets.UTF_8));
        out.flush();

        Conn c = new Conn(s, out);
        String role = q.containsKey("role") ? q.get("role") : "pad";
        if (role.equals("tv")) {
            tvs.add(c);
            // التلفزيون يعرف شنو اللاعبين المتصلين حالياً
            synchronized (players) {
                for (int p = 1; p <= MAX_PLAYERS; p++) if (players[p] != null)
                    c.send("{\"t\":\"join\",\"p\":" + p + ",\"name\":\"" + esc(playerNames[p]) + "\"}");
            }
            try {
                String msg;
                while ((msg = c.readText(in)) != null) routeFromTv(msg);
            } finally {
                tvs.remove(c);
                c.close();
            }
            return;
        }

        String id = q.containsKey("id") ? q.get("id") : String.valueOf(System.nanoTime());
        String name = q.containsKey("name") ? q.get("name") : "";
        int slot = claimSlot(c, id, name);
        if (slot == 0) {
            c.send("{\"t\":\"full\"}");
            c.close();
            return;
        }
        c.player = slot;
        c.send("{\"t\":\"welcome\",\"p\":" + slot + "}");
        toTvs("{\"t\":\"join\",\"p\":" + slot + ",\"name\":\"" + esc(name) + "\"}");
        try {
            String msg;
            while ((msg = c.readText(in)) != null) {
                msg = msg.trim();
                if (msg.equals("{\"t\":\"ping\"}")) { c.send("{\"t\":\"pong\"}"); continue; }
                if (!msg.startsWith("{")) continue;
                // نضيف رقم اللاعب بأول الرسالة
                String body = msg.substring(1).trim();
                toTvs("{\"from\":" + slot + (body.startsWith("}") ? "" : ",") + body);
            }
        } finally {
            boolean left = false;
            synchronized (players) {
                if (players[slot] == c) { players[slot] = null; left = true; }
            }
            if (left) toTvs("{\"t\":\"leave\",\"p\":" + slot + "}");
            c.close();
        }
    }

    private int claimSlot(Conn c, String id, String name) {
        synchronized (players) {
            // نفس الموبايل رجع: نفس الرقم (ونطرد الاتصال القديم)
            for (int p = 1; p <= MAX_PLAYERS; p++) {
                if (id.equals(playerIds[p])) {
                    Conn old = players[p];
                    players[p] = c; playerNames[p] = name;
                    if (old != null) old.close();
                    return p;
                }
            }
            // أول رقم فارغ ما محجوز لموبايل ثاني
            for (int p = 1; p <= MAX_PLAYERS; p++) {
                if (players[p] == null && playerIds[p] == null) {
                    players[p] = c; playerIds[p] = id; playerNames[p] = name;
                    return p;
                }
            }
            // ما بقى فارغ: ناخذ رقم محجوز بس صاحبه مو متصل
            for (int p = 1; p <= MAX_PLAYERS; p++) {
                if (players[p] == null) {
                    players[p] = c; playerIds[p] = id; playerNames[p] = name;
                    return p;
                }
            }
        }
        return 0;
    }

    /** رسالة من التلفزيون: {"to":0,...} للكل أو {"to":2,...} للاعب 2 */
    private void routeFromTv(String msg) {
        msg = msg.trim();
        int to = 0;
        int i = msg.indexOf("\"to\":");
        if (i >= 0) {
            int j = i + 5;
            while (j < msg.length() && msg.charAt(j) == ' ') j++;
            int k = j;
            while (k < msg.length() && Character.isDigit(msg.charAt(k))) k++;
            if (k > j) to = Integer.parseInt(msg.substring(j, k));
        }
        synchronized (players) {
            for (int p = 1; p <= MAX_PLAYERS; p++) {
                if (players[p] != null && (to == 0 || to == p)) players[p].send(msg);
            }
        }
    }

    private void toTvs(String msg) {
        synchronized (tvs) { for (Conn c : tvs) c.send(msg); }
    }

    static final class Conn {
        final Socket socket;
        final OutputStream out;
        int player;
        volatile boolean closed;

        Conn(Socket s, OutputStream out) { this.socket = s; this.out = out; }

        void send(String text) {
            if (closed) return;
            byte[] p = text.getBytes(StandardCharsets.UTF_8);
            try {
                synchronized (out) {
                    out.write(0x81);
                    if (p.length < 126) out.write(p.length);
                    else if (p.length < 65536) { out.write(126); out.write(p.length >> 8); out.write(p.length & 0xff); }
                    else {
                        out.write(127);
                        for (int i = 7; i >= 0; i--) out.write((int) (((long) p.length >> (8 * i)) & 0xff));
                    }
                    out.write(p);
                    out.flush();
                }
            } catch (IOException e) { close(); }
        }

        /** يقرأ رسالة نصية كاملة، null إذا انغلق */
        String readText(InputStream in) throws IOException {
            ByteArrayOutputStream msg = new ByteArrayOutputStream();
            while (true) {
                int b0 = in.read(); if (b0 < 0) return null;
                int b1 = in.read(); if (b1 < 0) return null;
                boolean fin = (b0 & 0x80) != 0;
                int op = b0 & 0x0f;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7f;
                if (len == 126) len = (readByte(in) << 8) | readByte(in);
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | readByte(in); }
                if (len > 1 << 20) return null; // رسائل الجويستك صغيرة
                byte[] mask = new byte[4];
                if (masked) readFully(in, mask);
                byte[] data = new byte[(int) len];
                readFully(in, data);
                if (masked) for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
                if (op == 0x8) { close(); return null; }               // close
                if (op == 0x9) { sendFrame(0xA, data); continue; }      // ping → pong
                if (op == 0xA) continue;                                // pong
                msg.write(data);
                if (fin) return new String(msg.toByteArray(), StandardCharsets.UTF_8);
            }
        }

        private void sendFrame(int op, byte[] data) {
            try {
                synchronized (out) {
                    out.write(0x80 | op);
                    out.write(Math.min(data.length, 125));
                    out.write(data, 0, Math.min(data.length, 125));
                    out.flush();
                }
            } catch (IOException e) { close(); }
        }

        void close() {
            if (closed) return;
            closed = true;
            try { synchronized (out) { out.write(new byte[]{(byte) 0x88, 0}); out.flush(); } } catch (IOException ignored) { }
            try { socket.close(); } catch (IOException ignored) { }
        }
    }

    // ------------------------------------------------------------ أدوات

    /** عنوان التلفزيون بالشبكة المحلية (واي فاي أو كيبل) */
    public static String getLanIp() {
        String fallback = null;
        try {
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                NetworkInterface ni = ifs.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                String n = ni.getName().toLowerCase();
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String ip = a.getHostAddress();
                    if (a.isSiteLocalAddress() && (n.startsWith("wlan") || n.startsWith("eth") || n.startsWith("ap") || n.startsWith("en"))) return ip;
                    if (a.isSiteLocalAddress() && fallback == null) fallback = ip;
                    if (fallback == null) fallback = ip;
                }
            }
        } catch (Exception ignored) { }
        return fallback != null ? fallback : "127.0.0.1";
    }

    private static Map<String, String> parseQuery(String q) {
        Map<String, String> m = new HashMap<String, String>();
        if (q == null || q.isEmpty()) return m;
        for (String kv : q.split("&")) {
            int i = kv.indexOf('=');
            try {
                if (i > 0) m.put(URLDecoder.decode(kv.substring(0, i), "UTF-8"), URLDecoder.decode(kv.substring(i + 1), "UTF-8"));
                else m.put(URLDecoder.decode(kv, "UTF-8"), "");
            } catch (Exception ignored) { }
        }
        return m;
    }

    static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length() && i < 40; i++) {
            char ch = s.charAt(i);
            if (ch == '"' || ch == '\\') b.append('\\').append(ch);
            else if (ch < 0x20) b.append(' ');
            else b.append(ch);
        }
        return b.toString();
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) >= 0) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 16384) break;
        }
        if (c < 0 && b.size() == 0) return null;
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    private static int readByte(InputStream in) throws IOException {
        int b = in.read();
        if (b < 0) throw new IOException("eof");
        return b;
    }

    private static void readFully(InputStream in, byte[] buf) throws IOException {
        int off = 0;
        while (off < buf.length) {
            int r = in.read(buf, off, buf.length - off);
            if (r < 0) throw new IOException("eof");
            off += r;
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int r;
        while ((r = in.read(buf)) > 0) b.write(buf, 0, r);
        return b.toByteArray();
    }

    private static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html") || l.endsWith(".htm")) return "text/html; charset=utf-8";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (l.endsWith(".css")) return "text/css; charset=utf-8";
        if (l.endsWith(".json")) return "application/json; charset=utf-8";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".webp")) return "image/webp";
        if (l.endsWith(".gif")) return "image/gif";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".ico")) return "image/x-icon";
        if (l.endsWith(".mp3")) return "audio/mpeg";
        if (l.endsWith(".ogg")) return "audio/ogg";
        if (l.endsWith(".wav")) return "audio/wav";
        if (l.endsWith(".m4a")) return "audio/mp4";
        if (l.endsWith(".mp4")) return "video/mp4";
        if (l.endsWith(".woff2")) return "font/woff2";
        if (l.endsWith(".woff")) return "font/woff";
        if (l.endsWith(".ttf")) return "font/ttf";
        if (l.endsWith(".glb")) return "model/gltf-binary";
        if (l.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    /** Base64 بسيط لأن android.util.Base64 مو موجود على الحاسبة و java.util.Base64 يحتاج أندرويد 8 */
    static final class Base64Lite {
        private static final char[] T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();
        static String encode(byte[] d) {
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < d.length; i += 3) {
                int n = (d[i] & 0xff) << 16 | (i + 1 < d.length ? (d[i + 1] & 0xff) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 0xff : 0);
                b.append(T[n >> 18 & 63]).append(T[n >> 12 & 63]);
                b.append(i + 1 < d.length ? T[n >> 6 & 63] : '=');
                b.append(i + 2 < d.length ? T[n & 63] : '=');
            }
            return b.toString();
        }
    }
}
