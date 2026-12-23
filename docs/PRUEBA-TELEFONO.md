# Probar Centavo en un teléfono Android

Cada cambio en `main` (y cada PR) genera un APK de prueba en GitHub Actions.

## Instalarlo

1. En GitHub, abre **Actions → APK de Android**, elige la ejecución más reciente en verde y baja
   **centavo-apk** (viene en un .zip).
2. Pasa el `.apk` al teléfono (cable, memoria o tu correo) y ábrelo. Android pedirá permitir
   "instalar apps de esta fuente": acéptalo solo para esto.
3. Si tenías una versión anterior de prueba, la nueva se instala encima y conserva los datos.

El APK se firma siempre con la misma llave, guardada en los secretos del repositorio
(`CENTAVO_KEYSTORE_BASE64`, `CENTAVO_KEYSTORE_PASSWORD`, `CENTAVO_KEY_ALIAS`, `CENTAVO_KEY_PASSWORD`),
así que cada versión nueva se instala encima y conserva los datos. La llave nunca está en el código.
Si el archivo termina en `-depuracion.apk`, no había llave (por ejemplo, en un PR de otra persona):
sirve para revisar, pero no se instala encima de la versión firmada.

Android solo deja actualizar una app si la nueva viene firmada con la misma llave. Si alguna vez
sale "No se instaló la app": haz un respaldo, desinstala, instala la nueva y recupera el respaldo.

## Qué revisar (unos 20 minutos)

Marca cada punto; si no sabes qué hace una función, [la guía de uso](GUIA-DE-USO.md) la explica. Si algo falla, anota el modelo del teléfono y la versión de Android.

**Arranque y datos**

- [ ] Abre sin conexión: activa el modo avión antes de abrirla por primera vez.
- [ ] Sale la bienvenida: «¿Para qué quieres usar Centavo?» y «¿Cuánto traes hoy?» (más la meta si marcaste ahorrar). Al terminar, «Anotar lo último que compré» abre Gasté. Lo que marcaste enciende sus herramientas en Más → Más herramientas.
- [ ] Con solo la cuenta de efectivo, tras 3 gastos Inicio sugiere en «Para hoy» agregar banco, tarjeta o sueldo; «No, gracias» la quita para siempre.
- [ ] Más → Tamaño de letra → Chico, Normal y Grande: toda la app cambia al momento y se queda así al cerrar y abrir.
- [ ] Con una cuenta de $1,000,000 o más y letra Grande: Inicio, Mis cuentas, Mis gastos, Mis movimientos y la tarjeta
      se ven completos, sin cifras cortadas ni que la pantalla se mueva de lado.
