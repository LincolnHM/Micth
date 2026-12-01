# Cambios a la base de datos (Supabase)

> Esta carpeta es **privada**: vive en `backend/` y el deploy no la publica. Cómo se crearon las tablas base: `../schema-reference.sql`.

Cada archivo se pega completo en **Supabase → SQL Editor → Run**. Van en orden de fecha. La mayoría se puede volver a correr sin problema (usan `IF NOT EXISTS`, `OR REPLACE`…), pero lee la cabecera del archivo antes de correr uno viejo.

| Archivo | Qué hace |
|---|---|
| `2026-08-02-security-fixes.sql` | Base de seguridad: solo el admin real puede leer/editar pedidos y productos; tabla y función para limitar pedidos por IP. |
| `2026-08-02b-site-settings.sql` | Tabla `site_settings` (campañas por fechas y anuncio de bienvenida). |
| `2026-08-04-cerrar-insert-directo.sql` | ⚠️ **No correr** hasta que la Edge Function `create-order` esté desplegada y probada: cierra el insert directo en `pedidos` y sin la función nadie podría comprar. |
| `2026-08-04b-ocultar-cost-price.sql` | Oculta tu costo de compra (`cost_price`) del catálogo público. |
| `2026-08-08-reabrir-insert-pedidos.sql` | Reabre el insert en `pedidos` (arregla "new row violates row-level security"). |
| `2026-09-08-accords.sql` | Columna `accords` (barras de acordes en la ficha del perfume). |
| `2026-09-08b-tamano-2ml.sql` | Agrega la talla 2ml a los perfumes. **Reemplazado por** `08c` (más robusto, por ID). |
| `2026-09-08c-tamano-2ml-fix.sql` | Igual que `08b`, pero por ID de perfume. |
| `2026-09-08d-diagnostico-2ml.sql` | Solo consulta (no cambia nada): busca a quién le faltó el 2ml. |
| `2026-09-08e-insertar-3-faltantes.sql` | Inserta 3 perfumes que no llegaron a Supabase. **Reemplazado por** `09b`. |
| `2026-09-09-galeria-fotos.sql` | Tabla `galeria_fotos` y bucket `galeria` (fotos de envíos y clientes). |
| `2026-09-09b-forzar-2ml-tres-perfumes.sql` | Crea/fuerza esos 3 perfumes con su 2ml. |
| `2026-09-09c-stock-entero-para-decants.sql` | Columna `entero_stock` (frascos enteros de un perfume que también se vende en decant). |
| `2026-09-12-dupe-of.sql` | Columna `dupe_of` (tarjeta "Se parece a") y sus datos. |
| `2026-09-22-combos.sql` | Tabla `combos` (2–3 perfumes + precio por talla + foto). **Vuelve a correrlo** si ya lo habías corrido antes: agrega las columnas `prices` e `image_url`. |
| `2026-09-23-solo-admin-gastos-y-perfiles.sql` | Seguridad: `gastos` y `perfiles_usuarios` dejan de ser accesibles para cualquier cliente logueado; solo el admin ve todo. Léelo y córrelo cuando puedas (cierra sesión y vuelve a entrar en el panel después). |
| `2026-09-23-validar-pedidos.sql` | **Seguridad (importante).** Un guardia dentro de la base revisa cada pedido de la web: precios reales del catálogo, total correcto, estado siempre "pendiente", sin código en los textos, máx. 8 pedidos/minuto por IP. Reemplaza la necesidad de desplegar la Edge Function. Probado en PostgreSQL real. |
| `2026-09-23-proteger-perfiles.sql` | **Seguridad.** Un cliente ya no puede volver a activar su 10 % de primera compra ni cambiarse el DNI para leer pedidos ajenos. |
| `2026-09-23-acordes-de-todos-los-perfumes.sql` | Carga los acordes principales (barras de colores) de los 106 perfumes: la columna existe pero estaba vacía. Solo rellena los vacíos, no pisa los que edites en el panel. |
| `2026-09-26b-categoria-nicho.sql` | Pasa Creed Aventus y Erba Pura a la nueva categoría **Nicho** (filtro propio en la tienda). También se puede hacer desde el panel: Editar perfume → Tipo → Nicho. |
| `2026-09-26c-precio-antes.sql` | Columna `precio_antes`: en el panel cada talla tiene "Antes S/"; si es mayor que el precio, la tienda lo muestra tachado con el % de descuento. Solo visual: se cobra el precio de la talla. |
| `2026-09-26-favoritos-en-cuenta.sql` | Columna `favoritos` en `perfiles_usuarios`: los ♡ del cliente se guardan en su cuenta y aparecen en cualquier celular donde entre. Sin correrlo, los favoritos siguen solo en el navegador. |
| `2026-09-23-validar-pedidos.sql` *(actualizado 2026-09-26)* | Ahora también acepta el tipo de entrega "delivery" (Soritor). Volver a pegarlo es **opcional**: con la versión anterior el panel igual reconoce esos pedidos. |
| `2026-10-19-pagos-por-pedido.sql` | Columna `payments` en `pedidos`: cada pago del pedido por separado (adelanto + saldo, o parte Yape y parte efectivo) y el estado **Separado**. La tienda no puede mandar pagos: un guardia los vacía en cada pedido que llega de un visitante. Sin correrlo, el panel solo deja marcar "Pagado" completo con un método. |
| `2026-10-25-talla-30ml.sql` | **Nueva talla 30 ml.** Agrega el decant de 30 ml a cada perfume árabe, de diseñador y nicho, con precio sugerido a partir del de 10 ml (árabe ×2.4, diseñador/nicho ×2.6, redondeado). Primero muestra la vista previa. No toca los que ya tengan 30 ml ni los enteros. Ajusta luego en el panel → Precios. |
| `2026-10-27-envios-shalom.sql` | Tabla `pedidos_shalom` (solo el admin la lee): N° de orden, código y clave de Shalom de cada pedido de envío, y cuándo se le mandaron al cliente por WhatsApp. Sin correrlo, el panel no deja guardar esos datos. |
| `2026-11-02-vendedoras.sql` | **Vendedoras.** Acceso limitado al panel: registran sus ventas (precio del catálogo, sin descuentos, quedan "Pagado" y descuentan stock), ven solo sus pedidos, el stock y cuánto deben entregarte; pueden anular una venta suya mientras no la toques. Pide antes `validar-pedidos`, `pagos-por-pedido` y `stock-entero`. Para agregar una (crea su cuenta con correo y contraseña): `SELECT crear_vendedora('correo', 'contraseña', 'Nombre');` — volver a correrla le cambia la contraseña. Probado en PostgreSQL 16. |
| `2026-11-03-trabajadores.sql` | **Trabajadores.** Para la sección Trabajadores del panel: teléfono y meta del mes de cada trabajadora, ver su correo y último ingreso, agregar trabajadoras y cambiarles la contraseña desde el panel (solo la administradora), y la base rechaza ventas de una trabajadora pausada. Pide antes `2026-11-02-vendedoras.sql`. Probado en PostgreSQL 16. |
| `2026-11-04-club-micht.sql` | **Club MICHT (tarjetas Golden y Black).** Cada pedido pagado de la página hecho por un cliente con su sesión iniciada suma 1 huellita (S/ 15–59.99 → Golden, desde S/ 60 → Black; máximo 1 por día; +1 de bienvenida en su primera compra). Con 9, su pedido 10 lleva un 5 ml gratis que la base revisa y agrega a S/ 0 (Golden: árabe; Black: árabe o diseñador, sin nicho, L'Immensité ni Sauvage Elixir). Al cancelar un pedido sus huellitas se quitan solas. Pide antes `validar-pedidos`. Sin este archivo, la tienda y el panel esconden el Club. Probado en PostgreSQL 16. |
| `2026-11-28-notas-corregidas.sql` | **Notas reales de 25 perfumes** (Khamrah, Eclaire, Delilah, 9PM, la línea Hawas, Nitro, Bharara King y otros): salida, corazón, fondo y familia olfativa, revisadas con la marca, tiendas y bases de perfumes. Incluye los frascos enteros y sets. La descripción solo se cambia si sigue igual a la original (si la editaste en el panel, no se toca). No toca precios ni stock. Probado en PostgreSQL 16. |
| `2026-12-01-precio-30ml-arabes.sql` | **Precio del 30 ml en los árabes:** (10 ml × 3) − S/ 5, redondeado a múltiplos de 5 (10 ml S/ 25 → 30 ml S/ 70; antes S/ 60). Solo los árabes que ya tienen 30 ml; no toca diseñador ni nicho. Primero muestra la vista previa. Probado en PostgreSQL 16. |

## Qué correr ahora (2026-09-23), en este orden

1. `2026-09-23-validar-pedidos.sql` → luego haz **un pedido de prueba** desde la tienda y confirma que llega al panel con el total correcto. (Si algo saliera mal: `DROP TRIGGER IF EXISTS trg_validar_pedido ON pedidos;`)
2. `2026-09-23-proteger-perfiles.sql`
3. `2026-09-23-solo-admin-gastos-y-perfiles.sql` → después cierra sesión y vuelve a entrar en el panel.
4. `2026-09-23-acordes-de-todos-los-perfumes.sql`

Con el paso 1 **ya no necesitas** desplegar la Edge Function ni correr `2026-08-04-cerrar-insert-directo.sql`.

## Nuevo (2026-09-26)

5. `2026-09-26-favoritos-en-cuenta.sql` → favoritos guardados en la cuenta del cliente.
6. `2026-09-26b-categoria-nicho.sql` → Creed Aventus y Erba Pura pasan a Nicho.
7. `2026-09-26c-precio-antes.sql` → precios tachados (ofertas) por talla.

## Nuevo (2026-10-19)

8. `2026-10-19-pagos-por-pedido.sql` → adelantos (pedido "Separado") y pagos divididos Yape + efectivo. Después, haz un pedido de prueba desde la tienda y confirma que llega al panel.

## Nuevo (2026-10-27)

9. `2026-10-27-envios-shalom.sql` → datos de Shalom (N° de orden, código, clave) por pedido y botón para mandárselos al cliente por WhatsApp cuando ya pagó.

## Cómo saber si uno ya está aplicado

En SQL Editor: `select column_name from information_schema.columns where table_name = 'productos';` muestra las columnas que tiene la tabla. Si al guardar en el panel aparece un error que menciona `PGRST204` o "columna", falta correr el SQL de esa columna.

## Nuevo (2026-11-28)

10. `2026-11-28-notas-corregidas.sql` → corrige las notas de 25 perfumes que no coincidían con el perfume real. Al final muestra la lista para que confirmes los cambios. La ficha de cada perfume se actualiza al instante; las páginas de cada perfume para Google, en la siguiente publicación.

## Nuevo (2026-12-01)

11. `2026-12-01-precio-30ml-arabes.sql` → sube el 30 ml árabe a «tres de 10 ml menos S/ 5». La tienda tiene el 30 ml oculto por ahora (no hay frascos); el precio queda listo para cuando se reactive.
