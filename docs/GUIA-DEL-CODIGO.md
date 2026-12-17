# Guía del código de Centavo

Para quien abre el proyecto por primera vez. No hace falta saber de finanzas: los conceptos de México
(corte de tarjeta, meses sin intereses, PPR, aguinaldo) se explican en los comentarios de cada archivo.
Para las decisiones y reglas completas, ve [ARQUITECTURA.md](ARQUITECTURA.md).

## Las tres ideas que hay que saber

1. **Todo vive en el teléfono.** No hay servidor ni red. La base es SQLite (cifrada en el teléfono) y la app
   la abre al arrancar. Si algo necesita "la nube", no va en Centavo.
2. **El dinero son enteros.** `$1,234.50` se guarda como `123450` (centavos). Las fechas son texto
   `'2026-12-11'` y los meses `'2026-12'`. Los porcentajes de metas van en puntos base (10 % = `1000`).
3. **Un gasto es un número negativo.** En la tabla `transactions` los gastos son negativos y los ingresos
   positivos. El saldo de una cuenta es su saldo inicial más la suma de sus movimientos. Una tarjeta con
   saldo `-5000` debe $50.

## Por dónde empezar a leer

En este orden, cada paso usa lo anterior:

| Archivo | Qué vas a entender |
| --- | --- |
| `src/main.tsx` → `src/ui/App.tsx` | Cómo arranca la app y qué pantalla corresponde a cada ruta (`#/gasto` es Gasté, `#/resumen` es Mis gastos…) |
| `src/ui/Layout.tsx` | El menú de abajo con sus cuatro secciones (Inicio, Mis gastos, Mis recibos, Más) y dónde viven los avisos breves |
| `src/ui/DbContext.tsx` | Cómo se abre la base una sola vez y cómo la pide cada pantalla con `useDb()` |
| `src/db/types.ts` | La interfaz `Db`: las únicas 4 operaciones que la app le pide a SQLite |
| `src/db/migrations.ts` | Todas las tablas, con un comentario por migración |
| `src/money/money.ts` | Cómo se convierte lo que escribe la persona a centavos y de vuelta |
| `src/repos/transactions.ts` | Registrar, borrar y sumar movimientos: el corazón de la app |
| `src/ui/screens/ExpenseScreen.tsx` | Una pantalla completa: formulario, guardar, aviso breve (`useToast`) y Deshacer |
| `src/ui/screens/HomeScreen.tsx` | Qué pasa cada vez que se abre Inicio (fijos, «Para hoy», predicción) |
| `src/ui/todayText.ts` | Qué entra en «Para hoy»: solo lo que pide hacer algo, con su botón |
| `src/ui/screens/MoreScreen.tsx` | Más: lo que no es de todos los días, para que Inicio no crezca |
| `src/repos/tools.ts`, `src/ui/ToolsContext.tsx` | Herramientas que se encienden en Más (`useTools()`): qué se ve y qué avisos salen |

Después, cada carpeta de `src/` es un tema independiente (recibos, tarjetas, metas, impuestos, predicción…);
lee la que te interese. Dos recorridos que cruzan carpetas:

- **Inversiones:** `src/repos/investments.ts` (lo aportado y lo que vale hoy) → `src/wealth/calc.ts` (rendimiento
  al año) → `src/repos/wealth.ts` (patrimonio neto) → `src/repos/goals.ts` (metas con inversiones) →
  `src/ui/screens/InvestmentScreen.tsx` y `WealthScreen.tsx`.
- **Impuestos:** `src/tax/tables.ts` (datos del SAT) → `src/tax/calc.ts` (`estimateAnnual`) → `src/repos/taxes.ts`
  → `src/tax/worksheet.ts` (hoja para el portal) y `src/cfdi/` (leer facturas) → `src/ui/screens/TaxScreen.tsx`.

Para saber qué hace la app desde el lado de quien la usa, lee [GUIA-DE-USO.md](GUIA-DE-USO.md).

## Cómo viaja un gasto

Cuando alguien toca **Guardar** en "Gasté":

1. `ExpenseScreen.tsx` convierte el texto a centavos con `parseAmount` y revisa que haya categoría y cuenta.
2. Llama a `addExpense(db, …)` en `src/repos/transactions.ts`, que hace un `INSERT` en `transactions` con el
   importe en negativo.
