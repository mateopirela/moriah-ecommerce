/**
 * Datos de facturación electrónica que se piden cuando el comprador factura con NIT.
 * `code` es la responsabilidad fiscal de la DIAN que recibe Siigo y `vat` si es
 * responsable de IVA. Revisar con el contador antes de cambiar.
 */
export const TAX_REGIMES = [
  {id: 'iva', label: 'Responsable de IVA', code: 'R-99-PN', vat: true},
  {id: 'no-iva', label: 'No responsable de IVA', code: 'R-99-PN', vat: false},
  {id: 'simple', label: 'Régimen Simple de Tributación', code: 'O-47', vat: false},
  {id: 'gran-contribuyente', label: 'Gran contribuyente', code: 'O-13', vat: true},
  {id: 'autorretenedor', label: 'Autorretenedor', code: 'O-15', vat: true},
  {id: 'agente-iva', label: 'Agente de retención de IVA', code: 'O-23', vat: true},
];

/** @param {string} id */
export const getTaxRegime = (id) => TAX_REGIMES.find((r) => r.id === id) ?? null;
