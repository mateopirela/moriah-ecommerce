import {describe, expect, it} from 'vitest';
import {consentErrors, parseShipping, toShippingRecord} from '~/lib/checkout-form';

const base = {
  name: 'Ana Pérez',
  email: 'ana@test.co',
  phone: '3001234567',
  address: 'Calle 1 # 2-3',
  city: 'Barranquilla',
  region: 'Atlántico',
};
const form = (extra = {}) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({...base, ...extra})) fd.set(k, v);
  return fd;
};

describe('cédula en el checkout', () => {
  it('es obligatoria', () => {
    const r = parseShipping(form());
    expect(r.success).toBe(false);
    expect(r.errors.cedula).toBeTruthy();
  });

  it('se guarda solo con dígitos', () => {
    const r = parseShipping(form({cedula: '1.234.567.890'}));
    expect(r.success).toBe(true);
    expect(toShippingRecord(r.data).cedula).toBe('1234567890');
  });

  it('rechaza letras y números demasiado cortos', () => {
    expect(parseShipping(form({cedula: 'abc123'})).success).toBe(false);
    expect(parseShipping(form({cedula: '123'})).success).toBe(false);
  });
});

describe('aceptaciones', () => {
  it('piden términos y autorización de datos', () => {
    expect(Object.keys(consentErrors(form()))).toEqual(['acceptTerms', 'acceptData']);
  });

  it('pasan cuando ambas están marcadas', () => {
    expect(consentErrors(form({acceptTerms: 'on', acceptData: 'on'}))).toEqual({});
  });
});
