/* ================== Desguaces Soliva · app.js ================== */
/* Catálogo de recambios. Diseñado para 170k+ piezas sin backend.        */

const CONFIG = {
  // Número de WhatsApp en formato internacional sin '+', espacios ni guiones
  whatsappNumber: "34649903695",

  // Compra online: el botón «Comprar» lleva a la ficha de la pieza en Red Desguace
  // (pago seguro y envío). Se localiza por socio + referencia.
  reddesguaceSocio: "f6847540-9195-4f76-9d0f-b3b0883c52fc",

  metaUrl:       "data/meta.json",
  firstUrl:      "data/index/first.json",
  indexUrl:      "data/index/all.json",
  vehiculosUrl:  "data/vehiculos.json",
  familyUrl:     fam => `data/familias/${slug(fam)}.json`,

  pageSize: 15,        // piezas por "página" en el grid
  searchDebounce: 200, // ms
};

/* ---------- estado global ---------- */
const state = {
  meta: null,            // {families, brands, modelsByBrand, yearMin, yearMax, ...}
  index: null,           // {cols, families, brands, rows: [...]}
  vehiculos: null,       // {codvehiculo: {ma,mo,ver,...}}  — carga diferida (1ª ficha)
  vehiculosPromise: null,// promesa en curso para evitar descargas duplicadas
  filtered: [],          // array de fila-índice (no de objetos) que cumple los filtros
  pageShown: 0,
  filters: {
    q: "",
    family: "",
    brand: "",
    model: "",
    y0: null,
    y1: null,
  },
  sort: "newest",
  familyCache: new Map(), // familia -> array de piezas completas
};

/* ---------- utilidades ---------- */
function slug(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "otros";
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, ch =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
const IVA = 0.21; // IVA estándar 21 %

/* ============ Thumbs R2 (2026-07-22) ============
   Índice { refid: "socio/hash" } generado a diario en el VPS y servido
   por la CDN de Cloudflare. Las tarjetas del grid usan el thumb WebP de
   ~12 KB de R2; si una ref no está en el índice (o falla), se cae a la
   foto original de Metasync. La ficha (modal) sigue usando Metasync. */
const THUMBS_URL  = "https://fotos.reddesguaces.com/indices/thumbs.json";
const THUMBS_BASE = "https://fotos.reddesguaces.com/piezas/";
let THUMBS = null;

fetch(THUMBS_URL)
  .then(r => (r.ok ? r.json() : null))
  .then(idx => {
    if (!idx) return;
    THUMBS = idx;
    // Mejora tardía: si el índice llega después del primer render,
    // cambia a R2 las tarjetas que aún no han terminado de cargar.
    document.querySelectorAll("img[data-ref]").forEach(img => {
      if (img.complete && img.naturalWidth > 0) return;
      const t = thumbR2(img.dataset.ref);
      if (t && img.src !== t) img.src = t;
    });
  })
  .catch(() => {});

function thumbR2(ref) {
  if (!THUMBS) return null;
  const ruta = THUMBS[String(ref)];
  return ruta ? `${THUMBS_BASE}${ruta}_thumb.webp` : null;
}


function formatPrice(n) {
  if (!n || n <= 0) return "Consultar";
  return new Intl.NumberFormat("es-ES", {
    style: "currency", currency: "EUR", maximumFractionDigits: 2,
  }).format(n);
}

// Devuelve {sinIva, iva, conIva} todos como string formateado en euros.
function precioIva(n) {
  const sinIva = n || 0;
  const iva    = Math.round(sinIva * IVA * 100) / 100;
  const conIva = Math.round((sinIva + iva) * 100) / 100;
  const fmt = v => new Intl.NumberFormat("es-ES", {
    style: "currency", currency: "EUR", maximumFractionDigits: 2,
  }).format(v);
  return { sinIva: fmt(sinIva), iva: fmt(iva), conIva: fmt(conIva), conIvaNum: conIva };
}
function formatKm(n) {
  return new Intl.NumberFormat("es-ES").format(n) + " km";
}
function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
function whatsappUrl(text) {
  return `https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent(text)}`;
}
/* Compra online de la pieza en Red Desguace (misma referencia, mismo desguace) */
function comprarUrl(ref) {
  return `https://www.reddesguace.com/ir/pieza?socio=${CONFIG.reddesguaceSocio}&ref=${encodeURIComponent(ref)}&desde=desguacessoliva`;
}
const CART_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.8l2.4 12.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2L21.5 8H6.2"/></svg>`;
/* Mensaje de WhatsApp de la tarjeta del catálogo (sin abrir la ficha) */
function mensajeTarjeta(art, vehTexto, id, precio) {
  return `Hola, escribo desde la web de Desguaces Soliva (desguacessoliva.com).
Me interesa esta pieza del catálogo:

• ${art}
• Vehículo: ${vehTexto || "—"}
• Referencia: ${id}
• Precio orientativo: ${precio && precio > 0 ? precioIva(precio).conIva + " (IVA incluido)" : "Consultar"}

¿Podríais confirmarme disponibilidad y estado? Gracias.`;
}
const WA_ICON = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.2-.7.9-.9 1.1-.2.2-.3.2-.6.1-1.7-.8-2.8-1.5-3.9-3.5-.3-.5.3-.5.8-1.5.1-.2 0-.3 0-.5 0-.1-.6-1.4-.8-2-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.2-1 .9-1 2.3 0 1.4 1 2.7 1.2 2.9.1.2 2 3.1 5 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.6-.7 1.9-1.3.2-.6.2-1.2.1-1.3 0-.1-.2-.2-.5-.3zM12 2A10 10 0 0 0 3.4 17l-1.4 5 5.1-1.3A10 10 0 1 0 12 2z"/></svg>`;

function vehicleString(ma, mo, y0, y1) {
  const yr = (y0 && y1 && y0 !== y1) ? `${y0}-${y1}` : (y0 || y1 || "");
  return [ma, mo, yr].filter(Boolean).join(" · ");
}

// Normaliza la consulta igual que el índice (build-index.js): minúsculas, sin
// acentos y unificando 1,5 -> 1.5. Debe coincidir EXACTAMENTE con normSearch
// del build para que las búsquedas casen.
function normSearch(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/\s+/g, " ")
    .trim();
}

