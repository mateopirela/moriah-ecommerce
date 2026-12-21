/**
 * Correos transaccionales vía Resend: el aviso interno a la tienda y los correos
 * al cliente (pago, envío y suscripción).
 *
 * Variables: RESEND_API_KEY para enviar y ORDER_NOTIFY_EMAIL (uno o varios correos
 * separados por coma) para el aviso interno. EMAIL_FROM es opcional en el aviso: sin
 * dominio verificado en Resend se usa su remitente de pruebas, que solo entrega al
 * correo dueño de la cuenta. Por eso al cliente solo se le escribe con EMAIL_FROM.
 * Sin esas variables no hace nada.
 */
import {CONTACT, whatsappUrl} from '~/data/contact';
import {formatCop} from '~/lib/catalog';
import {env, siteUrl} from '~/lib/env.server';

const DEFAULT_FROM = 'MORIAH Pedidos <onboarding@resend.dev>';

/** @param {unknown} value */
function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c],
  );
}

/** @param {any} order */
function orderLines(order) {
  return (order.items ?? []).map((i) => {
    const options = (i.options ?? []).map((o) => o.value).join(' · ');
    return {line: `${i.quantity} × ${i.title}${options ? ` (${options})` : ''}`, total: formatCop(i.totalPrice)};
  });
}

/** @param {any} s */
function addressLines(s) {
  return [s.address, s.address2, `${s.city ?? ''}, ${s.region ?? ''}`].filter(Boolean);
}

/**
 * Asunto y cuerpo del aviso. Puro, para poder probarlo.
 * @param {any} order
 * @param {{email: string, name: string, phone?: string|null}|null} customer
 * @param {string} adminUrl
 */
