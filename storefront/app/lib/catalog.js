/**
 * MORIAH — catálogo unificado (cafés + kit + merch).
 *
 * Fuente única de verdad para precios, opciones, colecciones y búsqueda.
 * Los datos viven en `app/data/*.js`; aquí se normalizan a una forma común
 * que consumen carrito, checkout, PDP y colecciones.
 */
import {
  BUNDLE,
  CAFES,
  FREE_SHIP_THRESHOLD,
  GRINDS,
  SIZES,
  SUBSCRIPTION,
  bundlePrice,
  formatCop,
  getCafe,
  subscriptionPrice,
} from '~/data/cafes';
import {MERCH, MERCH_CATEGORIES, getMerch} from '~/data/merch';

export {FREE_SHIP_THRESHOLD, GRINDS, SIZES, SUBSCRIPTION, formatCop};

export const CURRENCY = 'COP';

/** Costo de envío cuando el subtotal no alcanza el umbral de envío gratis. */
export const SHIPPING_FEE = 15000;

/** Redondea al múltiplo de 100 COP más cercano. */
export function round100(n) {
  return Math.round(n / 100) * 100;
}

/** COP → centavos (Wompi cobra en centavos). */
export function toCents(cop) {
  return Math.round(cop * 100);
}

/**
 * Zonas con tarifa propia. Todo lo que no esté aquí paga `SHIPPING_FEE`.
 * Para sumar una ciudad, agrégala a `cities` (minúsculas y sin tildes) con su
 * departamento; para otra tarifa, crea otra zona.
 */
export const SHIPPING_ZONES = [
  {
    id: 'baq',
    label: 'Barranquilla',
    fee: 6000,
    region: 'Atlántico',
    cities: ['barranquilla'],
  },
  {
    id: 'baq-metro',
    label: 'Soledad, Malambo, Galapa y Puerto Colombia',
    fee: 12000,
    region: 'Atlántico',
    cities: ['soledad', 'malambo', 'galapa', 'puerto colombia'],
  },
  {id: 'cartagena', label: 'Cartagena', fee: 13000, region: 'Bolívar', cities: ['cartagena', 'cartagena de indias']},
  {id: 'santa-marta', label: 'Santa Marta', fee: 13000, region: 'Magdalena', cities: ['santa marta']},
];

/** Minúsculas, sin tildes ni espacios sobrantes: "  Bogotá " → "bogota". */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/** Acepta {city, region} o, por compatibilidad, solo el nombre de la ciudad. */
function asPlace(place) {
  if (typeof place === 'string') return {city: place, region: ''};
  return {city: place?.city ?? '', region: place?.region ?? ''};
}

/**
 * Zona de envío con tarifa propia para un destino, o null si paga la tarifa general.
 * @param {{city?: string, region?: string}|string} [place]
 */
export function shippingZone(place) {
  const {city, region} = asPlace(place);
  const c = normalizeText(city);
  if (!c) return null;
  const r = normalizeText(region);
  return SHIPPING_ZONES.find((z) => z.cities.includes(c) && (!r || normalizeText(z.region) === r)) ?? null;
}

/**
 * ¿Ya se sabe lo suficiente del destino para fijar el precio? Con el departamento basta,
 * salvo en los que tienen zonas con tarifa propia (Atlántico, Bolívar, Magdalena): ahí
 * también hace falta la ciudad.
 * @param {{city?: string, region?: string}|string} [place]
 */
export function shippingKnown(place) {
  if (shippingZone(place)) return true;
  const {city, region} = asPlace(place);
  const r = normalizeText(region);
  if (!r) return false;
  const hasZones = SHIPPING_ZONES.some((z) => normalizeText(z.region) === r);
  return !hasZones || Boolean(normalizeText(city));
}

/**
 * Costo de envío: gratis desde el umbral; si no, la tarifa de la zona del destino o la
 * general. Sin destino se asume la general (ver `shippingKnown`).
 * @param {number} subtotal
 * @param {{city?: string, region?: string}|string} [place]
 */
export function shippingFor(subtotal, place) {
  if (subtotal >= FREE_SHIP_THRESHOLD) return 0;
  return shippingZone(place)?.fee ?? SHIPPING_FEE;
}

/** Tarifas para mostrar: [{label, fee}], agrupando zonas con el mismo precio, y el resto del país. */
export function shippingRates() {
  const byFee = new Map();
  for (const z of SHIPPING_ZONES) byFee.set(z.fee, [...(byFee.get(z.fee) ?? []), z.label]);
  const rates = [...byFee].map(([fee, labels]) => ({fee, label: labels.join(' y ')}));
  return [...rates.sort((a, b) => a.fee - b.fee), {fee: SHIPPING_FEE, label: 'Resto del país'}];
}