- [ ] Inicio muestra una sola cifra grande (lo que tienes hoy), los botones Gasté y Me llegó dinero, y el menú de abajo con 4 secciones: Inicio, Mis gastos, Mis recibos y Más. Al entrar a Mis cuentas, el menú marca Más.
- [ ] Con un recibo que vence en unos días, Inicio muestra «Para hoy» con el recibo y un botón Pagar; sin pendientes, esa sección no aparece.
- [ ] Empezando de cero, Más solo muestra Mis cuentas, Pagos e ingresos fijos, Mis categorías, Respaldar mis datos, Más herramientas y los ajustes de privacidad, recordatorio, letra, claro u oscuro, animaciones y sonidos. Al encender Mis metas en Más herramientas, aparece en Más; al apagarla, desaparece y la meta sigue guardada.
- [ ] Con Mis impuestos apagada no se programan los avisos de abril y diciembre.
- [ ] En Gasté, con dos cuentas, se ve «Pagaste con» y la cuenta; al tocarla se abren las opciones ahí mismo y al elegir se cierran; dónde fue, dividir y etiqueta aparecen al tocar «Más opciones».
- [ ] Las cantidades sin centavos se ven sin «.00» ($150); con centavos se ven completas ($85.50).
- [ ] Registra un gasto: sale un aviso breve abajo («Gasto guardado», con Deshacer) que no tapa el botón de guardar y se va solo en unos segundos.
- [ ] En Gasté, con el teclado abierto, el menú de abajo desaparece y se alcanza a ver al menos una fila de categorías; al cerrar el teclado, regresa.
- [ ] Anota un gasto con «Ayer»: el aviso dice «ayer» y en Mis movimientos sale bajo "Ayer". El siguiente vuelve a empezar en Hoy.
- [ ] En Pasar dinero elige de dónde sale: se abre solo «Llega a». «Intercambiar» las voltea. Con 7 cuentas o más salen 4 y «Ver todas mis cuentas», por tipo; las que más usas van primero.
- [ ] Paga un recibo con otra cuenta: la próxima vez ya propone esa.
- [ ] Paga con otra cuenta: el siguiente gasto ya empieza en esa cuenta.
- [ ] En Gasté escribe una cantidad y toca «Agregar otra»: al guardar la categoría regresas con la cantidad puesta y la nueva elegida.
- [ ] Con el teléfono en modo oscuro, la app abre en oscuro sin destello blanco, y la hora y la batería se leen arriba. En Más → Claro u oscuro se puede elegir otro, y se queda así al cerrar y abrir.
- [ ] Al abrir, las cantidades salen como «$••••». El ojo de arriba las muestra en toda la app y otra vez las oculta. Muéstralas, sal a otra app y regresa: están ocultas. En la vista de apps recientes, revisa si se alcanzan a ver.
- [ ] Más → Ocultar cantidades al abrir, apagado: la app abre con las cantidades a la vista y se queda así al cerrar y abrir.
- [ ] Con ese ajuste encendido, el aviso para pagar la tarjeta no dice cuánto.
- [ ] Más → Pedir huella o PIN al abrir: el teléfono pide la huella o el PIN antes de encenderlo. Cierra la app y ábrela: pide
      la huella; si cancelas, sale «Centavo está bloqueado» con el botón Desbloquear. Escribe algo en Gasté, sal más de un
      minuto y regresa: la pide otra vez y lo escrito sigue ahí. En la vista de recientes no se ve la pantalla (Android 13 o más nuevo).
- [ ] Deja presionado el ícono de Centavo: sale «Gasté» y abre esa pantalla, con la app cerrada y con la app abierta. «Atrás» lleva a Inicio.
- [ ] Mis movimientos → Buscar: escribe una tienda sin acentos y salen los gastos de todos los meses; «Solo» y el mes deja nada más ese.
- [ ] Suena un tono suave al guardar y otro al Deshacer, sin cortar la música que estés oyendo. En Más → Sonidos se apagan.
- [ ] Deja la app abierta de un día para otro: al volver, Inicio y «Para hoy» ya son del día nuevo.
- [ ] Registra un gasto, cierra la app por completo (quítala de recientes) y vuelve a abrir: el gasto sigue ahí.
- [ ] En Ajustes de Android → Apps → Centavo → Permisos: **no** aparece Internet ni "Red".

**Avisos**

- [ ] Agrega un recibo que venza mañana: la app pide permiso de notificaciones.
- [ ] Con la fecha del teléfono adelantada al día del aviso (o esperando), llega la notificación.
- [ ] Reinicia el teléfono: el aviso sigue programado.
- [ ] Más → Recordarme anotar mis gastos, con una hora dentro de unos minutos y sin haber anotado nada hoy: llega «¿Gastaste
      algo hoy?» y al tocarlo se abre Gasté. Anota un gasto antes de la hora: ese día ya no llega.

**Respaldo y CSV**

- [ ] Más → Respaldar mis datos con contraseña: se abre el menú Compartir; guárdalo en Archivos o Drive.
- [ ] Borra los datos de la app (Ajustes → Apps → Centavo → Almacenamiento → Borrar datos),
      abre de nuevo y recupera el respaldo con la contraseña: todo regresa.
- [ ] En Respaldar mis datos enciende la copia automática con una contraseña: dice «La última copia es de hoy» y el archivo está
      en Documentos → Centavo. Recupéralo con «Elegir archivo de respaldo» y esa contraseña.
- [ ] Con Excel y lo del banco encendida (Más → Más herramientas), en Más → Excel y lo del banco: exportar abre el
      menú Compartir; importar abre el selector de archivos.

