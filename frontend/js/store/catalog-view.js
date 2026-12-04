// ─── Búsqueda fuzzy (tolerante a errores de tipeo) ────────────────────────────

function normalizeStr(s) {
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, '').trim();
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
  return dp[m][n];
}

function fuzzyMatch(query, text) {
  const q = normalizeStr(query);
  const t = normalizeStr(text);
  if (!q) return true;
  if (t.includes(q)) return true;
  const qWords = q.split(/\s+/).filter(w => w.length >= 2);
  if (!qWords.length) return false;
  const tWords = t.split(/\s+/).filter(Boolean);
  // Todas las palabras del query deben encontrar coincidencia en el texto
  return qWords.every(qw => {
    if (tWords.some(tw => tw.includes(qw) || qw.includes(tw))) return true;
    // Tolerancia: 1 error en palabras cortas, 2 en largas
    const maxDist = qw.length <= 4 ? 1 : 2;
    return tWords.some(tw => levenshtein(qw, tw) <= maxDist);
  });
}

// ─── Estado del filtro avanzado ───────────────────────────────────────────────

// ─── Aromas: familias simples para filtrar ────────────────────────────────────
// La "familia olfativa" del catálogo tiene 35 variantes ("Aromático Acuático",
// "Acuático Aromático"…). Para el cliente se agrupan en aromas que entiende,
// mirando la familia y los 3 acordes principales de cada perfume.
const AROMAS = [
  { key: 'dulce',     label: 'Dulce',       icon: '🍯', words: ['dulce', 'vainill', 'caramel', 'cacao', 'miel', 'amielad', 'lacton', 'gourmand', 'coco'] },
  { key: 'fresco',    label: 'Fresco',      icon: '🌊', words: ['fresco', 'acuatic', 'marin', 'ozon', 'citric', 'verde', 'mineral'] },
  { key: 'amaderado', label: 'Amaderado',   icon: '🪵', words: ['amaderad', 'madera', 'oud', 'pachul', 'cedro', 'sandal'] },
  { key: 'floral',    label: 'Floral',      icon: '🌸', words: ['floral', 'rosa', 'jazmin', 'iris', 'atalcad'] },
  { key: 'especiado', label: 'Especiado',   icon: '🌶️', words: ['especiad', 'canela', 'pimienta'] },
  { key: 'frutal',    label: 'Frutal',      icon: '🍑', words: ['frut', 'tropical', 'acerezad', 'manzana'] },
  { key: 'oriental',  label: 'Ámbar y oriental', icon: '✨', words: ['oriental', 'ambar', 'ambarad', 'incienso'] },
  { key: 'intenso',   label: 'Cuero y oud', icon: '🔥', words: ['cuero', 'ahumad', 'tabaco', 'oud'] }
];
const _aromaCache = new WeakMap();
function productAromas(p) {
  if (_aromaCache.has(p)) return _aromaCache.get(p);
  const text = normalizeStr([p.olfFamily || '', ...(p.accords || []).slice(0, 3).map(a => a.name || '')].join(' '));
  const set = new Set(AROMAS.filter(a => a.words.some(w => text.includes(w))).map(a => a.key));
  _aromaCache.set(p, set);
  return set;
}

const Filter = {
  type:      'all',   // all | arabe | diseñador | nicho | entero
  gender:    'all',   // all | hombre | mujer | unisex   (hombre y mujer incluyen unisex)
  occasion:  'all',   // all | dia | noche
  aroma:     'all',   // all | clave de AROMAS
  search:    '',
  onlyFavorites: false,

  reset() { this.type = this.gender = this.occasion = this.aroma = 'all'; this.search = ''; this.onlyFavorites = false; },

  // `skip`: faceta a ignorar (para contar cuántos quedarían al elegir otra opción de ella)
  apply(products, skip = null) {
    return products.filter(p => {
      if (this.onlyFavorites && skip !== 'fav' && !Wishlist.has(p.id)) return false;
      if (skip !== 'type') {
        if (this.type === 'entero') {
          if (p.type !== 'entero' && !((p.enteroStock || 0) > 0)) return false;
        } else if (this.type !== 'all') {
          if (p.type !== this.type) return false;
        }
      }
      if (skip !== 'gender' && this.gender !== 'all') {
        if (this.gender === 'unisex' ? p.gender !== 'unisex' : (p.gender !== this.gender && p.gender !== 'unisex')) return false;
      }
      if (skip !== 'occasion' && this.occasion !== 'all' && p.occasion !== this.occasion && p.occasion !== 'ambas') return false;
      if (skip !== 'aroma' && this.aroma !== 'all' && !productAromas(p).has(this.aroma)) return false;
      if (this.search) {
        // Incluye el perfume famoso al que se parece: buscar "Sauvage" trae
        // también los árabes que se le parecen
        const fields = [p.name, p.brand, p.description || '', p.olfFamily || '', p.contentDescription || '',
                        p.dupeOf?.name || '', p.dupeOf?.brand || ''];
        const qLow   = this.search.toLowerCase();
        if (fields.some(f => f.toLowerCase().includes(qLow))) return true;
        return fields.some(f => fuzzyMatch(this.search, f));
      }
      return true;
    });
  },

  hasActiveFilters() {
    return this.type !== 'all' || this.gender !== 'all' ||
           this.occasion !== 'all' || this.aroma !== 'all' || !!this.search || this.onlyFavorites;
  },

  // Filtros del panel activos (para el número del botón "Filtros")
  panelCount() {
    return [this.gender, this.occasion, this.aroma].filter(v => v !== 'all').length + (this.onlyFavorites ? 1 : 0);
  }
};

