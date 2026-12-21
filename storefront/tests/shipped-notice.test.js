import {eq} from 'drizzle-orm';
import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';

process.env.SESSION_SECRET ??= 'test-secret';
process.env.KLAVIYO_PRIVATE_KEY = '';
process.env.RESEND_API_KEY = 're_test';
process.env.ORDER_NOTIFY_EMAIL = '';
process.env.EMAIL_FROM = 'MORIAH Café <pedidos@cafemoriah.com>';
process.env.WHATSAPP_ACCESS_TOKEN = '';
process.env.WHATSAPP_PHONE_NUMBER_ID = '';

// Sin credenciales de Meta el envío real responde 'not-configured'; cada prueba decide
// si el WhatsApp sale, falla o se queda con ese comportamiento.
vi.mock('~/lib/whatsapp.server', async (importOriginal) => {
  const actual = await importOriginal();
  return {...actual, whatsappOrderShipped: vi.fn(actual.whatsappOrderShipped)};
});
vi.mock('~/lib/admin.server', () => ({requireAdmin: async () => {}, logoutHeaders: async () => ({})}));

const {__setDbForTests} = await import('~/db/client.server');
const schema = await import('~/db/schema');
const {resendShippedNotice, shipOrder} = await import('~/lib/orders.server');
const {whatsappOrderShipped} = await import('~/lib/whatsapp.server');
const {action, loader} = await import('~/routes/admin.pedidos');

let db;
let fetchMock;
let customer;
let order;

/** Lo que recibió Resend, con la llave de idempotencia de cada envío. */
const sentEmails = () =>
  fetchMock.mock.calls
    .filter(([url]) => url === 'https://api.resend.com/emails')
    .map(([, init]) => ({key: init.headers['Idempotency-Key'], ...JSON.parse(init.body)}));

/** Lo que recibió la API de Meta. */
const sentWhatsapps = () =>
  fetchMock.mock.calls
    .filter(([url]) => url.startsWith('https://graph.facebook.com/'))
    .map(([, init]) => JSON.parse(init.body));

const whatsappSends = () => {
  whatsappOrderShipped.mockResolvedValue({sent: true});
};

/** @param {object} [values] */
async function paidOrder(values = {}) {
  const [row] = await db
    .insert(schema.orders)
    .values({
      reference: `MOR-${Date.now()}-${Math.random()}`,
      customerId: customer.id,
      status: 'approved',
      amountCents: 5700000,
      items: [{title: 'Caturra', quantity: 1, totalPrice: 45000, options: []}],
      shipping: {name: 'Ana Pérez', phone: '300 123 4567', address: 'Calle 10', city: 'Medellín', region: 'Antioquia'},
      ...values,
    })
    .returning();
  return row;
}

/** @param {string} id */
async function reload(id) {
  const [row] = await db.select().from(schema.orders).where(eq(schema.orders.id, id));
  return row;
}

/** @param {Record<string, string>} fields */
function post(fields) {
  return action({
    request: new Request('http://localhost/admin/pedidos', {method: 'POST', body: new URLSearchParams(fields)}),
  });
}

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

beforeEach(async () => {
  fetchMock = vi.fn(async () => new Response('{"id":"1"}', {status: 200}));
  vi.stubGlobal('fetch', fetchMock);
  whatsappOrderShipped.mockReset();
  const {whatsappOrderShipped: real} = await vi.importActual('~/lib/whatsapp.server');
  whatsappOrderShipped.mockImplementation(real);
  [customer] = await db
    .insert(schema.customers)
    .values({email: `ana-${Date.now()}-${Math.random()}@example.com`, name: 'Ana Pérez'})
    .returning();
  order = await paidOrder();
});

