# Arquitectura de Centavo

Decisiones tomadas desde el 11 de diciembre de 2026 y estado del código en la versión 0.16.0: fase 2 terminada y la
app simplificada (Inicio con una cifra, menú de cuatro, herramientas que se encienden en Más).

## Decisiones

| Tema | Decisión |
| --- | --- |
| Plataforma | App nativa Android e iOS con Capacitor 8; interfaz en React 19 + TypeScript + Vite + Tailwind |
| Datos | SQLite nativo (`@capacitor-community/sqlite`) con cifrado SQLCipher, en el almacenamiento privado de la app. La llave se genera en el teléfono y se guarda en Keychain / Keystore |
| Red | Ninguna. Android sin permiso `INTERNET`; CSP con `connect-src 'none'` (solo se relaja en `npm run dev`) |
| Respaldos | Sin nube: Android con `allowBackup="false"` y reglas que excluyen todo. La persona exporta un archivo, con contraseña opcional |
| Avisos | Notificaciones locales del teléfono, sin servidor de push |
| Idioma y moneda | Solo español de México y pesos (MXN); traducciones e inglés en el backlog sin fecha |
| Usuarios fiscales | Solo asalariados; RESICO en el backlog sin fecha |
| Inversiones | CETES, fondos, acciones, PPR, Afore u otra, como cuentas: lo aportado entra con «Pasar dinero» y el valor de hoy se anota a mano (sin conexión a bancos, casas de bolsa ni Afores) |
| Facturas | El XML del CFDI se lee en el teléfono, sin librerías y sin consultar al SAT |
| Declaración anual | Hoja de apoyo con lo que pide el portal del SAT; la app no presenta ni envía nada |
| Predicción de gastos | Fase 1.5, terminada: sumas y promedios en el teléfono, sin librerías ni modelos externos |
| Firma de Android | Siempre la misma llave, guardada solo en los secretos del repositorio; nunca en el código |
| Dos niveles | Inicio y el menú solo tienen lo diario. Lo avanzado son herramientas que se encienden en Más (`src/repos/tools.ts`, ajustes `tool.<id>` en `settings`); sin ajuste guardado, una herramienta está encendida solo si ya tiene datos. Apagada, se esconde en todas las pantallas (`useTools()`) y no manda avisos |
| Menú | Cuatro secciones fijas abajo: Inicio, Mis gastos, Mis recibos y Más (`src/ui/Layout.tsx`). Gasté no va en el menú porque es el botón principal de Inicio. Las pantallas de adentro marcan la sección a la que pertenecen (Mis cuentas marca Más) |
| Confirmaciones | Lo que ya se hizo se confirma con un aviso breve (`useToast()`) con Deshacer; nada de ventanas emergentes ni paneles que se queden en la pantalla |
| Tamaño de letra | Chico, Normal o Grande en Más (ajuste `textSize`), encima del tamaño de letra del teléfono |
| Licencia | MIT |

## Capas

```
Pantallas (React)  →  repositorios (SQL plano)  →  Db (interfaz)  →  SQLite nativo (Capacitor)
   ↓        ↓                    ↓                          ↘  node:sqlite en pruebas
textos   avisos (bills/sync)   cálculos puros: goals/, tax/, cards/calc, bills/dates,
(*Text.ts)                     recurring/dates, forecast/, wealth/, cfdi/, csv/csv, money/
```

- La interfaz nunca toca SQLite directo. `src/db/types.ts` define la interfaz `Db` (`execute`, `run`, `query`,
  `transaction`); hay una implementación nativa (`capacitor.ts`) y una para pruebas (`node.ts`), así las mismas
  consultas se prueban con SQLite real sin teléfono.
- Los cálculos (metas, crédito hipotecario, ISR, hoja de la declaración, fechas de recibos y tarjetas, predicción,
  rendimiento de inversiones, lectura de facturas) son funciones puras sin
  base de datos: reciben datos y devuelven resultados, así se prueban sin preparar nada.
- Las frases que ve la persona y dependen de números (por ejemplo "te faltarían unos $2,000") se arman en
  `src/ui/*Text.ts`, fuera de las pantallas, para probarlas solas. Los textos fijos van en `src/i18n/es-MX.ts`.
