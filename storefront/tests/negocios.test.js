import {beforeAll, describe, expect, it, vi} from 'vitest';
import * as schema from '~/db/schema';
import {__setDbForTests} from '~/db/client.server';

vi.stubEnv('WOMPI_PUBLIC_KEY', 'pub_test_x');
vi.stubEnv('WOMPI_PRIVATE_KEY', 'prv_test_x');
vi.stubEnv('WOMPI_INTEGRITY_SECRET', 'test_integrity_x');

const {action} = await import('~/routes/negocios');

let db;

beforeAll(async () => {
  const [{PGlite}, {drizzle}, {migrate}] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  db = drizzle({client: new PGlite(), schema});
  await migrate(db, {migrationsFolder: './drizzle'});
  __setDbForTests(db);
});

describe('pedido de negocio', () => {
  it('crea el pedido con el precio del servidor y manda a Wompi por ese monto', async () => {
    const body = new FormData();
    for (const [k, v] of Object.entries({
      combo: 'combo-12',
      'qty-pacamara': '12',
      grind: 'Grano entero',
      businessName: 'Café La Esquina',
      taxId: '900123456',
      businessType: 'Restaurante',
      name: 'Ana Pérez',
      email: 'ana@test.co',
      phone: '3001234567',
      address: 'Calle 1 # 2-3',
      city: 'Barranquilla',
      region: 'Atlántico',
      acceptTerms: 'on',
      acceptData: 'on',
      // Un navegador manipulado no puede fijar el total.
      total: '1000',
    })) {
      body.set(k, v);
    }

    const response = await action({
      request: new Request('http://localhost/negocios', {method: 'POST', body}),
    });

    const [order] = await db.select().from(schema.orders);
    expect(order.reference).toMatch(/^NEG-/);
    expect(order.amountCents).toBe((510000 + 6000) * 100);
    expect(order.notes).toContain('NEGOCIO: Café La Esquina');
    expect(order.shipping.name).toBe('Café La Esquina (Ana Pérez)');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toContain('amount-in-cents=51600000');
  });
});
