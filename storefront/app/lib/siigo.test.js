import {describe, expect, it} from 'vitest';
import {SIIGO, SIIGO_PRODUCTS, SIIGO_TAXES} from '~/data/siigo';
import {
  SiigoOrderError,
  expandOrderLines,
  nitCheckDigit,
  prorateLines,
  orderIdentification,
  parseIdentification,
  siigoCity,
  siigoCustomerPayload,
  siigoIdempotencyKey,
  siigoInvoicePayload,
  splitName,
  splitTaxIncluded,
} from './siigo';

const config = {...SIIGO, paymentId: 13965, stamp: false, sendMail: false, shipping: {code: 'ENVIO', tax: SIIGO_TAXES.iva19}};
const options = [
  {name: 'Gramaje', value: '250 g'},
  {name: 'Molienda', value: 'Grano entero'},
];
const line = (handle, title, unitPrice, quantity = 1) => ({
  handle,
  title,
  options,
  quantity,
  unitPrice,
  totalPrice: unitPrice * quantity,
});
const order = (items, shippingCents = 0) => ({
  reference: 'MOR-TEST-ABC123',
  items,
  shippingCents,
  amountCents: items.reduce((acc, i) => acc + i.totalPrice * 100, 0) + shippingCents,
  shipping: {
    name: 'Ana María Pérez Gómez',
    cedula: '1045678901',
    phone: '+57 300 123 4567',
    address: 'Calle 10 # 20-30',
    address2: 'Apto 301',
    city: 'Barranquilla',
    region: 'Atlántico',
  },
});

/** Total de una línea como lo calcula Siigo: base y IVA redondeados a 2 decimales. */
function siigoTotal(item, rate) {
  const base = Math.round(item.quantity * item.price * 100) / 100;
  return Math.round((base + Math.round(base * rate) / 100) * 100) / 100;
}

describe('identificación', () => {
  it('calcula el dígito de verificación de NIT reales', () => {
    expect(nitCheckDigit('900236520')).toBe(7);
    expect(nitCheckDigit('902088533')).toBe(4);
    expect(nitCheckDigit('901907611')).toBe(2);
    expect(nitCheckDigit('901484212')).toBe(1);
    expect(nitCheckDigit('901404135')).toBe(9);
  });

  it('distingue NIT de cédula', () => {
    expect(parseIdentification('900.236.520-7')).toEqual({identification: '900236520', company: true, checkDigit: '7'});
    expect(parseIdentification('900236520')).toEqual({identification: '900236520', company: true, checkDigit: '7'});
    expect(parseIdentification('1045678901')).toEqual({identification: '1045678901', company: false});
    expect(parseIdentification('32654987')).toEqual({identification: '32654987', company: false});
    // 10 dígitos que empiezan por 9 pero no cuadran como NIT + dígito: es una cédula.
    expect(parseIdentification('9002365201').company).toBe(false);
    expect(parseIdentification('')).toBeNull();
  });

  it('usa el NIT del negocio, la cédula o Consumidor Final', () => {
    expect(orderIdentification({shipping: {taxId: '900.236.520-7', cedula: '123456'}}).identification).toBe('900236520');
    expect(orderIdentification({shipping: {cedula: '123456'}}).identification).toBe('123456');
    expect(orderIdentification({shipping: {}})).toMatchObject({identification: '222222222222', generic: true});
  });
});