/** Días entre entregas para cada etiqueta de frecuencia del Club. */
export const FREQUENCY_DAYS = {
  'Cada 2 semanas': 14,
  'Cada 4 semanas': 28,
  'Cada 6 semanas': 42,
};

/** @param {string} label */
export function frequencyDays(label) {
  return FREQUENCY_DAYS[label] ?? null;
}

function normalizeCafe(cafe) {
  return {
    handle: cafe.handle,
    kind: 'cafe',
    title: cafe.title,
    price: cafe.price,
    compareAtPrice: cafe.compareAt ?? null,
    image: cafe.image,
    description: cafe.description,
    badge: cafe.badge,
    subtitle: cafe.origin,
    notes: cafe.notes,
    roast: cafe.roast,
    flavor: cafe.flavor,
    tono: cafe.tono,
    cutout: cafe.heroImage,
    body: cafe.body,
    acidity: cafe.acidity,
    altitude: cafe.altitude,
    tags: cafe.tags ?? [],
    subscribable: true,
    hasSizes: true,
    hasGrinds: true,
    raw: cafe,
  };
}

function normalizeMerch(item) {
  const category = MERCH_CATEGORIES.find((c) => c.handle === item.category);
  return {
    handle: item.handle,
    kind: 'merch',
    title: item.title,
    price: item.price,
    image: item.image,
    description: item.description,
    badge: item.badge,
    subtitle: category?.title ?? 'Merch',
    category: item.category,
    short: item.short,
    tags: [],
    subscribable: false,
    hasSizes: false,
    hasGrinds: false,
    // Tallas de ropa (ej. la camisa); `null` si el producto no tiene.
    tallas: item.tallas ?? null,
    raw: item,
  };
}

function normalizeBundle() {
  return {
    handle: BUNDLE.handle,
    kind: 'bundle',
    title: BUNDLE.title,
    price: bundlePrice(),
    // Precio tachado solo si el kit cuesta menos que los cafés por separado.
    compareAtPrice: BUNDLE.discountAmount ? bundlePrice() + BUNDLE.discountAmount : null,
    image: BUNDLE.image,
    description: BUNDLE.description,
    badge: BUNDLE.badge,
    subtitle: 'Kit de degustación · los 3 orígenes MORIAH',
    includes: BUNDLE.includes,
    tags: [],
    subscribable: false,
    hasSizes: false,
    hasGrinds: false,
    raw: BUNDLE,
  };
}

/** @returns {Array<ReturnType<typeof normalizeCafe>>} */
export function allProducts() {
  return [
    ...CAFES.map(normalizeCafe),
    normalizeBundle(),
    ...MERCH.map(normalizeMerch),
  ];
}

/** @param {string} handle */
export function getProduct(handle) {
  if (!handle) return null;
  const cafe = getCafe(handle);
  if (cafe) return normalizeCafe(cafe);
  if (handle === BUNDLE.handle) return normalizeBundle();
  const merch = getMerch(handle);
  if (merch) return normalizeMerch(merch);
  return null;
}

/**
 * Precio unitario de un producto con sus opciones (gramaje aplica solo a cafés).
 * @param {string} handle
 * @param {{size?: string, subscription?: boolean}} [options]
 */
export function unitPrice(handle, {size, subscription = false} = {}) {
  const product = getProduct(handle);
  if (!product) return 0;
  let price = product.price;
  if (product.hasSizes) {
    const sizeDef = SIZES.find((s) => s.label === size) ?? SIZES[0];
    price = round100(product.price * sizeDef.mult);
  }
  return subscription ? subscriptionPrice(price) : price;
}

/**
 * Monto de una entrega del Club (precio con descuento × cantidad + envío).
 * Puro: se usa en el servidor para cobrar y en el navegador para previsualizar.
 * @param {{cafeHandle: string, sizeLabel: string, quantity: number}} input
 */
export function subscriptionAmounts({cafeHandle, sizeLabel, quantity, place}) {
  const unit = unitPrice(cafeHandle, {size: sizeLabel, subscription: true});
  const qty = Math.max(1, Math.min(10, Math.floor(Number(quantity) || 1)));
  const subtotal = unit * qty;
  const shipping = shippingFor(subtotal, place);
  return {
    unitPrice: unit,
    subtotal,
    shipping,
    total: subtotal + shipping,
    unitPriceCents: toCents(unit),
    subtotalCents: toCents(subtotal),
    shippingCents: toCents(shipping),
    amountCents: toCents(subtotal + shipping),
  };
}

/**
 * Opciones legibles para una línea (carrito, checkout, emails).
 * @param {string} handle
 * @param {{size?: string, grind?: string}} [options]
 */
export function lineOptions(handle, {size, grind} = {}) {
  const product = getProduct(handle);
  if (product?.tallas) return [{name: 'Talla', value: size || product.tallas[0]}];
  if (!product?.hasSizes) return [];
  return [
    {name: 'Gramaje', value: size || SIZES[0].label},
    {name: 'Molienda', value: grind || GRINDS[0]},
  ];
}

