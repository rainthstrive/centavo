# Probar Centavo en un teléfono Android

Cada cambio en `main` (y cada PR) genera un APK de prueba en GitHub Actions.

## Instalarlo

1. En GitHub, abre **Actions → APK de Android**, elige la ejecución más reciente en verde y baja
   **centavo-apk-prueba** (viene en un .zip).
2. Pasa el `.apk` al teléfono (cable, memoria o tu correo) y ábrelo. Android pedirá permitir
   "instalar apps de esta fuente": acéptalo solo para esto.
3. Si tenías una versión anterior de prueba, la nueva se instala encima y conserva los datos.

Es un APK de **prueba**: está firmado con la llave de depuración, no con la llave de publicación.
Para uso diario conviene esperar la versión firmada.

## Qué revisar (unos 15 minutos)

Marca cada punto. Si algo falla, anota el modelo del teléfono y la versión de Android.

**Arranque y datos**

- [ ] Abre sin conexión: activa el modo avión antes de abrirla por primera vez.
- [ ] Sale la bienvenida; contesta los tres pasos.
- [ ] Registra un gasto, cierra la app por completo (quítala de recientes) y vuelve a abrir: el gasto sigue ahí.
- [ ] En Ajustes de Android → Apps → Centavo → Permisos: **no** aparece Internet ni "Red".

**Avisos**

- [ ] Agrega un recibo que venza mañana: la app pide permiso de notificaciones.
- [ ] Con la fecha del teléfono adelantada al día del aviso (o esperando), llega la notificación.
- [ ] Reinicia el teléfono: el aviso sigue programado.

**Respaldo y CSV**

- [ ] Respaldar mis datos con contraseña: se abre el menú Compartir; guárdalo en Archivos o Drive.
- [ ] Borra los datos de la app (Ajustes → Apps → Centavo → Almacenamiento → Borrar datos),
      abre de nuevo y recupera el respaldo con la contraseña: todo regresa.
- [ ] Hoja de cálculo (CSV): exportar abre el menú Compartir; importar abre el selector de archivos.

**Base cifrada**

- [ ] Con un explorador de archivos o `adb`, el archivo de la base en
      `/data/data/mx.centavo.app/databases/` no se puede abrir como SQLite (está cifrado).
      Solo si tienes un teléfono de pruebas con acceso de depuración.

**Uso**

- [ ] Letras y botones se leen bien con el tamaño de letra del sistema en "Grande".
- [ ] TalkBack lee los botones con su texto.
