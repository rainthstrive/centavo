const config = {
    appId: 'mx.centavo.app',
    appName: 'Centavo',
    webDir: 'dist',
    plugins: {
        CapacitorSQLite: {
            iosDatabaseLocation: 'Library/CapacitorDatabase',
            iosIsEncryption: true,
            androidIsEncryption: true,
        },
    },
};
export default config;