/** Valida y normaliza opciones de un café (evita valores inventados). */
export function normalizeOptions(handle, {size, grind} = {}) {
  const product = getProduct(handle);
  if (product?.tallas) {
    return {size: product.tallas.includes(size) ? size : product.tallas[0], grind: null};
  }
  if (!product?.hasSizes) return {size: null, grind: null};
  const sizeDef = SIZES.find((s) => s.label === size) ?? SIZES[0];
  const grindValue = GRINDS.includes(grind) ? grind : GRINDS[0];
  return {size: sizeDef.label, grind: grindValue};
}

const COLLECTION_DEFS = {
  all: {
    title: 'Todos los productos',
    eyebrow: 'Nuestra tienda',
    description: 'Cafés, kits y merch MORIAH.',
    filter: () => true,
  },
  cafes: {
    title: 'Nuestros Cafés',
    eyebrow: 'Nuestros cafés',
    description:
      'Café 100% colombiano de especialidad, cultivado con intención y respeto por la tierra.',
    filter: (p) => p.kind === 'cafe',
  },
  'linea-origen': {
    title: 'Línea de Origen',
    eyebrow: 'Nuestros cafés',
    description: 'Los cafés de la casa: dulces, equilibrados, para todos los días.',
    filter: (p) => p.kind === 'cafe' && ['core', 'special'].includes(p.raw.tier),
  },
  'micro-lotes': {
    title: 'Microlotes',
    eyebrow: 'Nuestros cafés',
    description: 'Ediciones limitadas de fincas aliadas. Pocas bolsas, mucha historia.',
    filter: (p) => p.kind === 'cafe' && p.raw.tier === 'premium',
  },
  'club-de-la-memoria': {
    title: 'Club de la Memoria',
    eyebrow: 'Suscripción',
    description: `Recibe tu café en casa con ${Math.round(
      SUBSCRIPTION.discount * 100,
    )}% de descuento en cada entrega. Pausa o cancela cuando quieras.`,
    filter: (p) => p.subscribable,
    club: true,
  },
  'kit-el-legado': {
    title: 'Kit El Legado',
    eyebrow: 'Para regalar',
    description: 'El ritual completo: los tres orígenes y la caja insignia.',
    filter: (p) => p.kind === 'bundle' || p.handle === 'caja-el-legado',
  },
  merch: {
    title: 'Merch',
    eyebrow: 'Para vestir y para el ritual',
    description: 'El manifiesto hecho objeto.',
    filter: (p) => p.kind === 'merch',
  },
  ...Object.fromEntries(
    MERCH_CATEGORIES.map((c) => [
      c.handle,
      {
        title: c.title,
        eyebrow: 'Merch',
        description: 'El manifiesto hecho objeto.',
        filter: (p) => p.kind === 'merch' && p.category === c.handle,
      },
    ]),
  ),
};

export const COLLECTION_HANDLES = Object.keys(COLLECTION_DEFS);

/** @param {string} handle */
export function getCollection(handle) {
  const def = COLLECTION_DEFS[handle];
  if (!def) return null;
  return {
    handle,
    title: def.title,
    eyebrow: def.eyebrow,
    description: def.description,
    club: Boolean(def.club),
    products: allProducts().filter(def.filter),
  };
}

/**
 * Búsqueda simple sobre el catálogo local (título > notas/descripción > tags).
 * @param {string} query
 */
export function searchProducts(query) {
  const q = (query ?? '').trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const score = (p) => {
    const title = p.title.toLowerCase();
    const body = [p.description, p.notes, p.subtitle, ...(p.tags ?? [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    let s = 0;
    for (const t of terms) {
      if (title.includes(t)) s += 3;
      else if (body.includes(t)) s += 1;
      else return 0;
    }
    return s;
  };
  return allProducts()
    .map((p) => ({p, s: score(p)}))
    .filter(({s}) => s > 0)
    .sort((a, b) => b.s - a.s)
    .map(({p}) => p);
}

/**
 * Sugerencias para el upsell del carrito: productos que no están en el carrito.
 * @param {string[]} excludeHandles
 * @param {number} [limit]
 */
export function upsellSuggestions(excludeHandles, limit = 2) {
  const priority = ['kit-tres-origenes', 'bourbon-rosado', 'pacamara'];
  const all = allProducts();
  const ranked = [
    ...priority.map((h) => all.find((p) => p.handle === h)).filter(Boolean),
    ...all,
  ];
  const seen = new Set();
  const out = [];
  for (const p of ranked) {
    if (seen.has(p.handle) || excludeHandles.includes(p.handle)) continue;
    seen.add(p.handle);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
