package app.crate.vinyl;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Downloads a Crate APK from a GitHub release and hands it to Android's
 * package installer (PackageInstaller session, the API Android recommends
 * since ACTION_INSTALL_PACKAGE was deprecated in API 29).
 *
 * Tokens passed in `headers` are only sent to the first host; when GitHub
 * redirects to its download host the Authorization header is dropped, as
 * GitHub expects. Nothing here logs headers or URLs with credentials.
 */
@CapacitorPlugin(name = "CrateUpdater")
public class CrateUpdaterPlugin extends Plugin {

    static final String ACTION_INSTALL_STATUS = "app.crate.vinyl.INSTALL_STATUS";
    private static CrateUpdaterPlugin instance;
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private Thread downloadThread;

    @Override
    public void load() {
        instance = this;
    }

    static File updatesDir(Context ctx) {
        File dir = new File(ctx.getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return dir;
    }

    /** Whether Crate may install apps ("Install unknown apps" for Crate). */
    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("allowed", allowed());
        call.resolve(ret);
    }

    private boolean allowed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    /** Open Android's "Install unknown apps" screen for Crate; resolves when the user comes back. */
    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject ret = new JSObject();
            ret.put("allowed", true);
            call.resolve(ret);
            return;
        }
        Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        startActivityForResult(call, intent, "settingsResult");
    }

    @ActivityCallback
    private void settingsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        ret.put("allowed", allowed());
        call.resolve(ret);
    }

    /** Download to the app's cache, reporting `downloadProgress` events. */
    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final JSObject headers = call.getObject("headers", new JSObject());
        final String expectedSha = call.getString("sha256");
        if (url == null || !url.startsWith("https://")) {
            call.reject("A secure download URL is required.");
            return;
        }
        cancelled.set(false);
        downloadThread = new Thread(() -> {
            File out = new File(updatesDir(getContext()), "crate-update.apk");
            try {
                HttpURLConnection conn = open(url, headers);
                long total = conn.getContentLengthLong();
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                long received = 0;
                long lastReport = 0;
                try (InputStream in = conn.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled.get()) throw new InterruptedException("cancelled");
                        os.write(buf, 0, n);
                        sha.update(buf, 0, n);
                        received += n;
                        long now = System.currentTimeMillis();
                        if (now - lastReport > 120) {
                            lastReport = now;
                            JSObject p = new JSObject();
                            p.put("received", received);
                            p.put("total", total);
                            notifyListeners("downloadProgress", p);
                        }
                    }
                } finally {
                    conn.disconnect();
                }
                String hex = toHex(sha.digest());
                if (expectedSha != null && !expectedSha.isEmpty() && !expectedSha.equalsIgnoreCase(hex)) {
                    //noinspection ResultOfMethodCallIgnored
                    out.delete();
                    call.reject("The download was damaged (checksum mismatch). Try again.");
                    return;
                }
                JSObject p = new JSObject();
                p.put("received", received);
                p.put("total", total > 0 ? total : received);
                notifyListeners("downloadProgress", p);
                JSObject ret = new JSObject();
                ret.put("path", out.getAbsolutePath());
                ret.put("size", received);
                ret.put("sha256", hex);
                call.resolve(ret);
            } catch (InterruptedException e) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                call.reject("Download cancelled.", "CANCELLED");
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
                call.reject("The download failed: " + safeMessage(e));
            }
        }, "crate-update-download");
        downloadThread.start();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled.set(true);
        call.resolve();
    }

    /** Follow redirects by hand so the token never leaves the original host. */
    private static HttpURLConnection open(String url, JSONObject headers) throws Exception {
        String current = url;
        String firstHost = new URL(url).getHost();
        for (int hop = 0; hop < 6; hop++) {
            URL u = new URL(current);
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("User-Agent", "CrateVinylApp-Updater");
            Iterator<String> keys = headers.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                if (k.equalsIgnoreCase("Authorization") && !u.getHost().equalsIgnoreCase(firstHost)) continue;
                c.setRequestProperty(k, headers.getString(k));
            }
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect without a location");
                current = new URL(u, loc).toString();
                if (!current.startsWith("https://")) throw new Exception("insecure redirect");
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new Exception("HTTP " + code);
            }
            return c;
        }
        throw new Exception("too many redirects");
    }

    /**
     * Hand the APK to the package installer. Android shows its own "Update"
     * confirmation; results arrive as `installStatus` events.
     */
    @PluginMethod
    public void install(PluginCall call) {
        String path = call.getString("path");
        File apk = path == null ? null : new File(path);
        boolean inside;
        try {
            inside = apk != null && apk.exists() && apk.getCanonicalPath().startsWith(updatesDir(getContext()).getCanonicalPath());
        } catch (java.io.IOException e) {
            inside = false;
        }
        if (!inside) {
            call.reject("The downloaded update is missing. Download it again.");
            return;
        }
        if (!allowed()) {
            call.reject("Crate isn't allowed to install updates yet.", "NOT_ALLOWED");
            return;
        }
        try {
            PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(getContext().getPackageName());
            params.setSize(apk.length());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                // Lets Android skip its prompt where policy allows a self-update; otherwise it asks as usual.
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            }
            int sessionId = installer.createSession(params);
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("crate.apk", 0, apk.length())) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    session.fsync(out);
                }
                Intent intent = new Intent(getContext(), InstallResultReceiver.class).setAction(ACTION_INSTALL_STATUS);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pi = PendingIntent.getBroadcast(getContext(), sessionId, intent, flags);
                session.commit(pi.getIntentSender());
            }
            JSObject ret = new JSObject();
            ret.put("sessionId", sessionId);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Couldn't start the installer: " + safeMessage(e));
        }
    }

    /** Remove any downloaded update files (after a successful install, or a stale one). */
    @PluginMethod
    public void cleanup(PluginCall call) {
        deleteDownloads(getContext());
        call.resolve();
    }

    static void deleteDownloads(Context ctx) {
        File[] files = updatesDir(ctx).listFiles();
        if (files == null) return;
        for (File f : files) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
    }

    /** Called by InstallResultReceiver. */
    static void onInstallStatus(Context ctx, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        JSObject ev = new JSObject();
        switch (status) {
            case PackageInstaller.STATUS_PENDING_USER_ACTION: {
                Intent confirm;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
                else confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    // Crate is in the foreground (the user just tapped Update), so the prompt may open now.
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        if (instance != null && instance.getActivity() != null) instance.getActivity().startActivity(confirm);
                        else ctx.startActivity(confirm);
                    } catch (Exception e) {
                        ev.put("status", "failed");
                        ev.put("message", "Android didn't show the install prompt.");
                        emit(ev);
                        return;
                    }
                }
                ev.put("status", "pending-user");
                break;
            }
            case PackageInstaller.STATUS_SUCCESS:
                deleteDownloads(ctx);
                ev.put("status", "success");
                break;
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                ev.put("status", "cancelled");
                break;
            default:
                ev.put("status", "failed");
                ev.put("message", message == null ? "Android couldn't install the update." : message);
        }
        emit(ev);
    }

    private static void emit(JSObject ev) {
        if (instance != null) instance.notifyListeners("installStatus", ev, true);
    }

    private static String toHex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private static String safeMessage(Exception e) {
        String m = e.getMessage();
        if (m == null) return e.getClass().getSimpleName();
        // Never echo anything that could contain a token.
        return m.replaceAll("(?i)(token|bearer|authorization)[^\\s]*", "…");
    }
}
