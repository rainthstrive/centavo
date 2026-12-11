/**
 * Cifrado opcional del archivo de respaldo con una contraseña, usando solo WebCrypto
 * (incluido en el sistema; sin dependencias). AES-GCM con llave derivada por PBKDF2-SHA256.
 */
export const ITERATIONS = 600_000;
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(password, salt, iterations) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptText(text, password, iterations = ITERATIONS) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, iterations);
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
    return { app: 'centavo', encrypted: true, kdf: 'PBKDF2-SHA256', iterations, salt: chunkedB64(salt), iv: chunkedB64(iv), data: chunkedB64(data) };
}
/** Lanza un error si la contraseña es incorrecta o el archivo fue alterado. */
export async function decryptText(e, password) {
    const key = await deriveKey(password, fromB64(e.salt), e.iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(e.iv) }, key, fromB64(e.data));
    return new TextDecoder().decode(plain);
}
export function isEncrypted(value) {
    const v = value;
    return !!v && v.app === 'centavo' && v.encrypted === true && typeof v.data === 'string' && typeof v.salt === 'string'
        && typeof v.iv === 'string' && Number.isInteger(v.iterations) && v.iterations >= 100_000 && v.iterations <= 10_000_000;
}
/** btoa con muchos bytes de golpe revienta la pila; se convierte por partes. */
function chunkedB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
