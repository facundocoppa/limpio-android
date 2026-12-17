package ar.limpio.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.json.JSONObject;

/**
 * Una "app" = una web abierta en pantalla completa con su userscript inyectado
 * al principio de cada página (como @run-at document-start).
 */
public abstract class WebActivity extends Activity {

    /** Página que abre al tocar el ícono. */
    protected abstract String urlInicio();

    /** Nombre del script en app/src/main/assets. */
    protected abstract String archivoScript();

    /** Dominios que se abren adentro de la app; el resto va al navegador. */
    protected abstract String[] dominiosPropios();

    /** Orígenes donde corre el script (equivale a los @match). */
    protected abstract Set<String> origenes();

    /** Si la página necesita el puente a la base compartida (solo X). */
    protected boolean usaPuente() { return false; }

    /** Única dirección a la que el puente puede hablar. */
    private static final String HOST_BASE = "limpio-base.facundocoppa7.workers.dev";

    private static final int PEDIDO_ARCHIVO = 41;
    private static final Pattern VERSION = Pattern.compile("@version\\s+([\\d.]+)");

    private FrameLayout raiz;
    private WebView web;
    private Chrome chrome;
    private String script = "";
    private boolean inyeccionTemprana;
    private ValueCallback<Uri[]> callbackArchivos;
    private View vistaCompleta;
    private WebChromeClient.CustomViewCallback callbackCompleta;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        raiz = new FrameLayout(this);
        web = new WebView(this);
        raiz.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(raiz);

        configurar();

