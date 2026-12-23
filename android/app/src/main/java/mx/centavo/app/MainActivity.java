package mx.centavo.app;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/**
 * Pantalla única de Android que contiene la app web (Capacitor la carga en un WebView).
 * Aquí solo se agrega lo que Capacitor no hace solo: que "atrás" navegue dentro de la app.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Antes de super: es cuando Capacitor arranca y carga los plugins.
        registerPlugin(CentavoPlugin.class);
        super.onCreate(savedInstanceState);

        // El gesto o botón de "atrás" regresa a la pantalla anterior de la app.
        // Solo en Inicio (sin pantallas anteriores) se comporta como siempre y sale de la app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                // Si se abrió directo en una pantalla (atajo o recordatorio) no hay pantalla anterior: va a Inicio.
                String screen = webView != null && webView.getUrl() != null ? Uri.parse(webView.getUrl()).getFragment() : null;
                if (screen != null && !screen.isEmpty() && !screen.equals("/") && !screen.equals("/bienvenida")) {
                    webView.evaluateJavascript("location.replace('#/')", null);
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