describe('cliente', () => {
  it('separa nombres y apellidos', () => {
    expect(splitName('Ana María Pérez Gómez')).toEqual(['Ana María', 'Pérez Gómez']);
    expect(splitName('Ana Pérez Gómez')).toEqual(['Ana', 'Pérez Gómez']);
    expect(splitName('Ana Pérez')).toEqual(['Ana', 'Pérez']);
    expect(splitName('Ana')).toEqual(['Ana', 'Ana']);
  });

  it('resuelve los códigos de ciudad que conoce y deja pasar los que no', () => {
    expect(siigoCity({city: 'Barranquilla', region: 'Atlántico'})).toEqual({country_code: 'Co', state_code: '08', city_code: '08001'});
    expect(siigoCity({city: ' Bogotá D.C. ', region: 'Bogotá D.C.'})?.city_code).toBe('11001');
    expect(siigoCity({city: 'Medellín', region: 'Antioquia'})?.city_code).toBe('05001');
    expect(siigoCity({city: 'Soledad', region: 'Atlántico'})?.city_code).toBe('08758');
    expect(siigoCity({city: 'Cartagena de Indias', region: 'Bolívar'})?.city_code).toBe('13001');
    expect(siigoCity({city: 'Sabanalarga', region: 'Atlántico'})?.city_code).toBe('08638');
    // Bogotá es su propio departamento aunque el cliente elija Cundinamarca.
    expect(siigoCity({city: 'Bogotá', region: 'Cundinamarca'})).toEqual({country_code: 'Co', state_code: '11', city_code: '11001'});
  });

  it('acepta el nombre de uso de una ciudad cuando no hay duda', () => {
    expect(siigoCity({city: 'Cali', region: 'Valle del Cauca'})?.city_code).toBe('76001');
    expect(siigoCity({city: 'Cúcuta', region: 'Norte de Santander'})?.city_code).toBe('54001');
    expect(siigoCity({city: 'Cartagena', region: 'Bolívar'})?.city_code).toBe('13001');
    expect(siigoCity({city: 'Buga', region: 'Valle del Cauca'})?.city_code).toBe('76111');
    // "Santa" en Magdalena puede ser Santa Marta, Santa Ana...: no se adivina.
    expect(siigoCity({city: 'Santa', region: 'Magdalena'})).toBeNull();
    expect(siigoCity({city: 'Vereda El Encanto', region: 'Huila'})).toBeNull();
    expect(siigoCity({city: '', region: 'Huila'})).toBeNull();
  });

  it('arma una persona con su contacto', () => {
    const payload = siigoCustomerPayload(order([line('caturra', 'Caturra', 43000)]), {
      email: 'ana@example.com',
      name: 'Ana María Pérez Gómez',
      phone: '3001234567',
    });
    expect(payload).toMatchObject({
      person_type: 'Person',
      id_type: '13',
      identification: '1045678901',
      name: ['Ana María', 'Pérez Gómez'],
      address: {address: 'Calle 10 # 20-30, Apto 301', city: {city_code: '08001'}},
      phones: [{number: '3001234567'}],
      contacts: [{first_name: 'Ana María', last_name: 'Pérez Gómez', email: 'ana@example.com'}],
    });
    expect(payload.check_digit).toBeUndefined();
  });

  it('arma una empresa a nombre del negocio; la ciudad sin código va en la dirección', () => {
    const o = order([line('caturra', 'Caturra', 43000)]);
    o.shipping = {...o.shipping, cedula: undefined, taxId: '900.236.520-7', businessName: 'Café Luna SAS', name: 'Café Luna SAS (Ana Pérez)', city: 'Vereda El Encanto'};
    const payload = siigoCustomerPayload(o, {email: 'ana@example.com', name: 'Ana Pérez'});
    expect(payload).toMatchObject({
      person_type: 'Company',
      id_type: '31',
      identification: '900236520',
      check_digit: '7',
      name: ['Café Luna SAS'],
      contacts: [{first_name: 'Ana', last_name: 'Pérez'}],
    });
    expect(payload.address).toEqual({address: 'Calle 10 # 20-30, Apto 301, Vereda El Encanto, Atlántico'});
  });
});

describe('IVA incluido', () => {
  it('la base más su IVA da el total exacto', () => {
    for (const [total, rate] of [[4500000, 5], [4300000, 5], [14400000, 5], [1500000, 19], [600000, 19], [11900000, 5], [1234500, 0]]) {
      const split = splitTaxIncluded(total, rate);
      expect(split.baseCents + split.taxCents).toBe(total);
      expect(split.taxCents).toBe(Math.round((split.baseCents * rate) / 100));
    }
  });
});

