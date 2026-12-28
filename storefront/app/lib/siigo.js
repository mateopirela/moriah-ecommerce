/**
 * Siigo — armado de la factura a partir de un pedido. Todo aquí es puro (sin red ni
 * base de datos) para poder probarlo; el cliente del API vive en `siigo.server.js`.
 */
import {getTaxRegime} from '~/data/billing';
import {BUNDLE, getCafe} from '~/data/cafes';
import {DANE_MUNICIPIOS} from '~/data/dane';
import {SIIGO, SIIGO_PRODUCTS, SIIGO_STATE_CODES} from '~/data/siigo';

/** Error de datos del pedido o de configuración: el mensaje es para el panel. */
export class SiigoOrderError extends Error {}

const digits = (value) => String(value ?? '').replace(/\D/g, '');

const normalize = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/**
 * Dígito de verificación de un NIT (algoritmo de la DIAN).
 * @param {string} nit sin el dígito de verificación
 */
export function nitCheckDigit(nit) {
  const weights = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const sum = [...digits(nit)].reverse().reduce((acc, d, i) => acc + Number(d) * weights[i], 0);
  const mod = sum % 11;
  return mod > 1 ? 11 - mod : mod;
}

/**
 * El checkout pide "cédula o NIT" en un solo campo. Se toma como NIT de empresa un
 * número de 9 dígitos que empieza por 8 o 9, con o sin su dígito de verificación.
 * @param {string} value
 * @returns {{identification: string, company: boolean, checkDigit?: string}|null}
 */
export function parseIdentification(value) {
  const id = digits(value);
  if (!id) return null;
  if (/^[89]\d{8}$/.test(id)) {
    return {identification: id, company: true, checkDigit: String(nitCheckDigit(id))};
  }
  if (/^[89]\d{9}$/.test(id) && nitCheckDigit(id.slice(0, 9)) === Number(id[9])) {
    return {identification: id.slice(0, 9), company: true, checkDigit: id[9]};
  }
  return {identification: id, company: false};
}

/** "Ana María Pérez Gómez" → ["Ana María", "Pérez Gómez"]. Siigo pide nombres y apellidos. */
export function splitName(fullName) {
  const words = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Cliente', 'Web'];
  if (words.length === 1) return [words[0], words[0]];
  const firstNames = words.length >= 4 ? 2 : 1;
  return [words.slice(0, firstNames).join(' '), words.slice(firstNames).join(' ')];
}

/**
 * Ciudad de Siigo (códigos DANE) para un destino, o null si no se reconoce el municipio.
 * El cliente escribe la ciudad a mano: se acepta el nombre oficial o el de uso ("Cali"
 * por "Santiago de Cali", "Cartagena" por "Cartagena de Indias") si no hay ambigüedad.
 * @param {{city?: string, region?: string}} place
 */
export function siigoCity({city, region} = {}) {
  const name = normalize(city).replace(/,.*$/, '').replace(/ d\.?c\.?$/, '').replace(/\s+/g, ' ').trim();
  if (!name) return null;
  // Bogotá es su propio departamento, aunque el cliente elija Cundinamarca.
  if (name === 'bogota') return {country_code: 'Co', state_code: '11', city_code: '11001'};
  const stateCode = SIIGO_STATE_CODES[region];
  const municipios = DANE_MUNICIPIOS[stateCode];
  if (!municipios) return null;
  let cityCode = municipios[name];
  if (!cityCode) {
    const close = Object.keys(municipios).filter((m) => m.endsWith(` ${name}`) || m.startsWith(`${name} `));
    if (close.length === 1) cityCode = municipios[close[0]];
  }
  return cityCode ? {country_code: 'Co', state_code: stateCode, city_code: cityCode} : null;
}

/**
 * Identificación con la que se factura un pedido. Los pedidos de negocio traen el NIT
 * en `taxId`; los demás, la cédula del checkout. Sin ninguna: Consumidor Final.
 * @param {any} order
 */
export function orderIdentification(order) {
  const s = order.shipping ?? {};
  // El comprador dijo que factura con NIT: no hay que adivinarlo por el número.
  const nit = s.docType === 'NIT' ? digits(s.taxId || s.cedula) : '';
  if (nit) {
    const parsed = parseIdentification(nit);
    const identification = parsed?.company ? parsed.identification : nit;
    return {
      identification,
      company: Boolean(parsed?.company),
      nit: true,
      checkDigit: parsed?.company ? parsed.checkDigit : String(nitCheckDigit(identification)),
    };
  }
  return (
    parseIdentification(s.taxId) ??
    parseIdentification(s.cedula) ?? {identification: SIIGO.finalConsumerId, company: false, generic: true}
  );
}