export function orderPaidEmail(order, customer, adminUrl) {
  const s = order.shipping ?? {};
  const total = formatCop(order.amountCents / 100);
  const items = orderLines(order);
  const address = addressLines(s);
  const kind = order.subscriptionId ? 'Cobro de suscripción' : 'Nuevo pedido';

  const subject = `${kind} pagado · ${total} · ${s.name ?? customer?.name ?? ''} (${order.reference})`;
  const text = [
    `${kind} pagado: ${order.reference}`,
    `Total: ${total}${order.shippingCents ? ` (envío ${formatCop(order.shippingCents / 100)})` : ''}`,
    '',
    ...items.map((i) => `- ${i.line}: ${i.total}`),
    '',
    `Enviar a: ${s.name ?? ''}`,
    ...address,
    ...(s.cedula ? [`Cédula/NIT: ${s.cedula}`] : []),
    `Tel: ${s.phone ?? customer?.phone ?? ''}`,
    `Correo: ${customer?.email ?? ''}`,
    order.notes ? `Notas: ${order.notes}` : null,
    '',
    `Ver y marcar como enviado: ${adminUrl}`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#1d1d1b">
<h2 style="margin:0 0 4px">${escapeHtml(kind)} pagado</h2>
<p style="margin:0 0 16px;color:#666">${escapeHtml(order.reference)} · <strong style="color:#1d1d1b">${escapeHtml(total)}</strong>${
    order.shippingCents ? ` (envío ${escapeHtml(formatCop(order.shippingCents / 100))})` : ''
  }</p>
<table style="width:100%;border-collapse:collapse;margin-bottom:16px">${items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${escapeHtml(i.line)}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">${escapeHtml(i.total)}</td></tr>`,
    )
    .join('')}</table>
<p style="margin:0 0 4px"><strong>Enviar a</strong></p>
<p style="margin:0 0 16px;line-height:1.5">${[s.name, ...address].map(escapeHtml).join('<br>')}<br>${s.cedula ? `Cédula/NIT: ${escapeHtml(s.cedula)}<br>` : ''}
Tel: ${escapeHtml(s.phone ?? customer?.phone ?? '')}<br>
${escapeHtml(customer?.email ?? '')}</p>
${order.notes ? `<p style="margin:0 0 16px"><strong>Notas:</strong> ${escapeHtml(order.notes)}</p>` : ''}
<p><a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#19332f;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Ver pedidos por enviar</a></p>
</div>`;

  return {subject, text, html};
}

/** Colores y tipografías de la marca (app/styles/tokens.css), fijos porque el correo no carga CSS. */
const BRAND = {
  pine: '#19332f',
  pineDeep: '#10221f',
  gold: '#cf8e08',
  goldText: '#845c0a',
  cream: '#faf4e6',
  alabaster: '#f0debd',
  border: '#e2caa0',
  ink: '#1a1a1a',
  muted: '#5c574e',
  serif: "Georgia, 'Times New Roman', serif",
  sans: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
};

/** Etiqueta pequeña en mayúsculas, como los "eyebrow" del sitio. @param {string} text */
function emailLabel(text) {
  return `<p style="margin:0 0 6px;font-size:12px;line-height:1.4;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:${BRAND.goldText}">${escapeHtml(text)}</p>`;
}

/**
 * Asunto, texto y HTML de un correo al cliente, todos con el mismo formato.
 * `highlight` es un dato que debe verse de primero (la guía de envío) y `notes` son los
 * párrafos que van después de ese dato.
 * @param {{
 *   subject: string,
 *   customer: {name?: string}|null,
 *   title: string,
 *   paragraphs: string[],
 *   highlight?: {label: string, value: string}|null,
 *   notes?: string[],
 *   order?: any,
 *   buttons?: {label: string, url: string}[],
 * }} input
 */
function customerEmail({subject, customer, title, paragraphs, highlight = null, notes = [], order, buttons = []}) {
  const firstName = String(customer?.name ?? '').trim().split(/\s+/)[0];
  const greeting = firstName ? `Hola ${firstName},` : 'Hola,';
  const help = `¿Dudas? Responde este correo o escríbenos al WhatsApp ${CONTACT.phoneDisplay}.`;
  const items = order ? orderLines(order) : [];
  const shipping = order?.shipping ?? {};
  const total = order ? formatCop(order.amountCents / 100) : '';
  const shippingCost = order?.shippingCents ? formatCop(order.shippingCents / 100) : null;

  const text = [
    greeting,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(highlight ? [`${highlight.label}: ${highlight.value}`, ''] : []),
    ...notes.flatMap((p) => [p, '']),
    ...(order
      ? [
          `Pedido ${order.reference}`,
          ...items.map((i) => `- ${i.line}: ${i.total}`),
          ...(shippingCost ? [`Envío: ${shippingCost}`] : []),
          `Total: ${total}`,
          '',
          `Enviar a: ${shipping.name ?? ''}`,
          ...addressLines(shipping),
          '',
        ]
      : []),
    ...buttons.flatMap((b) => [`${b.label}: ${b.url}`, '']),
    help,
    'MORIAH Café',
  ].join('\n');

  const site = siteUrl();
  const paragraph = (p) =>
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${BRAND.ink}">${escapeHtml(p)}</p>`;
  const row = (label, value, {last = false, strong = false} = {}) => {
    const cell = `padding:10px 0;${last ? '' : `border-bottom:1px solid ${BRAND.border};`}font-size:15px;line-height:1.5;color:${BRAND.ink}`;
    const wrap = (v) => (strong ? `<strong>${v}</strong>` : v);
    return `<tr><td style="${cell}">${wrap(escapeHtml(label))}</td><td align="right" style="${cell};white-space:nowrap;padding-left:16px">${wrap(escapeHtml(value))}</td></tr>`;
  };

  const highlightHtml = highlight
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px"><tr><td style="padding:16px 18px;background:${BRAND.cream};border-left:4px solid ${BRAND.gold};border-radius:6px">
${emailLabel(highlight.label)}
<p style="margin:0;font-size:18px;line-height:1.4;font-weight:700;color:${BRAND.pine}">${escapeHtml(highlight.value)}</p>
</td></tr></table>`
    : '';

  const orderHtml = order
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td style="padding-top:22px;border-top:1px solid ${BRAND.border}">
${emailLabel(`Pedido ${order.reference}`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${items
        .map((i) => row(i.line, i.total))
        .join('')}${shippingCost ? row('Envío', shippingCost) : ''}${row('Total', total, {last: true, strong: true})}</table>
${emailLabel('Enviar a')}
<p style="margin:0;font-size:15px;line-height:1.6;color:${BRAND.ink}">${[shipping.name, ...addressLines(shipping)].filter(Boolean).map(escapeHtml).join('<br>')}</p>
</td></tr></table>`
    : '';

  const buttonsHtml = buttons
    .map(
      (b) =>
        `<p style="margin:20px 0 6px"><a href="${escapeHtml(b.url)}" style="display:inline-block;background:${BRAND.gold};color:${BRAND.pineDeep};padding:13px 26px;border-radius:999px;font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(b.label)}</a></p>`,
    )
    .join('\n');

  const helpUrl = whatsappUrl(
    order ? `Hola MORIAH, tengo una duda sobre mi pedido ${order.reference}.` : 'Hola MORIAH, tengo una duda.',
  );

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.cream};font-family:${BRAND.sans};color:${BRAND.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(paragraphs[0] ?? title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:28px 24px;background:${BRAND.pine};border-radius:14px 14px 0 0">
<a href="${escapeHtml(site)}" style="text-decoration:none"><img src="${escapeHtml(site)}/images/logo-moriah.png" width="92" height="92" alt="MORIAH" style="display:block;border:0;font-family:${BRAND.serif};font-size:24px;letter-spacing:.2em;color:${BRAND.alabaster}"></a>
</td></tr>
<tr><td style="padding:32px 28px 30px;background:#ffffff">
<h1 style="margin:0 0 18px;font-family:${BRAND.serif};font-size:28px;line-height:1.2;font-weight:400;color:${BRAND.pine}">${escapeHtml(title)}</h1>
${paragraph(greeting)}
${paragraphs.map(paragraph).join('\n')}
${highlightHtml}
${notes.map(paragraph).join('\n')}
${buttonsHtml}
${orderHtml}
</td></tr>
<tr><td align="center" style="padding:24px 28px 26px;background:${BRAND.pine};border-radius:0 0 14px 14px">
<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:${BRAND.alabaster}">${escapeHtml(help)}</p>
<p style="margin:0 0 16px"><a href="${escapeHtml(helpUrl)}" style="display:inline-block;padding:10px 20px;border:1px solid ${BRAND.gold};border-radius:999px;font-size:14px;font-weight:700;color:${BRAND.alabaster};text-decoration:none">Escribir por WhatsApp</a></p>
<p style="margin:0;font-family:${BRAND.serif};font-size:14px;font-style:italic;color:${BRAND.alabaster}">MORIAH Café · Un café para el alma</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;

  return {subject, text, html};
}

/**
 * @param {any} order
 * @param {{name?: string}|null} customer
 */
export function orderConfirmationEmail(order, customer) {
  return customerEmail({
    subject: `Recibimos tu pago · Pedido ${order.reference}`,
    customer,
    title: order.subscriptionId ? 'Recibimos el pago de tu suscripción' : '¡Gracias por tu compra!',
    paragraphs: [
      'Ya recibimos tu pago y estamos preparando tu café. Te escribiremos de nuevo con la guía de envío cuando salga.',
    ],
    order,
  });
}

/**
 * @param {any} order
 * @param {{name?: string}|null} customer
 */
export function orderShippedEmail(order, customer) {
  const city = String(order.shipping?.city ?? '').trim();
  return customerEmail({
    subject: `Tu café va en camino · Pedido ${order.reference}`,
    customer,
    title: 'Tu café va en camino',
    paragraphs: [`Ya despachamos tu pedido y va ${city ? `camino a ${city}` : 'en camino'}.`],
    highlight: order.tracking ? {label: 'Guía de envío', value: order.tracking} : null,
    notes: [
      order.tracking
        ? 'Con ese número puedes seguirlo en la página de la transportadora.'
        : 'Si quieres la guía de envío, escríbenos y te la pasamos.',
      'Gracias por tu compra. Esperamos que lo disfrutes.',
    ],
    order,
  });
}

/**
 * @param {any} order
 * @param {{name?: string}|null} customer
 * @param {string} shopUrl
 */
export function orderPaymentFailedEmail(order, customer, shopUrl) {
  return customerEmail({
    subject: `Tu pago no fue aprobado · Pedido ${order.reference}`,
    customer,
    title: 'Tu pago no fue aprobado',
    paragraphs: [
      `No pudimos completar el pago del pedido ${order.reference}, así que no lo vamos a despachar.`,
      'Puedes intentarlo de nuevo con otro medio de pago.',
    ],
    buttons: [{label: 'Volver a la tienda', url: shopUrl}],
  });
}

/**
 * @param {{cafeTitle: string, frequencyLabel: string, amountCents: number}} sub
 * @param {{name?: string}|null} customer
 * @param {string} manageUrl
 */
export function subscriptionStartedEmail(sub, customer, manageUrl) {
  return customerEmail({
    subject: 'Tu suscripción al Club de la Memoria',
    customer,
    title: 'Te damos la bienvenida al Club de la Memoria',
    paragraphs: [
      `Tu suscripción a ${sub.cafeTitle} quedó creada. Frecuencia: ${sub.frequencyLabel}. Valor por entrega: ${formatCop(sub.amountCents / 100)}.`,
      'Guarda este correo: desde este enlace puedes pausar, cambiar la frecuencia o cancelar cuando quieras.',
    ],
    buttons: [{label: 'Gestionar mi suscripción', url: manageUrl}],
  });
}

/**
 * @param {{status: string}} sub
 * @param {{name?: string}|null} customer
 * @param {string} manageUrl
 */
export function subscriptionPaymentFailedEmail(sub, customer, manageUrl) {
  return customerEmail({
    subject: 'No pudimos cobrar tu suscripción',
    customer,
    title: 'No pudimos cobrar tu suscripción',
    paragraphs: [
      sub.status === 'past_due'
        ? 'Tu banco rechazó el cobro varias veces, así que detuvimos los cobros y las entregas. Puedes reanudar tu suscripción desde este enlace.'
        : 'Tu banco rechazó el cobro de esta entrega. Lo intentaremos de nuevo en unos días.',
    ],
    buttons: [{label: 'Gestionar mi suscripción', url: manageUrl}],
  });
}

const SUBSCRIPTION_STATUS_COPY = {
  active: 'Tu suscripción está activa.',
  paused: 'Tu suscripción quedó pausada. No haremos cobros hasta que la reanudes.',
  past_due: 'Tu suscripción está detenida por pagos rechazados.',
  cancelled: 'Tu suscripción quedó cancelada. No haremos más cobros.',
};

/**
 * @param {{status: string}} sub
 * @param {{name?: string}|null} customer
 * @param {string} manageUrl
 */
export function subscriptionStatusEmail(sub, customer, manageUrl) {
  return customerEmail({
    subject: 'Actualizamos tu suscripción',
    customer,
    title: 'Actualizamos tu suscripción',
    paragraphs: [SUBSCRIPTION_STATUS_COPY[sub.status] ?? 'Guardamos tus cambios.'],
    buttons: sub.status === 'cancelled' ? [] : [{label: 'Gestionar mi suscripción', url: manageUrl}],
  });
}

/**
 * @param {{name?: string}|null} customer
 * @param {string[]} links
 */
export function subscriptionLinkEmail(customer, links) {
  return customerEmail({
    subject: 'Tu enlace para gestionar la suscripción',
    customer,
    title: 'Gestiona tu suscripción',
    paragraphs: ['Desde este enlace puedes pausar, cambiar la frecuencia o cancelar cuando quieras.'],
    buttons: links.map((url, i) => ({
      label: links.length > 1 ? `Gestionar suscripción ${i + 1}` : 'Gestionar mi suscripción',
      url,
    })),
  });
}

/**
 * @param {{
 *   to: string[],
 *   subject: string,
 *   text: string,
 *   html: string,
 *   replyTo?: string,
 *   idempotencyKey: string,
 * }} email
 */
async function sendEmail({to, subject, text, html, replyTo, idempotencyKey}) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
      // Una sola vez aunque el webhook de Wompi llegue repetido (Resend lo respeta 24 h).
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      from: env('EMAIL_FROM', DEFAULT_FROM),
      to,
      reply_to: replyTo || undefined,
      subject,
      text,
      html,
    }),
  });
  if (!response.ok) {
    throw new Error(`[resend] ${response.status}: ${await response.text().catch(() => '')}`);
  }
  return {sent: true};
}