// ─── Paginación ───────────────────────────────────────────────────────────────

const Pagination = {
  currentPage:    1,
  ITEMS_PER_PAGE: 12,
  // Con el catálogo agrupado por marca, dónde empieza cada página (índices);
  // null = páginas fijas de 12
  breaks:         null,

  reset()              { this.currentPage = 1; },
  totalPages(total)    { return this.breaks ? this.breaks.length : Math.ceil(total / this.ITEMS_PER_PAGE); },
  paginate(items)      {
    if (this.breaks) {
      const start = this.breaks[this.currentPage - 1] || 0;
      const end   = this.breaks[this.currentPage] ?? items.length;
      return items.slice(start, end);
    }
    const start = (this.currentPage - 1) * this.ITEMS_PER_PAGE;
    return items.slice(start, start + this.ITEMS_PER_PAGE);
  }
};

// ─── Catálogo agrupado por marca ──────────────────────────────────────────────
// En «Recomendados»: 1) los Populares (en «Todos», los de cada categoría:
// árabe, diseñador, nicho, enteros); 2) el resto, con los perfumes de una marca
// todos juntos (Dior, Dior, Dior… y luego Valentino…); 3) al final, todos los
// agotados, sin importar la marca. Las páginas se cortan en el cambio de marca:
// una página lleva hasta 16 perfumes para no partir una marca en dos. Solo
// una marca con más de 16 perfumes ocupa más de una página (en partes parejas).
const BRAND_ALIASES = { 'armaf odyssey': 'armaf' };   // misma casa, otro nombre
function brandKey(p) {
  const k = String(p?.brand || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return BRAND_ALIASES[k] || k;
}
function brandPageBreaks(items, keyOf = brandKey, max = 16, min = 8) {
  const starts = [0];
  let count = 0;
  for (let i = 0; i < items.length;) {
    const key = keyOf(items[i]);
    let j = i;
    while (j < items.length && keyOf(items[j]) === key) j++;
    const size = j - i;
    if (size <= max) {
      // La marca no entra completa en esta página: empieza en la siguiente
      if (count > 0 && count + size > max) { starts.push(i); count = 0; }
      count += size;
    } else {
      // Marca con más de 16 (Lattafa, Armaf…). Si la página va casi vacía,
      // empieza ahí y la llena; el resto va en páginas parejas (sin dejar un
      // perfume suelto en la página siguiente).
      let t = i;
      if (count > 0 && count < min) { t = i + (max - count); starts.push(t); }
      else if (count > 0) starts.push(i);
      const rest = j - t, parts = Math.ceil(rest / max), per = Math.ceil(rest / parts);
      for (let u = t + per; u < j; u += per) starts.push(u);
      count = rest - per * (parts - 1);
    }
    i = j;
  }
  return starts;
}

function renderPagination(current, total) {
  const container = document.getElementById('paginationControls');
  if (!container) return;
  if (total <= 1) { container.innerHTML = ''; return; }

  // Construir lista de páginas con puntos suspensivos
  const pages = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - current) <= 1) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…');
    }
  }

  container.innerHTML = `
    <nav class="pagination" aria-label="Páginas del catálogo">
      <button class="page-btn page-arrow" data-page="${current - 1}" ${current === 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
      ${pages.map(p => p === '…'
        ? `<span class="page-ellipsis">…</span>`
        : `<button class="page-btn ${p === current ? 'active' : ''}" data-page="${p}" aria-label="Página ${p}" ${p === current ? 'aria-current="page"' : ''}>${p}</button>`
      ).join('')}
      <button class="page-btn page-arrow" data-page="${current + 1}" ${current === total ? 'disabled' : ''} aria-label="Página siguiente">›</button>
    </nav>`;

  container.querySelectorAll('.page-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      Pagination.currentPage = parseInt(btn.dataset.page);
      renderProducts();
      // Esperar que GSAP procese las nuevas tarjetas antes de hacer scroll
      // (el MutationObserver de GSAP tiene 65ms de debounce)
      setTimeout(() => {
        const filtersEl  = document.getElementById('catalogToolbar');
        const bannerEl   = document.getElementById('catalogBanner');
        const productsEl = document.getElementById('productsGrid');
        // Scroll al primer elemento visible debajo de los filtros sticky
        const anchor = (bannerEl && bannerEl.offsetHeight > 0) ? bannerEl : productsEl;
        if (anchor) {
          const headerH  = 64;
          const filtersH = filtersEl ? filtersEl.offsetHeight : 0;
          window.scrollTo({ top: Math.max(0, anchor.offsetTop - headerH - filtersH), behavior: 'smooth' });
        }
      }, 90);
    });
  });
}

