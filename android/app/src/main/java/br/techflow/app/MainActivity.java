package br.techflow.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Mostra o TechFlow em tela própria. O conteúdo vem do endereço publicado, então as melhorias chegam sem reinstalar. */
public class MainActivity extends Activity {
    private static final String HOST = "jaderlucaslucas0-creator.github.io";
    private static final String HOME = "https://" + HOST + "/techflow/";
    private static final String ANYDESK = "com.anydesk.anydeskandroid";
    private static final int PICK_FILE = 1, SAVE_FILE = 2;

    private WebView web;
    private ValueCallback<Uri[]> pickCallback;
    private String pendingFile;
    private Uri cameraUri; // foto sendo tirada

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.navy));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "TechFlowAndroid");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Dialogs());
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** Voltar fecha o detalhe aberto, depois volta ao Dashboard e só então sai. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(()=>{const m=document.querySelector('#serviceModal.open');if(m){m.classList.remove('open');return true}"
                + "const v=document.querySelector('.view.active');if(v&&v.id!=='dashboard'){go('dashboard');return true}return false})()",
                handled -> { if (!"true".equals(handled)) finish(); });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK_FILE && cameraUri != null) {
            uri = result == RESULT_OK ? cameraUri : null;
            cameraUri = null;
        }
        if (request == PICK_FILE && pickCallback != null) {
            pickCallback.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pickCallback = null;
        } else if (request == SAVE_FILE) {
            String content = pendingFile;
            pendingFile = null;
            if (uri == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                out.write(content.getBytes(StandardCharsets.UTF_8));
                toast("Backup salvo.");
            } catch (Exception e) {
                toast("Não foi possível salvar o backup.");
            }
        }
    }

    private boolean open(Intent i) {
        try { startActivity(i); return true; }
        catch (ActivityNotFoundException | SecurityException e) { return false; }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    /** Funções que a tela interna do Android não oferece à página. Só o endereço do TechFlow é aberto aqui dentro. */
    private class Bridge {
        @JavascriptInterface
        public void salvar(String name, String content) {
            runOnUiThread(() -> {
                pendingFile = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE_FILE); }
                catch (ActivityNotFoundException e) { toast("Nenhum aplicativo de arquivos encontrado."); }
            });
        }

        @JavascriptInterface
        public void imprimir() {
            runOnUiThread(() -> getSystemService(PrintManager.class).print("TechFlow - Relatório",
                    web.createPrintDocumentAdapter("TechFlow - Relatório"), new PrintAttributes.Builder().build()));
        }

        @JavascriptInterface
        public void copiar(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("TechFlow", text)));
        }

        /** Lido por atualizar.js para saber se há aplicativo novo. */
        @JavascriptInterface
        public int versao() {
            return BuildConfig.VERSION_CODE;
        }

        /** Chama o número no AnyDesk; se ele não aceitar o link, só abre. O número vai copiado. Sem o AnyDesk, abre a loja. */
        @JavascriptInterface
        public void anydesk(String id) {
            boolean call = id != null && id.matches("[0-9]{9,10}|[\\w.-]{1,40}@[\\w-]{1,20}");
            if (call) copiar(id);
            runOnUiThread(() -> {
                if (call && open(new Intent(Intent.ACTION_VIEW, Uri.parse("anydesk:" + id)).setPackage(ANYDESK))) return;
                Intent app = getPackageManager().getLaunchIntentForPackage(ANYDESK);
                if (app != null && open(app)) {
                    if (call) toast("Número copiado. Cole no AnyDesk.");
                    return;
                }
                toast("Instale o AnyDesk para continuar.");
                open(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + ANYDESK)));
            });
        }
    }

    private class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (ActivityNotFoundException ignored) { }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            view.loadUrl("about:blank");
            new AlertDialog.Builder(MainActivity.this).setTitle("Sem conexão")
                    .setMessage("A primeira abertura precisa de internet. Depois o TechFlow funciona também sem conexão.")
                    .setCancelable(false)
                    .setPositiveButton("Tentar de novo", (d, w) -> view.loadUrl(HOME))
                    .setNegativeButton("Sair", (d, w) -> finish()).show();
        }
    }

    private class Dialogs extends WebChromeClient {
        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("OK", (d, w) -> result.confirm())
                    .setNegativeButton("Cancelar", (d, w) -> result.cancel())
                    .setOnCancelListener(d -> result.cancel()).show();
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pickCallback != null) pickCallback.onReceiveValue(null);
            pickCallback = callback;
            boolean photo = params.getAcceptTypes().length > 0 && params.getAcceptTypes()[0].startsWith("image/");
            if (photo && params.isCaptureEnabled() && camera()) return true;
            if (photo && Build.VERSION.SDK_INT >= 33 && pick(new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"))) return true;
            if (photo && pick(new Intent(Intent.ACTION_PICK).setDataAndType(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, "image/*"))) return true;
            if (pick(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(photo ? "image/*" : "*/*"))) return true;
            pickCallback = null;
            return false;
        }

        /** Abre a câmera, que grava a foto em um arquivo temporário do aplicativo. */
        private boolean camera() {
            File file = new File(getCacheDir(), "fotos/foto.jpg");
            file.getParentFile().mkdirs();
            file.delete();
            cameraUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fotos", file);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, cameraUri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("", cameraUri));
            if (pick(i)) return true;
            cameraUri = null;
            return false;
        }

        private boolean pick(Intent i) {
            try { startActivityForResult(i, PICK_FILE); return true; }
            catch (ActivityNotFoundException | SecurityException e) { return false; }
        }
    }
}