/** True si el aviso por correo a la tienda está configurado. */
export function orderEmailConfigured() {
  return Boolean(env('RESEND_API_KEY') && env('ORDER_NOTIFY_EMAIL'));
}

/** True si se le puede escribir al cliente (requiere remitente con dominio verificado). */
export function customerEmailConfigured() {
  return Boolean(env('RESEND_API_KEY') && env('EMAIL_FROM'));
}

/**
 * @param {any} order
 * @param {{email: string, name: string, phone?: string|null}|null} customer
 */
export async function notifyMerchantOrderPaid(order, customer) {
  if (!orderEmailConfigured()) return {sent: false, reason: 'not-configured'};
  return sendEmail({
    ...orderPaidEmail(order, customer, `${siteUrl()}/admin/pedidos`),
    to: env('ORDER_NOTIFY_EMAIL')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean),
    replyTo: customer?.email,
    idempotencyKey: `order-paid/${order.reference}`,
  });
}

/**
 * Las respuestas van al correo público de la tienda: @cafemoriah.com no recibe correo.
 * @param {{email?: string}|null} customer
 * @param {{subject: string, text: string, html: string}} email
 * @param {string} idempotencyKey
 */
async function sendToCustomer(customer, email, idempotencyKey) {
  if (!customer?.email) return {sent: false, reason: 'no-email'};
  if (!customerEmailConfigured()) return {sent: false, reason: 'not-configured'};
  return sendEmail({...email, to: [customer.email], replyTo: CONTACT.email, idempotencyKey});
}