// Palabras de relleno que se ignoran en la búsqueda, para que "motor de
// arranque" case con "MOTOR ARRANQUE" y no rompa por los conectores.
const STOPWORDS = new Set([
  "de","del","la","el","los","las","un","una","unos","unas",
  "en","con","para","por","y","o","a","al","su","sus",
]);

/* ---------- relevancia de la búsqueda ----------
   Con una búsqueda escrita, primero van las piezas cuyo NOMBRE es lo buscado
   y después las que solo contienen la palabra en otro sitio. Para "motor":
     1. "MOTOR" / "MOTOR COMPLETO"          (el nombre es lo buscado)
     2. "MOTOR ARRANQUE", "MOTOR LIMPIA"…    (el nombre empieza por lo buscado)
     3. "SOPORTE MOTOR", "TAPA MOTOR"…       (el nombre contiene la palabra)
     4. resto (la palabra solo está en marca, modelo, versión o referencias)
   Se usa también desde el bot (assets/soliva-bot.js). */
const COMPLETO = /^(completo|completa|completos|completas|entero|entera)$/;
function relevancia(art, tokens) {
  if (!tokens || !tokens.length) return 0;
  const a = normSearch(art).replace(/[^a-z0-9. ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!a) return 0;
  const pal = a.split(" ").filter(w => !STOPWORDS.has(w));
  const empieza = (w, t) => w === t || w.startsWith(t);
  // Solo cuentan las palabras buscadas que están en el NOMBRE de la pieza;
  // las demás (marca, modelo, año…) ya se han usado para filtrar.
  const tp = tokens.filter(t => pal.some(w => empieza(w, t)));
  if (!tp.length) return 0;
  // El orden de las palabras da igual: "arranque motor" = "motor arranque"
  const cubre = lista => lista.length === tp.length && tp.every(t => lista.some(w => empieza(w, t)));
  const inicio = pal.slice(0, tp.length);
  let base;
  if (cubre(pal)) base = 1000;                                                          // el nombre es lo buscado
  else if (pal.length === tp.length + 1 && cubre(inicio) && COMPLETO.test(pal[pal.length - 1])) base = 950; // "... completo"
  else if (cubre(inicio)) base = 800;                                                   // el nombre empieza por lo buscado
  else if (tp.some(t => empieza(pal[0], t))) base = 700;                                // empieza por una de las palabras
  else base = 500;                                                                      // la contiene más adelante
  // Primero cuántas palabras buscadas hay en el nombre; a igualdad, nombres más cortos primero
  return tp.length * 2000 + base - Math.min(pal.length, 20);
}

/* ---------- carga inicial ---------- */
async function loadAll() {
  const status = document.getElementById("status");
  try {
    status.textContent = "Cargando catálogo…";

    // 1) Carga rápida: meta + primer lote (pocos KB) → grid visible al instante,
    //    sin esperar al índice completo (~28 MB / ~3 MB gz).
    const [meta, first] = await Promise.all([
      fetch(CONFIG.metaUrl,  { cache: "no-cache" }).then(r => r.json()),
      fetch(CONFIG.firstUrl, { cache: "no-cache" }).then(r => r.json()),
    ]);
    state.meta = meta;
    state.index = first;
    state.indexFull = false;

    // Contadores con las cifras REALES del catálogo (formato español)
    const fmt = n => new Intl.NumberFormat("es-ES").format(n);
    const totalModelos = Object.values(meta.modelsByBrand || {})
      .reduce((suma, lista) => suma + (Array.isArray(lista) ? lista.length : 0), 0);
    const poner = (id, valor) => { const n = document.getElementById(id); if (n) n.textContent = valor; };
    poner("hero-count", fmt(meta.total));
    poner("hero-brands", fmt(meta.brands.length));
    poner("hero-updated", formatDate(meta.updated));
    poner("hero-card-count", fmt(meta.total));
    poner("hero-models", fmt(totalModelos));
    poner("hero-card-models", fmt(totalModelos));

    // Selectores
    populateFamilies(meta);
    populateBrands(meta);
    setYearPlaceholders(meta);

    applyFilters();

    // 2) En segundo plano: índice completo. La URL lleva el buildId (cambia
    //    una vez al día, cuando corre el cron), así el navegador la cachea
    //    de verdad entre visitas del mismo día en vez de re-descargar 3 MB
    //    cada vez. Si falla, el sitio sigue funcionando con el primer lote
    //    (navegación y búsqueda limitadas a esas piezas).
    const indexUrl = CONFIG.indexUrl + (meta.buildId ? `?v=${meta.buildId}` : "");
    fetch(indexUrl)
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(full => {
        state.index = full;
        state.indexFull = true;
        silentRefresh();
      })
      .catch(err => console.warn("No se pudo cargar el índice completo, se mantiene el primer lote:", err));
  } catch (err) {
    console.error(err);
    status.textContent = "No se pudo cargar el catálogo. Vuelve a intentarlo en unos minutos.";
  }
}

/* Tras sustituir el primer lote por el índice completo, reaplicamos los
   filtros/orden actuales y restauramos aprox. el nº de piezas ya mostradas,
   para no resetear el scroll de alguien que ya estaba mirando el catálogo. */
function silentRefresh() {
  if (!state.index) return;
  const prevShown = state.pageShown;
  applyFilters();
  while (state.pageShown < prevShown && state.pageShown < state.filtered.length) {
    renderNextPage();
  }
}

function formatDate(iso) {
  try {
    // Formato corto ("30 sept"): el nombre largo del mes no cabe en la tarjeta del contador
    return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(/\.$/, "");
  } catch { return "hoy"; }
}

function populateFamilies(meta) {
  const sel = document.getElementById("f-family");
  for (const f of meta.families) {
    const opt = document.createElement("option");
    opt.value = f;
    opt.textContent = `${f} (${meta.familyCounts[f].toLocaleString("es-ES")})`;
    sel.appendChild(opt);
  }
}
function populateBrands(meta) {
  const sel = document.getElementById("f-brand");
  for (const b of meta.brands) {
    const opt = document.createElement("option");
    opt.value = b; opt.textContent = b;
    sel.appendChild(opt);
  }
}
function populateModels(brand) {
  const sel = document.getElementById("f-model");
  sel.innerHTML = "";
  if (!brand) {
    sel.disabled = true;
    sel.innerHTML = `<option value="">— elige marca —</option>`;
    return;
  }
  sel.disabled = false;
  sel.innerHTML = `<option value="">Todos los modelos</option>`;
  for (const m of (state.meta.modelsByBrand[brand] || [])) {
    const opt = document.createElement("option");
    opt.value = m; opt.textContent = m;
    sel.appendChild(opt);
  }
}
function setYearPlaceholders(meta) {
  document.getElementById("f-y0").placeholder = meta.yearMin || "desde";
  document.getElementById("f-y1").placeholder = meta.yearMax || "hasta";
}

/* ---------- filtrado ---------- */
/* Cada fila del índice: [id, fIdx, maIdx, mo, y0, y1, p, h, art, t] */
const COL = { id:0, fIdx:1, maIdx:2, mo:3, y0:4, y1:5, p:6, h:7, art:8, t:9, u:10, im0:11 };

function applyFilters() {
  if (!state.index) return;
  const { rows, families, brands } = state.index;
  const f = state.filters;

  const q = normSearch(f.q);
  // Búsqueda por palabras (todas deben aparecer), ignorando palabras de relleno.
  let tokens = q ? q.split(/\s+/).filter(Boolean) : null;
  if (tokens) {
    const sinRelleno = tokens.filter(t => !STOPWORDS.has(t));
    // Si la consulta era solo relleno (raro), mantenemos los tokens originales.
    tokens = sinRelleno.length ? sinRelleno : tokens;
  }

  const familyIdx = f.family ? families.indexOf(f.family) : -1;
  const brandIdx  = f.brand  ? brands.indexOf(f.brand)    : -1;
  const model     = f.model || "";
  const y0Filter  = f.y0;
  const y1Filter  = f.y1;

  const out = [];
  // Iteramos sobre TODOS los índices (es un loop sobre 127k arrays cortos: <50ms)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (familyIdx !== -1 && row[COL.fIdx] !== familyIdx) continue;
    if (brandIdx !== -1 && row[COL.maIdx] !== brandIdx) continue;
    if (model && row[COL.mo] !== model) continue;
    // Año: la pieza encaja si su rango [y0,y1] solapa con el rango filtrado
    if (y0Filter != null) {
      const fin = row[COL.y1] ?? row[COL.y0];
      if (fin == null || fin < y0Filter) continue;
    }
    if (y1Filter != null) {
      const ini = row[COL.y0] ?? row[COL.y1];
      if (ini == null || ini > y1Filter) continue;
    }
    if (tokens) {
      const t = row[COL.t];
      let ok = true;
      for (const tk of tokens) { if (!t.includes(tk)) { ok = false; break; } }
      if (!ok) continue;
    }
    out.push(i);
  }

  // Ordenación. Con búsqueda escrita, las órdenes por defecto ("Recién añadidas"
  // y "Destacadas") ordenan primero por relevancia; precio y año se respetan tal cual.
  if (tokens && (state.sort === "newest" || state.sort === "rel")) {
    const punt = new Map();
    for (const i of out) punt.set(i, relevancia(rows[i][COL.art], tokens));
    out.sort((a, b) => {
      const d = punt.get(b) - punt.get(a);
      if (d !== 0) return d;
      const imgDiff = (rows[b][COL.h]||0) - (rows[a][COL.h]||0);
      if (imgDiff !== 0) return imgDiff;
      return state.sort === "newest" ? (rows[b][COL.u]||0) - (rows[a][COL.u]||0) : a - b;
    });
  } else switch (state.sort) {
    case "price-asc":  out.sort((a,b) => (rows[a][COL.p]||0) - (rows[b][COL.p]||0)); break;
    case "price-desc": out.sort((a,b) => (rows[b][COL.p]||0) - (rows[a][COL.p]||0)); break;
    case "year-desc":  out.sort((a,b) => (rows[b][COL.y1]||rows[b][COL.y0]||0) - (rows[a][COL.y1]||rows[a][COL.y0]||0)); break;
    case "year-asc":   out.sort((a,b) => (rows[a][COL.y0]||rows[a][COL.y1]||9999) - (rows[b][COL.y0]||rows[b][COL.y1]||9999)); break;
    case "newest":     out.sort((a,b) => {
      const imgDiff = (rows[b][COL.h]||0) - (rows[a][COL.h]||0);
      if (imgDiff !== 0) return imgDiff;
      return (rows[b][COL.u]||0) - (rows[a][COL.u]||0);
    }); break;
    // 'rel' = destacadas: primero las que tienen foto y después el orden original del CSV.
    default:
      out.sort((a, b) => {
        const imgDiff = (rows[b][COL.h] || 0) - (rows[a][COL.h] || 0);
        if (imgDiff !== 0) return imgDiff;
        return a - b; // estable: orden original del CSV
      });
  }

  state.filtered = out;
  state.pageShown = 0;
  document.getElementById("result-count").textContent =
    out.length.toLocaleString("es-ES");

  document.getElementById("grid").innerHTML = "";
  document.getElementById("status").style.display = out.length ? "none" : "block";
  document.getElementById("status").textContent = out.length ? "" : "Sin resultados con esos filtros.";
  renderNextPage();
}

