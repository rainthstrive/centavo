# Centavo

Finanzas personales **local-first**, **mobile-first** y pensada para **México**.
Tus datos viven solo en tu teléfono: sin cuentas, sin servidores y sin conexión a Internet.

> Estado: esqueleto inicial (v0.0.1). Ya se puede registrar gastos, llevar tus recibos, poner límites de gasto, ahorrar para metas (como tu casa) y ver el resumen del mes.

## Principios

- **Tus datos son tuyos.** Base SQLite cifrada en el almacenamiento privado de la app. Nada sale del teléfono.
- **Sin red.** En Android la app no tiene permiso de Internet; en todas las plataformas la política de seguridad bloquea cualquier conexión.
- **Sencilla para todos.** Letra y botones grandes, lenguaje llano y todo se puede deshacer. Si una persona mayor no la puede usar sola, es un error.
- **Hecha para México.** Pesos, meses sin intereses, recibos de CFE, PPR y declaración anual.
- **Pocas dependencias.** Cada librería nueva se justifica en el PR.

## Qué incluye hoy

- Registrar un gasto (importe, categoría y cuenta) con opción de deshacer.
- Categorías iniciales para México y una cuenta de efectivo.
- Resumen del gasto del mes por categoría.
- Metas de ahorro con cuánto apartar por quincena para llegar a tiempo. La meta de casa calcula enganche y escrituración, cuenta tu subcuenta Infonavit e incluye un simulador de crédito hipotecario.
- Límites de gasto mensuales por categoría que se repiten cada mes, con aviso al llegar al 80 % y al pasarse.
- Recibos de luz, agua, gas, internet y teléfono: fecha de vencimiento mensual o bimestral, aviso en el teléfono días antes, pago con un toque que registra el gasto, deshacer e historial de montos.

Lo que sigue está en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Desarrollo

Requisitos: Node 22.13 o más reciente. Para compilar las apps: Android Studio y, para iOS, una Mac con Xcode.

```bash
npm install        # instala dependencias y copia el motor SQLite para el navegador
npm run dev        # abre la app en el navegador (modo desarrollo, base en IndexedDB sin cifrar)
npm test           # pruebas de lógica y base de datos con SQLite real (node:sqlite)
npm run typecheck  # revisión de tipos
npm run android    # compila y abre el proyecto en Android Studio
npm run ios        # compila y abre el proyecto en Xcode
```

El modo navegador es solo para desarrollar. La app que usan las personas es la nativa de Android o iOS.

## Estructura

```
src/
  db/        conexión a SQLite (nativa y de pruebas), migraciones y datos iniciales
  money/     dinero en centavos: convertir y dar formato
  repos/     consultas SQL por entidad (cuentas, categorías, movimientos)
  i18n/      textos de la app (español de México)
  ui/        pantallas y componentes de React
android/     proyecto nativo de Android (Capacitor)
ios/         proyecto nativo de iOS (Capacitor)
```

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE)