// ─── Helpers de producto ──────────────────────────────────────────────────────

// Precio "antes" de una talla si es una oferta real (mayor que el precio actual)
function sizeBeforePrice(p, size, price) {
  const before = parseFloat(p?.precioAntes?.[size]) || 0;
  return before > price && price > 0 ? before : 0;
}

// Precio "desde" de un producto (0 si aún no tiene precio)
function productMinPrice(p, asEntero = false) {
  if (asEntero) return p.enteroPrice > 0 ? p.enteroPrice : 0;
  const prices = Object.values(p.sizes || {}).filter(v => v > 0);
  if (p.type === 'entero' && p.enteroPrice > 0) return p.enteroPrice;
  return prices.length ? Math.min(...prices) : 0;
}

function productIsPurchasable(p) {
  return p.type === 'entero' ? p.inStock !== false : isDecantPurchasable(p);
}

// Nombre comparable para emparejar un perfume con el "Se parece a" de otro:
// sin tildes ni símbolos, sin lo que va entre paréntesis y sin la marca al
// inicio ("Creed Aventus" ≈ "Aventus", "The Most Wanted (Parfum)" ≈ "The Most Wanted").
// Se exige nombre y marca iguales: "Le Beau" NO es "Le Beau Le Parfum".
function _dupeKey(name, brand) {
  let n = normalizeStr(String(name || '').replace(/\([^)]*\)/g, ' ')).replace(/\s+/g, ' ');
  const b = normalizeStr(brand || '').replace(/\s+/g, ' ');
  if (b && n.startsWith(b + ' ')) n = n.slice(b.length + 1);
  return n && b ? `${b}|${n}` : '';
}

// Perfumes del catálogo que se parecen a `p` (ej. los árabes parecidos a Dior Sauvage)
function alternativesFor(p, all) {
  const key = _dupeKey(p.name, p.brand);
  if (!key) return [];
  return all.filter(x => x.id !== p.id && x.dupeOf?.name && _dupeKey(x.dupeOf.name, x.dupeOf.brand) === key);
}

// El perfume original del catálogo al que se parece `p` (si lo vendemos)
function originalFor(p, all) {
  if (!p.dupeOf?.name) return null;
  const key = _dupeKey(p.dupeOf.name, p.dupeOf.brand);
  return all.find(x => x.id !== p.id && _dupeKey(x.name, x.brand) === key) || null;
}

// Tarjeta pequeña (Descubre más, alternativas, vistos recientemente)
function productMiniCardHtml(p) {
  const min = productMinPrice(p);
  const img = p.imageUrl
    ? `<img src="${escapeAttr(p.imageUrl)}" alt="${escapeAttr(p.name)}" class="pd-mini-img" loading="lazy" onerror="this.style.display='none'">`
    : '';
  const soldOut = !productIsPurchasable(p);
  return `
    <button class="pd-mini-card ${soldOut ? 'pd-mini-soldout' : ''}" data-id="${p.id}" aria-label="Ver ${escapeAttr(p.name)}">
      <div class="pd-mini-img-wrap">${img}${soldOut ? '<span class="pd-mini-out">Agotado</span>' : ''}</div>
      <div class="pd-mini-info">
        <p class="pd-mini-brand">${sanitize(p.brand)}</p>
        <p class="pd-mini-name">${sanitize(p.name)}</p>
        ${min > 0 ? `<p class="pd-mini-price">${p.type === 'entero' ? '' : 'Desde '}S/ ${min}</p>` : ''}
      </div>
    </button>`;
}

