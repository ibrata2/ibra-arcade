package com.ibraprogram.arcade;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;

/**
 * IBRA ARCADE — الشاشة الرئيسية بالتلفزيون.
 * تشغّل خادم الربط وتفتح واجهة التلفزيون داخل WebView.
 * برمجة وتطوير ابراهيم الخزرجي — ibraprogram.netlify.app
 */
public class MainActivity extends Activity {

    private static final int PORT = 8080;

    private WebView web;
    private PadServer server;
    private WifiManager.WifiLock wifiLock;
    private String version = "dev";
    private long downloadId = -1;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);

        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            version = pi.versionName;
        } catch (Exception ignored) { }

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#07060a"));
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);  // أصوات الألعاب تشتغل بدون لمس الشاشة
        s.setTextZoom(100);                             // بعض التلفزيونات تكبر الخط
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= 21) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isLocal(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl().toString());
            }
        });
        web.addJavascriptInterface(new Bridge(), "IbraNative");
        setContentView(web);
        hideSystemUi();

        // الواي فاي يبقى صاحي وسريع حتى ما يصير تأخير بالجويستك
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ibra-arcade");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) { }

        startServer();
    }

    private static boolean isLocal(String url) {
        return url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost") || url.startsWith("about:");
    }

    private void startServer() {
        new Thread(new Runnable() {
            public void run() {
                try {
                    server = new PadServer(new PadServer.AssetSource() {
                        public InputStream open(String path) throws IOException {
                            try { return getAssets().open("web/" + path); }
                            catch (FileNotFoundException e) { return null; }
                        }
                    }, version);
                    final int port = server.start(PORT);
                    ui.post(new Runnable() {
                        public void run() { web.loadUrl("http://127.0.0.1:" + port + "/tv/"); }
                    });
                } catch (final IOException e) {
                    ui.post(new Runnable() {
                        public void run() {
                            web.loadData("<body style='background:#07060a;color:#f2c35b;font:24px sans-serif;text-align:center;padding-top:20%'>"
                                    + "ما كدرت أشغّل خادم الربط<br><small>" + e.getMessage() + "</small></body>", "text/html; charset=utf-8", "UTF-8");
                        }
                    });
                }
            }
        }, "ibra-arcade-start").start();
    }

    private void hideSystemUi() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public void onBackPressed() {
        // الواجهة تقرر: تسد اللعبة، تسد النافذة، أو تسأل قبل الخروج
        web.evaluateJavascript("(window.__ibraBack ? window.__ibraBack() : false)", new ValueCallback<String>() {
            public void onReceiveValue(String value) {
                if (!"true".equals(value)) finish();
            }
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        try { unregisterReceiver(downloadDone); } catch (Exception ignored) { }
        if (web != null) web.destroy();
        super.onDestroy();
    }

    // ------------------------------------------------------------ جسر الجافاسكربت

    final class Bridge {
        @JavascriptInterface public String version() { return version; }

        @JavascriptInterface public void exit() {
            ui.post(new Runnable() { public void run() { finish(); } });
        }

        @JavascriptInterface public void installUpdate(final String url) {
            ui.post(new Runnable() { public void run() { downloadUpdate(url); } });
        }

        @JavascriptInterface public void openUrl(final String url) {
            ui.post(new Runnable() {
                public void run() {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                    catch (Exception e) { Toast.makeText(MainActivity.this, url, Toast.LENGTH_LONG).show(); }
                }
            });
        }
    }

    // ------------------------------------------------------------ التحديث داخل التطبيق

    private void downloadUpdate(String url) {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this, "اسمح لـ IBRA ARCADE يثبّت التحديثات، وبعدين دوس تحديث مرة ثانية", Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) { }
            return;
        }
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle("IBRA ARCADE");
            r.setDescription("تنزيل التحديث");
            r.setMimeType("application/vnd.android.package-archive");
            r.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "IBRA-ARCADE-update-" + System.currentTimeMillis() + ".apk");
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(downloadDone, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(downloadDone, f);
            downloadId = dm.enqueue(r);
        } catch (Exception e) {
            Toast.makeText(this, "ما كدرت أنزل التحديث: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private final BroadcastReceiver downloadDone = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
            if (id != downloadId) return;
            try { unregisterReceiver(this); } catch (Exception ignored) { }
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            Uri apk = dm.getUriForDownloadedFile(id);
            if (apk == null) {
                Toast.makeText(MainActivity.this, "فشل تنزيل التحديث", Toast.LENGTH_LONG).show();
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(apk, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            try { startActivity(i); }
            catch (Exception e) { Toast.makeText(MainActivity.this, "ما كدرت أفتح التحديث: " + e.getMessage(), Toast.LENGTH_LONG).show(); }
        }
    };
}
