package com.bijliguide.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Shows the app's own pages from inside the APK. The pages themselves cannot reach the internet; only Update.java can. */
public class Main extends Activity {
  static final String HOST = "appassets.androidplatform.net";
  static final int PICK = 1, SAVE = 2, DARK = 0xff17191b;
  WebView web; Update update; ValueCallback<Uri[]> picked; Uri shot; String toSave;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    update = new Update(this); web = new WebView(this); web.setBackgroundColor(DARK); setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    web.addJavascriptInterface(new Phone(), "BijliPhone");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) { return HOST.equals(q.getUrl().getHost()) ? file(q.getUrl().getPath()) : none(); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) { return !HOST.equals(q.getUrl().getHost()); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) { return choose(cb, p); }
    });
    web.loadUrl("https://" + HOST + "/index.html"); if (b == null) read(getIntent());
  }

  /** A house file tapped in a chat or a folder. The page treats it like any chosen file: it is checked, and it asks before anything changes. */
  static final int LIMIT = 60 << 20; String opened;
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); read(i); }
  void read(Intent i) {
    if (i == null || i.getAction() == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    final Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
    if (u == null || !"content".equals(u.getScheme())) return;
    new Thread(() -> {
      try (InputStream in = getContentResolver().openInputStream(u); ByteArrayOutputStream o = new ByteArrayOutputStream()) {
        byte[] a = new byte[65536]; for (int n; (n = in.read(a)) > 0; ) { o.write(a, 0, n); if (o.size() > LIMIT) throw new IOException("too big"); }
        synchronized (Main.this) { opened = o.toString("UTF-8"); }
        runOnUiThread(() -> web.evaluateJavascript("window.bijliFile&&bijliFile()", null));
      } catch (Exception e) { runOnUiThread(() -> say(hi ? "फ़ाइल नहीं खुली।" : "The file could not be opened.")); }
    }).start();
  }

  static WebResourceResponse none() { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0])); }
  WebResourceResponse file(String path) {
    String p = path.equals("/") ? "index.html" : path.substring(1);
    String t = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".png") ? "image/png" : p.endsWith(".webmanifest") ? "application/manifest+json" : null;
    if (t == null) return none();
    try { return new WebResourceResponse(t, t.equals("image/png") ? null : "utf-8", getAssets().open("www/" + p)); } catch (IOException e) { return none(); }
  }

  boolean choose(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
    if (picked != null) picked.onReceiveValue(null);
    picked = cb; shot = null;
    String[] a = p.getAcceptTypes(); boolean photo = a != null && a.length > 0 && a[0].startsWith("image");
    Intent get = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(photo ? "image/*" : "*/*");
    get.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
    Intent ask = Intent.createChooser(get, photo ? "Photo" : "File");
    if (photo && Build.VERSION.SDK_INT >= 29) try {
      ContentValues v = new ContentValues(); v.put(MediaStore.Images.Media.DISPLAY_NAME, "bijli-" + System.currentTimeMillis() + ".jpg"); v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
      shot = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
      Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, shot).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
      cam.setClipData(ClipData.newRawUri("", shot)); ask.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { cam });
    } catch (Exception e) { shot = null; }
    try { startActivityForResult(ask, PICK); return true; }
    catch (Exception e) { dropShot(); picked = null; return false; }
  }
  void dropShot() { if (shot != null) try { getContentResolver().delete(shot, null, null); } catch (Exception e) { } shot = null; }
  boolean taken() { if (shot == null) return false; try (android.os.ParcelFileDescriptor f = getContentResolver().openFileDescriptor(shot, "r")) { return f != null && f.getStatSize() > 0; } catch (Exception e) { return false; } }

  @Override protected void onActivityResult(int code, int result, Intent d) {
    if (code == PICK) {
      Uri[] out = null;
      if (result == RESULT_OK) {
        if (d != null && d.getClipData() != null && !taken()) { ClipData c = d.getClipData(); out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
        else if (d != null && d.getData() != null && !taken()) out = new Uri[] { d.getData() };
        else if (taken()) { out = new Uri[] { shot }; shot = null; }
      }
      dropShot(); if (picked != null) picked.onReceiveValue(out); picked = null;
    }
    if (code == SAVE) {
      String t = toSave; toSave = null; if (result != RESULT_OK || d == null || d.getData() == null || t == null) return;
      try (OutputStream o = getContentResolver().openOutputStream(d.getData(), "wt")) { o.write(t.getBytes(StandardCharsets.UTF_8)); say(hi ? "सेव हो गया।" : "Saved."); } catch (Exception e) { say(hi ? "सेव नहीं हुआ। दोबारा कोशिश करें।" : "Not saved. Try again."); }
    }
  }
  void say(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

  volatile boolean hi;
  class Phone {
    @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "0"; } }
    @JavascriptInterface public void check() { update.check(); }
    @JavascriptInterface public void update(String version, String sha, int size) { update.install(version, sha, size); }
    @JavascriptInterface public void lang(String l) { hi = "hi".equals(l); }
    @JavascriptInterface public void share(final String text) { runOnUiThread(() -> { try { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), hi ? "रिपोर्ट भेजें" : "Share report")); } catch (Exception e) { say(hi ? "रिपोर्ट नहीं भेजी गई।" : "The report was not sent."); } }); }
    @JavascriptInterface public String opened() { synchronized (Main.this) { String t = opened; opened = null; return t == null ? "" : t; } }
    @JavascriptInterface public void print(final String name) { runOnUiThread(() -> { web.setBackgroundColor(0xffffffff); /* or the paper's margins come out dark; onResume sets it back */ try { ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()); } catch (Exception e) { say(hi ? "प्रिंट नहीं खुला।" : "Printing could not be opened."); } }); }
    /** Shares a house file, for example in WhatsApp. A copy stays in Downloads, because other apps can only read it from there. */
    @JavascriptInterface public void send(final String name, final String text) {
      if (Build.VERSION.SDK_INT < 29) { save(name, text); return; }
      try {
        ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.DISPLAY_NAME, name); v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
        final Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
        Intent i = new Intent(Intent.ACTION_SEND).setType("application/json").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri(name, u));
        runOnUiThread(() -> { try { startActivity(Intent.createChooser(i, hi ? "घर की फ़ाइल भेजें" : "Send house file")); } catch (Exception e) { say(hi ? "फ़ाइल डाउनलोड में सेव है।" : "The file is saved in Downloads."); } });
      } catch (Exception e) { save(name, text); }
    }
    @JavascriptInterface public void save(final String name, final String text) {
      runOnUiThread(() -> { toSave = text; try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE); } catch (Exception e) { say(hi ? "सेव नहीं हुआ।" : "Not saved."); } });
    }
  }

  @Override public void onBackPressed() { web.evaluateJavascript("!!(window.bijliBack && bijliBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.setBackgroundColor(DARK); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