- Las confirmaciones de lo que ya se hizo («Gasto guardado», «Listo, lo quitamos») son avisos breves que flotan
  encima del menú: `useToast()` de `src/ui/Toast.tsx`. Hay uno a la vez, se va solo (de 6 a 10 segundos o más si es
  largo; se detiene mientras se toca o tiene el foco), se lee en voz alta (`role="status"`) y solo se ve en la pantalla
  que lo pidió. Su Deshacer lleva consigo el id de lo que deshace, no lo lee del estado de la pantalla.
- Todos los avisos del teléfono (recibos, tarjetas, impuestos, saldo que no alcanza y el recordatorio diario de `src/daily/`) se programan juntos en
  `src/bills/sync.ts`, porque programar reemplaza todos los pendientes.
- En el navegador de desarrollo, jeep-sqlite guarda en IndexedDB; `capacitor.ts` llama `saveToStore` al cerrar cada
  transacción porque jeep-sqlite no lo hace solo.

## Datos

Convenciones: importes en **centavos** (enteros), ids de texto (UUID), fechas `YYYY-MM-DD`, porcentajes en
puntos base (10 % = 1000). Las migraciones están en `src/db/migrations.ts` y se cuentan con `PRAGMA user_version`;
nunca se edita una migración publicada.

| Migración | Tablas |
| --- | --- |
| 1 | `settings`, `accounts`, `categories`, `transactions` |
| 2 | `bills`, `bill_payments` (un pago por vencimiento) |
| 3 | `budgets` (un límite vale desde `start_month` hasta que se cambia) |
| 4 | `goals`, `goal_contributions` |
| 5 | `tax_years` (constancia, declaración y devolución por ejercicio), `tax_deductions` |
| 6 | `msi_purchases` (en cuántos meses se cobra un gasto con tarjeta) |
| 7 | `recurring` (pagos e ingresos fijos y la siguiente fecha que toca) |
| 8 | columna `transactions.tag` e índices por etiqueta y comercio |
| 9 | `forecast_snapshots` (primera predicción de cada mes, para medir qué tanto acertó) |
| 10 | columna `transactions.split_id` (partes de un gasto dividido) |
| 11 | columna `accounts.investment_kind` y tabla `investment_values` (valor de una inversión anotado a mano) |
| 12 | columna `accounts.opened_on` (desde cuándo se tiene una inversión, para su rendimiento al año) |
| 13 | `goal_investments` (qué inversión es para qué meta; una inversión, una sola meta) |
| 14 | `invoices` (facturas CFDI importadas, por folio fiscal, con su gasto y su deducción) |
| 15 | columnas `categories.archived` (escondida) y `categories.base_name` (nombre de fábrica de una renombrada) |
| 16 | `recurring` rehecha: más formas de repetirse, columna `dates` y `next_date` que puede quedar vacía |

Reglas de dominio que conviene saber, por tema.


### Movimientos y cuentas

- **Movimientos:** gastos negativos e ingresos positivos en `transactions`. El saldo de una cuenta es su
  `opening_balance` más sus movimientos. En tarjetas, un saldo negativo es lo que se debe.
- **Transferencias:** dos movimientos sin categoría con el mismo `transfer_id` (uno negativo y otro positivo).
  Como no tienen categoría, no cuentan en gastos, ingresos ni límites. Borrar una mitad borra las dos.
- **Tarjetas:** `statement_day`, `payment_due_day` y `credit_limit` en `accounts`. Una compra a meses es un gasto
  normal por el total (la deuda sube completa) más una fila en `msi_purchases`. El pago para no generar intereses
  es la deuda al último corte menos lo que falta cobrar de compras a meses, menos los abonos después del corte
  (`src/cards/calc.ts`). La primera mensualidad se cobra en el primer corte después de la compra. La deuda con la que se da de
  alta la tarjeta cuenta desde su fecha de alta: si fue después del último corte, se paga en el siguiente. Los avisos de
  fecha límite se programan junto con los demás en `bills/sync.ts`.