/**
 * Cuerpo de POST /v1/customers para el comprador de un pedido.
 * @param {any} order
 * @param {{email: string, name: string, phone?: string|null}|null} customer
 */
export function siigoCustomerPayload(order, customer) {
  const s = order.shipping ?? {};
  const id = orderIdentification(order);
  const contactName = customer?.name || s.name || '';
  const [firstName, lastName] = splitName(contactName);
  const regime = s.docType === 'NIT' ? getTaxRegime(s.taxRegime) : null;
  const usesNit = id.company || id.nit;
  const phone = digits(s.phone ?? customer?.phone).slice(-10);
  const city = siigoCity(s);
  const address = [s.address, s.address2, city ? null : [s.city, s.region].filter(Boolean).join(', ')]
    .filter(Boolean)
    .join(', ')
    .slice(0, 256);

  return {
    type: 'Customer',
    person_type: id.company ? 'Company' : 'Person',
    id_type: usesNit ? '31' : '13',
    identification: id.identification,
    ...(usesNit ? {check_digit: id.checkDigit} : {}),
    name: id.company
      ? [(s.razonSocial || s.businessName || s.name || contactName).slice(0, 100)]
      : id.nit && s.razonSocial
        ? splitName(s.razonSocial)
        : [firstName, lastName],
    branch_office: 0,
    active: true,
    vat_responsible: regime?.vat ?? false,
    fiscal_responsibilities: [{code: regime?.code ?? 'R-99-PN'}],
    address: {address, ...(city ? {city} : {})},
    phones: phone ? [{number: phone}] : [],
    contacts: [
      {
        first_name: firstName,
        last_name: lastName,
        email: customer?.email ?? '',
        ...(phone ? {phone: {number: phone}} : {}),
      },
    ],
  };
}

/**
 * Parte un total con IVA incluido en base e impuesto, en centavos, de modo que
 * base + redondeo(base × tarifa) dé exactamente el total (así lo calcula Siigo).
 * @param {number} totalCents
 * @param {number} rate porcentaje de IVA (5, 19, 0)
 */
export function splitTaxIncluded(totalCents, rate) {
  const tax = (base) => Math.round((base * rate) / 100);
  const guess = Math.round((totalCents * 100) / (100 + rate));
  const baseCents = [guess, guess - 1, guess + 1].find((b) => b + tax(b) === totalCents) ?? guess;
  return {baseCents, taxCents: tax(baseCents), totalCents: baseCents + tax(baseCents)};
}

const optionValue = (line, name) => (line.options ?? []).find((o) => o.name === name)?.value;

/** Descripción de la línea: la molienda no tiene código propio en Siigo, va aquí. */
function lineDescription(title, line) {
  return [title, optionValue(line, 'Gramaje') ?? '250 g', optionValue(line, 'Molienda')]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 250);
}

/**
 * Líneas del pedido con el kit abierto en sus cafés: el precio del kit se reparte en
 * proporción al precio de cada café y el último absorbe el redondeo.
 * @param {any[]} items
 */
export function expandOrderLines(items) {
  return (items ?? []).flatMap((line) => {
    if (line.handle !== BUNDLE.handle) {
      return [{handle: line.handle, title: line.title, line, quantity: line.quantity, unitPrice: line.unitPrice}];
    }
    const cafes = BUNDLE.includes.map((h) => getCafe(h)).filter(Boolean);
    const full = cafes.reduce((acc, c) => acc + c.price, 0);
    let left = line.unitPrice;
    return cafes.map((cafe, i) => {
      const unitPrice = i === cafes.length - 1 ? left : Math.round((line.unitPrice * cafe.price) / full);
      left -= unitPrice;
      return {
        handle: cafe.handle,
        title: `${cafe.title} (${BUNDLE.title})`,
        line,
        quantity: line.quantity,
        unitPrice,
      };
    });
  });
}

/** Una línea de factura de Siigo a partir de un total con IVA incluido. Sin `tax`: no lleva IVA. */
function invoiceItem({code, tax, description, quantity, totalCents}) {
  const split = splitTaxIncluded(totalCents, tax?.rate ?? 0);
  return {
    item: {
      code,
      description,
      quantity,
      // Hasta 6 decimales: Siigo redondea cantidad × precio a 2 y da la base exacta.
      price: Number((split.baseCents / 100 / quantity).toFixed(6)),
      ...(tax ? {taxes: [{id: tax.id}]} : {}),
    },
    totalCents: split.totalCents,
  };
}

/**
 * Líneas de factura para un total. Hay totales que ninguna base + IVA redondeado alcanza
 * (16 bolsas de 43.000 al 5 %, por ejemplo: da 688.000,01 o 687.999,99). En ese caso la
 * línea se parte en dos cantidades que sí dan exacto, para que la factura sume lo cobrado.
 */