/* ---------- render ---------- */
function renderNextPage() {
  const { rows, families, brands } = state.index;
  const grid = document.getElementById("grid");
  const start = state.pageShown;
  const end = Math.min(start + CONFIG.pageSize, state.filtered.length);
  const frag = document.createDocumentFragment();

  for (let i = start; i < end; i++) {
    const idx = state.filtered[i];
    const row = rows[idx];
    const id     = row[COL.id];
    const family = families[row[COL.fIdx]] || "—";
    const brand  = brands[row[COL.maIdx]]  || "";
    const model  = row[COL.mo] || "";
    const y0 = row[COL.y0], y1 = row[COL.y1];
    const price = row[COL.p];
    const title = capitalizeFirst(row[COL.art] || "Sin nombre");

    const priceHtml = (price && price > 0) ? (() => {
      const iv = precioIva(price);
      return `<span class="card-price-wrap"><span class="card-price">${iv.conIva}</span><span class="card-iva-badge">IVA inc.</span></span>`;
    })() : `<span class="card-price">Consultar</span>`;

    const card = document.createElement("article");
    card.className = "card";
    if (!row[COL.h]) card.classList.add("no-img");
    card.dataset.idx = idx;
    card.style.animationDelay = `${Math.min((i - start) * 25, 500)}ms`;
    const mediaInner = row[COL.h]
      ? (row[COL.im0]
          // La fila ya trae la URL de la foto (primer lote): se pinta directa,
          // sin esperar al fetch del JSON de familia.
          ? `<img loading="lazy" src="${escapeHtml(thumbR2(id) || row[COL.im0])}" data-ref="${escapeHtml(id)}" data-orig="${escapeHtml(row[COL.im0])}" alt="${escapeHtml(title)}" style="width:100%;height:100%;object-fit:cover;display:block" onerror="if(this.dataset.orig&&this.src!==this.dataset.orig){this.src=this.dataset.orig}else{this.style.opacity=.15}">`
          : `<img loading="lazy" data-needs-img="1" alt="${escapeHtml(title)}" style="width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity .3s">`)
      : `<div class="card-placeholder"><img src="assets/logo.png" alt="${escapeHtml(title)}" loading="lazy"><span>Sin foto disponible</span></div>`;
    card.innerHTML = `
      <div class="card-media">
        ${mediaInner}
        <span class="badge-ref">REF ${escapeHtml(id)}</span>
      </div>
      <div class="card-body">
        <p class="card-cat">${escapeHtml(family)}</p>
        <h3 class="card-title">${escapeHtml(title)}</h3>
        <p class="card-vehicle">${escapeHtml(vehicleString(brand, model, y0, y1))}</p>
        <div class="card-foot">
          ${priceHtml}
          <span class="card-year">${y0 || y1 || ""}</span>
        </div>
        <div class="card-acciones${price && price > 0 ? "" : " sin-compra"}">
          ${price && price > 0 ? `<a class="card-comprar" href="${escapeHtml(comprarUrl(id))}" target="_blank" rel="noopener" aria-label="Comprar online: ${escapeHtml(title)}">${CART_ICON}<span>Comprar</span></a>` : ""}
          <a class="card-wa" href="${escapeHtml(whatsappUrl(mensajeTarjeta(row[COL.art] || title, vehicleString(brand, model, y0, y1), id, price)))}" target="_blank" rel="noopener" aria-label="Consultar por WhatsApp: ${escapeHtml(title)}">
            ${WA_ICON}<span class="wa-texto">Consultar<span class="wa-largo"> por WhatsApp</span></span>
          </a>
        </div>
      </div>
    `;
    frag.appendChild(card);
  }
  grid.appendChild(frag);
  state.pageShown = end;

  // Botón cargar más
  const btn = document.getElementById("load-more");
  if (state.pageShown < state.filtered.length) {
    btn.hidden = false;
    btn.textContent = `Mostrar más (${(state.filtered.length - state.pageShown).toLocaleString("es-ES")} restantes)`;
  } else {
    btn.hidden = true;
  }

  // Cargar imágenes de las cards: necesitan la URL real, que está en el JSON de familia.
  // Para no descargar familias enteras solo por ver cards, agrupamos por familia
  // y solo pedimos las que aún no están en cache.
  hydrateImages(start, end);
}