**Base cifrada**

- [ ] Con un explorador de archivos o `adb`, el archivo de la base en
      `/data/data/mx.centavo.app/databases/` no se puede abrir como SQLite (está cifrado).
      Solo si tienes un teléfono de pruebas con acceso de depuración.

**Tarjetas y predicción**

- [ ] En Más → Mis cuentas, agrega una tarjeta con su deuda de hoy, día de corte y día de pago: "Mi tarjeta" dice cuánto pagar y para cuándo.
- [ ] Con 2 meses de datos o más, en Inicio → Este mes sale "Si sigues así, a fin de mes…"; al tocar "¿Por qué?" se ve la cuenta y el día por día. Con menos, no sale (si la enciendes en Más → Más herramientas, se ve en Más → ¿Cómo voy a terminar el mes?).
- [ ] Agrega un ingreso fijo con «En las fechas que yo diga»: escribe una fecha, toca «Llenar el año cada 14 días», cambia
      una y guarda. En la lista, «Siguiente» dice la primera fecha que falta.
- [ ] Agrega un pago fijo más grande de lo que tienes: Inicio dice en «Para hoy» "Ojo: el … no te alcanza" y, dos días
      antes, llega la notificación.

**Inversiones y retiro** (con Inversiones y Afore encendida en Más → Más herramientas)

- [ ] Más → Mis cuentas → Agregar una cuenta → Inversión → CETES, con lo que has puesto y lo que vale hoy: aparece en
      "Tus inversiones" con su ganancia, y **no** suma a "Tienes en efectivo y bancos".
- [ ] En la inversión, "Meter más dinero" desde el banco: suben lo puesto y lo que vale; la ganancia no cambia.
- [ ] Una inversión con "¿Desde cuándo la tienes?" de hace más de 3 meses dice "Rinde cerca de … % al año".
- [ ] En una meta (con Mis metas encendida), "Ligar una inversión": lo que llevas sube con lo que vale; con un PPR en la meta de casa sale el aviso de impuestos.
- [ ] Agrega tu Afore con su saldo: aparece aparte, sin ganancia ni rendimiento.
- [ ] Más → Lo que tengo y lo que debo: el total es efectivo y bancos + inversiones + Afore y PPR + Infonavit − tarjetas.

**Impuestos** (con Mis impuestos encendida)

- [ ] Pasa dinero a tu PPR o Afore: en Mis impuestos sale "Anotar … como deducción".
- [ ] Más → Mis impuestos → Traer una factura (XML): se abre el selector de archivos y una factura médica con tu RFC se
      anota como gasto y deducción. Traerla otra vez avisa que ya la habías anotado.
- [ ] Más → Mis impuestos → Hoja para tu declaración → "Llevar la hoja a Excel" abre el menú Compartir.

**Uso**

- [ ] Mis gastos → Ver todos mis movimientos: lo de hoy sale bajo "Hoy"; al tocar un gasto se ven sus detalles y se puede borrar y deshacer. Una transferencia sale en una sola línea.
- [ ] En Mis movimientos, toca un gasto → Editar: cambia la cantidad y el día, guarda, y al regresar se ve corregido con el aviso y Deshacer. El selector de fecha del teléfono se abre bien.
- [ ] Mis movimientos: al bajar, el nombre del día se queda arriba; al final del mes, «◀ Ver noviembre» lleva al mes anterior.
- [ ] Mis movimientos → Buscar → elige una cuenta y cierra: debajo del total sale «💳 BBVA ✕» y la ✕ lo quita.
- [ ] Mis gastos → toca una categoría: se abre, y "Ver estos gastos" abre Mis movimientos ya filtrado.
- [ ] El gesto de regresar (deslizar desde la orilla) vuelve a la pantalla anterior y no cierra la app.
- [ ] Letras y botones se leen bien con el tamaño de letra del sistema en "Grande", también con Más → Tamaño de letra en
      "Grande" (el botón de guardar de Gasté y el menú no se enciman).
- [ ] TalkBack lee los botones con su texto.
