package mx.centavo.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager.Authenticators;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lo que la app web no puede hacer sola en Android: pedir la huella o el PIN del teléfono, no salir en la vista de apps
 * recientes y saber si se abrió desde el atajo del ícono. Del lado web es `src/device/centavo.ts`.
 */
@CapacitorPlugin(name = "Centavo")
public class CentavoPlugin extends Plugin {

    /** Al arrancar, revisa si la app se abrió desde el atajo. */
    @Override
    public void load() {
        readShortcut(getActivity().getIntent());
    }

    /** El atajo también puede llegar con la app ya abierta. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        readShortcut(intent);
    }

    /** Si el intent trae `centavo:pantalla`, lo pasa a la app web (que decide si se permite) y lo borra para no repetirlo. */
    private void readShortcut(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"centavo".equals(data.getScheme())) return;
        // Al volver desde la vista de recientes, Android entrega otra vez el mismo intent.
        boolean fromHistory = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        intent.setData(null);
        if (fromHistory) return;
        // `true`: si la app web todavía no escucha, se guarda hasta que lo haga.
        notifyListeners("open", new JSObject().put("to", data.getSchemeSpecificPart()), true);
    }

    /** Si el teléfono tiene PIN, patrón o contraseña (sin eso Android no deja registrar huella). */
    @PluginMethod
    public void hasScreenLock(PluginCall call) {
        KeyguardManager keyguard = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        call.resolve(new JSObject().put("value", keyguard != null && keyguard.isDeviceSecure()));
    }

    /** Muestra la ventana del sistema para la huella, la cara o el PIN del teléfono. */
    @PluginMethod
    public void unlock(PluginCall call) {
        FragmentActivity activity = getActivity();
        activity.runOnUiThread(() -> {
            // Con la app en segundo plano la ventana no se muestra ni contesta: mejor decir que no, y queda el botón.
            if (activity.getSupportFragmentManager().isStateSaved()) {
                call.resolve(new JSObject().put("ok", false));
                return;
            }
            BiometricPrompt prompt = new BiometricPrompt(
                activity,
                ContextCompat.getMainExecutor(activity),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        call.resolve(new JSObject().put("ok", true));
                    }

                    @Override
                    public void onAuthenticationError(int code, @NonNull CharSequence message) {
                        call.resolve(new JSObject().put("ok", false));
                    }
                }
            );
            prompt.authenticate(
                new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(call.getString("title", "Centavo"))
                    .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK | Authenticators.DEVICE_CREDENTIAL)
                    .setConfirmationRequired(false)
                    .build()
            );
        });
    }

    /** Quita (o regresa) la imagen de la app en la vista de recientes. Antes de Android 13 no se puede sin bloquear capturas. */
    @PluginMethod
    public void hideInRecents(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) getActivity().setRecentsScreenshotEnabled(!on);
            call.resolve();
        });
    }
}
