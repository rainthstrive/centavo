// Copia el motor SQLite en WebAssembly para el modo navegador (solo desarrollo).
// Se ejecuta en postinstall; el archivo resultante no se versiona.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// jeep-sqlite trae sql.js 1.12 empaquetado; el wasm debe ser de esa misma versión
// (por eso sql.js está fijado en 1.12.0 en package.json).
const candidates = [join(root, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')];
const src = candidates.find((p) => existsSync(p));
if (src) {
  const destDir = join(root, 'public', 'assets');
  mkdirSync(destDir, { recursive: true });
  copyFileSync(src, join(destDir, 'sql-wasm.wasm'));
} else {
  console.warn('No se encontró sql-wasm.wasm; el modo navegador no tendrá base de datos.');
}
