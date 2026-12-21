import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {eq} from 'drizzle-orm';
import * as schema from '~/db/schema';
import {SIIGO} from '~/data/siigo';
import {__resetSiigoToken, invoiceOrder, siigoConfigured} from '~/lib/siigo.server';

let db;
let customer;
const original = {...SIIGO};

beforeAll(async () => {
  const [{PGlite}, {drizzle}, {migrate}] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('drizzle-orm/pglite/migrator'),
  ]);
  db = drizzle({client: new PGlite(), schema});
  await migrate(db, {migrationsFolder: './drizzle'});
  [customer] = await db
    .insert(schema.customers)
    .values({email: 'ana@example.com', name: 'Ana Pérez', phone: '3001234567'})
    .returning();
});

beforeEach(() => {
  vi.stubEnv('SIIGO_USERNAME', 'api@example.com');
  vi.stubEnv('SIIGO_ACCESS_KEY', 'test-key');
  SIIGO.paymentId = 13965;
  __resetSiigoToken();
});

afterEach(() => {
  Object.assign(SIIGO, original);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

let n = 0;
async function paidOrder(overrides = {}) {
  n += 1;
  const [order] = await db
    .insert(schema.orders)
    .values({
      reference: `MOR-TEST-${n}`,
      customerId: customer.id,
      status: 'approved',
      amountCents: 4300000,
      shippingCents: 0,
      items: [{handle: 'caturra', title: 'Caturra', options: [], quantity: 1, unitPrice: 43000, totalPrice: 43000}],
      shipping: {name: 'Ana Pérez', cedula: '1045678901', phone: '3001234567', address: 'Calle 10 # 20-30', city: 'Barranquilla', region: 'Atlántico'},
      ...overrides,
    })
    .returning();
  return order;
}

/** Siigo de mentira: responde según método y ruta y guarda lo que recibió. */
function mockSiigo({customerExists = false, invoice} = {}) {
  const calls = [];
  const json = (body, status = 200) => new Response(JSON.stringify(body), {status});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, init = {}) => {
      const path = new URL(url).pathname;
      const method = init.method ?? 'GET';
      calls.push({method, path, url: String(url), headers: init.headers, body: init.body ? JSON.parse(init.body) : null});
      if (path === '/auth') return json({access_token: 'tok', expires_in: 86400});
      if (path === '/v1/customers' && method === 'GET') return json({results: customerExists ? [{id: 'c1'}] : []});
      if (path === '/v1/customers') return json({id: 'c1'}, 201);
      if (path === '/v1/invoices') {
        return invoice ?? json({id: 'inv-1', name: 'FV-2-18', public_url: 'https://documentview.siigo.com/x'}, 201);
      }
      return json({}, 404);
    }),
  );
  return calls;
}

describe('factura de Siigo de un pedido', () => {
  it('las credenciales reales del .env no llegan a los tests', async () => {
    vi.unstubAllEnvs();
    const {env} = await import('~/lib/env.server');
    expect(env('SIIGO_USERNAME')).toBe('');
    expect(env('SIIGO_ACCESS_KEY')).toBe('');
    expect(siigoConfigured()).toBe(false);
  });

  it('sin forma de pago configurada no llama a Siigo', async () => {
    SIIGO.paymentId = null;
    const calls = mockSiigo();
    expect(siigoConfigured()).toBe(false);
    const result = await invoiceOrder(db, await paidOrder());
    expect(result.status).toBe('skipped');
    expect(calls).toHaveLength(0);
  });

  it('crea el cliente si no existe, crea la factura y la guarda en el pedido', async () => {
    const calls = mockSiigo();
    const order = await paidOrder();
    const result = await invoiceOrder(db, order);

    expect(result.status).toBe('created');
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /auth',
      'GET /v1/customers',
      'POST /v1/customers',
      'POST /v1/invoices',
    ]);
    expect(calls[1].url).toContain('identification=1045678901');
    expect(calls[2].body).toMatchObject({identification: '1045678901', person_type: 'Person'});
    const invoiceCall = calls[3];
    expect(invoiceCall.headers).toMatchObject({
      Authorization: 'Bearer tok',
      'Partner-Id': 'MoriahCafe',
      'Idempotency-Key': order.reference.replace(/-/g, ''),
    });
    expect(invoiceCall.body.payments).toEqual([expect.objectContaining({id: 13965, value: 43000})]);

    const [saved] = await db.select().from(schema.orders).where(eq(schema.orders.id, order.id));
    expect(saved).toMatchObject({
      siigoInvoiceId: 'inv-1',
      siigoInvoiceName: 'FV-2-18',
      siigoInvoiceUrl: 'https://documentview.siigo.com/x',
      siigoError: null,
    });
  });

  it('no vuelve a crear un cliente que ya existe ni una factura ya creada', async () => {
    const calls = mockSiigo({customerExists: true});
    const order = await paidOrder();
    const first = await invoiceOrder(db, order);
    expect(calls.filter((c) => c.method === 'POST' && c.path === '/v1/customers')).toHaveLength(0);

    const again = await invoiceOrder(db, first.order);
    expect(again.status).toBe('skipped');
    expect(calls.filter((c) => c.path === '/v1/invoices')).toHaveLength(1);
  });

  it('no factura pedidos sin pagar', async () => {
    const calls = mockSiigo();
    const result = await invoiceOrder(db, await paidOrder({status: 'pending'}));
    expect(result.status).toBe('skipped');
    expect(calls).toHaveLength(0);
  });

  it('si Siigo rechaza la factura, guarda el motivo y se puede reintentar', async () => {
    const rejected = new Response(
      JSON.stringify({Status: 400, Errors: [{Code: 'invalid_total_payments', Message: 'The total payments must be equal to the total invoice'}]}),
      {status: 400},
    );
    mockSiigo({customerExists: true, invoice: rejected});
    const order = await paidOrder();
    const failed = await invoiceOrder(db, order);
    expect(failed.status).toBe('failed');
    expect(failed.order.siigoError).toBe('The total payments must be equal to the total invoice');
    expect(failed.order.siigoInvoiceId).toBeNull();

    mockSiigo({customerExists: true});
    const retried = await invoiceOrder(db, failed.order);
    expect(retried.status).toBe('created');
    expect(retried.order.siigoError).toBeNull();
  });

  it('un pedido con un producto sin código queda con el aviso y no llega a facturarse', async () => {
    const calls = mockSiigo({customerExists: true});
    const order = await paidOrder({
      amountCents: 12000000,
      items: [{handle: 'gorra-la-pausa', title: 'Gorra La Pausa', options: [], quantity: 1, unitPrice: 120000, totalPrice: 120000}],
    });
    const result = await invoiceOrder(db, order);
    expect(result.status).toBe('failed');
    expect(result.order.siigoError).toMatch(/Gorra La Pausa/);
    expect(calls.some((c) => c.path === '/v1/invoices')).toBe(false);
  });

  it('si Siigo no responde, no rompe el webhook', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const result = await invoiceOrder(db, await paidOrder());
    expect(result.status).toBe('failed');
    expect(result.order.siigoError).toBe('No se pudo conectar con Siigo.');
  });
});
