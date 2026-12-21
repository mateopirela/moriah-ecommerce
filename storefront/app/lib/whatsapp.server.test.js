import {describe, expect, it} from 'vitest';
import {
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

  it('el mensaje saluda por el nombre y trae el pedido y la guía', () => {
    expect(orderShippedWhatsappText(order, {name: 'Ana María Pérez'})).toBe(
      'Hola Ana, te escribimos de MORIAH Café. Tu pedido MOR-TEST-1 ya salió y va en camino. Guía de envío: Servientrega 123',
    );
  });

  it('sin guía invita a pedirla, y sin cliente usa el nombre del envío', () => {
    const text = orderShippedWhatsappText({...order, tracking: null}, null);
    expect(text).toContain('Hola Ana,');
    expect(text).toContain('respóndenos por aquí');
  });

  it('sin proveedor no envía, y sin celular tampoco lo intenta', async () => {
    expect(whatsappConfigured()).toBe(false);
    expect(await whatsappOrderShipped(order, null)).toEqual({sent: false, reason: 'not-configured'});
    expect(await whatsappOrderShipped({...order, shipping: {}}, {phone: null})).toEqual({
      sent: false,
      reason: 'no-phone',
    });
  });
});