function invoiceItems(line) {
  const whole = invoiceItem(line);
  if (whole.totalCents === line.totalCents) return [whole];
  for (let k = 1; k < line.quantity; k += 1) {
    const firstCents = Math.round((line.totalCents * (line.quantity - k)) / line.quantity);
    const parts = [
      invoiceItem({...line, quantity: line.quantity - k, totalCents: firstCents}),
      invoiceItem({...line, quantity: k, totalCents: line.totalCents - firstCents}),
    ];
    if (parts[0].totalCents + parts[1].totalCents === line.totalCents) return parts;
  }
  return [whole];
}

/**
 * Lo cobrado por los productos puede no ser la suma de las líneas: un código de descuento
 * se guarda en el total y no en cada línea, y una suscripción cobra al precio vigente. La
 * diferencia se reparte en proporción entre las líneas y la última absorbe el redondeo.
 * @param {Array<{totalCents: number}>} lines
 * @param {number} targetCents
 */
export function prorateLines(lines, targetCents) {
  const sum = lines.reduce((acc, l) => acc + l.totalCents, 0);
  if (sum === targetCents) return lines;
  // Más de la mitad de diferencia no es un descuento: es un pedido mal armado.
  if (sum <= 0 || targetCents <= 0 || Math.abs(targetCents - sum) > sum / 2) {
    throw new SiigoOrderError(
      `Los productos suman ${sum / 100} y el pedido cobró ${targetCents / 100} por ellos.`,
    );
  }
  let left = targetCents;
  return lines.map((l, i) => {
    const totalCents = i === lines.length - 1 ? left : Math.round((l.totalCents * targetCents) / sum);
    left -= totalCents;
    return {...l, totalCents};
  });
}

/** Fecha de hoy en Colombia, como la pide Siigo (yyyy-MM-dd). */
export function bogotaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Bogota'}).format(now);
}

/**
 * Cuerpo de POST /v1/invoices para un pedido pagado. Los precios de la web ya incluyen
 * el IVA, así que cada línea se parte en base + impuesto. Lanza `SiigoOrderError` si
 * falta configuración o si lo facturado no cuadra con lo cobrado.
 * @param {any} order
 * @param {{identification: string}} id
 * @param {{now?: Date, config?: typeof SIIGO, products?: typeof SIIGO_PRODUCTS}} [options]
 */
export function siigoInvoicePayload(order, id, {now, config = SIIGO, products = SIIGO_PRODUCTS} = {}) {
  if (!config.paymentId) throw new SiigoOrderError('Falta definir la forma de pago de Siigo.');

  const lines = expandOrderLines(order.items);
  const unmapped = [...new Set(lines.filter((l) => !products[l.handle]).map((l) => l.title))];
  if (unmapped.length) {
    throw new SiigoOrderError(`Todavía no se factura por Siigo: ${unmapped.join(', ')}.`);
  }

  const productLines = prorateLines(
    lines.map((l) => ({
      ...products[l.handle],
      description: lineDescription(l.title, l.line),
      quantity: l.quantity,
      totalCents: Math.round(l.unitPrice * l.quantity * 100),
    })),
    order.amountCents - order.shippingCents,
  );
  const built = productLines.flatMap(invoiceItems);
  if (order.shippingCents > 0) {
    if (!config.shipping) {
      throw new SiigoOrderError('El pedido cobra envío y falta definir con qué producto de Siigo se factura.');
    }
    built.push(
      invoiceItem({...config.shipping, description: 'Envío', quantity: 1, totalCents: order.shippingCents}),
    );
  }

  const totalCents = built.reduce((acc, b) => acc + b.totalCents, 0);
  // Lo normal es que dé exacto. Queda un peso de tolerancia para el caso raro de una
  // línea de una sola unidad cuyo total ninguna base + IVA alcanza (difiere en 1 centavo).
  if (Math.abs(totalCents - order.amountCents) >= 100) {
    throw new SiigoOrderError(
      `La factura daría ${totalCents / 100} y el pedido se cobró por ${order.amountCents / 100}.`,
    );
  }

  const date = bogotaDate(now);
  return {
    document: {id: config.documentId},
    date,
    customer: {identification: id.identification, branch_office: 0},
    cost_center: config.costCenter,
    seller: config.seller,
    stamp: {send: Boolean(config.stamp)},
    mail: {send: Boolean(config.stamp && config.sendMail)},
    observations: `Pedido web ${order.reference}`,
    items: built.map((b) => b.item),
    payments: [{id: config.paymentId, value: totalCents / 100, due_date: date}],
  };
}

/** Llave de idempotencia de Siigo: alfanumérica, máximo 30 caracteres. */
export function siigoIdempotencyKey(reference) {
  return String(reference).replace(/[^a-zA-Z0-9]/g, '').slice(0, 30);
}
