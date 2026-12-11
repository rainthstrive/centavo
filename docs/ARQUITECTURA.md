# Arquitectura de Centavo

Resumen de las decisiones tomadas el 11 de diciembre de 2026.

## Decisiones

| Tema | Decisión |
| --- | --- |
| Plataforma | App nativa Android e iOS con Capacitor 8; interfaz en React + TypeScript + Vite |
| Datos | SQLite nativo (`@capacitor-community/sqlite`) con cifrado SQLCipher, en el almacenamiento privado de la app |
| Red | Ninguna. Android sin permiso `INTERNET`; CSP con `connect-src 'none'` |
| Respaldos en la nube | Desactivados (Android `allowBackup="false"`); el usuario exporta su respaldo a un archivo |
| Avisos | Notificaciones locales del teléfono, sin servidor de push |
| Idioma y moneda | Español de México y MXN por defecto |
| Usuarios fiscales | Asalariados en el MVP; RESICO después |
| Inversiones | Fase 2 |
| Licencia | MIT |

## Capas

```
Pantallas (React)  →  repositorios (SQL plano)  →  Db (interfaz)  →  SQLite nativo
                                                          ↘  node:sqlite en pruebas
```

La interfaz nunca toca SQLite directo. `src/db/types.ts` define la interfaz `Db`; hay una implementación
nativa (`capacitor.ts`) y una para pruebas (`node.ts`), así las mismas consultas se prueban sin teléfono.

## Roadmap

- **Fase 0, cimientos** (este esqueleto): Capacitor, esquema SQLite, diseño accesible base, CI.
- **Fase 1, MVP**: cuentas y tarjetas con fecha de corte, meses sin intereses, recibos (luz, agua, gas,
  internet) con avisos, presupuestos, metas (incluida la meta de vivienda con Infonavit y simulador de
  crédito), panel de estadísticas, CSV, respaldo, fiscal para asalariados (PPR, deducibles, anual,
  devoluciones).
- **Fase 2, inversiones**: CETES, fondos, Afore, rendimiento, patrimonio neto, RESICO, CFDI y hoja de la anual.
- **Fase 3, ecosistema**: sincronización entre equipos sin servidor, respaldo cifrado, multimoneda, proyecciones.