describe('factura', () => {
  it('factura cada café con su código, sin IVA en el precio y con la molienda en la descripción', () => {
    const o = order([line('bourbon-rosado', 'Bourbon Rosado', 45000, 2), line('caturra', 'Caturra', 43000)]);
    const payload = siigoInvoicePayload(o, {identification: '1045678901'}, {config, now: new Date('2026-12-21T20:00:00Z')});
    expect(payload).toMatchObject({
      document: {id: 32481},
      date: '2026-12-21',
      customer: {identification: '1045678901', branch_office: 0},
      cost_center: 138,
      seller: 672,
      stamp: {send: false},
      mail: {send: false},
      observations: 'Pedido web MOR-TEST-ABC123',
      payments: [{id: 13965, value: 133000, due_date: '2026-12-21'}],
    });
    expect(payload.items[0]).toEqual({
      code: '1399992',
      description: 'Bourbon Rosado · 250 g · Grano entero',
      quantity: 2,
      price: 42857.145,
      taxes: [{id: 15014}],
    });
    // Lo que Siigo va a calcular por línea suma lo cobrado.
    expect(payload.items.reduce((acc, i) => acc + siigoTotal(i, 5), 0)).toBe(133000);
  });

  it('la fecha es la de Colombia aunque en UTC ya sea el día siguiente', () => {
    const o = order([line('caturra', 'Caturra', 43000)]);
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config, now: new Date('2026-12-22T03:30:00Z')});
    expect(payload.date).toBe('2026-12-21');
  });

  it('abre el kit en sus tres cafés sin perder un peso', () => {
    const lines = expandOrderLines([line('kit-tres-origenes', 'Kit Tres Variedades', 133000, 2)]);
    expect(lines.map((l) => l.handle)).toEqual(['bourbon-rosado', 'caturra', 'geisha']);
    expect(lines.reduce((acc, l) => acc + l.unitPrice, 0)).toBe(133000);
    expect(lines.every((l) => l.quantity === 2)).toBe(true);

    const o = order([line('kit-tres-origenes', 'Kit Tres Variedades', 133000, 2)]);
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
    expect(payload.items.map((i) => i.code)).toEqual(['1399992', '1399995', '1399991']);
    expect(payload.payments[0].value).toBe(266000);
  });

  it('factura el envío con su propio producto e IVA', () => {
    const o = order([line('caturra', 'Caturra', 43000)], 1500000);
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
    const shipping = payload.items.at(-1);
    expect(shipping).toMatchObject({code: 'ENVIO', description: 'Envío', quantity: 1, taxes: [{id: 15013}]});
    expect(siigoTotal(shipping, 19)).toBe(15000);
    expect(payload.payments[0].value).toBe(58000);
  });

  it('el envío sin IVA va por su valor completo y sin impuestos', () => {
    const o = order([line('de-la-casa', 'De la casa', 43000)], 600000);
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config: {...config, shipping: {code: 'ENVIO', tax: null}}});
    expect(payload.items[0].code).toBe('1393265');
    expect(payload.items.at(-1)).toEqual({code: 'ENVIO', description: 'Envío', quantity: 1, price: 6000});
    expect(payload.payments[0].value).toBe(49000);
  });

  it('envía a la DIAN y por correo solo si está activado', () => {
    const o = order([line('caturra', 'Caturra', 43000)]);
    const sent = siigoInvoicePayload(o, {identification: '1'}, {config: {...config, stamp: true, sendMail: true}});
    expect(sent.stamp).toEqual({send: true});
    expect(sent.mail).toEqual({send: true});
    const mailOnly = siigoInvoicePayload(o, {identification: '1'}, {config: {...config, stamp: false, sendMail: true}});
    expect(mailOnly.mail).toEqual({send: false});
  });

  it('no factura si falta configuración o un producto no tiene código', () => {
    const o = order([line('caturra', 'Caturra', 43000)]);
    const id = {identification: '1'};
    expect(() => siigoInvoicePayload(o, id, {config: {...config, paymentId: null}})).toThrow(SiigoOrderError);
    expect(() => siigoInvoicePayload(order([line('gorra-la-pausa', 'Gorra La Pausa', 120000)]), id, {config})).toThrow(/Gorra La Pausa/);
    expect(() => siigoInvoicePayload(order([line('caturra', 'Caturra', 43000)], 600000), id, {config: {...config, shipping: null}})).toThrow(/envío/);
  });

  it('con código de descuento factura lo que se cobró, repartido entre las líneas', () => {
    // MIPRIMERTINTO10: 10 % sobre los productos, el envío se cobra completo.
    const o = order([line('caturra', 'Caturra', 43000), line('geisha', 'Geisha', 60000, 2)], 1500000);
    o.amountCents -= 1630000;
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
    expect(payload.payments[0].value).toBe(o.amountCents / 100);
    const cafes = payload.items.filter((i) => i.code !== 'ENVIO');
    expect(cafes.reduce((acc, i) => acc + Math.round(siigoTotal(i, 5) * 100), 0)).toBe(14670000);
    expect(siigoTotal(payload.items.at(-1), 19)).toBe(15000);
  });

  it('reparte la diferencia en proporción y la última línea absorbe el redondeo', () => {
    const lines = prorateLines([{totalCents: 4300000}, {totalCents: 4500000}, {totalCents: 5000000}], 12420000);
    expect(lines.map((l) => l.totalCents)).toEqual([3870000, 4050000, 4500000]);
    const odd = prorateLines([{totalCents: 100}, {totalCents: 100}, {totalCents: 100}], 200);
    expect(odd.reduce((acc, l) => acc + l.totalCents, 0)).toBe(200);
    expect(prorateLines([{totalCents: 4300000}], 4300000)).toEqual([{totalCents: 4300000}]);
  });

  it('una suscripción que cobra al precio vigente se factura por lo cobrado', () => {
    const o = order([line('caturra', 'Caturra · Club Moriah', 36500, 2)]);
    o.amountCents = 7480000;
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
    expect(payload.payments[0].value).toBe(74800);
  });

  it('parte en dos una línea cuyo total no se alcanza con base + IVA', () => {
    // 16 × 43.000 = 688.000: en una sola línea Siigo daría 688.000,01 o 687.999,99.
    const o = order([line('caturra', 'Caturra', 43000, 16)]);
    const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
    expect(payload.items.map((i) => i.quantity)).toEqual([15, 1]);
    expect(payload.items.every((i) => i.code === '1399995')).toBe(true);
    expect(payload.items.reduce((acc, i) => acc + Math.round(siigoTotal(i, 5) * 100), 0)).toBe(68800000);
    expect(payload.payments[0].value).toBe(688000);
  });

  it('los combos de negocio de una sola variedad dan exacto', () => {
    for (const quantity of [6, 12, 16, 24, 36, 48]) {
      for (const unitPrice of [36600, 38700, 40500, 43000, 45000, 48000, 50000, 60000]) {
        const o = order([line('caturra', 'Caturra', unitPrice, quantity)]);
        const payload = siigoInvoicePayload(o, {identification: '1'}, {config});
        const total = payload.items.reduce((acc, i) => acc + Math.round(siigoTotal(i, 5) * 100), 0);
        expect(total, `${quantity} × ${unitPrice}`).toBe(o.amountCents);
        expect(payload.payments[0].value).toBe(o.amountCents / 100);
      }
    }
  });

  it('no factura si lo cobrado no se parece a la suma de las líneas', () => {
    const o = order([line('caturra', 'Caturra', 43000)]);
    o.amountCents = 43000 * 100 * 2;
    expect(() => siigoInvoicePayload(o, {identification: '1'}, {config})).toThrow(/Los productos suman/);
    o.amountCents = 100000;
    expect(() => siigoInvoicePayload(o, {identification: '1'}, {config})).toThrow(/Los productos suman/);
  });

  it('todos los cafés configurados existen en el catálogo', async () => {
    const {getCafe} = await import('~/data/cafes');
    for (const handle of Object.keys(SIIGO_PRODUCTS)) expect(getCafe(handle), handle).toBeTruthy();
  });

  it('la llave de idempotencia es alfanumérica y corta', () => {
    expect(siigoIdempotencyKey('MOR-MB5X2K1A-A1B2C3')).toBe('MORMB5X2K1AA1B2C3');
    expect(siigoIdempotencyKey('X'.repeat(40))).toHaveLength(30);
  });
});