/**
 * @param {any} order
 * @param {{email: string, name: string}|null} customer
 */
export function emailOrderConfirmation(order, customer) {
  return sendToCustomer(customer, orderConfirmationEmail(order, customer), `order-confirmation/${order.reference}`);
}

/**
 * Lleva la fecha del aviso en la llave: si la tienda deshace el envío para corregir la
 * guía y lo marca otra vez, o reenvía el aviso desde el panel, el correo debe salir de nuevo.
 * @param {any} order
 * @param {{email: string, name: string}|null} customer
 */
export function emailOrderShipped(order, customer) {
  return sendToCustomer(
    customer,
    orderShippedEmail(order, customer),
    `order-shipped/${order.reference}/${new Date(order.shippedNoticeAt ?? order.fulfilledAt).getTime()}`,
  );
}

/**
 * @param {any} order
 * @param {{email: string, name: string}|null} customer
 */
export function emailOrderPaymentFailed(order, customer) {
  return sendToCustomer(
    customer,
    orderPaymentFailedEmail(order, customer, `${siteUrl()}/collections/cafes`),
    `order-payment-failed/${order.reference}`,
  );
}

/**
 * @param {{id: string, cafeTitle: string, frequencyLabel: string, amountCents: number}} sub
 * @param {{email: string, name: string}|null} customer
 * @param {string} manageUrl
 */
