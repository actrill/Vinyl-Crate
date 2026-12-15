package app.crate.vinyl;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * One-time move of on-device edits from Crate 1.0.
 *
 * Crate 1.0 ran at https://localhost. From 1.1 the app runs at
 * https://app.crate.vinyl, because YouTube's embedded player requires apps to
 * identify themselves with their app ID in the Referer header. Web storage is
 * per-origin, so this opens an invisible WebView at the old origin once, reads
 * the "local" table (sort names, manual dates, image tags) from the old
 * IndexedDB, and hands it to the app. Everything else is re-synced from Discogs.
 */
@CapacitorPlugin(name = "LegacyData")
public class LegacyDataPlugin extends Plugin {

    private static final String PREFS = "crate.migration";
    private static final String DONE = "localhostMoved";
    private static final String DATA = "localRows";
    private static final String PAGE = "<!doctype html><meta charset=utf-8><script>"
        + "(function(){function done(x){try{CrateLegacy.done(x)}catch(e){}}"
        + "var created=false;var req;try{req=indexedDB.open('crate')}catch(e){return done('')}"
        + "req.onupgradeneeded=function(){created=true;req.transaction.abort()};"
        + "req.onerror=function(){done('')};"
        + "req.onsuccess=function(){var db=req.result;"
        + "if(created||!db.objectStoreNames.contains('local')){db.close();return done('')}"
        + "var g=db.transaction('local','readonly').objectStore('local').getAll();"
        + "g.onsuccess=function(){done(JSON.stringify(g.result||[]));db.close()};"
        + "g.onerror=function(){done('')}};"
        + "setTimeout(function(){done('')},8000)})();</script>";

    private final List<PluginCall> waiting = new ArrayList<>();
    private boolean finished = false;
    private WebView probe;

    @Override
    public void load() {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean(DONE, false)) {
            finished = true;
            return;
        }
        new Handler(Looper.getMainLooper()).post(this::startProbe);
    }

    @SuppressLint({ "SetJavaScriptEnabled", "AddJavascriptInterface" })
    private void startProbe() {
        try {
            probe = new WebView(getContext());
            probe.getSettings().setJavaScriptEnabled(true);
            probe.getSettings().setDomStorageEnabled(true);
            probe.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void done(String json) {
                    new Handler(Looper.getMainLooper()).post(() -> finish(json));
                }
            }, "CrateLegacy");
            probe.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    // Serve the probe page ourselves; nothing is fetched from the network.
                    return new WebResourceResponse("text/html", "utf-8",
                        new ByteArrayInputStream(PAGE.getBytes(StandardCharsets.UTF_8)));
                }
            });
            probe.loadUrl("https://localhost/crate-migrate.html");
            new Handler(Looper.getMainLooper()).postDelayed(() -> finish(""), 10000);
        } catch (Exception e) {
            finish("");
        }
    }

    private void finish(String json) {
        if (finished) return;
        finished = true;
        SharedPreferences.Editor ed = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        ed.putBoolean(DONE, true);
        if (json != null && json.length() > 2) ed.putString(DATA, json);
        ed.apply();
        if (probe != null) {
            probe.destroy();
            probe = null;
        }
        for (PluginCall c : waiting) resolveWith(c);
        waiting.clear();
    }

    /** Resolves with { rows: string | null } once the one-time probe has finished. */
    @PluginMethod
    public void get(PluginCall call) {
        if (finished) resolveWith(call);
        else {
            call.setKeepAlive(true);
            waiting.add(call);
        }
    }

    /** Forget the copied rows once the app has imported them. */
    @PluginMethod
    public void clear(PluginCall call) {
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(DATA).apply();
        call.resolve();
    }

    private void resolveWith(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("rows", getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DATA, null));
        call.resolve(ret);
        call.setKeepAlive(false);
    }
}
