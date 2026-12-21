/**
 * WhatsApp al cliente.
 *
 * Todavía no hay proveedor contratado para enviar mensajes (API de WhatsApp Business de
 * Meta, Twilio u otro). Cuando lo haya, su función de envío se agrega a PROVIDERS y se
 * activa con WHATSAPP_PROVIDER. Sin esa variable el canal responde 'not-configured' y el
 * panel ofrece un enlace para enviar el mismo mensaje a mano.
 */
import {env} from '~/lib/env.server';

/**
 * Nombre del proveedor → función que entrega el mensaje o lanza un error. Recibe también
 * el pedido y el cliente porque los proveedores con plantilla aprobada no mandan texto
 * libre, sino las variables de la plantilla.
 * @type {Record<string, (message: {to: string, text: string, order: any, customer: any}) => Promise<void>>}
 */
const PROVIDERS = {};

function provider() {
  return PROVIDERS[env('WHATSAPP_PROVIDER').toLowerCase()] ?? null;
}

/** True si hay un proveedor activo para enviar WhatsApp sin intervención de la tienda. */
export function whatsappConfigured() {
  return Boolean(provider());
}

/**
 * Celular → número de WhatsApp: solo dígitos, con indicativo. Los de 10 dígitos son
 * celulares de Colombia. Null si no alcanza a ser un celular.
 * @param {unknown} phone
 */
export function whatsappNumber(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.length === 10 ? `57${digits}` : digits;
}

/**
 * Enlace para abrir el chat del cliente, con el mensaje ya escrito si se pasa uno.
 * @param {unknown} phone
 * @param {string} [text]
 */
export function whatsappLink(phone, text) {
  const number = whatsappNumber(phone);
  if (!number) return null;
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/**
 * Mensaje de "tu pedido va en camino". Puro, para poder probarlo.
 * @param {any} order
 * @param {{name?: string}|null} customer
 */
export function orderShippedWhatsappText(order, customer) {
  const firstName = String(customer?.name ?? order.shipping?.name ?? '')
    .trim()
    .split(/\s+/)[0];
  return [
    `Hola${firstName ? ` ${firstName}` : ''}, te escribimos de MORIAH Café.`,
    `Tu pedido ${order.reference} ya salió y va en camino.`,
    order.tracking
      ? `Guía de envío: ${order.tracking}`
      : 'Si necesitas la guía de envío, respóndenos por aquí.',
  ].join(' ');
}

/**
 * @param {any} order
 * @param {{name?: string, phone?: string|null}|null} customer
 * @returns {Promise<{sent: boolean, reason?: string}>}
 */
export async function whatsappOrderShipped(order, customer) {
  const to = whatsappNumber(order.shipping?.phone ?? customer?.phone);
  if (!to) return {sent: false, reason: 'no-phone'};
  const send = provider();
  if (!send) return {sent: false, reason: 'not-configured'};
  await send({to, text: orderShippedWhatsappText(order, customer), order, customer});
  return {sent: true};
}
