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

/** Dónde se guardan las copias automáticas. Es una interfaz para poder probarlas sin teléfono. */
export interface CopyStore {
  save(name: string, text: string): Promise<void>;
  list(): Promise<string[]>;
  remove(name: string): Promise<void>;
}

/** Carpeta de las copias automáticas, dentro de Documentos. */
const COPIES_DIR = 'Centavo';

/**
 * Si este equipo puede guardar copias automáticas. En iPhone todavía no: Documentos entra al respaldo de iCloud y se borra
 * al desinstalar. En el navegador (solo desarrollo) quedan en IndexedDB.
 */
export const canAutoCopy = () => Capacitor.getPlatform() !== 'ios';

/** Las copias automáticas en Documentos/Centavo: se ven con cualquier explorador de archivos y no se borran al desinstalar. */
export const autoCopies: CopyStore = {
  async save(name, text) {
    await Filesystem.writeFile({ path: `${COPIES_DIR}/${name}`, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
  },
  async list() {
    return (await Filesystem.readdir({ path: COPIES_DIR, directory: Directory.Documents })).files.map((f) => f.name);
  },
  async remove(name) {
    await Filesystem.deleteFile({ path: `${COPIES_DIR}/${name}`, directory: Directory.Documents });
  },
};
