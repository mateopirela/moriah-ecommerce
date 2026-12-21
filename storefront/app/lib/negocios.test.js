import {describe, expect, it} from 'vitest';
import {parseBusinessOrder, priceCombo} from './negocios';

const baq = {city: 'Barranquilla', region: 'Atlántico'};

describe('combos para negocios', () => {
  it('aplica el descuento del combo y cobra el envío aunque supere el envío gratis', () => {
    const priced = priceCombo({comboId: 'combo-12', quantities: {pacamara: 12}, place: baq});
    expect(priced.complete).toBe(true);
    expect(priced.lines[0].unitPrice).toBe(42500);
    expect(priced.subtotal).toBe(510000);
    expect(priced.savings).toBe(90000);
    expect(priced.shipping).toBe(6000);
    expect(priced.total).toBe(516000);
  });

  it('el combo de 24 descuenta 20 % y queda pendiente el envío sin ciudad', () => {
    const priced = priceCombo({comboId: 'combo-24', quantities: {tabi: 20}});
    expect(priced.lines[0].unitPrice).toBe(36000);
    expect(priced.complete).toBe(false);
    expect(priced.shippingPending).toBe(true);
  });

  it('el combo de 24 no cobra envío, salvo en zonas alejadas', () => {
    const bogota = {city: 'Bogotá', region: 'Bogotá D.C.'};
    const libre = priceCombo({comboId: 'combo-24', quantities: {tabi: 24}, place: bogota});
    expect(libre.shipping).toBe(0);
    expect(libre.shippingFree).toBe(true);
    expect(libre.total).toBe(libre.subtotal);

    const isla = priceCombo({
      comboId: 'combo-24',
      quantities: {tabi: 24},
      place: {city: 'San Andrés', region: 'San Andrés y Providencia'},
    });
    expect(isla.remote).toBe(true);
    expect(isla.shipping).toBe(30000);

    const leticia = priceCombo({
      comboId: 'combo-12',
      quantities: {tabi: 12},
      place: {city: 'Leticia', region: 'Amazonas'},
    });
    expect(leticia.shipping).toBe(30000);
  });

  const form = (extra) => {
    const data = new FormData();
    const base = {
      combo: 'combo-12',
      'qty-tabi': '12',
      businessName: 'Café La Esquina',
      taxId: '900.123.456-7',
      businessType: 'Restaurante',
      ...extra,
    };
    for (const [k, v] of Object.entries(base)) data.set(k, v);
    return data;
  };

  it('acepta un pedido completo y rechaza cantidades que no cuadran', () => {
    expect(parseBusinessOrder(form()).errors).toEqual({});
    expect(parseBusinessOrder(form({'qty-tabi': '3'})).errors.mix).toBeTruthy();
    expect(parseBusinessOrder(form({'qty-tabi': '13', 'qty-geisha': '-1'})).errors.mix).toBeTruthy();
    expect(parseBusinessOrder(form({taxId: 'abc'})).errors.taxId).toBeTruthy();
  });
});