- **Pagos e ingresos fijos:** cada regla guarda `next_date`. Al abrir Inicio, `runDueRecurring` crea en una
  transacción por regla todos los movimientos con fecha hasta hoy (máximo 60) y avanza `next_date`. Deshacer borra
  los movimientos pero no regresa la fecha, así que no se vuelven a crear. Pausar y reanudar sigue desde hoy, sin
  anotar lo de la pausa. Quitar la regla deja los movimientos que ya creó. La quincena (`biweekly`) es el
  15 y el último día; `weekly` y `fortnightly` cuentan 7 o 14 días desde la fecha de `dates`; `calendar` solo toca en las
  fechas de `dates`, porque un calendario de nómina mueve pagos por festivos y ninguna regla lo reproduce. Al pasar la
  última, `next_date` queda en NULL, la predicción ya no cuenta ese ingreso y «Para hoy» pide las que siguen. Cambiar un
  fijo el mismo día en que ya se anotó recalcula desde mañana, para no duplicarlo.
- **Recibos:** pagar crea el movimiento y el pago en una sola transacción; deshacer quita ambos.
- **Bienvenida:** el ajuste `onboarding` guarda el paso (`1` para qué, `2` efectivo, `3` meta o `done`) para retomar
  si se cierra la app; `onboarding.purposes` guarda lo elegido y enciende las herramientas («Ahorrar para algo»
  enciende Mis metas; «Llevar mis impuestos e inversiones» enciende Mis impuestos e Inversiones y Afore). Solo sale si
  no hay movimientos, metas, recibos, fijos ni cuentas además de Efectivo; si ya hay datos se marca `done`. La meta de
  casa usa 10 % de enganche y 6 % de escrituración. Banco, tarjeta y sueldo no se piden ahí: tras 3 gastos con solo
  Efectivo y sin fijos, «Para hoy» los sugiere (`shouldSuggestSetup`); `hint.setup` recuerda el «No, gracias».
  `textSize` guarda el tamaño de letra (`src/ui/textSize.ts`).
- **Comercios y etiquetas:** el comercio va en `transactions.payee` y una etiqueta libre en `tag` (una por
  movimiento). Al escribir un comercio se sugiere su última categoría (`lastCategoryFor`), salvo que la persona ya
  haya elegido una. Las categorías no se reordenan para que no cambien de lugar.
- **Categorías propias** (`src/repos/categories.ts`): se agregan, renombran y esconden, pero nunca se borran, porque los
  movimientos apuntan a ellas. Una escondida no se ofrece al anotar ni se sugiere; sigue en Mis gastos los meses en que
  tiene gasto o límite, y en el filtro de Mis movimientos. El código que busca una de fábrica («Luz (CFE)», «Otros
  gastos») usa `categoryIdByBaseName` o `baseName`, nunca `name`, para que renombrarla no rompa recibos, facturas ni CSV.
- **Al anotar:** `lastAccount.expense` y `lastAccount.income` en `settings` guardan la última cuenta usada. Lo escrito en
  Gasté se conserva en memoria (`src/ui/movementDraft.ts`) mientras se crea una categoría desde ahí.
- **Elegir una cuenta** (`src/ui/AccountPicker.tsx`): el mismo selector en toda la app. Cerrado es un renglón con la cuenta
  elegida; abierto ofrece las 4 más usadas (todas, si son 6 o menos) y «Ver todas», agrupadas por tipo. El orden sale de
  `accountUsage`: los movimientos de los últimos 90 días, por separado para pagar, recibir y cada lado de «Pasar dinero».
  El orden y las reglas de los dos lados están en `src/ui/accountChoice.ts`. El saldo sale solo donde está el ojo. Al pagar
  un recibo se propone la cuenta del último pago (`suggestedBillAccount`).
- **Animaciones y sonidos** (`src/ui/effects.ts`, ajustes `animations` y `sounds`): las animaciones son CSS en
  `index.css` y se apagan con `data-motion="off"` o con el «menos movimiento» del teléfono; en JavaScript se consulta
  `lessMotion()`. Los sonidos se generan con Web Audio, sin archivos; un aviso los pide con `success` en `useToast()`, y
  Deshacer trae el suyo. Nunca son la única señal.
- **Modo oscuro** (`src/ui/theme.ts`, ajuste `theme`): pone `data-theme` en `<html>` e `index.css` cambia ahí el valor de
  cada tono, así las pantallas no escriben dos colores. Las reglas: fondos claros con `bg-surface` (nunca `bg-white`) y
  texto de color con 900 o 950; `theme.test.ts` lo revisa. En el teléfono también cambia los iconos de la barra de estado
  (`SystemBars`, incluido en Capacitor).