describe('aviso de que el pedido va en camino', () => {
  it('sale por correo y WhatsApp una sola vez y queda registrado en el pedido', async () => {
    whatsappSends();
    const first = await shipOrder(db, order.id, 'Servientrega 123');
    const second = await shipOrder(db, order.id, 'Servientrega 123');

    expect(second.order).toBeNull();
    expect(sentEmails()).toHaveLength(1);
    expect(whatsappOrderShipped).toHaveBeenCalledTimes(1);

    const saved = await reload(order.id);
    expect(saved.shippedNoticeAt).toEqual(saved.fulfilledAt);
    expect(saved.shippedNotice.email.status).toBe('sent');
    expect(saved.shippedNotice.whatsapp.status).toBe('sent');
    expect(new Date(saved.shippedNotice.email.at).getTime()).not.toBeNaN();
    expect(first.notice).toEqual(saved.shippedNotice);
  });

  it('si el WhatsApp falla, el correo sale y el fallo queda registrado', async () => {
    whatsappOrderShipped.mockRejectedValue(new Error('proveedor caído'));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {order: shipped, notice} = await shipOrder(db, order.id, '');
    errorLog.mockRestore();

    expect(shipped.fulfilledAt).toBeTruthy();
    expect(sentEmails()).toHaveLength(1);
    expect(notice.email.status).toBe('sent');
    expect(notice.whatsapp).toMatchObject({status: 'failed', error: 'proveedor caído'});
  });

  it('si el correo falla, el WhatsApp sale igual', async () => {
    whatsappSends();
    fetchMock.mockResolvedValue(new Response('boom', {status: 500}));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {notice, emailSent} = await shipOrder(db, order.id, '');
    errorLog.mockRestore();

    expect(emailSent).toBe(false);
    expect(notice.email.status).toBe('failed');
    expect(notice.whatsapp.status).toBe('sent');
  });

  it('con las credenciales de Meta, el WhatsApp sale con la plantilla y una sola vez', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'token-de-prueba';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    try {
      const {notice} = await shipOrder(db, order.id, 'Servientrega 123');
      await shipOrder(db, order.id, 'Servientrega 123');

      expect(notice.whatsapp.status).toBe('sent');
      expect(sentEmails()).toHaveLength(1);
      const messages = sentWhatsapps();
      expect(messages).toHaveLength(1);
      expect(messages[0].to).toBe('573001234567');
      expect(messages[0].template.name).toBe('pedido_en_camino');
    } finally {
      process.env.WHATSAPP_ACCESS_TOKEN = '';
      process.env.WHATSAPP_PHONE_NUMBER_ID = '';
    }
  });

  it('sin credenciales de WhatsApp el canal queda como no configurado', async () => {
    const {notice} = await shipOrder(db, order.id, '');
    expect(notice.email.status).toBe('sent');
    expect(notice.whatsapp).toMatchObject({status: 'skipped', reason: 'not-configured'});
  });

  it('un pedido sin celular solo recibe el correo', async () => {
    const noPhone = await paidOrder({shipping: {name: 'Ana Pérez', address: 'Calle 10', city: 'Medellín'}});
    const {notice} = await shipOrder(db, noPhone.id, '');
    expect(sentEmails()).toHaveLength(1);
    expect(notice.whatsapp).toMatchObject({status: 'skipped', reason: 'no-phone'});
  });

  it('un pedido sin correo solo recibe el WhatsApp', async () => {
    whatsappSends();
    const noEmail = await paidOrder({customerId: null});
    const {notice} = await shipOrder(db, noEmail.id, '');
    expect(sentEmails()).toHaveLength(0);
    expect(notice.email).toMatchObject({status: 'skipped', reason: 'no-email'});
    expect(notice.whatsapp.status).toBe('sent');
  });

  it('no avisa de un pedido sin pagar', async () => {
    const unpaid = await paidOrder({status: 'pending'});
    expect((await shipOrder(db, unpaid.id, '')).order).toBeNull();
    expect((await resendShippedNotice(db, unpaid.id, {})).order).toBeNull();
    expect(sentEmails()).toHaveLength(0);
    expect(whatsappOrderShipped).not.toHaveBeenCalled();
  });
});