// Cómo huele, de un vistazo: una barra con los colores de sus acordes
// principales (mismos colores que la ficha) y los nombres de los primeros.
function accordStripHtml(p, { bars = 5, names = 3 } = {}) {
  const top = (Array.isArray(p.accords) ? p.accords : [])
    .filter(a => a && a.name && a.pct > 0).slice(0, bars);
  if (!top.length) return '';
  const strip = top.map(a => `<span style="flex:${a.pct};background:${accordColor(a.name)}"></span>`).join('');
  const legend = top.slice(0, names).map(a =>
    `<span class="accord-legend-item"><i style="background:${accordColor(a.name)}"></i>${sanitize(a.name)}</span>`).join('');
  return `
    <div class="card-accords" title="Acordes: ${escapeAttr(top.map(a => a.name).join(', '))}">
      <div class="accord-strip" aria-hidden="true">${strip}</div>
      <div class="accord-legend">${legend}</div>
    </div>`;
}

function bindMiniCards(container) {
  container.querySelectorAll('.pd-mini-card').forEach(btn => {
    btn.addEventListener('click', () => openPdModal(parseInt(btn.dataset.id)));
  });
}

// Mensaje de WhatsApp para pedir aviso de un perfume agotado
function notifyWaUrl(p) {
  const text = `Hola, me interesa ${p.brand} – ${p.name}. ¿Me avisas cuando vuelva a estar disponible?`;
  return `https://wa.me/51917452643?text=${encodeURIComponent(text)}`;
}

// ─── Mostrar contenido sin que la página salte ───────────────────────────────
// Si algo aparece ARRIBA de donde el cliente está mirando (ej. los combos, que
// llegan después que el resto), todo lo de abajo se corre. El navegador no lo
// compensa siempre (en el celular falla; Safari no lo hace), así que se hace a
// mano: se deja quieta la sección que el cliente está leyendo (la que cruza una
// línea a 1/4 de lo visible). Si esa sección está arriba de lo que aparece (ej.
// el carrusel al entrar al Inicio) no se mueve nada; antes se usaba el catálogo
// como referencia y, con el Inicio nuevo, el carrusel se iba de la pantalla.
function revealKeepingPlace(show) {
  const root = document.documentElement;
  const headerH = document.querySelector('.header')?.offsetHeight || 64;
  const line = headerH + (window.innerHeight - headerH) / 4;
  const sections = [...document.querySelectorAll('.view-inicio, .view-catalogo')]
    .map(s => ({ s, r: s.getBoundingClientRect() })).filter(x => x.r.height > 0);
  const anchor = (sections.find(x => x.r.top <= line && x.r.bottom > line) || sections.find(x => x.r.top > line))?.s;
  const before = anchor ? anchor.getBoundingClientRect().top : 0;
  root.style.overflowAnchor = 'none';   // que el navegador no compense también (doble salto)
  show();
  if (anchor) {
    const delta = anchor.getBoundingClientRect().top - before;
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
  }
  requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
}

// ─── Orden del catálogo ───────────────────────────────────────────────────────

const Sort = {
  mode: 'relevance',   // relevance | price-asc | price-desc | new | popular
};

// ─── Render del catálogo ──────────────────────────────────────────────────────

let _allProducts = null;