        script = envolver(leerScript());
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, script, origenes());
            inyeccionTemprana = true;
        }

        if (usaPuente()) web.addJavascriptInterface(new Puente(), "LimpioNativo");

        chrome = new Chrome();
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(chrome);

        if (estado == null || web.restoreState(estado) == null) {
            web.loadUrl(urlDeIntent(getIntent()));
        }
        actualizarScriptEnSegundoPlano();
    }

    private void configurar() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        // Que la web nos vea como Chrome común y no como una app embebida.
        String ua = s.getUserAgentString()
                .replace("; wv)", ")")
                .replaceAll("Version/[\\d.]+ ", "");
        s.setUserAgentString(ua);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, true);
    }

    // ---------- Script ----------

    private static String envolver(String codigo) {
        return "(function(){\n"
                + "if (window.top !== window.self || window.__limpioCargado) return;\n"
                + "window.__limpioCargado = true;\n"
                + codigo
                + "\n})();";
    }

    /** Usa la copia descargada solo si es más nueva que la que trae la app. */
    private String leerScript() {
        String interno = "";
        try {
            interno = leer(getAssets().open(archivoScript()));
        } catch (IOException ignorado) {
        }
        File bajado = new File(getFilesDir(), archivoScript());
        if (bajado.exists() && bajado.length() > 1000) {
            try {
                String externo = leer(new FileInputStream(bajado));
                if (compararVersiones(versionDe(externo), versionDe(interno)) > 0) {
                    return externo;
                }
            } catch (IOException ignorado) {
            }
        }
        return interno;
    }

    private static String versionDe(String codigo) {
        Matcher m = VERSION.matcher(codigo);
        return m.find() ? m.group(1) : "0";
    }

    private static int compararVersiones(String a, String b) {
        String[] x = a.split("\\.");
        String[] y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? entero(x[i]) : 0;
            int q = i < y.length ? entero(y[i]) : 0;
            if (p != q) return p > q ? 1 : -1;
        }
        return 0;
    }

    private static int entero(String s) {
        try {
            return Integer.parseInt(s);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String leer(InputStream entrada) throws IOException {
        try (InputStream in = entrada; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    /** Si hay URL configurada, baja el script nuevo; se usa la próxima vez que se abra la app. */
    private void actualizarScriptEnSegundoPlano() {
        final String base = BuildConfig.URL_SCRIPTS;
        if (base == null || base.isEmpty()) return;
        final File destino = new File(getFilesDir(), archivoScript());
        final String nombre = archivoScript();
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(base + nombre).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(20000);
                c.setUseCaches(false);
                if (c.getResponseCode() != 200) return;
                String codigo = leer(c.getInputStream());
                if (!codigo.contains("==UserScript==")) return;
                File tmp = new File(destino.getPath() + ".tmp");
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(codigo.getBytes(StandardCharsets.UTF_8));
                }
                if (!tmp.renameTo(destino)) tmp.delete();
            } catch (Exception ignorado) {
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    // ---------- Navegación ----------

    private String urlDeIntent(Intent intent) {
        Uri dato = intent == null ? null : intent.getData();
        if (dato != null && esPropio(dato)) return dato.toString();
        return urlInicio();
    }

    private boolean esPropio(Uri u) {
        return hostEn(u, dominiosPropios());
    }

    static boolean hostEn(Uri u, String[] dominios) {
        String host = u.getHost();
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        for (String d : dominios) {
            if (host.equals(d) || host.endsWith("." + d)) return true;
        }
        return false;
    }

    private boolean origenPermitido(String url) {
        Uri u = Uri.parse(url);
        String origen = u.getScheme() + "://" + u.getHost();
        return origenes().contains(origen);
    }

    /** true = no cargar en la app. */
    private boolean manejar(Uri u) {
        String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (esquema.equals("http") || esquema.equals("https")) {
            if (esPropio(u)) return false;
            abrirAfuera(u);
            return true;
        }
        if (esquema.equals("mailto") || esquema.equals("tel") || esquema.equals("sms")) {
            abrirAfuera(u);
            return true;
        }
        // intent://, instagram://, twitter://, market://: son los saltos a la app oficial.
        return true;
    }

    private void abrirAfuera(Uri u) {
        Intent i;
        if (hostEn(u, new String[]{"instagram.com"})) {
            i = new Intent(this, InstagramActivity.class).setData(u);
        } else if (hostEn(u, new String[]{"x.com", "twitter.com"})) {
            i = new Intent(this, XActivity.class).setData(u);
        } else {
            i = new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE);
        }
        try {
            startActivity(i);
        } catch (ActivityNotFoundException ignorado) {
        }
    }

    private class Cliente extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest pedido) {
            if (!pedido.isForMainFrame()) return false;
            return manejar(pedido.getUrl());
        }

        @Override
        public void onPageStarted(WebView vista, String url, Bitmap icono) {
            if (!inyeccionTemprana && origenPermitido(url)) vista.evaluateJavascript(script, null);
        }

        @Override
        public void onPageFinished(WebView vista, String url) {
            if (!inyeccionTemprana && origenPermitido(url)) vista.evaluateJavascript(script, null);
            CookieManager.getInstance().flush();
        }
    }

    // ---------- Puente para la base compartida ----------
    // X no deja que la página se conecte a otros sitios; el script le pide a la app que
    // haga el pedido. Solo se permiten direcciones https de workers.dev (la base propia).

    private class Puente {
        @JavascriptInterface
        public void pedir(String id, String metodo, String url, String cuerpo, String clave) {
            Uri u = Uri.parse(url == null ? "" : url);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            String ruta = u.getPath() == null ? "" : u.getPath();
            boolean permitido = "https".equals(u.getScheme()) && HOST_BASE.equals(host)
                    && "/cuentas".equals(ruta)
                    && ("GET".equals(metodo) || "POST".equals(metodo));
            if (!permitido) {
                responder(id, -1, "dirección no permitida");
                return;
            }
            new Thread(() -> {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setRequestMethod(metodo);
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(15000);
                    c.setUseCaches(false);
                    c.setRequestProperty("x-limpio-clave", clave == null ? "" : clave);
                    c.setRequestProperty("content-type", "application/json");
                    if ("POST".equals(metodo) && cuerpo != null) {
                        c.setDoOutput(true);
                        try (OutputStream out = c.getOutputStream()) {
                            out.write(cuerpo.getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    int estado = c.getResponseCode();
                    InputStream in = estado >= 400 ? c.getErrorStream() : c.getInputStream();
                    responder(id, estado, in == null ? "" : leer(in));
                } catch (Exception e) {
                    responder(id, -1, "sin conexión con la base");
                } finally {
                    if (c != null) c.disconnect();
                }
            }).start();
        }
    }

    private void responder(String id, int estado, String texto) {
        final String js = "window.__limpioRespuestaNativa && window.__limpioRespuestaNativa("
                + JSONObject.quote(id == null ? "" : id) + "," + estado + "," + JSONObject.quote(texto) + ")";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    // ---------- Subir fotos y video en pantalla completa ----------

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView vista, ValueCallback<Uri[]> callback,
                                         FileChooserParams parametros) {
            if (callbackArchivos != null) callbackArchivos.onReceiveValue(null);
            callbackArchivos = callback;
            Intent i = parametros.createIntent();
            if (parametros.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            try {
                startActivityForResult(i, PEDIDO_ARCHIVO);
            } catch (ActivityNotFoundException e) {
                callbackArchivos = null;
                return false;
            }
            return true;
        }

        @Override
        public void onShowCustomView(View vista, CustomViewCallback callback) {
            if (vistaCompleta != null) {
                callback.onCustomViewHidden();
                return;
            }
            vistaCompleta = vista;
            callbackCompleta = callback;
            raiz.addView(vista, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.setVisibility(View.GONE);
            pantallaCompleta(true);
        }

        @Override
        public void onHideCustomView() {
            if (vistaCompleta == null) return;
            raiz.removeView(vistaCompleta);
            vistaCompleta = null;
            web.setVisibility(View.VISIBLE);
            pantallaCompleta(false);
            if (callbackCompleta != null) callbackCompleta.onCustomViewHidden();
            callbackCompleta = null;
        }
    }

    @SuppressWarnings("deprecation")
    private void pantallaCompleta(boolean si) {
        getWindow().getDecorView().setSystemUiVisibility(si
                ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        if (pedido == PEDIDO_ARCHIVO) {
            Uri[] elegidos = null;
            if (resultado == RESULT_OK && datos != null) {
                ClipData clip = datos.getClipData();
                if (clip != null) {
                    elegidos = new Uri[clip.getItemCount()];
                    for (int k = 0; k < clip.getItemCount(); k++) elegidos[k] = clip.getItemAt(k).getUri();
                } else if (datos.getData() != null) {
                    elegidos = new Uri[]{datos.getData()};
                }
            }
            if (callbackArchivos != null) callbackArchivos.onReceiveValue(elegidos);
            callbackArchivos = null;
            return;
        }
        super.onActivityResult(pedido, resultado, datos);
    }

    // ---------- Ciclo de vida ----------

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        Uri dato = intent.getData();
        if (dato != null && esPropio(dato)) web.loadUrl(dato.toString());
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (vistaCompleta != null) {
            chrome.onHideCustomView();
        } else if (web.canGoBack()) {
            web.goBack();
        } else {
            moveTaskToBack(true); // queda abierta, como una app de verdad
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle salida) {
        super.onSaveInstanceState(salida);
        web.saveState(salida);
    }

    @Override
    protected void onDestroy() {
        raiz.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