describe('datos de facturación', () => {
  it('la cédula, el NIT y la razón social no salen en lo que se muestra del envío', async () => {
    const {publicShipping} = await import('./checkout-form');
    const shown = publicShipping({
      name: 'Café Luna SAS (Ana Pérez)',
      cedula: '1045678901',
      taxId: '900.236.520-7',
      businessName: 'Café Luna SAS',
      dataConsentAt: '2026-12-21T00:00:00Z',
      phone: '3001234567',
      address: 'Calle 10 # 20-30',
      address2: null,
      city: 'Barranquilla',
      region: 'Atlántico',
      country: 'CO',
    });
    expect(Object.keys(shown).sort()).toEqual(['address', 'address2', 'city', 'country', 'name', 'phone', 'region']);
    expect(publicShipping(undefined).name).toBeUndefined();
  });
});

describe('factura con NIT', () => {
  it('usa la razón social y el régimen que eligió el comprador', () => {
    const payload = siigoCustomerPayload(
      {shipping: {docType: 'NIT', cedula: '900123456', razonSocial: 'Cafés del Norte S.A.S.', taxRegime: 'iva'}},
      {email: 'a@b.co', name: 'Ana Pérez'},
    );
    expect(payload).toMatchObject({
      person_type: 'Company',
      id_type: '31',
      identification: '900123456',
      name: ['Cafés del Norte S.A.S.'],
      vat_responsible: true,
      fiscal_responsibilities: [{code: 'R-99-PN'}],
    });
  });

  it('una persona natural con NIT va como persona con documento NIT', () => {
    const payload = siigoCustomerPayload(
      {shipping: {docType: 'NIT', cedula: '1045678901', razonSocial: 'Ana María Pérez Gómez', taxRegime: 'simple'}},
      {email: 'a@b.co', name: 'Ana'},
    );
    expect(payload).toMatchObject({
      person_type: 'Person',
      id_type: '31',
      name: ['Ana María', 'Pérez Gómez'],
      fiscal_responsibilities: [{code: 'O-47'}],
    });
  });
});
