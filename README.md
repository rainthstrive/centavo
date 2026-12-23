# Centavo

Finanzas personales **local-first**, **mobile-first** y pensada para **México**.
Tus datos viven solo en tu teléfono: sin cuentas, sin servidores y sin conexión a Internet.

> **Estado (versión 0.23.0):** fases 1, 1.5 y 2 terminadas, y la app se simplificó para que cualquiera la pueda usar sola: Inicio con una sola cifra y dos botones, un menú de cuatro secciones, herramientas avanzadas que se encienden en Más, una bienvenida de dos preguntas y avisos breves con Deshacer. Cubre el día a día (gastos, cuentas, tarjetas, fijos, recibos y límites) y, como herramientas, metas, la predicción de fin de mes, inversiones y patrimonio, la declaración anual de asalariados con facturas CFDI y Excel. Se probó en un teléfono Android. Cada cambio genera un APK en GitHub Actions ([cómo instalarlo y qué revisar](docs/PRUEBA-TELEFONO.md)). Lo que sigue está en el [roadmap](docs/ARQUITECTURA.md#roadmap).
>
> ¿La vas a usar? Empieza por [cómo sacarle provecho](docs/GUIA-DE-USO.md): primeros pasos, rutina y casos de uso.

## Principios

- **Tus datos son tuyos.** Base SQLite cifrada en el almacenamiento privado de la app. Nada sale del teléfono, salvo el respaldo que tú decides guardar.
- **Sin red.** En Android la app no tiene permiso de Internet; en todas las plataformas la política de seguridad bloquea cualquier conexión.
- **Sencilla para todos.** Letra y botones grandes (y un tamaño de letra que se puede subir), lenguaje llano, sin ventanas emergentes y todo se puede deshacer. Lo avanzado está apagado hasta que lo pides. Si una persona mayor no la puede usar sola, es un error.
- **Hecha para México.** Pesos, recibos de CFE, Infonavit, PPR y declaración anual.
- **Pocas dependencias.** Cada librería nueva se justifica en el PR.

## Qué incluye hoy

Las marcadas con 🔧 son herramientas: quien empieza de cero las tiene apagadas y se encienden en **Más** → **Más herramientas**.

| Pantalla | Qué hace |
| --- | --- |
| **Bienvenida** | La primera vez: para qué quieres usar Centavo (enciende solo las herramientas que hacen falta) y cuánto efectivo traes hoy; si elegiste ahorrar, también tu primera meta. Al terminar abre Gasté para anotar lo último que compraste. Banco, tarjeta y sueldo se sugieren después en «Para hoy», tras 3 gastos, con «No, gracias». Cada paso se puede saltar. Si ya hay datos, por ejemplo al recuperar un respaldo, no sale. |
| **Mis categorías** | En Más, o con «Agregar otra» desde Gasté. Agrega las tuyas (Mascotas, Gimnasio…), cambia nombre y dibujo o esconde las que no usas; lo ya anotado se conserva. |
| **Ocultar cantidades** | Las cantidades, tu RFC y el número de contrato de tus recibos empiezan ocultos («$••••»); el ojo de arriba a la derecha los muestra u oculta en toda la app. Se vuelven a ocultar al salir de la app, y los avisos del teléfono no dicen cuánto. Se apaga en Más → Privacidad. |
| **Pedir huella o PIN** | En Más → Privacidad, solo en Android. Al abrir la app, y al volver después de un minuto, pide la huella, la cara o el PIN de tu teléfono. Empieza apagado. |
| **Recordatorio diario** | En Más. Un aviso a la hora que elijas para anotar lo que gastaste; al tocarlo abre Gasté. No llega si ese día ya anotaste algo. Empieza apagado. |
| **Atajo a Gasté** | En Android, deja presionado el ícono de Centavo y toca Gasté. |
| **Claro u oscuro** | En Más: como el teléfono (así empieza), claro u oscuro. |
| **Animaciones y sonidos** | Movimientos cortos y tonos suaves al guardar, pagar, apartar o deshacer. Cada cosa se apaga por su lado en Más, y se respeta el «menos movimiento» del teléfono. |
| **Tamaño de letra** | En Más: Chico, Normal o Grande, encima del tamaño de letra del teléfono. Las cantidades grandes (un millón o más) se acomodan en cualquier tamaño. |
| **Inicio** | Una sola cifra grande (lo que tienes hoy en efectivo y bancos), los botones **Gasté** y **Me llegó dinero**, «Para hoy» solo cuando hay algo que hacer (recibos por vencer con botón para pagar, un pago que no alcanza, límites rebasados, respaldo atrasado) y un resumen corto del mes. Con 2 meses de datos o más agrega con cuánto llegarías a fin de mes. |
| **Menú de abajo** | Cuatro secciones: Inicio, Mis gastos, Mis recibos y Más. |
| **Más** | Lo que no es de todos los días: Mis cuentas, Pagos e ingresos fijos y Respaldar mis datos, más las herramientas que tengas encendidas. |
| **Más herramientas** | Interruptores para ¿Cómo voy a terminar el mes?, Mis metas, Mis impuestos, Inversiones y Afore (con Lo que tengo y lo que debo) y Excel y lo del banco (CSV). Quien empieza de cero las tiene apagadas; quien ya tiene datos de una, la tiene encendida. Apagada, una herramienta no aparece en ningún lado ni manda avisos (los de impuestos de abril y diciembre incluidos); sus datos se quedan. La previsión se enciende sola con 2 meses de movimientos. |
| **Gasté** / **Me llegó dinero** | Registrar un gasto o un ingreso en una sola pantalla: cuánto, en qué, qué día (Hoy, Ayer u Otro día) y de qué cuenta (empieza en la última que usaste; al tocarla salen las que más usas y «Ver todas», por tipo). Dónde fue, dividir y etiqueta (como «Vacaciones») van en «Más opciones», cerrado. Si ya compraste en ese lugar, elige sola la categoría de la última vez. Un gasto se puede dividir en varias categorías (el ticket del súper con medicina y ropa). El teclado se abre solo en la cantidad y el botón de guardar (con la cantidad escrita) queda siempre a la vista encima del menú, sin bajar. Al guardar sale un aviso breve que se va solo, con Deshacer, y dice si el gasto acerca o rebasa un límite. |
| **Mis cuentas** | En Más. Efectivo, cuenta de banco, tarjeta de crédito e inversiones con su saldo de hoy. En tarjetas se muestra lo que debes. **Pasar dinero** de una cuenta a otra (cajero, pagar la tarjeta, meter a una inversión) sin que cuente como gasto: eliges de dónde sale y a dónde llega entre las que más usas, y las puedes intercambiar. |
| **Mis inversiones** 🔧 | CETES, fondos, acciones o ETF, PPR u otra: cuánto has puesto, cuánto vale hoy, cuánto has ganado o perdido y cuánto rinde al año (con 3 meses o más). El valor lo anotas tú cuando ves tu estado de cuenta (con Deshacer); meter o sacar dinero usa Pasar dinero. No cuentan como dinero para gastar en la predicción. |
| **Mi Afore** 🔧 | Tu saldo de la Afore (lo anotas del estado de cuenta) y lo que le metes por tu cuenta. Mis impuestos te recuerda anotar como deducción lo que pasaste a tu PPR o Afore. |
| **Lo que tengo y lo que debo** 🔧 | Tu patrimonio neto: efectivo, bancos, inversiones, Afore y PPR, y subcuenta Infonavit menos lo que debes en tarjetas, y cómo ha cambiado mes a mes en el último año. |
| **Mi tarjeta** | Con tu día de corte y de pago: cuánto pagar para no generar intereses y para cuándo, crédito disponible, compras a meses sin intereses con su avance y aviso 3 días antes de la fecha límite. Al registrar un gasto con tarjeta puedes decir que fue a 3, 6, 9, 12, 18 o 24 meses. |
| **¿Cómo voy a terminar el mes?** 🔧 | Predicción de fin de mes y de tu dinero día por día: avisa (también con notificación) si algún pago no te va a alcanzar. Suma lo que tienes hoy, más tus ingresos fijos, menos pagos fijos, recibos, tarjetas y lo que sueles gastar por categoría en tus últimos meses. Explica de dónde sale cada número, muestra un rango si tus gastos varían y compara por categoría lo que sueles gastar con lo que llevas. Con un año de historia toma en cuenta la temporada (diciembre, enero, regreso a clases). Dice cuándo llegarías a tus metas con lo que te sobra y, al cerrar cada mes, qué tanto acertó. Con menos de 2 meses de historia solo cuenta lo seguro. |
| **Pagos e ingresos fijos** | En Más. Sueldo, renta o suscripciones que se repiten cada mes (un día que eliges), cada quincena (el 15 y el último día), cada 14 días, cada semana o en las fechas que tú digas, como el calendario de nómina de tu trabajo: escribes la primera, llenas el año cada 14 días y corriges las que se mueven. Cuando se acaban, «Para hoy» te pide las siguientes. Centavo los anota solo al abrir, aunque hayas pasado días sin entrar, y al abrir Inicio avisa qué anotó, con Deshacer. Se pueden pausar o quitar. |
| **Mis recibos** | Luz (CFE), agua, gas, internet y teléfono, mensuales o bimestrales. Aviso en el teléfono días antes y el día que vencen; "Ya lo pagué" registra el gasto. |
| **Mis gastos** | Por mes: te llegó, gastaste, te quedó y porcentaje ahorrado; gasto por categoría en un renglón cada una (al tocarla se ven su límite y sus gastos), por etiqueta y dónde gastaste más; últimos 12 meses y lo más reciente. |
| **Mis movimientos** | Desde Mis gastos. Todo lo del mes agrupado por día ("Hoy", "Ayer", "Jueves 10 de diciembre") con lo gastado cada día. El día se queda arriba mientras bajas y, al terminar el mes, un botón lleva al anterior. Filtra por gastos, ingresos o pasos entre tus cuentas, por categoría, por cuenta, o busca por tienda, nota o etiqueta en todos los meses o solo en el que ves; los filtros puestos se ven como botones para quitarlos uno por uno. Al tocar un movimiento ves sus detalles y puedes **editarlo** (cantidad, día, categoría, cuenta, lugar, etiqueta y partes) o borrarlo, con Deshacer. Las transferencias salen en una sola línea. |
| **Límites de gasto** | Desde Mis gastos. Un límite mensual por categoría que se repite cada mes. Aviso al 80 % y al pasarse. |
| **Mis metas** 🔧 | Cuánto apartar por quincena para llegar a tiempo. La meta de casa calcula enganche y escrituración, suma tu subcuenta Infonavit y trae un simulador de crédito hipotecario. Puedes ligar inversiones a una meta: lo que valen cuenta en lo que llevas, y se separa lo que puedes usar ya de lo que está en tu PPR. |
| **Mis impuestos** 🔧 | Declaración anual de asalariados: con tu constancia de sueldos estima si te sale a favor o a pagar. Registra deducciones con sus topes (médicos, colegiaturas, PPR, intereses de la casa…), dice cuánto más puedes poner en tu PPR y da seguimiento a la devolución. Avisos en abril y diciembre. **Hoja para tu declaración**: todo lo que pide el portal del SAT, renglón por renglón, y se lleva a Excel. **Traer una factura (XML)**: la lee en el teléfono, dice si es deducible y la anota como gasto y deducción, sin repetirla. |
| **Excel y lo del banco (CSV)** 🔧 | Exporta todos los movimientos para abrirlos en Excel. Importa el estado de cuenta del banco (fecha e importe, o cargo y abono; separador coma o punto y coma; fechas día/mes/año): muestra qué encontró antes de agregar, no repite lo que ya estaba y se puede deshacer. |
| **Respaldar mis datos** | Archivo con todos tus datos, con contraseña opcional (AES-256). Se guarda con el menú Compartir del teléfono. Recuperar reemplaza todo o no cambia nada. Si pasa una semana sin respaldo, lo recuerda en «Para hoy» y en Más. **Copia automática** (Android, empieza apagada): cada semana guarda una copia con contraseña en Documentos → Centavo de tu teléfono y conserva las últimas 4. |

Lo que sigue está en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md#roadmap).

## Desarrollo

Requisitos: Node 22.13 o más reciente. Para compilar las apps: Android Studio y, para iOS, una Mac con Xcode.

```bash
npm install        # instala dependencias y copia el motor SQLite para el navegador
npm run dev        # abre la app en el navegador (modo desarrollo, base en IndexedDB sin cifrar)
npm test           # pruebas de lógica y base de datos con SQLite real (node:sqlite)
npm run typecheck  # revisión de tipos
npm run build      # typecheck + compilación web en dist/
npm run android    # compila, sincroniza y abre el proyecto en Android Studio
npm run ios        # compila, sincroniza y abre el proyecto en Xcode
```

El modo navegador es solo para desarrollar: ahí la base no va cifrada, no hay avisos y el respaldo se descarga como archivo. La app que usan las personas es la nativa de Android o iOS. En el navegador conviene usar el tamaño de un teléfono (por ejemplo 390 × 844).

Sin Android Studio también se puede probar en un teléfono: GitHub Actions genera un APK de prueba en cada cambio ([cómo instalarlo y qué revisar](docs/PRUEBA-TELEFONO.md)).

## Estructura

```
src/
  main.tsx   punto de entrada: monta la app de React
  db/        conexión a SQLite (nativa y de pruebas), migraciones y datos iniciales
  money/     dinero en centavos: convertir y dar formato
  repos/     consultas SQL por tema: cuentas, categorías, movimientos, recibos, fijos, límites,
             metas, inversiones, patrimonio, impuestos, facturas, etiquetas, bienvenida,
             herramientas encendidas, predicción y ajustes
  bills/     fechas de vencimiento y avisos locales del teléfono (todos se programan en sync.ts)
  cards/     tarjetas: corte, fecha límite, pago sin intereses, meses sin intereses
  recurring/ fechas de pagos e ingresos fijos (cada mes, quincena, 14 días, semana o calendario propio)
  goals/     cálculos de metas: ritmo de ahorro, fecha estimada, crédito hipotecario
  tax/       tablas del SAT por año, cálculo y hoja de la declaración anual, avisos fiscales
  forecast/  predicción de gastos: promedios, temporadas, saldo día por día y su aviso
  wealth/    rendimiento al año de las inversiones (cálculo puro)
  csv/       leer y escribir CSV; exportar e importar movimientos
  cfdi/      leer facturas CFDI (XML) y proponer su deducción
  backup/    exportar, validar y recuperar respaldos; cifrado con contraseña
  i18n/      textos de la app (español de México)
  ui/        pantallas (ui/screens), menú (Layout), avisos breves (Toast), herramientas encendidas
             (ToolsContext), tamaño de letra (textSize), componentes compartidos y textos armados (*Text.ts)
android/     proyecto nativo de Android (Capacitor); la versión se sube en app/build.gradle
ios/         proyecto nativo de iOS (Capacitor)
docs/        guía de uso, arquitectura, guía del código y prueba en teléfono
.github/     CI (pruebas en cada PR) y generación del APK firmado
```

## Documentación

- [docs/GUIA-DE-USO.md](docs/GUIA-DE-USO.md): para quien usa la app. Primer día, rutina y casos de uso (llegar a
  fin de mes, salir de la tarjeta, ahorrar para la casa, invertir, PPR y Afore, devolución de impuestos).
- [docs/GUIA-DEL-CODIGO.md](docs/GUIA-DEL-CODIGO.md): por dónde empezar a leer el código y cómo viaja un gasto
  desde la pantalla hasta la base. Recomendada si es tu primera vez en el proyecto.
- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): decisiones, tablas, reglas de dominio y roadmap.
- [docs/PRUEBA-TELEFONO.md](docs/PRUEBA-TELEFONO.md): instalar el APK y qué revisar en un teléfono.
- Cada archivo de `src/` empieza con un comentario que dice para qué sirve, y las funciones que se usan desde
  otros archivos explican qué reciben y qué devuelven.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE)