function capitalizeFirst(s) {
  if (!s) return "";
  // El CSV viene en MAYÚSCULAS; ponemos solo la 1ª letra en mayúscula y el resto en minúscula
  // pero respetamos siglas comunes (ABS, EBD, ESP, etc.) que sigan siendo en mayúscula al final.
  const lower = s.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/* Carga las URLs de imagen de las cards visibles, agrupadas por familia.
   La URL está en el JSON de familia, no en el índice (para mantenerlo ligero). */
async function hydrateImages(start, end) {
  const { rows, families } = state.index;
  // Mapear: familia -> lista de {id, imgEl}
  const groups = new Map();
  const grid = document.getElementById("grid");
  const cards = grid.querySelectorAll(".card");
  // Cards renderizadas en este lote están al final
  for (let i = start; i < end; i++) {
    const card = cards[i];
    if (!card) continue;
    const img = card.querySelector('img[data-needs-img="1"]');
    if (!img) continue;
    const idx = parseInt(card.dataset.idx, 10);
    const row = rows[idx];
    const family = families[row[COL.fIdx]];
    const id = row[COL.id];
    if (!groups.has(family)) groups.set(family, []);
    groups.get(family).push({ id, img });
  }
  for (const [family, list] of groups) {
    try {
      const items = await getFamily(family);
      const byId = new Map(items.map(p => [p.id, p]));
      for (const { id, img } of list) {
        const p = byId.get(id);
        if (p && p.im && p.im[0]) {
          const tR2 = thumbR2(id);
          img.src = tR2 || p.im[0];
          if (tR2) {
            img.dataset.orig = p.im[0];
            img.addEventListener("error", () => { img.src = img.dataset.orig; }, { once: true });
          }
          img.removeAttribute("data-needs-img");
          img.style.opacity = "1";
          img.addEventListener("error", () => { img.style.opacity = ".15"; }, { once: true });
        }
      }
    } catch (e) {
      console.warn("No se pudo cargar familia", family, e);
    }
  }
}

/* Carga JSON de familia bajo demanda y la cachea (en memoria del navegador) */
async function getFamily(family) {
  if (state.familyCache.has(family)) return state.familyCache.get(family);
  // Añadimos buildId como query string para invalidar caché HTTP cuando hay nuevo deploy
  const url = CONFIG.familyUrl(family) + (state.meta?.buildId ? `?v=${state.meta.buildId}` : "");
  const promise = fetch(url)
    .then(r => r.ok ? r.json() : Promise.reject(r.status));
  state.familyCache.set(family, promise);
  const items = await promise;
  state.familyCache.set(family, items); // sustituir promesa por datos
  return items;
}

/* Carga el catálogo de vehículos de origen bajo demanda (1ª vez que se abre
   una ficha). Se cachea en memoria; si falla, se devuelve {} para no romper. */
async function getVehiculos() {
  if (state.vehiculos) return state.vehiculos;
  if (state.vehiculosPromise) return state.vehiculosPromise;
  const url = CONFIG.vehiculosUrl + (state.meta?.buildId ? `?v=${state.meta.buildId}` : "");
  state.vehiculosPromise = fetch(url)
    .then(r => r.ok ? r.json() : {})
    .then(obj => { state.vehiculos = obj; return obj; })
    .catch(() => { state.vehiculos = {}; return {}; });
  return state.vehiculosPromise;
}

/* Construye el bloque HTML "Vehículo de origen" para la ficha. */
function vehiculoOrigenHTML(veh, cod) {
  if (!veh) return "";
  const row = (label, value) =>
    value ? `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>` : "";

  const titulo = [veh.ma, veh.mo].filter(Boolean).join(" ");
  const fields =
    row("Versión", veh.ver) +
    row("Año", veh.an ? String(veh.an) : "") +
    row("Combustible", veh.comb) +
    row("Cambio", veh.cam) +
    row("Color", veh.col) +
    row("Puertas", veh.pu ? String(veh.pu) : "") +
    row("Kilómetros", veh.km ? formatKm(veh.km) : "") +
    row("Cód. motor", veh.cm) +
    row("Bastidor", veh.bas ? veh.bas + "…" : "") +
    row("Cód. vehículo", cod);

  const fotos = (veh.im && veh.im.length) ? `
    <div class="veh-fotos" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      ${veh.im.map(u => `
        <button type="button" class="veh-thumb" data-img="${escapeHtml(u)}"
          style="width:64px;height:64px;padding:0;border:1px solid var(--border,#2a2a2a);border-radius:8px;overflow:hidden;cursor:pointer;background:#000">
          <img src="${escapeHtml(u)}" alt="" loading="lazy"
            style="width:100%;height:100%;object-fit:cover" onerror="this.style.opacity=.2">
        </button>`).join("")}
    </div>` : "";

  return `
    <div class="veh-origen" style="margin-top:20px;padding-top:18px;border-top:1px solid var(--border,#2a2a2a)">
      <p class="card-cat">Vehículo de origen</p>
      ${titulo ? `<p class="modal-vehicle" style="margin-top:2px">${escapeHtml(titulo)}</p>` : ""}
      <dl class="modal-meta">${fields}</dl>
      ${fotos}
    </div>`;
}

/* ---------- modal de ficha ---------- */
const modal = document.getElementById("product-modal");
const modalBody = document.getElementById("modal-body");

async function openProduct(idx) {
  const { rows, families, brands } = state.index;
  const row = rows[idx];
  const family = families[row[COL.fIdx]];
  const brand  = brands[row[COL.maIdx]];
  const id     = row[COL.id];

  modalBody.innerHTML = `<div class="modal-info"><p style="font-family:var(--mono);color:var(--muted);font-size:12px;letter-spacing:.08em;text-transform:uppercase">Cargando ficha…</p></div>`;
  if (typeof modal.showModal === "function") modal.showModal();
  else modal.setAttribute("open", "");

  let pieza;
  try {
    const items = await getFamily(family);
    pieza = items.find(p => p.id === id);
  } catch (e) {
    modalBody.innerHTML = `<div class="modal-info"><p>Error cargando la ficha.</p></div>`;
    return;
  }
  if (!pieza) {
    modalBody.innerHTML = `<div class="modal-info"><p>Pieza no encontrada.</p></div>`;
    return;
  }

  // Vehículo de origen (carga diferida del catálogo de vehículos).
  let veh = null;
  if (pieza.cv) {
    try {
      const vehiculos = await getVehiculos();
      veh = vehiculos[pieza.cv] || null;
    } catch { veh = null; }
  }

  const imgs = pieza.im || [];
  const vehTexto = vehicleString(brand, pieza.mo, pieza.y0, pieza.y1);
  const motor = pieza.mt || "—";
  const refVisual = pieza.rv || "—";
  const refCatalogo = pieza.rc || "—";

  // Datos del vehículo de origen para el mensaje de WhatsApp (ayuda al desguace
  // a localizar la pieza por su vehículo donante).
  let vehLineas = "";
  if (veh) {
    const titulo = [veh.ma, veh.mo, veh.an].filter(Boolean).join(" ");
    vehLineas = `\n• Vehículo de origen: ${titulo}`;
    if (veh.bas) vehLineas += `\n• Bastidor: ${veh.bas}…`;
    if (pieza.cv) vehLineas += `\n• Cód. vehículo: ${pieza.cv}`;
  }

  const msg = `Hola, escribo desde la web de Desguaces Soliva (desguacessoliva.com).
Me interesa esta pieza del catálogo:

• ${pieza.art}
• Vehículo: ${vehTexto}${motor !== "—" ? `\n• Motor: ${motor}` : ""}${vehLineas}
• Referencia: ${pieza.id}
• Precio orientativo: ${pieza.p && pieza.p > 0 ? precioIva(pieza.p).conIva + ' (IVA incluido)' : 'Consultar'}

¿Podríais confirmarme disponibilidad y estado? Gracias.`;

  modalBody.innerHTML = `
    <div class="modal-media${imgs.length ? "" : " modal-media-empty"}">
      ${imgs.length
        ? `<img id="modal-main-img" src="${escapeHtml(imgs[0])}" alt="${escapeHtml(pieza.art)}" onerror="this.style.opacity=.15">`
        : `<div class="modal-placeholder">
             <img src="assets/logo.png" alt="">
             <span>Sin foto disponible</span>
             <small>Consulta detalles por WhatsApp</small>
           </div>`}
      ${imgs.length > 1 ? `
        <div class="modal-thumbs">
          ${imgs.slice(0, 5).map((u, i) => `
            <button class="${i === 0 ? "active" : ""}" data-img="${escapeHtml(u)}">
              <img src="${escapeHtml(u)}" alt="">
            </button>
          `).join("")}
        </div>` : ""}
    </div>
    <div class="modal-info">
      <p class="card-cat">${escapeHtml(family)}</p>
      <h2 id="modal-title">${escapeHtml(pieza.art || "Pieza sin nombre")}</h2>
      <p class="modal-vehicle">${escapeHtml(vehTexto) || "Sin vehículo asignado"}</p>

      ${pieza.n ? `<p class="modal-note">${escapeHtml(pieza.n)}</p>` : ""}

      <dl class="modal-meta">
        <div><dt>Referencia</dt><dd>${escapeHtml(pieza.id)}</dd></div>
        <div><dt>Marca</dt><dd>${escapeHtml(brand || "—")}</dd></div>
        <div><dt>Modelo</dt><dd>${escapeHtml(pieza.mo || "—")}</dd></div>
        <div><dt>Años</dt><dd>${pieza.y0 || "?"}${pieza.y1 && pieza.y1 !== pieza.y0 ? ` – ${pieza.y1}` : ""}</dd></div>
        <div><dt>Motor</dt><dd>${escapeHtml(motor)}</dd></div>
        <div><dt>Ref. visual</dt><dd>${escapeHtml(refVisual)}</dd></div>
        <div><dt>Ref. catálogo</dt><dd>${escapeHtml(refCatalogo)}</dd></div>
      </dl>

      ${vehiculoOrigenHTML(veh, pieza.cv)}

      <div class="modal-price-line">
        ${(() => {
          if (!pieza.p || pieza.p <= 0) return `<span class="modal-price">Consultar precio</span>`;
          const iv = precioIva(pieza.p);
          return `
            <div class="modal-price-block">
              <span class="modal-price">${iv.conIva}</span>
              <span class="modal-price-note">IVA incluido</span>
            </div>
            <div class="modal-price-detail">
              <span>Precio sin IVA: <strong>${iv.sinIva}</strong></span>
              <span>IVA (21 %): <strong>${iv.iva}</strong></span>
            </div>`;
        })()}
      </div>

      ${pieza.p && pieza.p > 0 ? `
      <a class="cta-comprar" href="${escapeHtml(comprarUrl(pieza.id))}" target="_blank" rel="noopener">
        ${CART_ICON}
        Comprar online
      </a>
      <p class="cta-note cta-note-compra">Pago seguro y envío a toda España a través de Red Desguace.</p>` : ""}

      <a class="cta-wa" href="${whatsappUrl(msg)}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17.5 14.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.2-.7.9-.9 1.1-.2.2-.3.2-.6.1-1.7-.8-2.8-1.5-3.9-3.5-.3-.5.3-.5.8-1.5.1-.2 0-.3 0-.5 0-.1-.6-1.4-.8-2-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.2-1 .9-1 2.3 0 1.4 1 2.7 1.2 2.9.1.2 2 3.1 5 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.6-.7 1.9-1.3.2-.6.2-1.2.1-1.3 0-.1-.2-.2-.5-.3zM12 2A10 10 0 0 0 3.4 17l-1.4 5 5.1-1.3A10 10 0 1 0 12 2zm6 16.1a8.3 8.3 0 0 1-12.7 1.1l-.3-.2-3 .8.8-2.9-.2-.3a8.3 8.3 0 1 1 15.4-1.4 8.3 8.3 0 0 1 0 2.9z"/>
        </svg>
        Consultar por WhatsApp
      </a>
      <p class="cta-note">Se abre WhatsApp con un mensaje predefinido. Sin compromiso.</p>
    </div>
  `;

  // Galería de la PIEZA (cambiar imagen al pulsar miniatura)
  const main = document.getElementById("modal-main-img");
  modalBody.querySelectorAll(".modal-thumbs button").forEach(b => {
    b.addEventListener("click", () => {
      modalBody.querySelectorAll(".modal-thumbs button").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      if (main) main.src = b.dataset.img;
    });
  });
  // Fotos del VEHÍCULO de origen: al pulsar, se muestran en la imagen principal.
  modalBody.querySelectorAll(".veh-thumb").forEach(b => {
    b.addEventListener("click", () => {
      if (main) main.src = b.dataset.img;
      modalBody.querySelectorAll(".modal-thumbs button").forEach(x => x.classList.remove("active"));
    });
  });
}

/* ---------- eventos ---------- */
document.getElementById("grid").addEventListener("click", e => {
  if (e.target.closest(".card-wa, .card-comprar")) return; // los botones de comprar y WhatsApp no abren la ficha
  const card = e.target.closest(".card");
  if (card) openProduct(parseInt(card.dataset.idx, 10));
});

modal.addEventListener("click", e => {
  if (e.target === modal || e.target.dataset.close !== undefined) modal.close();
});

const debouncedFilter = debounce(applyFilters, CONFIG.searchDebounce);

const $q = document.getElementById("q");
const $qClear = document.getElementById("q-clear");
$q.addEventListener("input", e => {
  state.filters.q = e.target.value;
  $qClear.hidden = !e.target.value;
  debouncedFilter();
});
$qClear.addEventListener("click", () => {
  $q.value = ""; state.filters.q = "";
  $qClear.hidden = true; applyFilters();
});

document.getElementById("f-family").addEventListener("change", e => {
  state.filters.family = e.target.value;
  applyFilters();
});
document.getElementById("f-brand").addEventListener("change", e => {
  state.filters.brand = e.target.value;
  state.filters.model = "";
  populateModels(e.target.value);
  applyFilters();
});
document.getElementById("f-model").addEventListener("change", e => {
  state.filters.model = e.target.value;
  applyFilters();
});
document.getElementById("f-y0").addEventListener("change", e => {
  const v = parseInt(e.target.value, 10);
  state.filters.y0 = Number.isFinite(v) ? v : null;
  applyFilters();
});
document.getElementById("f-y1").addEventListener("change", e => {
  const v = parseInt(e.target.value, 10);
  state.filters.y1 = Number.isFinite(v) ? v : null;
  applyFilters();
});
document.getElementById("sort").addEventListener("change", e => {
  state.sort = e.target.value; applyFilters();
});
document.getElementById("reset-filters").addEventListener("click", () => {
  state.filters = { q:"", family:"", brand:"", model:"", y0:null, y1:null };
  state.sort = "newest";
  document.getElementById("q").value = "";
  $qClear.hidden = true;
  document.getElementById("f-family").value = "";
  document.getElementById("f-brand").value = "";
  populateModels("");
  document.getElementById("f-y0").value = "";
  document.getElementById("f-y1").value = "";
  document.getElementById("sort").value = "newest";
  applyFilters();
});
document.getElementById("load-more").addEventListener("click", renderNextPage);

// WhatsApp links: cabecera + footer
const waMessage = "Hola, escribo desde la web de Desguaces Soliva (desguacessoliva.com). Tengo una consulta sobre el catálogo de recambios:";
const waUrl = whatsappUrl(waMessage);
const $waHeader = document.getElementById("wa-direct");
const $waFooter = document.getElementById("wa-direct-footer");
if ($waHeader) $waHeader.href = waUrl;
if ($waFooter) $waFooter.href = waUrl;

document.getElementById("year").textContent = new Date().getFullYear();

/* ---------- arranque ---------- */
loadAll();
