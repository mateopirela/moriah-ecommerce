/**
 * MORIAH — configuración de Siigo (facturación electrónica).
 *
 * Aquí van los datos de la cuenta de Siigo que NO son secretos: ids de documento,
 * centro de costo, vendedor, forma de pago y a qué producto de Siigo corresponde cada
 * producto de la web. Las credenciales van en variables de entorno (SIIGO_USERNAME y
 * SIIGO_ACCESS_KEY).
 *
 * Para revisar que todo lo de este archivo existe en la cuenta: `npm run siigo:check`.
 * Este archivo no importa nada a propósito: lo lee también ese script.
 */

/** Impuestos de la cuenta (Siigo → Configuración → Impuestos). */
export const SIIGO_TAXES = {
  iva5: {id: 15014, rate: 5},
  iva19: {id: 15013, rate: 19},
  iva0: {id: 15034, rate: 0},
};

export const SIIGO = {
  /** FV-2 "Factura electrónica de venta". */
  documentId: 32481,
  /** Centro de costo 02-1 MORIAH. */
  costCenter: 138,
  /** Vendedor: el usuario dueño de la llave del API. */
  seller: 672,

  /**
   * Forma de pago de Siigo con la que se registran las ventas de la web: 34182 "Wompi",
   * creada por contabilidad para esto. Con `null` no se crea ninguna factura: es el
   * interruptor de la integración.
   */
  paymentId: 34182,

  /**
   * Servicio de Siigo con el que se factura el envío. Contabilidad (dic. 2026): el envío
   * no lleva IVA y entra como ingreso por servicio, así que va con `tax: null`, p. ej.
   * {code: 'ENVIO', tax: null}. Mientras sea `null`, los pedidos que cobran envío no se
   * facturan solos: quedan con el aviso en /admin/pedidos.
   * Hoy: el 2 "Servicios profesionales / tecnicos / otros" (grupo Servicios, sin impuestos).
   */
  shipping: {code: '2', tax: null},

  /**
   * `true`: la factura se envía a la DIAN apenas se crea (no hay vuelta atrás: para
   * corregirla hace falta una nota crédito). `false`: queda guardada en Siigo sin enviar
   * y contabilidad la envía desde Siigo ("Enviar electrónicamente").
   * La tienda pidió envío automático y con correo al cliente (dic. 2026).
   */
  stamp: true,
  /** `true`: Siigo le manda la factura por correo al cliente. Solo aplica con `stamp`. */
  sendMail: true,

  /** Cliente "Consumidor Final" de Siigo, para pedidos sin cédula. */
  finalConsumerId: '222222222222',
};

/**
 * Producto de la web (handle) → producto de Siigo. Siigo tiene un solo código por
 * variedad, así que la molienda que elige el cliente va en la descripción de la línea.
 * Un producto que no esté aquí impide facturar el pedido (queda el aviso en el panel).
 * El kit no va aquí: se factura como sus tres cafés.
 */
export const SIIGO_PRODUCTS = {
  'bourbon-rosado': {code: '1399992', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH BOURBON ROSADO GRANO 250G
  pacamara: {code: '1399994', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH PACAMARA GRANO 250G
  tabi: {code: '1399990', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH TABI MOL 250G
  papayo: {code: '1399993', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH PAPAYO GRANO 250G
  geisha: {code: '1399991', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH GEISHA GRANO 250G
  caturra: {code: '1399995', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH CATURRA MOL 250G
  'castillo-lavado': {code: '1399996', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH CASTILLO MOL 250G
  'de-la-casa': {code: '1393265', tax: SIIGO_TAXES.iva5}, // CAFE MORIAH ESP MOLIDO 250G (blend molido especial)
  // El merch (caja-el-legado, gorra-la-pausa, camisa-moriah) no se factura todavía, por
  // decisión de la tienda: un pedido que lo traiga queda sin factura y con el aviso en
  // el panel.
};

/** Códigos DANE de departamento, como los pide Siigo en la dirección del cliente. */
export const SIIGO_STATE_CODES = {
  Amazonas: '91',
  Antioquia: '05',
  Arauca: '81',
  Atlántico: '08',
  'Bogotá D.C.': '11',
  Bolívar: '13',
  Boyacá: '15',
  Caldas: '17',
  Caquetá: '18',
  Casanare: '85',
  Cauca: '19',
  Cesar: '20',
  Chocó: '27',
  Córdoba: '23',
  Cundinamarca: '25',
  Guainía: '94',
  Guaviare: '95',
  Huila: '41',
  'La Guajira': '44',
  Magdalena: '47',
  Meta: '50',
  Nariño: '52',
  'Norte de Santander': '54',
  Putumayo: '86',
  Quindío: '63',
  Risaralda: '66',
  'San Andrés y Providencia': '88',
  Santander: '68',
  Sucre: '70',
  Tolima: '73',
  'Valle del Cauca': '76',
  Vaupés: '97',
  Vichada: '99',
};

/**
 * Códigos DANE de municipio (5 dígitos), por nombre en minúsculas y sin tildes. Las
 * capitales salen de la regla departamento + "001" (ver `SIIGO_CAPITALS`); aquí van
 * las demás ciudades a las que más se despacha. Una ciudad que no esté se manda a Siigo
 * sin código de municipio (la dirección escrita sí va completa).
 */
export const SIIGO_CITY_CODES = {
  '08': {soledad: '08758', malambo: '08433', galapa: '08296', 'puerto colombia': '08573'},
  '05': {envigado: '05266', itagui: '05360', bello: '05088'},
  25: {soacha: '25754', chia: '25175'},
  41: {pitalito: '41551'},
  66: {dosquebradas: '66170'},
  68: {floridablanca: '68276'},
  76: {palmira: '76520'},
};

/** Capital de cada departamento (código = departamento + "001"). Cundinamarca no aplica. */
export const SIIGO_CAPITALS = {
  91: 'leticia',
  '05': 'medellin',
  81: 'arauca',
  '08': 'barranquilla',
  11: 'bogota',
  13: 'cartagena',
  15: 'tunja',
  17: 'manizales',
  18: 'florencia',
  85: 'yopal',
  19: 'popayan',
  20: 'valledupar',
  27: 'quibdo',
  23: 'monteria',
  94: 'inirida',
  95: 'san jose del guaviare',
  41: 'neiva',
  44: 'riohacha',
  47: 'santa marta',
  50: 'villavicencio',
  52: 'pasto',
  54: 'cucuta',
  86: 'mocoa',
  63: 'armenia',
  66: 'pereira',
  88: 'san andres',
  68: 'bucaramanga',
  70: 'sincelejo',
  73: 'ibague',
  76: 'cali',
  97: 'mitu',
  99: 'puerto carreno',
};