export function emailSubscriptionStarted(sub, customer, manageUrl) {
  return sendToCustomer(customer, subscriptionStartedEmail(sub, customer, manageUrl), `subscription-started/${sub.id}`);
}

/**
 * @param {{id: string, status: string, failedAttempts: number}} sub
 * @param {{email: string, name: string}|null} customer
 * @param {string} manageUrl
 */
export function emailSubscriptionPaymentFailed(sub, customer, manageUrl) {
  return sendToCustomer(
    customer,
    subscriptionPaymentFailedEmail(sub, customer, manageUrl),
    `subscription-payment-failed/${sub.id}/${sub.failedAttempts}`,
  );
}

/**
 * @param {{id: string, status: string, updatedAt: Date}} sub
 * @param {{email: string, name: string}|null} customer
 * @param {string} manageUrl
 */
export function emailSubscriptionStatus(sub, customer, manageUrl) {
  return sendToCustomer(
    customer,
    subscriptionStatusEmail(sub, customer, manageUrl),
    `subscription-status/${sub.id}/${new Date(sub.updatedAt).getTime()}`,
  );
}

/**
 * Cualquiera puede pedir este correo escribiendo una dirección: la llave lo limita a uno
 * por hora para que el formulario no sirva para llenarle la bandeja a alguien.
 * @param {{id: string, email: string, name: string}} customer
 * @param {string[]} links
 */
export function emailSubscriptionLink(customer, links) {
  const hour = Math.floor(Date.now() / 3_600_000);
  return sendToCustomer(customer, subscriptionLinkEmail(customer, links), `subscription-link/${customer.id}/${hour}`);
}
