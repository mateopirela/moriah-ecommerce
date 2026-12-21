/**
 * WhatsApp al cliente por la API de WhatsApp Business de Meta (Cloud API).
 *
 * Variables: WHATSAPP_ACCESS_TOKEN y WHATSAPP_PHONE_NUMBER_ID para enviar. Opcionales:
 * WHATSAPP_TEMPLATE_LANG (idioma con el que se crearon las plantillas, por defecto es_CO)
 * y WHATSAPP_API_VERSION. Sin las dos primeras el canal responde 'not-configured' y el
 * panel ofrece un enlace para enviar el mismo mensaje a mano.
 *
 * Meta solo deja iniciar una conversación con una plantilla aprobada, así que el texto no
 * se manda desde aquí: se manda el nombre de la plantilla y sus variables. Las plantillas
 * de TEMPLATES deben existir en la cuenta, en la categoría "Utilidad", con el mismo nombre
 * y el mismo texto.
 */
import {env} from '~/lib/env.server';

const DEFAULT_API_VERSION = 'v23.0';
const DEFAULT_TEMPLATE_LANG = 'es_CO';

/** Aviso de "va en camino": una plantilla para cuando hay guía y otra para cuando no. */
const TEMPLATES = {
  tracked: {
    name: 'pedido_en_camino',
    body: 'Hola {{1}}, te escribimos de MORIAH Café. Tu pedido {{2}} ya salió y va en camino. Guía de envío: {{3}}. Si tienes alguna duda, respóndenos por aquí.',
  },
  untracked: {
    name: 'pedido_en_camino_sin_guia',
    body: 'Hola {{1}}, te escribimos de MORIAH Café. Tu pedido {{2}} ya salió y va en camino. Si necesitas la guía de envío, respóndenos por aquí.',
  },
};

/** True si se puede enviar WhatsApp sin intervención de la tienda. */
export function whatsappConfigured() {
  return Boolean(env('WHATSAPP_ACCESS_TOKEN') && env('WHATSAPP_PHONE_NUMBER_ID'));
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

/** Las variables de una plantilla van en una sola línea. @param {unknown} value */
function oneLine(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Plantilla, variables y texto final del aviso de "va en camino". Puro, para poder probarlo.
 * @param {any} order
 * @param {{name?: string}|null} customer
 * @returns {{template: string, params: string[], text: string}}
 */
export function orderShippedWhatsapp(order, customer) {
  const firstName = oneLine(customer?.name ?? order.shipping?.name).split(' ')[0] || 'cliente';
  const tracking = oneLine(order.tracking);
  const {name, body} = tracking ? TEMPLATES.tracked : TEMPLATES.untracked;
  const params = tracking ? [firstName, order.reference, tracking] : [firstName, order.reference];
  return {
    template: name,
    params,
    text: body.replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1]),
  };
}

/**
 * El mismo mensaje como texto, para el enlace con el que la tienda lo envía a mano.
 * @param {any} order
 * @param {{name?: string}|null} customer
 */
export function orderShippedWhatsappText(order, customer) {
  return orderShippedWhatsapp(order, customer).text;
}

/**
 * @param {string} to
 * @param {{template: string, params: string[]}} message
 */
async function sendTemplate(to, {template, params}) {
  const version = env('WHATSAPP_API_VERSION', DEFAULT_API_VERSION);
  const response = await fetch(
    `https://graph.facebook.com/${version}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env('WHATSAPP_ACCESS_TOKEN')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: template,
          language: {code: env('WHATSAPP_TEMPLATE_LANG', DEFAULT_TEMPLATE_LANG)},
          components: [{type: 'body', parameters: params.map((text) => ({type: 'text', text}))}],
        },
      }),
      // El panel espera esta respuesta: mejor un fallo visible que un botón colgado.
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) {
    throw new Error(`[whatsapp] ${response.status}: ${await response.text().catch(() => '')}`);
  }
}

/**
 * `sent` significa que Meta aceptó el mensaje, no que el cliente ya lo recibió.
 * @param {any} order
 * @param {{name?: string, phone?: string|null}|null} customer
 * @returns {Promise<{sent: boolean, reason?: string}>}
 */
export async function whatsappOrderShipped(order, customer) {
  const to = whatsappNumber(order.shipping?.phone ?? customer?.phone);
  if (!to) return {sent: false, reason: 'no-phone'};
  if (!whatsappConfigured()) return {sent: false, reason: 'not-configured'};
  await sendTemplate(to, orderShippedWhatsapp(order, customer));
  return {sent: true};
}
