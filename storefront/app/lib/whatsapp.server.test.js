import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  orderShippedWhatsapp,
  orderShippedWhatsappText,
  whatsappConfigured,
  whatsappLink,
  whatsappNumber,
  whatsappOrderShipped,
} from './whatsapp.server';

const order = {
  reference: 'MOR-TEST-1',
  tracking: 'Servientrega 123',
  shipping: {name: 'Ana María Pérez', phone: '300 123 4567'},
};

const META_VARS = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_TEMPLATE_SHIPPED',
  'WHATSAPP_TEMPLATE_SHIPPED_NO_TRACKING',
  'WHATSAPP_TEMPLATE_LANG',
  'WHATSAPP_API_VERSION',
];

beforeEach(() => {
  for (const name of META_VARS) delete process.env[name];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WhatsApp al cliente', () => {
  it('convierte el celular al número con indicativo', () => {
    expect(whatsappNumber('300 123 4567')).toBe('573001234567');
    expect(whatsappNumber('+57 (300) 123-4567')).toBe('573001234567');
    expect(whatsappNumber('6053001')).toBeNull();
    expect(whatsappNumber(undefined)).toBeNull();
  });

  it('el enlace lleva el mensaje escrito', () => {
    expect(whatsappLink('3001234567')).toBe('https://wa.me/573001234567');
    expect(whatsappLink('3001234567', 'Hola Ana')).toBe('https://wa.me/573001234567?text=Hola%20Ana');
    expect(whatsappLink('', 'Hola')).toBeNull();
  });

  it('con guía usa la plantilla que la trae', () => {
    const message = orderShippedWhatsapp(order, {name: 'Ana María Pérez'});
    expect(message.template).toBe('pedido_en_camino');
    expect(message.params).toEqual(['Ana', 'MOR-TEST-1', 'Servientrega 123']);
    expect(message.text).toBe(
      'Hola Ana, te escribimos de MORIAH Café. Tu pedido MOR-TEST-1 ya salió y va en camino. Guía de envío: Servientrega 123. Si tienes alguna duda, escríbenos al WhatsApp +57 301 921 1731.',
    );
  });

  it('sin guía usa la otra plantilla, y sin cliente el nombre del envío', () => {
    const message = orderShippedWhatsapp({...order, tracking: null}, null);
    expect(message.template).toBe('pedido_en_camino_sin_guia');
    expect(message.params).toEqual(['Ana', 'MOR-TEST-1']);
    expect(message.text).toContain('Si necesitas la guía de envío, escríbenos al WhatsApp +57 301 921 1731.');
    expect(message.text).not.toContain('{{');
  });

  it('las variables van en una sola línea', () => {
    const {params} = orderShippedWhatsapp({...order, tracking: ' Servientrega\n123\t456 '}, null);
    expect(params[2]).toBe('Servientrega 123 456');
    expect(orderShippedWhatsappText({...order, tracking: '   '}, null)).toContain('Si necesitas la guía');
  });

  it('sin credenciales no envía, y sin celular tampoco lo intenta', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(whatsappConfigured()).toBe(false);
    expect(await whatsappOrderShipped(order, null)).toEqual({sent: false, reason: 'not-configured'});

    process.env.WHATSAPP_ACCESS_TOKEN = 'token-de-prueba';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    expect(whatsappConfigured()).toBe(true);
    expect(await whatsappOrderShipped({...order, shipping: {}}, {phone: null})).toEqual({
      sent: false,
      reason: 'no-phone',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('con un teléfono que no es un celular no le escribe a Meta', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'token-de-prueba';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const phone of ['605 3001', 'no tengo', '300-123']) {
      expect(await whatsappOrderShipped({...order, shipping: {phone}}, null)).toEqual({
        sent: false,
        reason: 'no-phone',
      });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('le manda a Meta la plantilla con sus variables', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'token-de-prueba';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    const fetchMock = vi.fn(async () => new Response('{"messages":[{"id":"wamid.1"}]}', {status: 200}));
    vi.stubGlobal('fetch', fetchMock);

    expect(await whatsappOrderShipped(order, {name: 'Ana María Pérez'})).toEqual({sent: true});

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v27.0/1234567890/messages');
    expect(init.headers.Authorization).toBe('Bearer token-de-prueba');
    expect(JSON.parse(init.body)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '573001234567',
      type: 'template',
      template: {
        name: 'pedido_en_camino',
        language: {code: 'es_CO'},
        components: [
          {
            type: 'body',
            parameters: [
              {type: 'text', text: 'Ana'},
              {type: 'text', text: 'MOR-TEST-1'},
              {type: 'text', text: 'Servientrega 123'},
            ],
          },
        ],
      },
    });
  });

  it('respeta el nombre de plantilla, el idioma y la versión configurados', async () => {
    Object.assign(process.env, {
      WHATSAPP_ACCESS_TOKEN: 'token-de-prueba',
      WHATSAPP_PHONE_NUMBER_ID: '1234567890',
      WHATSAPP_TEMPLATE_SHIPPED: 'aviso_envio_v2',
      WHATSAPP_TEMPLATE_LANG: 'es',
      WHATSAPP_API_VERSION: 'v26.0',
    });
    const fetchMock = vi.fn(async () => new Response('{}', {status: 200}));
    vi.stubGlobal('fetch', fetchMock);
    await whatsappOrderShipped(order, null);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/v26.0/');
    expect(JSON.parse(init.body).template).toMatchObject({name: 'aviso_envio_v2', language: {code: 'es'}});
  });

  it('si Meta rechaza el mensaje, falla con su respuesta', async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = 'token-de-prueba';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1234567890';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":{"message":"Template name does not exist"}}', {status: 404})),
    );
    await expect(whatsappOrderShipped(order, null)).rejects.toThrow('[whatsapp] 404');
  });
});