describe('reenviar el aviso', () => {
  it('repite el aviso una vez por cada confirmación del panel', async () => {
    whatsappSends();
    const {order: shipped} = await shipOrder(db, order.id, 'Servientrega 123');
    const shown = shipped.shippedNoticeAt.toISOString();

    // Doble clic: las dos peticiones llevan la fecha que mostraba el panel.
    const first = await resendShippedNotice(db, order.id, {lastNoticeAt: shown});
    const second = await resendShippedNotice(db, order.id, {lastNoticeAt: shown});

    expect(first.order.shippedNoticeAt.getTime()).toBeGreaterThanOrEqual(shipped.shippedNoticeAt.getTime());
    expect(second.order).toBeNull();
    const emails = sentEmails();
    expect(emails).toHaveLength(2);
    // Con la misma llave Resend no entregaría el segundo correo.
    expect(emails[0].key).not.toBe(emails[1].key);
    expect(whatsappOrderShipped).toHaveBeenCalledTimes(2);
  });

  it('con una fecha que no es la del último aviso no envía nada', async () => {
    await shipOrder(db, order.id, '');
    fetchMock.mockClear();
    expect((await resendShippedNotice(db, order.id, {lastNoticeAt: '2020-01-01T00:00:00.000Z'})).order).toBeNull();
    expect((await resendShippedNotice(db, order.id, {lastNoticeAt: 'no-es-fecha'})).order).toBeNull();
    expect((await resendShippedNotice(db, order.id, {})).order).toBeNull();
    expect(sentEmails()).toHaveLength(0);
  });

  it('reintentar solo manda lo que no había salido', async () => {
    whatsappOrderShipped.mockRejectedValueOnce(new Error('proveedor caído'));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {order: shipped} = await shipOrder(db, order.id, '');
    errorLog.mockRestore();
    fetchMock.mockClear();
    whatsappSends();

    const {notice} = await resendShippedNotice(db, order.id, {
      lastNoticeAt: shipped.shippedNoticeAt.toISOString(),
      only: 'pending',
    });

    expect(sentEmails()).toHaveLength(0);
    expect(notice.email).toEqual(shipped.shippedNotice.email);
    expect(notice.whatsapp.status).toBe('sent');
  });

  it('un reenvío que falla no borra que el cliente ya había recibido el aviso', async () => {
    whatsappSends();
    const {order: shipped} = await shipOrder(db, order.id, '');
    fetchMock.mockResolvedValue(new Response('boom', {status: 500}));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const {notice, outcome} = await resendShippedNotice(db, order.id, {
      lastNoticeAt: shipped.shippedNoticeAt.toISOString(),
    });
    errorLog.mockRestore();

    expect(outcome.email.status).toBe('failed');
    expect(notice.email).toEqual(shipped.shippedNotice.email);
    expect((await reload(order.id)).shippedNotice.email.status).toBe('sent');
  });

  it('avisa de un pedido enviado antes de que existiera el registro', async () => {
    const legacy = await paidOrder({fulfilledAt: new Date('2026-12-01T15:00:00Z')});
    const {order: notified} = await resendShippedNotice(db, legacy.id, {lastNoticeAt: ''});
    expect(notified.shippedNotice.email.status).toBe('sent');
    expect(sentEmails()).toHaveLength(1);
  });
});

describe('panel de pedidos', () => {
  it('el botón avisa, y el aviso se ve en la lista de enviados', async () => {
    const data = await post({intent: 'fulfill', id: order.id, tracking: 'Servientrega 123'});
    expect(data.result.reference).toBe(order.reference);
    expect(data.result.channels.email.status).toBe('sent');
    // Sin el envío automático, el panel ofrece el mismo mensaje para enviarlo a mano.
    expect(data.result.link).toContain('https://wa.me/573001234567?text=');
    expect(decodeURIComponent(data.result.link)).toContain('Guía de envío: Servientrega 123');

    const {orders, active} = await loader({request: new Request('http://localhost/admin/pedidos?ver=enviados')});
    expect(active).toEqual({email: true, whatsapp: false});
    const listed = orders.find((o) => o.id === order.id);
    expect(listed.notice.channels.whatsapp.reason).toBe('not-configured');
    expect(listed.notice.retry).toEqual([]);
  });

  it('reenviar exige la confirmación; reintentar lo que falló, no', async () => {
    fetchMock.mockResolvedValueOnce(new Response('boom', {status: 500}));
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const shipped = await post({intent: 'fulfill', id: order.id, tracking: ''});
    errorLog.mockRestore();
    expect(shipped.result.retry).toEqual(['email']);
    fetchMock.mockClear();

    expect(await post({intent: 'renotify', id: order.id, noticeAt: shipped.result.at})).toBeNull();
    expect(sentEmails()).toHaveLength(0);

    const retried = await post({intent: 'renotify', id: order.id, noticeAt: shipped.result.at, only: 'pending'});
    expect(retried.result.channels.email.status).toBe('sent');

    const again = await post({intent: 'renotify', id: order.id, noticeAt: retried.result.at, confirm: 'yes'});
    expect(again.result.channels.email.status).toBe('sent');
    expect(sentEmails()).toHaveLength(2);
  });

  it('deshacer el envío borra el registro del aviso', async () => {
    await post({intent: 'fulfill', id: order.id, tracking: ''});
    await post({intent: 'unfulfill', id: order.id});
    const saved = await reload(order.id);
    expect(saved.fulfilledAt).toBeNull();
    expect(saved.shippedNoticeAt).toBeNull();
    expect(saved.shippedNotice).toBeNull();
  });
});