- **Datos ocultos** (`src/ui/privacy.ts`, ajuste `hideAmounts`, encendido de fábrica): las pantallas escriben las cantidades
  guardadas con `showMoney` (nunca `formatMoney`; `privacy.test.ts` lo revisa) y el RFC o contrato con `showId`. El ojo
  (`PrivacyButton`, en `Layout`) cambia un estado en memoria y `App` vuelve a pintar todo, así que una frase con cantidades
  se arma al pintar, no se guarda en el estado. Los campos ya llenos se tapan con `useHiddenInput` hasta tocarlos; lo que
  se está escribiendo se ve. Con el ajuste encendido se oculta al abrir y al pasar a segundo plano, y las notificaciones
  van sin cantidades. Solo cambia lo que se ve: el respaldo y el CSV llevan los datos completos. No evita capturas de pantalla.
- **Bloqueo** (`src/ui/appLock.ts` y `LockGate.tsx`, ajuste `app_lock`, apagado de fábrica): pide la huella, la cara o el PIN del
  teléfono al abrir y al volver después de un minuto. Al volver, la pantalla se tapa sin desmontarse, para no perder lo
  escrito. Si el teléfono ya no tiene PIN, deja entrar: no hay con qué preguntar, y dejar fuera a la persona de sus datos
  sería peor. Protege la entrada a la app; el cifrado de la base no depende de la huella.
- **Lo propio de Android** (`src/device/centavo.ts` ↔ `CentavoPlugin.java`): huella o PIN (`androidx.biometric`, que ya venía con
  el plugin de SQLite), no salir en apps recientes (Android 13 en adelante) y el atajo Gasté del ícono (`xml/shortcuts.xml`).
  `src/device/open.ts` solo acepta de afuera las pantallas de su lista. En iPhone falta hacer la parte nativa; mientras, el
  bloqueo no se muestra.
- **Errores** (`src/ui/ScreenGuard.tsx`): si una pantalla falla al dibujar, o al leer datos y queda vacía, sale un mensaje con
  Intentar otra vez, Ir a Inicio y Respaldar; el menú sigue. Si ya había algo a la vista, sale un aviso breve.
- **Buscar movimientos:** al escribir, Mis movimientos lee todos los meses (`listMovements(db, null)`) y filtra en
  memoria, sin importar acentos; se dibujan de 100 en 100. La búsqueda viaja en la dirección (`q`, `en`) para conservarla
  al ir y volver de editar, igual que la categoría (`cat`) y la cuenta (`cuenta`; una transferencia cuenta en sus dos
  cuentas, por eso `listMovements` trae `accountId` y `transferAccountId`).
- **CSV:** `src/csv/csv.ts` lee y escribe sin dependencias (detecta `,` `;` o tabulador, BOM para Excel, y
  antepone `'` a textos que empiezan con `= + - @` para evitar fórmulas). Importar primero arma un plan sin tocar la
  base; un movimiento con la misma cuenta, fecha e importe que uno existente se cuenta como repetido. Las
  transferencias no se importan. Todo entra en una transacción y Deshacer borra esos ids.
- **Gastos divididos:** un ticket con varias categorías son varios gastos normales, uno por categoría, con el mismo
  `split_id` (`addSplitExpense`). Por eso el resumen, los límites, la predicción y el CSV no necesitan nada especial.
  Borrar una parte desde Mis movimientos borra el gasto completo, y Deshacer lo regresa igual. Un gasto dividido no se
  puede marcar a meses sin intereses. En la pantalla, la categoría elegida arriba se queda con lo que no se repartió
  (`src/ui/split.ts`).
- **Editar un gasto o ingreso** (`#/movimientos/:id`): es el formulario de Gasté ya lleno, más la fecha.
  `updateMovement` actualiza las filas en lugar de borrarlas y crearlas, porque recibos, facturas, impuestos y meses
  sin intereses apuntan a su id; también corrige la copia del importe y la fecha en `bill_payments` y `tax_years`.
  Devuelve cómo estaba para Deshacer. Las transferencias no se editan: se borran y se vuelven a hacer. Editar un gasto
  que vino de una factura no cambia su deducción.

### Metas, inversiones y patrimonio

