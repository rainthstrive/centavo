/** Id único (UUID v4) generado en el dispositivo, sin depender de ningún servidor. */
export function newId(): string {
  return crypto.randomUUID();
}
