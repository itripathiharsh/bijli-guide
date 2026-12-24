package com.bijliguide.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.json.JSONObject;

/** The only part that uses the internet: reads the version file and downloads a newer app. Android itself asks the user and refuses an app signed with another key. */
public class Update {
  static Update now;
  final Main m; final String base; volatile boolean busy; volatile int mine = -1;
  Update(Main m) { this.m = m; now = this; String b = ""; try (InputStream i = m.getAssets().open("feed.txt")) { b = new String(all(i, 500), StandardCharsets.UTF_8).trim(); } catch (IOException e) { } base = b; }

  static byte[] all(InputStream i, int max) throws IOException { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n; while ((n = i.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IOException("too big"); } return o.toByteArray(); }
  static HttpURLConnection open(String u) throws IOException { HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(4000) /* per address: GitHub has four, and one may not answer */; c.setReadTimeout(20000); c.setUseCaches(false); if (c.getResponseCode() != 200) { c.disconnect(); throw new IOException("no file"); } return c; }
  void tell(String what, Object x) { String a = x instanceof String ? JSONObject.quote((String) x) : String.valueOf(x); m.runOnUiThread(() -> m.web.evaluateJavascript("window.bijliUpdate&&bijliUpdate('" + what + "'," + a + ")", null)); }

  void check() {
    new Thread(() -> { try { HttpURLConnection c = open(base + "/latest/download/version.json"); try (InputStream i = c.getInputStream()) { tell("feed", new String(all(i, 20000), StandardCharsets.UTF_8)); } finally { c.disconnect(); } } catch (Exception e) { tell("nofeed", 0); } }).start();
  }

  synchronized void install(String version, String sha, int size) {
    if (busy || !version.matches("\\d{1,4}(\\.\\d{1,4}){1,3}")) return;
    busy = true;
    new Thread(() -> {
      PackageInstaller p = m.getPackageManager().getPackageInstaller(); int id = -1;
      try {
        for (PackageInstaller.SessionInfo s : p.getMySessions()) try { p.abandonSession(s.getSessionId()); } catch (Exception e) { }
        PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        q.setAppPackageName(m.getPackageName()); q.setSize(size); mine = id = p.createSession(q);
        try (PackageInstaller.Session s = p.openSession(id)) {
          MessageDigest d = MessageDigest.getInstance("SHA-256"); int got = 0, was = 0;
          HttpURLConnection c = open(base + "/download/v" + version + "/BijliGuide.apk");
          try (InputStream i = c.getInputStream(); OutputStream o = s.openWrite("app", 0, size)) {
            byte[] b = new byte[32768]; int n;
            while ((n = i.read(b)) > 0) { got += n; if (got > size) throw new IOException("wrong size"); d.update(b, 0, n); o.write(b, 0, n); int pct = (int) (got * 100L / size); if (pct > was) tell("load", was = pct); }
            s.fsync(o);
          } finally { c.disconnect(); }
          StringBuilder h = new StringBuilder(); for (byte x : d.digest()) h.append(String.format("%02x", x));
          if (got != size || !h.toString().equals(sha)) throw new IOException("wrong file");
          Intent back = new Intent(m, Done.class);
          s.commit(PendingIntent.getBroadcast(m, id, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        }
      } catch (Exception e) { if (id >= 0) try { p.abandonSession(id); } catch (Exception x) { } busy = false; tell("failed", 0); }
    }).start();
  }

  /** Android's answer. Not exported, so no other app can send it. */
  public static class Done extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      Update u = now; if (u == null || i.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1) != u.mine) return;       // an older try, already dropped
      int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
      if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { u.busy = false; try { u.m.startActivity(i.<Intent>getParcelableExtra(Intent.EXTRA_INTENT)); u.tell("stopped", 0); } catch (Exception e) { u.tell("failed", 0); } return; }       // the window gets its buttons back in case the user leaves Android's question
      u.busy = false; if (s != PackageInstaller.STATUS_SUCCESS) u.tell(s == PackageInstaller.STATUS_FAILURE_ABORTED ? "stopped" : "failed", 0);
    }
  }
}
