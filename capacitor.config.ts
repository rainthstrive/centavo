import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'mx.centavo.app',
  appName: 'Centavo',
  webDir: 'dist',
  android: {
    // Ni en el APK de prueba se puede inspeccionar la app desde una computadora: ahí están los datos.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: true,
      androidIsEncryption: true,
    },
  },
};

export default config;
