# Cómo contribuir a Centavo

Gracias por ayudar. Estas reglas existen para que la app siga siendo segura, privada y fácil de usar.

## Reglas del proyecto

1. **Nada de red.** No se agregan llamadas a servidores, analíticas, reportes de errores, fuentes ni scripts externos.
2. **Dinero en centavos.** Importes como enteros (`Cents`); nunca `float` para dinero.
3. **Migraciones nuevas, nunca editadas.** Un cambio de esquema es una nueva entrada al final de `src/db/migrations.ts`. Si agregas una tabla, súmala también a `TABLES` en `src/backup/backup.ts` para que entre en el respaldo.
4. **Dependencias justificadas.** Una librería nueva necesita explicar en el PR por qué no basta con código propio o APIs nativas.
5. **Accesible por defecto.** Botones de al menos 48 px (preferimos 64), texto de al menos 18 px con el tamaño Normal (Chico, en Más, lo baja a 16 px solo para quien lo elige), contraste alto, icono siempre con texto, nada que dependa solo del color o de gestos ocultos, y una forma de deshacer. Nada de ventanas emergentes (`alert`, `confirm`, modales): las preguntas de confirmación («¿Seguro que lo quitas?») van en la misma pantalla. Los avisos de que algo ya se hizo («Gasto guardado») van en un aviso breve con `useToast()`: no bloquea, se va solo y trae Deshacer cuando aplica. Las animaciones son cortas, los sonidos salen de `src/ui/effects.ts`, los dos se pueden apagar y ninguno es la única señal de algo.
6. **Lenguaje llano.** Los textos van en `src/i18n/es-MX.ts`, escritos como habla la gente: "Gasté", no "Transacción".
7. **Código que se explica.** Cada archivo nuevo empieza con un comentario `/** … */` que dice para qué sirve.
   Toda función, tipo o componente que se exporta lleva un comentario que diga qué hace, en español y pensando en
   alguien que no conoce el proyecto; si recibe fechas, dinero o porcentajes, di en qué formato (`'YYYY-MM-DD'`,
   centavos, puntos base). Dentro de las funciones, comenta el *porqué* de lo que no es obvio (una regla del SAT,
   un caso raro de los bancos), no lo que el código ya dice.
8. **Nada de secretos en el repositorio.** La llave de firma de Android y sus contraseñas viven solo en los
   secretos de GitHub Actions (ver `docs/PRUEBA-TELEFONO.md`).

## Flujo

1. Crea una rama desde `main`.
2. Agrega pruebas para la lógica nueva (`*.test.ts`). Las consultas se prueban con SQLite real.
3. Antes del PR: `npm run typecheck && npm test && npm run build`.
4. Si cambiaste pantallas, recórrelas con `npm run dev` en el navegador a tamaño de teléfono (390 × 844), con los tres tamaños de letra y con cantidades de un millón o más, y revisa que no haya errores en la consola. Escribe las cantidades con `showMoney` (`src/ui/privacy.ts`) para que el ojo las pueda ocultar. Para una cantidad grande usa `BigAmount`; para un renglón «texto … cantidad», la clase `money-row`; para una tarjeta con icono, textos y acción, `list-card` (las dos en `src/index.css`). Revísalas también en modo oscuro: los fondos claros van con `bg-surface`, no `bg-white`, y el texto de color con 900 o 950.
5. Describe en el PR qué cambia para la persona que usa la app, y actualiza el README y `docs/ARQUITECTURA.md` si cambia lo que la app hace o cómo está hecha. Si es algo que la persona usará, agrégalo a `docs/GUIA-DE-USO.md` y a la lista de `docs/PRUEBA-TELEFONO.md`.
6. Si el cambio llega al teléfono, sube `versionCode` (siempre +1) y `versionName` en `android/app/build.gradle`,
   y `version` en `package.json`. Sin eso, Android no instala la versión nueva encima de la anterior.

## Dónde va cada cosa

- Consultas SQL: `src/repos/`, una función por operación y con su prueba.
- Cálculos sin base de datos: `src/goals/`, `src/tax/` (incluida la hoja de la declaración, `worksheet.ts`),
  `src/cards/calc.ts`, `src/forecast/`, `src/wealth/` (rendimiento de inversiones), `src/cfdi/` (facturas XML),
  `src/bills/dates.ts`, `src/recurring/dates.ts`, `src/csv/csv.ts`.
- Avisos del teléfono: arma la lista en un `reminders.ts` y súmala en `src/bills/sync.ts`. Si solo tiene sentido con una
  herramienta (como los de impuestos), prográmala solo cuando esté encendida.
- Una función avanzada nueva (que no todos usan): agrégala como herramienta en `src/repos/tools.ts` y
  `src/ui/toolText.ts`, y escóndela con `useTools()` donde se vea. Inicio y el menú de abajo no crecen: lo nuevo va
  en Más, y en Inicio solo entra algo que pida hacer algo hoy (en `src/ui/todayText.ts`).
- Pruebas con facturas: usa las de `src/cfdi/testInvoice.ts` (RFC y UUID inventados); nunca una factura real.
- Textos fijos: `src/i18n/es-MX.ts`. Frases con números: `src/ui/*Text.ts`, con su prueba.
- Pantallas: `src/ui/screens/` (una por ruta, registradas en `src/ui/App.tsx`); componentes compartidos
  (`BigLink`, `Choice`, `MoneyInput`, y `AccountPicker` para elegir una cuenta) en `src/ui/`; los avisos breves («Gasto guardado», con Deshacer) con `useToast()` de `src/ui/Toast.tsx`.

Si es tu primera vez, empieza por [docs/GUIA-DEL-CODIGO.md](docs/GUIA-DEL-CODIGO.md).

## Actualizar los datos fiscales cada año

Cada enero hay que agregar el nuevo ejercicio en `src/tax/tables.ts`: la tarifa anual del art. 152 LISR (Anexo 8 de la RMF), el valor de la UMA que publica el INEGI y los topes de colegiaturas. Anota la fuente en el comentario del archivo y agrega una prueba en `src/tax/calc.test.ts` con un cálculo hecho a mano.
