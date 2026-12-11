import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
/**
 * Entrega el archivo de respaldo a la persona. En el teléfono abre el menú de "Compartir"
 * del sistema (guardar en archivos, memoria USB, correo a sí misma…); la app nunca lo sube a ningún lado.
 * Devuelve false si la persona cerró el menú sin elegir dónde guardarlo.
 */
export async function deliverBackup(fileName, text, title) {
    if (Capacitor.getPlatform() === 'web') {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
    }
    const { uri } = await Filesystem.writeFile({ path: fileName, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
        await Share.share({ title, files: [uri] });
        return true;
    }
    catch {
        return false; // La persona canceló.
    }
    finally {
        await Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => { });
    }
}
export function backupFileName(now = new Date()) {
    const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return `centavo-respaldo-${d}.json`;
}