- **Metas:** lo apartado vive en `goal_contributions` (no mueve cuentas). La meta de casa suma el saldo de
  Infonavit y, como las demás, lo que valen sus inversiones ligadas (ver abajo). El ritmo es el promedio de lo
  apartado en los últimos 3 meses.
- **Inversiones:** una inversión es una cuenta de tipo `investment` (con `investment_kind`: cetes, fondo, acciones,
  ppr, afore u otra). Su saldo es **lo aportado**: entra y sale con «Pasar dinero». Lo que **vale hoy** se anota a mano en
  `investment_values` (uno por día; anotar otra vez el mismo día lo reemplaza). Valor de hoy = último valor anotado +
  lo que entró o salió después; sin valor anotado vale lo aportado. Ganancia = valor − aportado
  (`src/repos/investments.ts`). Las inversiones **no** son dinero para gastar: `ownMoney` y la predicción solo cuentan
  efectivo y banco (`isSpendable`), y pasar dinero a una inversión cuenta como lo que te sobró en el mes, no como gasto.
- **Rendimiento al año:** tasa que, aplicada a cada aporte desde su fecha, da el valor de hoy (TIR o XIRR, por
  bisección y sin librerías, en `src/wealth/calc.ts`). El saldo inicial cuenta desde `opened_on` («¿Desde cuándo la
  tienes?») o, si falta, desde el día en que se agregó. Solo se muestra con un valor anotado y 90 días o más.
- **Afore:** es una inversión con `investment_kind = 'afore'`. Su saldo se anota a mano como valor de hoy, y lo
  aportado es solo lo que la persona mete con «Pasar dinero» (aportaciones voluntarias). No se mide ganancia ni
  rendimiento (`measuresGain`): el saldo crece también con lo del patrón y el gobierno. PPR y Afore cuentan como
  dinero para el retiro (`isLocked`) y en «Lo que tengo y lo que debo» van en su propia línea. Mis impuestos suma lo que se
  pasó en el año a PPR o Afore (`retirementTransfers`) y ofrece anotar como deducción lo que falte; no lo hace solo
  porque en la Afore solo se deduce la aportación complementaria de retiro.
- **Metas con inversiones:** una inversión se liga a una sola meta (`goal_investments`, llave `account_id`). Lo que
  vale hoy cuenta en lo que llevas, y lo que se le metió en los últimos 3 meses cuenta para el ritmo de ahorro. El PPR
  se marca como no disponible (`isLocked`): sacarlo antes de los 65 años causa impuestos; en la meta de casa se avisa.
  Lo apartado no se ajusta solo: si ya habías apartado ese dinero, la pantalla pide sacarlo para no contarlo dos veces.
- **Patrimonio neto** (`src/repos/wealth.ts`): efectivo y bancos + valor de inversiones + dinero para el retiro (PPR
  y Afore, en su propia línea) + subcuenta Infonavit de la meta de casa − tarjetas y préstamos. Lo apartado en metas no se suma porque ya está en las cuentas. El historial
  (hasta 12 meses) va al cierre de cada mes, sin Infonavit (solo se sabe su saldo de hoy), y cuenta los saldos
  iniciales en todos los meses para que agregar una cuenta no parezca que subió o bajó tu dinero.

### Declaración y facturas

