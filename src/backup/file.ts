import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Entrega el archivo de respaldo a la persona. En el teléfono abre el menú de "Compartir"
 * del sistema (guardar en archivos, memoria USB, correo a sí misma…); la app nunca lo sube a ningún lado.
 * Devuelve false si la persona cerró el menú sin elegir dónde guardarlo.
 */
export async function deliverBackup(fileName: string, text: string, title: string): Promise<boolean> {
  return deliverFile(fileName, text, title, 'application/json');
}

/** Igual que el respaldo, para cualquier archivo de texto (por ejemplo, el CSV de movimientos). */
export async function deliverFile(fileName: string, text: string, title: string, mime: string): Promise<boolean> {
  if (Capacitor.getPlatform() === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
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
  } catch {
    return false; // La persona canceló.
  } finally {
    await Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => {});
  }
}

/** Nombre del archivo, por ejemplo 'centavo-respaldo-2026-12-11.json'. */
export function backupFileName(now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `centavo-respaldo-${d}.json`;
}
