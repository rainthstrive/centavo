/**
 * Cifrado opcional del archivo de respaldo con una contraseña, usando solo WebCrypto
 * (incluido en el sistema; sin dependencias). AES-GCM con llave derivada por PBKDF2-SHA256.
 */

/** Respaldo cifrado tal como se guarda en el archivo. Todo en base64 salvo las iteraciones. */
export interface EncryptedBackup {
  app: 'centavo';
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

/** Vueltas de PBKDF2 para convertir la contraseña en llave. Más vueltas = más difícil adivinarla a la fuerza. */
export const ITERATIONS = 600_000;

/** Texto base64 (como se guarda en el archivo) a bytes. */
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * Convierte la contraseña en una llave AES con PBKDF2-SHA256. La sal evita que dos respaldos con la misma
 * contraseña tengan la misma llave.
 */
async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Cifra `text` con la contraseña (AES-GCM 256). Cada vez usa sal y vector nuevos, al azar. */
export async function encryptText(text: string, password: string, iterations = ITERATIONS): Promise<EncryptedBackup> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  return { app: 'centavo', encrypted: true, kdf: 'PBKDF2-SHA256', iterations, salt: chunkedB64(salt), iv: chunkedB64(iv), data: chunkedB64(data) };
}

/** Lanza un error si la contraseña es incorrecta o el archivo fue alterado. */
export async function decryptText(e: EncryptedBackup, password: string): Promise<string> {
  const key = await deriveKey(password, fromB64(e.salt), e.iterations);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(e.iv) }, key, fromB64(e.data));
  return new TextDecoder().decode(plain);
}

/** ¿El archivo es un respaldo cifrado? Se usa para pedir la contraseña antes de abrirlo. */
export function isEncrypted(value: unknown): value is EncryptedBackup {
  const v = value as Partial<EncryptedBackup> | null;
  return !!v && v.app === 'centavo' && v.encrypted === true && typeof v.data === 'string' && typeof v.salt === 'string'
    && typeof v.iv === 'string' && Number.isInteger(v.iterations) && v.iterations! >= 100_000 && v.iterations! <= 10_000_000;
}

/** btoa con muchos bytes de golpe revienta la pila; se convierte por partes. */
function chunkedB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