function renderProducts() {
  const grid        = document.getElementById('productsGrid');
  const allFiltered = Filter.apply(_allProducts || Products.getAll());

  // Ordenar: siempre agotados al fondo; luego según "Ordenar por" (o, si hay
  // búsqueda y no eligió orden, por relevancia)
  const purch = p => isDecantPurchasable(p) && (p.type !== 'entero' || p.inStock);
  const asEntero = p => Filter.type === 'entero' && (p.enteroStock || 0) > 0 && p.type !== 'entero';
  let secondary = () => 0;
  if (Sort.mode === 'price-asc' || Sort.mode === 'price-desc') {
    const dir = Sort.mode === 'price-asc' ? 1 : -1;
    const price = p => productMinPrice(p, asEntero(p)) || (dir > 0 ? Infinity : 0);  // sin precio → al final
    secondary = (a, b) => (price(a) - price(b)) * dir;
  } else if (Sort.mode === 'new') {
    const t = p => new Date(p.date || 0).getTime() || 0;
    secondary = (a, b) => (t(b) - t(a)) || (b.id - a.id);
  } else if (Sort.mode === 'popular') {
    secondary = (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
  } else if (Filter.search) {
    const q = Filter.search.toLowerCase();
    const score = p => {
      const name  = (p.name  || '').toLowerCase();
      const brand = (p.brand || '').toLowerCase();
      const dupe  = (p.dupeOf?.name || '').toLowerCase();
      if (name === q)                  return 6;
      if (name.startsWith(q))          return 5;
      if (brand === q)                 return 4;
      if (name.includes(q))            return 3;
      if (dupe.includes(q))            return 2.5;  // se parece al perfume buscado
      if (brand.includes(q))           return 2;
      return 1; // fuzzy match
    };
    secondary = (a, b) => score(b) - score(a);
  }
  // «Recomendados» sin búsqueda: Populares (por categoría) → resto agrupado
  // por marca (A→Z) → todos los agotados al final (también por marca)
  const byBrand = Sort.mode === 'relevance' && !Filter.search;
  const TYPE_ORDER = { arabe: 0, 'diseñador': 1, nicho: 2, entero: 3 };
  const section = p => !purch(p) ? 2 : p.featured ? 0 : 1;   // 0 popular · 1 normal · 2 agotado
  const groupOf = p => {
    const sec = section(p);
    return sec === 0 ? 'pop:' + p.type : (sec === 1 ? 'b:' : 'x:') + brandKey(p);
  };
  if (byBrand) {
    const coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
    allFiltered.sort((a, b) => {
      const sa = section(a), sb = section(b);
      if (sa !== sb) return sa - sb;
      if (sa === 0) {
        const ta = TYPE_ORDER[a.type] ?? 9, tb = TYPE_ORDER[b.type] ?? 9;
        if (ta !== tb) return ta - tb;
      }
      const ka = brandKey(a), kb = brandKey(b);
      if (ka !== kb) return coll.compare(ka, kb);
      return coll.compare(a.name || '', b.name || '');
    });
  } else {
    allFiltered.sort((a, b) => {
      const aPurch = purch(a), bPurch = purch(b);
      if (aPurch !== bPurch) return aPurch ? -1 : 1;
      return secondary(a, b);
    });
  }
  Pagination.breaks = byBrand ? brandPageBreaks(allFiltered, groupOf) : null;
  const totalPages  = Pagination.totalPages(allFiltered.length);

  // Corregir página si excede el total
  if (Pagination.currentPage > totalPages && totalPages > 0) Pagination.currentPage = totalPages;

  const products = Pagination.paginate(allFiltered);

  // Actualizar el contador de resultados
  const countEl = document.getElementById('resultsCount');
  if (countEl) {
    const label = Filter.type === 'entero' ? 'producto' : 'perfume';
    countEl.textContent = `${allFiltered.length} ${label}${allFiltered.length !== 1 ? 's' : ''}`;
  }
  // Chips activos, número del botón "Filtros", conteos del panel y URL
  if (typeof syncFilterUI === 'function') syncFilterUI(allFiltered.length);

  // Mostrar/ocultar banner de Perfumes Enteros
  const banner = document.getElementById('catalogBanner');
  if (banner) banner.style.display = Filter.type === 'entero' ? 'block' : 'none';


  if (!allFiltered.length) {
    const hasSearch = !!Filter.search;
    const onlyFavEmpty = Filter.onlyFavorites && !hasSearch;
    grid.innerHTML = `
      <div class="no-results">
        <div style="font-size:2.5rem;margin-bottom:.75rem">${hasSearch ? '🔍' : onlyFavEmpty ? '🤍' : '✨'}</div>
        <p>${hasSearch
          ? `No encontramos ningún perfume para <strong style="color:var(--gold)">"${sanitize(Filter.search)}"</strong>.`
          : onlyFavEmpty
            ? 'Aún no guardaste ningún favorito. Toca el corazón ♡ en un perfume para guardarlo aquí.'
            : 'No se encontraron fragancias con esos filtros.'}</p>
        <button onclick="resetAllFilters()" class="btn-reset-filter">Limpiar filtros</button>
      </div>`;
    renderPagination(0, 0);
    return;
  }

  grid.innerHTML = products.map(p => {
    const showAsEntero = Filter.type === 'entero' && (p.enteroStock || 0) > 0 && p.type !== 'entero';
    const isEntero     = p.type === 'entero' || showAsEntero;
    const sizeValues   = showAsEntero ? [p.enteroPrice || 0] : Object.values(p.sizes || {});
    const positiveSizeValues = sizeValues.filter(v => v > 0);
    const minPrice     = positiveSizeValues.length ? Math.min(...positiveSizeValues) : 0;
    const genderIcon  = { hombre: '♂', mujer: '♀', unisex: '⚥' }[p.gender] || '';
    const occasionLbl = { dia: 'Día', noche: 'Noche', ambas: 'Día & Noche' }[p.occasion] || '';
    const typeInfo    = productTypeInfo(showAsEntero ? 'entero' : p.type);
    const typeLabel   = typeInfo.label;
    const typeBadge   = typeInfo.badge;


    const sizesHtml = showAsEntero
      ? (() => {
          const price  = p.enteroPrice || 0;
          const inCart = Cart.items.some(i => i.productId === p.id && i.size === 'Unidad');
          return `
      <button class="size-btn ${!p.inStock ? 'disabled' : ''} ${inCart ? 'selected' : ''}"
              data-id="${p.id}" data-size="Unidad" data-price="${price}"
              ${!p.inStock || price === 0 ? 'disabled aria-disabled="true"' : ''}>
        <span class="size-ml">Unidad</span>
        <span class="size-price">${price > 0 ? `S/${price}` : 'Consultar'}</span>
      </button>`;
        })()
      : Object.entries(p.sizes).map(([ml, price]) => {
          const inCart    = Cart.items.some(i => i.productId === p.id && i.size === ml);
          const noMl      = !bottleHasMl(p, ml);
          const disabledSize = !p.inStock || price === 0 || noMl;
          const before = sizeBeforePrice(p, ml, price);
          const priceDisplay = price > 0 ? `${before ? `<s class="size-before">S/${before}</s> ` : ''}S/${price}` : 'Consultar';
          return `
      <button class="size-btn ${disabledSize ? 'disabled' : ''} ${inCart ? 'selected' : ''}"
              data-id="${p.id}" data-size="${escapeAttr(ml)}" data-price="${price}"
              ${disabledSize ? 'disabled aria-disabled="true"' : ''}>
        <span class="size-ml">${sanitize(ml)}</span>
        <span class="size-price">${priceDisplay}</span>
      </button>`;
        }).join('');

    const imgHtml = p.imageUrl
      ? `<img src="${escapeAttr(p.imageUrl)}" alt="${escapeAttr(p.name)}" class="product-img" loading="lazy"
              onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`
      : '';

    const waConsultUrl = isEntero && minPrice === 0
      ? `https://wa.me/51917452643?text=${encodeURIComponent(`Hola, me interesa el perfume ${p.brand} – ${p.name}. ¿Cuál es el precio?`)}`
      : '';
    const maxOff = showAsEntero ? 0 : Math.max(0, ...Object.entries(p.sizes || {}).map(([ml, pr]) => {
      const b = sizeBeforePrice(p, ml, pr); return b ? Math.round((1 - pr / b) * 100) : 0;
    }));
    const priceHtml = minPrice > 0
      ? `<p class="price-from">${isEntero ? '' : 'Desde '}<strong>S/ ${minPrice}</strong>${maxOff ? ` <span class="price-off">-${maxOff}%</span>` : ''}</p>`
      : isEntero
        ? `<a class="btn-consultar-wa" href="${waConsultUrl}" target="_blank" rel="noopener noreferrer">💬 Consultar precio</a>`
        : `<p class="price-consultar">Consultar precio</p>`;

    // Badge NUEVO: si fue agregado en los últimos 30 días
    const isNew = isNewArrival(p);
    // Calcular estado real de disponibilidad (considera ml restante)
    const purchasable = isEntero ? p.inStock : isDecantPurchasable(p);
    // Stock restante: mostrar si queda poco (solo si todavía hay algo disponible)
    const lowMlWarn = !isEntero && p.bottleTotalMl > 0 && p.bottleRemainingMl > 0 && purchasable && p.bottleRemainingMl < 15
      ? `<div class="stock-low-tag">~${Math.round(p.bottleRemainingMl)}ml restantes</div>` : '';
    // Wishlist
    const isFav = Wishlist.has(p.id);

    return `
      <article class="product-card ${!purchasable ? 'out-of-stock' : ''} ${p.featured ? 'featured' : ''}">
        <div class="card-glow-overlay"></div>
        <div class="product-img-wrap">
          ${imgHtml}
          <div class="product-img-placeholder" ${p.imageUrl ? 'style="display:none"' : ''}>
            <svg viewBox="0 0 32 48" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">
              <rect x="10" y="0" width="12" height="4" rx="1"/>
              <path d="M8 4 C4 4 2 8 2 12 L2 44 C2 46 4 48 6 48 L26 48 C28 48 30 46 30 44 L30 12 C30 8 28 4 24 4 Z"/>
              <line x1="2" y1="14" x2="30" y2="14"/>
            </svg>
          </div>
          <div class="product-badges">
            <span class="badge-type ${typeBadge}">${typeLabel}</span>
            ${p.featured ? '<span class="badge-featured">⭐ Popular</span>' : ''}
            ${isNew ? '<span class="badge-new">NUEVO</span>' : ''}
          </div>
          ${!purchasable ? '<div class="out-badge">Agotado</div>' : ((p.type === 'entero' && p.stockQuantity === 1) || (showAsEntero && p.enteroStock === 1) ? '<div class="last-unit-badge">⚠ Última unidad</div>' : '')}
          ${lowMlWarn}
          ${p.olfFamily ? `<div class="olf-family-tag">${sanitize(p.olfFamily)}</div>` : ''}
          <button class="pd-open-btn" data-id="${p.id}" aria-label="Ver detalles de ${sanitize(p.name)}">Ver detalles →</button>
          <!-- Acciones flotantes -->
          <div class="card-float-actions">
            <button class="card-action-btn wishlist-btn ${isFav ? 'active' : ''}" data-id="${p.id}" aria-label="${isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}" title="${isFav ? 'Quitar favorito' : 'Guardar favorito'}">
              <svg viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
            </button>
            <button class="card-action-btn share-btn" data-id="${p.id}" data-name="${escapeAttr(p.brand + ' ' + p.name)}" aria-label="Compartir" title="Compartir perfume">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            </button>
          </div>
        </div>

        <div class="product-info">
          <div class="product-meta-row">
            <span class="product-brand">${sanitize(p.brand)}</span>
            <span class="product-gender" title="Género: ${sanitize(p.gender)}">${genderIcon}</span>
          </div>

          <h3 class="product-name"><button type="button" class="product-name-btn" data-id="${p.id}">${sanitize(p.name)}</button></h3>
          ${p.dupeOf?.name ? `<p class="product-dupe" title="Se parece a ${escapeAttr(p.dupeOf.name)}">Se parece a <strong>${sanitize(p.dupeOf.name)}</strong></p>` : ''}

          ${p.contentDescription ? `<p class="product-content-desc">${sanitize(p.contentDescription)}</p>` : ''}

          <div class="product-tags">
            ${occasionLbl ? `<span class="tag-occasion">${occasionLbl}</span>` : ''}
          </div>

          ${accordStripHtml(p)}

          <p class="product-desc">${sanitize(p.description)}</p>

          <div class="product-footer">
            ${priceHtml}
            <div class="sizes-row">${sizesHtml}</div>
            ${!purchasable && !waConsultUrl ? `<a class="btn-notify-wa" href="${notifyWaUrl(p)}" target="_blank" rel="noopener noreferrer">🔔 Avísame cuando vuelva</a>` : ''}
            <button class="btn-ver-detalle" data-id="${p.id}">
              Ver detalles
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12" aria-hidden="true"><path stroke-linecap="round" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  // Eventos: abrir la ficha (foto, nombre o "Ver detalles")
  grid.querySelectorAll('.pd-open-btn, .btn-ver-detalle, .product-name-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); openPdModal(parseInt(btn.dataset.id)); });
  });

  // Eventos: agregar al carrito
  grid.querySelectorAll('.size-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = parseInt(btn.dataset.id);
      const product = _allProducts?.find(p => p.id === pid) ?? Products.getById(pid);
      if (!product) return;
      Cart.add(product, btn.dataset.size, parseFloat(btn.dataset.price));
      btn.classList.add('added', 'selected');
      setTimeout(() => btn.classList.remove('added'), 700);
    });
  });

  // Eventos: wishlist
  grid.querySelectorAll('.wishlist-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const pid = parseInt(btn.dataset.id);
      const active = Wishlist.toggle(pid);
      btn.classList.toggle('active', active);
      btn.querySelector('svg').setAttribute('fill', active ? 'currentColor' : 'none');
      btn.setAttribute('aria-label', active ? 'Quitar de favoritos' : 'Agregar a favoritos');
      showCartToast(active ? '❤ Guardado en favoritos' : 'Quitado de favoritos');
      updateFavFilterBadge();
      // Si se está viendo "solo favoritos" y se quitó uno, sacarlo de la vista
      if (Filter.onlyFavorites && !active) renderProducts();
    });
  });

  // Eventos: compartir
  grid.querySelectorAll('.share-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      shareProduct(parseInt(btn.dataset.id), btn.dataset.name);
    });
  });

  renderPagination(Pagination.currentPage, totalPages);

}

// ─── Wishlist / Favoritos ─────────────────────────────────────────────────────

const Wishlist = {
  _key: 'micht_wishlist',
  _ids: null,

  _load() {
    if (this._ids) return;
    try { this._ids = new Set(JSON.parse(localStorage.getItem(this._key) || '[]')); }
    catch { this._ids = new Set(); }
  },
  _save() {
    try { localStorage.setItem(this._key, JSON.stringify([...this._ids])); } catch {}
  },

  has(id)     { this._load(); return this._ids.has(id); },
  toggle(id)  {
    this._load();
    this._ids.has(id) ? this._ids.delete(id) : this._ids.add(id);
    this._save();
    // Con sesión iniciada, los favoritos también se guardan en la cuenta
    if (typeof UserAuth !== 'undefined') UserAuth.queueFavoritesSave();
    return this._ids.has(id);
  },
  replaceAll(ids) { this._ids = new Set(ids); this._save(); },
  getAll()    { this._load(); return [...this._ids]; },
  count()     { this._load(); return this._ids.size; }
};

// Sincroniza el contador del botón "Favoritos" de la barra de filtros
function updateFavFilterBadge() {
  const badge = document.getElementById('favFilterCount');
  if (!badge) return;
  const n = Wishlist.count();
  badge.textContent = n;
  badge.style.display = n > 0 ? 'inline-block' : 'none';
}

// ─── Vistos recientemente ─────────────────────────────────────────────────────

const RecentlyViewed = {
  _key: 'micht_recent',
  MAX: 10,
  get() {
    try {
      const ids = JSON.parse(localStorage.getItem(this._key) || '[]');
      return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
    } catch { return []; }
  },
  add(id) {
    const ids = [id, ...this.get().filter(x => x !== id)].slice(0, this.MAX);
    try { localStorage.setItem(this._key, JSON.stringify(ids)); } catch {}
  },
  clear() { try { localStorage.removeItem(this._key); } catch {} }
};

// Fila de "Vistos recientemente" sobre el catálogo (desde 2 perfumes vistos)
function renderRecentlyViewed() {
  const wrap   = document.getElementById('recentStrip');
  const scroll = document.getElementById('recentScroll');
  if (!wrap || !scroll) return;
  const byId  = new Map((_allProducts || Products.getAll()).map(p => [p.id, p]));
  const items = RecentlyViewed.get().map(id => byId.get(id)).filter(Boolean);
  wrap.hidden = items.length < 2;
  if (wrap.hidden) { scroll.innerHTML = ''; return; }
  scroll.innerHTML = items.map(productMiniCardHtml).join('');
  bindMiniCards(scroll);
}

// ─── Dirección propia de cada perfume: /perfume/<slug>/ (js/shared/slugs.js) ──

let _slugMaps = null;
function _productSlugMaps() {
  if (!_slugMaps && _allProducts && typeof MichtSlugs !== 'undefined') _slugMaps = MichtSlugs.buildProductSlugs(_allProducts);
  return _slugMaps;
}
function productSlug(id)       { return _productSlugMaps()?.byId.get(id) || ''; }
function productIdFromSlug(sl) { return _productSlugMaps()?.bySlug.get(sl) ?? null; }
function productUrl(id) {
  const slug = productSlug(id);
  return slug ? `${location.origin}/perfume/${slug}/` : `${location.origin}/?p=${id}`;
}

// ─── Compartir perfume ────────────────────────────────────────────────────────

function shareProduct(id, name) {
  const url = productUrl(id);
  if (navigator.share) {
    navigator.share({ title: name, text: `Mira este perfume en MICHT Decants: ${name}`, url })
      .catch(() => {});
  } else {
    navigator.clipboard?.writeText(url).then(() => showCartToast('🔗 Link copiado al portapapeles'))
      .catch(() => {
        const ta = document.createElement('textarea');
        ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showCartToast('🔗 Link copiado al portapapeles');
      });
  }
}

// Abrir un perfume al cargar la página. Llega de tres formas:
//   · /perfume/<slug>/        página propia del perfume (window.__MICHT_PRODUCT_ID)
//   · /?perfume=<slug>        404.html, si el perfume es más nuevo que su página
//   · /?p=ID                  links compartidos antes de las páginas propias
(function handleShareLink() {
  const params = new URLSearchParams(location.search);
  const slug   = params.get('perfume');
  // Ojo: hay un perfume con id 0 (L'Immensité), así que nada de "if (pid)"
  let   pid    = Number.isInteger(window.__MICHT_PRODUCT_ID) ? window.__MICHT_PRODUCT_ID
               : params.has('p') ? parseInt(params.get('p')) : NaN;
  if (!slug && !Number.isInteger(pid)) return;
  // Esperar a que los productos carguen
  const tryOpen = setInterval(() => {
    if (typeof openPdModal === 'function' && _allProducts && _allProducts.length > 0) {
      clearInterval(tryOpen);
      if (slug) pid = productIdFromSlug(slug);
      // La entrada actual pasa a ser la pestaña Catálogo y el perfume se abre
      // encima: así "atrás" deja al cliente en la tienda en vez de sacarlo.
      params.delete('p');
      params.delete('perfume');
      const qs = params.toString();
      history.replaceState({ view: 'catalogo' }, '', '/' + (qs ? '?' + qs : '') + '#catalogo');
      applyStoreView('catalogo');
      if (Number.isInteger(pid)) openPdModal(pid);
    }
  }, 200);
  setTimeout(() => clearInterval(tryOpen), 6000);
})();

function resetAllFilters() {
  Filter.reset();
  Pagination.reset();
  // Los botones y chips se actualizan solos en syncFilterUI() (filters-ui.js)
  const search = document.getElementById('searchInput');
  if (search) search.value = '';
  const searchClear = document.getElementById('searchClearBtn');
  if (searchClear) searchClear.style.display = 'none';
  const box = document.getElementById('srch-suggestions');
  if (box) { box.innerHTML = ''; box.classList.remove('open'); }
  renderProducts();
}