3. `db.run` llega a `src/db/capacitor.ts`, que le pasa el SQL al plugin de SQLite del teléfono. En las pruebas,
   la misma llamada llega a `src/db/node.ts` (SQLite de Node, en memoria).
4. Si el gasto fue con tarjeta y la persona eligió meses sin intereses, `setMsi` guarda en cuántos meses se cobra.
5. La pantalla pregunta a `budgetFor` si el gasto acerca o rebasa el límite de la categoría y lo confirma con un aviso
   breve (`useToast()` de `src/ui/Toast.tsx`) que dice eso y trae Deshacer.
6. `syncBillReminders` (en `src/bills/sync.ts`) vuelve a programar los avisos del teléfono, porque el saldo cambió
   y puede aparecer o quitarse el aviso de "no te alcanza".
7. El Deshacer del aviso llama a `deleteTransaction` con el id que regresó `addExpense` (el aviso lo lleva consigo).

## Capas, de arriba a abajo

```
ui/screens/      lo que ve la persona; nunca escribe SQL
ui/*Text.ts      frases armadas con números ("te faltarían unos $2,000"), probadas aparte
repos/           una función por consulta: reciben `db` y devuelven objetos con nombres en inglés
cálculos puros   goals/, tax/, cards/calc, bills/dates, recurring/dates, forecast/, wealth/, cfdi/, csv/csv:
                 reciben datos y devuelven resultados, sin base ni pantalla
db/              la interfaz Db y sus dos implementaciones
```

Los nombres del código van en inglés (`addExpense`, `dueDate`) y los comentarios y textos en español.

## Pruebas

- `npm test` corre todas. Las de `repos/` abren una base nueva en memoria en cada prueba (`openMemoryDb`,
  `migrate`, `seedIfEmpty`) y usan SQL real.
- Las fechas siempre se pasan como parámetro (`today`), nunca se leen del reloj dentro de la lógica. Así una
  prueba puede decir "hoy es 11 de diciembre" y dar siempre el mismo resultado.
- Las pantallas se revisan a mano en el navegador a tamaño de teléfono (390 × 844) con `npm run dev`.

## Glosario rápido

| En el código | Qué es |
| --- | --- |
| `Cents` | Dinero en centavos (entero) |
| `recurring` | Pagos e ingresos fijos: nómina, renta, suscripciones |
| `bill` | Recibo de servicio: luz (CFE), agua, gas, internet |
| `statement_day` / `payment_due_day` | Día de corte y día límite de pago de una tarjeta |
| `msi` | Meses sin intereses: una compra que el banco cobra en partes iguales |
| `noInterest` | Lo que hay que pagar de la tarjeta para no generar intereses |
| `budget` | Límite de gasto mensual de una categoría |
| `goal` / `contribution` | Meta de ahorro y lo que se aparta para ella |
| `ownMoney` / `isSpendable` | Efectivo y bancos: lo que tienes para gastar, sin tarjetas, préstamos ni inversiones |
| `investment` / `investment_values` | Cuenta de inversión (su saldo es lo aportado) y los valores de hoy que se anotan a mano |
| `annualBp` / `annualReturn` | Rendimiento al año en puntos base, tomando en cuenta cuándo entró cada aporte |
| `goal_investments` / `isLocked` | Qué inversión es para qué meta; si se puede sacar sin castigo (PPR y Afore no) |
| `measuresGain` | Si tiene sentido medir ganancia (en la Afore no: su saldo crece con lo del patrón) |
| `CFDI` / `UsoCFDI` / `UUID` | Factura electrónica del SAT; para qué la usa quien la recibe (D01 médicos…); su folio fiscal |
| `netWorth` | Patrimonio neto: lo que tienes menos lo que debes |
| `split_id` | Marca las partes de un gasto dividido en varias categorías |
| `forecast` | Predicción de fin de mes |
| `tools` / `ToolId` | Herramientas avanzadas que se encienden en Más (forecast, goals, taxes, investments, csv) |
| `todayAlerts` | Lo que sale en «Para hoy» de Inicio |
| `toast` | Aviso breve que confirma algo ya hecho y se va solo, con Deshacer |
| `summary` | La pantalla Mis gastos (ruta `#/resumen`) |
| `PPR` | Plan Personal de Retiro: ahorro que se puede deducir de impuestos |
| `UMA` | Unidad de Medida y Actualización: valor del INEGI con el que se calculan topes fiscales |
