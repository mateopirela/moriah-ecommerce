/**
 * MORIAH Negocios — condiciones para compras al por mayor (/negocios).
 * Cambia aquí los combos, los descuentos o los tipos de negocio.
 */
export const COMBOS = [
  {id: 'combo-12', bags: 12, discount: 0.15},
  // `freeShipping`: sin costo de envío, salvo a las zonas de REMOTE_REGIONS.
  {id: 'combo-24', bags: 24, discount: 0.2, freeShipping: true},
];

/** Departamentos de difícil acceso: el envío cuesta bastante más y nunca es gratis. */
export const REMOTE_REGIONS = [
  'San Andrés y Providencia',
  'Amazonas',
  'Guainía',
  'Vaupés',
  'Vichada',
];

/** Multiplicador sobre la tarifa general de envío para las zonas de REMOTE_REGIONS. */
export const REMOTE_SHIPPING_MULT = 2;

export const BUSINESS_TYPES = [
  'Cafetería o barra de especialidad',
  'Restaurante',
  'Hotel u hospedaje',
  'Panadería o repostería',
  'Tienda o mercado',
  'Oficina o empresa',
  'Otro',
];
