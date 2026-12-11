import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Configuración de Capacitor: la app web compilada (`dist/`) se empaqueta dentro de las apps de Android e iOS.
 * `appId` no se puede cambiar una vez publicada la app: Android la identifica por él.
 */
const config: CapacitorConfig = {
  appId: 'mx.centavo.app',
  appName: 'Centavo',
  webDir: 'dist',
  android: {
    // Ni en el APK de prueba se puede inspeccionar la app desde una computadora: ahí están los datos.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    // La base se cifra en ambos sistemas con una llave que se genera en el teléfono.
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: true,
      androidIsEncryption: true,
    },
  },
};

export default config;