- **Declaración anual:** ver [Impuestos](#impuestos) para el cálculo, los topes y los avisos.
- **Hoja de la declaración anual:** `src/tax/worksheet.ts` arma, con los mismos números de `estimateAnnual`, lo que
  pide el portal del SAT: sueldos, cada deducción con sus comprobantes (en el orden y con los nombres del portal), los
  topes, el cálculo y una lista de lo que hay que tener a la mano. Se exporta como CSV con el menú Compartir.
- **Facturas CFDI:** `src/cfdi/parse.ts` lee el XML (CFDI 3.3 y 4.0) con expresiones regulares, sin librerías ni
  DTD: no hay entidades externas que resolver. Solo acepta facturas de ingreso (`TipoDeComprobante="I"`), en pesos y
  timbradas (con UUID), de hasta 2 MB. El uso del CFDI (`D01`…`D10`) propone la deducción (`src/cfdi/deduction.ts`), y
  pagar en efectivo marca la deducción médica como no deducible. `invoices` guarda el UUID para no repetir una factura;
  no tiene llaves foráneas para que el gasto o la deducción se puedan borrar por su lado, y si ya no queda ninguno de los
  dos la factura se puede volver a traer. No valida el sello ni consulta al SAT.

## Respaldo

`src/backup/`:

- `exportData` lee todas las tablas de `TABLES` (en orden de dependencias) y la versión del esquema.
  Los ajustes del teléfono (`DEVICE_KEYS`: fecha del último respaldo, copia automática y bloqueo) no viajan en el archivo, y
  al recuperar uno se quedan como estaban.
- **Copia automática** (`auto.ts`, apagada de fábrica): una vez por semana, al abrir la app o volver a ella, guarda un respaldo
  cifrado en Documentos/Centavo y conserva los últimos 4. No guarda la contraseña sino la llave derivada, dentro de la base
  cifrada. Si falla, lo dice «Para hoy» y se reintenta la siguiente vez. Hasta Android 10 pide permiso de almacenamiento al
  encenderla; después no hace falta. En iPhone no está: Documentos entra al respaldo de iCloud.
- `parseBackup` valida que sea de Centavo, que la versión no sea más nueva y que cada valor sea texto, número o nulo.
- `restoreData` borra y vuelve a insertar todo dentro de una transacción (todo o nada). Solo usa columnas que
  existen en la tabla, así un archivo no puede meter nombres de columna en el SQL. Un respaldo viejo funciona:
  las columnas nuevas toman su valor por omisión.
- `crypto.ts` cifra con AES-GCM 256 y llave PBKDF2-SHA256 (600,000 iteraciones) usando solo WebCrypto. Al abrir,
  rechaza archivos con iteraciones fuera de 100 mil a 10 millones.
- En el teléfono el archivo se escribe en la caché, se entrega con el menú Compartir y se borra.
- **Al agregar una tabla nueva, agrégala a `TABLES`.**

## Impuestos

`src/tax/`:

- `tables.ts`: datos por ejercicio (tarifa anual art. 152 LISR, UMA, tope para estar obligado a declarar,
  topes de colegiaturas) con su fuente. Hoy: 2026. Se agrega uno cada año (ver CONTRIBUTING).
- `calc.ts`: `estimateAnnual` calcula base, ISR y saldo a favor o a cargo:
  - Tope global de deducciones: lo menor entre 15 % del ingreso total (con exentos) y 5 UMA anuales.
  - PPR (art. 151 V): fuera del tope global, hasta 10 % del ingreso gravado sin pasar de 5 UMA.
  - Colegiaturas: estímulo aparte, tope por alumno y nivel.
  - Funerarios hasta 1 UMA; donativos hasta 7 % del ingreso; gastos médicos en efectivo no cuentan.
  - Obligado a declarar si el ingreso total pasa de $400,000, tuvo dos patrones o dejó de trabajar.
  - `pprRoom` dice cuánto más se puede aportar al PPR y cuánto impuesto se ahorra.
- `reminders.ts`: avisos el 1 y 23 de abril mientras la declaración no se presente, y el 1 de diciembre por el PPR.
  Se programan junto con los de recibos en `bills/sync.ts`, porque programar avisos reemplaza todos los pendientes.
- `worksheet.ts`: la hoja para el portal del SAT (ver reglas de dominio). Facturas: `src/cfdi/`.
- `src/repos/taxes.ts`: `retirementTransfers` suma lo que se pasó en el año a PPR o Afore, para ofrecer anotarlo.
- Limitaciones conocidas: solo asalariados (RESICO en el backlog); no considera otros ingresos (arrendamiento,
  intereses), subsidio al empleo ni el tope de 750,000 UDIS de intereses hipotecarios; el tope de donativos usa el
  ingreso del año; las facturas no se validan contra el SAT (ni sello ni estado de cancelación).

## Predicción de gastos

`src/repos/forecast.ts` (`forecastMonth`) responde "¿con cuánto llego a fin de mes?" sin red ni librerías:

- **Lo seguro** (`knownItems`): Pagos e Ingresos Fijos que faltan en el mes, recibos por vencer con el importe del
  último pago, y el pago para no generar intereses de cada tarjeta que vence en el mes (ya incluye la mensualidad de
  meses sin intereses). Un fijo cargado a la tarjeta no mueve efectivo ni bancos hasta pagar la tarjeta.
- **Lo variable** (`src/forecast/calc.ts`): por categoría, `typicalMonth` promedia los últimos meses completos
  (hasta 6), con más peso a los recientes y topando meses raros al doble de la mediana. Lo que falta es
  `max(lo programado, lo normal − lo que ya llevas)`, así un fijo no se cuenta dos veces.
- Solo cuenta gasto de efectivo y bancos; lo de tarjeta entra por su pago. Los ingresos solo cuentan si son fijos.
- Con menos de 2 meses de historia solo se usa lo seguro. Con 3 o más se muestra un rango con la variación entre
  meses, proporcional a los días que faltan.
- `src/forecast/daily.ts` (`dailyPlan`) recorre los días hasta fin de mes: reparte el gasto de todos los días
  por igual, aplica cada entrada y salida en su fecha (primero entra, luego sale) y marca el primer pago que dejaría
  efectivo y bancos en negativo. Ese día sale en «Para hoy» de Inicio ("Ojo: el 20 de diciembre no te alcanza", `src/ui/todayText.ts`) y
  `src/forecast/reminders.ts` programa una notificación local 2 días antes, junto con los demás avisos en `bills/sync.ts`.
  Los avisos se vuelven a calcular al abrir la app, al registrar un gasto o ingreso y al cambiar un fijo.
- **Temporadas**: con un año de historia, si el mismo mes del año pasado una categoría costó bastante más de lo
  normal (más de 15 % y al menos $200), se espera lo del año pasado (`seasonalTypical`). Solo sube, nunca baja.
  Un ingreso extra de ese mes (como el aguinaldo) se menciona, pero no se cuenta hasta que llegue.
- **Metas**: `monthNet` es lo que cambiaría tu efectivo y bancos en todo el mes. Si es positivo, la pantalla dice
  cuándo llegarías a cada meta apartando eso cada mes.
- **Qué tanto acertó**: la primera predicción de cada mes se guarda en `forecast_snapshots` (migración 9, entra
  en el respaldo). Al cerrar el mes se compara el gasto calculado con el real (`hitRate`); solo cuentan las
  predicciones hechas con al menos 2 meses de historia.
- `src/ui/forecastText.ts` arma las frases y el "¿por qué?"; la pantalla es `/prevision`.

## Pruebas

- Unitarias y de base de datos con Vitest y `node:sqlite` (`npm test`). Cada repositorio y cálculo tiene las suyas.
- CI (GitHub Actions): `npm ci`, typecheck, pruebas, `vite build` y `npm audit` de dependencias de producción.
- Antes de un PR con cambios de pantalla, se recorre la app en el navegador a tamaño de teléfono (390 × 844) con
  el reloj fijo, revisando que no haya errores en la consola.
- El APK firmado se probó en un teléfono Android real con [la lista de revisión](PRUEBA-TELEFONO.md). Falta probar
  en un iPhone real (avisos, menú Compartir y selector de archivos).

## Deuda técnica conocida

- Varias pantallas (impuestos y su hoja, facturas, respaldo, cuentas, inversiones, «Lo que tengo y lo que debo» y la parte
  de inversiones de una meta) todavía tienen textos escritos directo en el componente en lugar de
  `src/i18n/es-MX.ts`. Hay que moverlos antes de traducir la app.
- Una tabla `tax_years` por ejercicio guarda una sola constancia (suma de patrones si hubo varios).

## Roadmap

- **Fase 0, cimientos** ✅ Capacitor, esquema SQLite cifrado, diseño accesible, CI.
- **Fase 1, MVP**
  - ✅ Gastos e ingresos con deshacer
  - ✅ Cuentas (efectivo, banco, tarjeta) con saldo de hoy
  - ✅ Recibos de luz, agua, gas, internet y teléfono con avisos
  - ✅ Límites de gasto por categoría
  - ✅ Metas, incluida la casa con Infonavit y simulador de crédito
  - ✅ Estadísticas: mes a mes, tasa de ahorro, 12 meses, movimientos
  - ✅ Respaldo y recuperación con contraseña
  - ✅ Transferencias entre cuentas
  - ✅ Tarjetas: corte, fecha límite, pago sin intereses, meses sin intereses y aviso
  - ✅ Pagos e ingresos fijos: nómina quincenal, renta, suscripciones
  - ✅ Primer uso guiado (desde la versión 0.14.0: para qué la quieres usar, tu efectivo de hoy y, si quieres ahorrar, tu primera meta)
  - ✅ Exportar e importar CSV
  - ✅ Comercios, etiquetas y sugerir la última categoría
  - ✅ Impuestos de asalariados: anual, deducciones, PPR, devolución
  - ✅ Versión instalable: APK firmado en CI (`.github/workflows/android.yml`), probado en teléfono real
- **Fase 1.5, predicción de gastos** (antes de la fase 2)
  - ✅ P1, fin de mes: Pagos e Ingresos Fijos, recibos, pago de tarjetas y lo que sueles gastar por categoría,
    con su "¿por qué?" (`src/repos/forecast.ts`, `src/forecast/calc.ts`)
  - ✅ P2: saldo día por día hasta fin de mes y aviso cuando un pago no alcanza (`src/forecast/daily.ts`)
  - ✅ P3: temporadas (mismo mes del año pasado), fecha estimada de la meta con lo que te sobra y "qué tanto acertó"
- **Fase 2, inversiones y fiscal** (terminada), en este orden:
  1. ✅ Dividir un gasto en varias categorías
  2. ✅ Inversiones: CETES, fondos, acciones y PPR con lo aportado y su valor de hoy (capturado a mano)
  3. ✅ Rendimiento y patrimonio neto
  4. ✅ Metas ligadas a inversiones (lo que se puede retirar y lo que no)
  5. ✅ Afore: saldo, aportaciones voluntarias y su deducción
  6. ✅ Importar facturas CFDI (XML)
  7. ✅ Hoja de trabajo de la declaración anual
- **Más fácil de usar** (terminada, versiones 0.11 a 0.14):
  1. ✅ Mis movimientos por día, con filtros y detalles; botón de guardar siempre a la vista en Gasté
  2. ✅ Confirmaciones como aviso breve con Deshacer (`src/ui/Toast.tsx`)
  3. ✅ Inicio con una sola cifra, Gasté y Me llegó dinero, y «Para hoy» (`src/ui/todayText.ts`); menú de cuatro con Más
  4. ✅ Herramientas avanzadas detrás de interruptores en Más, apagadas para quien empieza (`src/repos/tools.ts`);
     Gasté más corto con «Más opciones»
  5. ✅ Bienvenida de dos preguntas que enciende solo lo que hace falta, sugerencia de banco y sueldo en «Para hoy» tras
     3 gastos, y tamaño de letra en Más
  6. ✅ Cantidades grandes que se acomodan con cualquier tamaño de letra (`BigAmount`, `money-row` y `list-card`
     en `src/index.css`); tamaño de letra Chico, Normal o Grande (versión 0.15)
  7. ✅ Editar un gasto o ingreso ya registrado, desde Mis movimientos (versión 0.16)
  8. ✅ Elegir el día al anotar, última cuenta usada, más espacio con el teclado abierto, categorías propias, animaciones
     y sonidos (versión 0.17)
  9. ✅ Mis gastos y Mis movimientos más compactos, búsqueda en todos los meses y modo oscuro (versión 0.18)
  10. ✅ Cantidades y datos personales ocultos, con botón de ojo (versión 0.19)
  11. ✅ Elegir cuentas con dos toques: las más usadas primero y las demás por tipo (versión 0.20)
  12. ✅ Mis movimientos más fácil de recorrer: renglones más cortos, el día fijo arriba, filtro por cuenta, filtros
      puestos a la vista y botón al mes anterior (versión 0.21)
  13. ✅ Ingresos y pagos fijos cada semana, cada 14 días o con calendario propio (versión 0.22)
  14. ✅ Copia automática, bloqueo con huella o PIN, recordatorio diario, atajo a Gasté, pantalla de error y búsqueda rápida con
      años de datos (versión 0.23)
- **Fase 3, ecosistema** (sin empezar; el alcance y el orden se deciden antes de arrancar):
  - Sincronización entre equipos sin servidor
  - Multimoneda
  - Proyecciones a largo plazo
- **Backlog sin fecha**: mover textos a traducciones e inglés; RESICO (ingresos, ISR mensual y aviso
  antes del día 17); probar en iPhone real.
