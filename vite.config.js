import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
/**
 * En desarrollo (npm run dev) Vite necesita scripts en línea y un WebSocket para recargar,
 * así que quitamos la política de seguridad solo en ese modo. Los builds la conservan completa.
 */
function relaxCspInDev() {
    return {
        name: 'centavo:relax-csp-in-dev',
        apply: 'serve',
        transformIndexHtml(html) {
            return html.replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, '');
        },
    };
}
export default defineConfig({
    plugins: [react(), tailwindcss(), relaxCspInDev()],
    build: {
        outDir: 'dist',
        // Sin mapas de código en producción.
        sourcemap: false,
    },
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts'],
    },
});
