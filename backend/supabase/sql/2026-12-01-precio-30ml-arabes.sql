-- ─── MICHT Decants — Nuevo precio del decant de 30 ml en los ÁRABES (2026-12-01) ─
--
-- Pega TODO este archivo en Supabase → SQL Editor → Run. Se puede correr más de
-- una vez (siempre da el mismo resultado).
--
-- POR QUÉ: el 30 ml árabe se había puesto en 10 ml × 2.4 (ej. 10 ml a S/ 25 →
-- 30 ml a S/ 60), o sea S/ 15 menos que tres decants de 10 ml (S/ 75). Era
-- demasiado descuento: se perdía plata.
--
-- REGLA NUEVA (solo árabes):
--   30 ml = (precio del 10 ml × 3) − S/ 5, redondeado al múltiplo de 5 más cercano
--   · 10 ml S/ 25 → 30 ml S/ 70
--   · 10 ml S/ 27 → 30 ml S/ 75
--   · 10 ml S/ 29 → 30 ml S/ 80
--   · 10 ml S/ 45 → 30 ml S/ 130
--
-- Solo cambia los árabes que YA tienen 30 ml. No toca diseñador, nicho, enteros
-- ni otros tamaños. Si después cambias el precio del 10 ml de un perfume, ajusta
-- su 30 ml en el panel o vuelve a correr este archivo.
--
-- Mientras la tienda tenga el 30 ml oculto (HIDDEN_SIZES en data.js), este precio
-- queda guardado y se verá cuando lo vuelvas a activar.

-- ─── 1. Vista previa (no cambia nada) ──────────────────────────────────────────
SELECT id, brand, name,
       sizes ->> '10ml' AS precio_10ml,
       sizes ->> '30ml' AS precio_30ml_actual,
       round(((sizes ->> '10ml')::numeric * 3 - 5) / 5) * 5 AS precio_30ml_nuevo
FROM productos
WHERE type = 'arabe'
  AND sizes ? '30ml'
  AND coalesce(sizes ->> '10ml', '') ~ '^\d+(\.\d+)?$'
  AND (sizes ->> '10ml')::numeric > 0
ORDER BY brand, name;

-- ─── 2. Cambiar el precio ─────────────────────────────────────────────────────
UPDATE productos
SET sizes = sizes || jsonb_build_object('30ml',
      round(((sizes ->> '10ml')::numeric * 3 - 5) / 5) * 5)
WHERE type = 'arabe'
  AND sizes ? '30ml'
  AND coalesce(sizes ->> '10ml', '') ~ '^\d+(\.\d+)?$'
  AND (sizes ->> '10ml')::numeric > 0;

-- ─── 3. Comprobación: precios de 30 ml de los árabes ──────────────────────────
SELECT sizes ->> '10ml' AS precio_10ml, sizes ->> '30ml' AS precio_30ml, count(*) AS perfumes
FROM productos
WHERE type = 'arabe' AND sizes ? '30ml'
GROUP BY 1, 2
ORDER BY 1;
