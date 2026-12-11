# Cómo contribuir a Centavo

Gracias por ayudar. Estas reglas existen para que la app siga siendo segura, privada y fácil de usar.

## Reglas del proyecto

1. **Nada de red.** No se agregan llamadas a servidores, analíticas, reportes de errores, fuentes ni scripts externos.
2. **Dinero en centavos.** Importes como enteros (`Cents`); nunca `float` para dinero.
3. **Migraciones nuevas, nunca editadas.** Un cambio de esquema es una nueva entrada al final de `src/db/migrations.ts`.
4. **Dependencias justificadas.** Una librería nueva necesita explicar en el PR por qué no basta con código propio o APIs nativas.
5. **Accesible por defecto.** Botones de al menos 48 px (preferimos 64), texto de al menos 18 px, contraste alto, icono siempre con texto, nada que dependa solo del color o de gestos ocultos, y una forma de deshacer.
6. **Lenguaje llano.** Los textos van en `src/i18n/es-MX.ts`, escritos como habla la gente: "Gasté", no "Transacción".

## Flujo

1. Crea una rama desde `main`.
2. Agrega pruebas para la lógica nueva (`*.test.ts`). Las consultas se prueban con SQLite real.
3. Antes del PR: `npm run typecheck && npm test`.
4. Describe en el PR qué cambia para la persona que usa la app.

## Actualizar los datos fiscales cada año

Cada enero hay que agregar el nuevo ejercicio en `src/tax/tables.ts`: la tarifa anual del art. 152 LISR (Anexo 8 de la RMF), el valor de la UMA que publica el INEGI y los topes de colegiaturas. Anota la fuente en el comentario del archivo y agrega una prueba en `src/tax/calc.test.ts` con un cálculo hecho a mano.
