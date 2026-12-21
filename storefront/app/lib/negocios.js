import {BUSINESS_TYPES, COMBOS, REMOTE_REGIONS, REMOTE_SHIPPING_MULT} from '~/data/negocios';
import {CAFES} from '~/data/cafes';
import {GRINDS, SIZES, SHIPPING_FEE, normalizeText, round100, shippingFor, shippingKnown} from '~/lib/catalog';

/** @param {string} id */
export function getCombo(id) {
  return COMBOS.find((c) => c.id === id) ?? null;
}

/** ¿El destino está en un departamento de difícil acceso? */
export function isRemote(place) {
  const region = normalizeText(typeof place === 'string' ? '' : place?.region);
  return Boolean(region) && REMOTE_REGIONS.some((r) => normalizeText(r) === region);
}

/** Precio por bolsa dentro de un combo. */
export function wholesalePrice(cafe, combo) {
  return round100(cafe.price * (1 - combo.discount));
}

/**
 * Valoriza un combo. Se usa en la página (resumen en vivo) y en el servidor (cobro).
 * El envío gratis de la tienda no aplica aquí: se cobra según la ciudad, salvo en los combos
 * con `freeShipping`. A las zonas remotas se les cobra más y nunca es gratis.
 * @param {{comboId: string, quantities: Record<string, number>, grind?: string,
 *   place?: {city?: string, region?: string}}} input
 */
export function priceCombo({comboId, quantities, grind, place}) {
  const combo = getCombo(comboId) ?? COMBOS[0];
  const chosenGrind = GRINDS.includes(grind) ? grind : GRINDS[0];
  const lines = CAFES.map((cafe) => {
    const quantity = Math.max(0, Math.floor(Number(quantities?.[cafe.handle]) || 0));
    const unitPrice = wholesalePrice(cafe, combo);
    return {
      handle: cafe.handle,
      title: cafe.title,
      image: cafe.image,
      options: [
        {name: 'Gramaje', value: SIZES[0].label},
        {name: 'Molienda', value: chosenGrind},
      ],
      quantity,
      unitPrice,
      totalPrice: unitPrice * quantity,
      fullPrice: cafe.price * quantity,
    };
  }).filter((l) => l.quantity > 0);
  const bags = lines.reduce((acc, l) => acc + l.quantity, 0);
  const subtotal = lines.reduce((acc, l) => acc + l.totalPrice, 0);
  const savings = lines.reduce((acc, l) => acc + l.fullPrice - l.totalPrice, 0);
  const shippingPending = !shippingKnown(place);
  const remote = isRemote(place);
  let shipping = 0;
  if (!shippingPending) {
    if (remote) shipping = SHIPPING_FEE * REMOTE_SHIPPING_MULT;
    else shipping = combo.freeShipping ? 0 : shippingFor(0, place);
  }
  return {
    combo,
    // `fullPrice` solo sirve para calcular el ahorro: no se guarda en el pedido.
    lines: lines.map((l) => {
      const line = {...l};
      delete line.fullPrice;
      return line;
    }),
    bags,
    complete: bags === combo.bags,
    subtotal,
    savings,
    shipping,
    shippingPending,
    shippingFree: !shippingPending && shipping === 0,
    remote,
    total: subtotal + shipping,
  };
}

/** Lee y valida del formulario los datos propios del negocio y la selección. */
export function parseBusinessOrder(formData) {
  const text = (name) => String(formData.get(name) ?? '').trim();
  const comboId = text('combo');
  const combo = getCombo(comboId);
  const quantities = Object.fromEntries(
    CAFES.map((c) => [c.handle, Number(formData.get(`qty-${c.handle}`) ?? 0)]),
  );
  const business = {
    name: text('businessName').slice(0, 120),
    taxId: text('taxId').slice(0, 20),
    type: text('businessType'),
  };
  const errors = {};
  if (business.name.length < 2) errors.businessName = 'Escribe el nombre del negocio';
  if (!/^[\d.\-\s]{5,20}$/.test(business.taxId)) errors.taxId = 'Escribe el NIT o la cédula (solo números)';
  if (!BUSINESS_TYPES.includes(business.type)) errors.businessType = 'Elige el tipo de negocio';
  if (!combo) errors.combo = 'Elige un combo';
  else {
    const values = Object.values(quantities);
    const valid = values.every((n) => Number.isInteger(n) && n >= 0);
    if (!valid || values.reduce((a, b) => a + b, 0) !== combo.bags) {
      errors.mix = `Completa exactamente ${combo.bags} bolsas`;
    }
  }
  return {comboId, quantities, grind: text('grind'), business, errors};
}

/** Nota que ve la tienda en el panel y en el aviso del pedido. */
export function businessNotes({business, combo, notes}) {
  return [
    `NEGOCIO: ${business.name}`,
    `NIT/CC ${business.taxId}`,
    business.type,
    `Combo de ${combo.bags} (−${Math.round(combo.discount * 100)} %)`,
    notes || null,
  ]
    .filter(Boolean)
    .join(' · ');
}
