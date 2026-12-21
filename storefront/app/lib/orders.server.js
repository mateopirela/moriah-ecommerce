import {and, eq, isNotNull, isNull} from 'drizzle-orm';
import {customers, orders} from '~/db/schema';
import {getProduct, toCents} from '~/lib/catalog';
import {notifyOrderPaid} from '~/lib/klaviyo.server';
import {
  emailOrderConfirmation,
  emailOrderPaymentFailed,
  emailOrderShipped,
  notifyMerchantOrderPaid,
} from '~/lib/notify.server';
import {whatsappOrderShipped} from '~/lib/whatsapp.server';
import {
  getTransaction,
  isFinalStatus,
  mapStatus,
  newReference,
} from '~/lib/wompi.server';

/**
 * Crea o actualiza un cliente por email.
 * @param {any} db
 * @param {{email: string, name: string, phone?: string}} input
 */
export async function upsertCustomer(db, {email, name, phone}) {
  const normalizedEmail = email.trim().toLowerCase();
  const [row] = await db
    .insert(customers)
    .values({email: normalizedEmail, name: name.trim(), phone: phone?.trim() || null})
    .onConflictDoUpdate({
      target: customers.email,
      set: {name: name.trim(), phone: phone?.trim() || null},
    })
    .returning();
  return row;
}

/** @param {any} db @param {string} id */
export async function findCustomer(db, id) {
  if (!id) return null;
  const [row] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return row ?? null;
}

/**
 * Snapshot de las líneas del carrito para guardarlas en el pedido.
 * @param {{lines: any[]}} cart
 */
export function orderItemsFromCart(cart) {
  return cart.lines.map((l) => ({
    handle: l.handle,
    title: l.title,
    image: l.image,
    options: l.options,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    totalPrice: l.totalPrice,
  }));
}

/**
 * @param {any} db
 * @param {{
 *   customerId: string, items: any[], amountCents: number, shippingCents?: number,
 *   shipping: object, notes?: string|null, subscriptionId?: string|null, prefix?: string,
 * }} input
 */
export async function createOrder(db, input) {
  const [row] = await db
    .insert(orders)
    .values({
      reference: newReference(input.prefix ?? 'MOR'),
      customerId: input.customerId,
      subscriptionId: input.subscriptionId ?? null,
      status: 'pending',
      amountCents: input.amountCents,
      shippingCents: input.shippingCents ?? 0,
      currency: 'COP',
      items: input.items,
      shipping: input.shipping,
      notes: input.notes ?? null,
    })
    .returning();
  return row;
}

/** @param {any} db @param {string} reference */
export async function findOrderByReference(db, reference) {
  if (!reference) return null;
  const [row] = await db
    .select()
    .from(orders)
    .where(eq(orders.reference, reference))
    .limit(1);
  return row ?? null;
}

/** @param {any} db @param {string} transactionId */
export async function findOrderByTransactionId(db, transactionId) {
  if (!transactionId) return null;
  const [row] = await db
    .select()
    .from(orders)
    .where(eq(orders.wompiTransactionId, transactionId))
    .limit(1);
  return row ?? null;
}

/**
 * Comprueba que una transacción de Wompi corresponde a este pedido
 * (misma referencia y mismo monto). Evita marcar pagos con datos manipulados.
 * @param {any} order
 * @param {any} tx
 */
export function transactionMatchesOrder(order, tx) {
  return (
    Boolean(tx) &&
    tx.reference === order.reference &&
    Number(tx.amount_in_cents) === Number(order.amountCents) &&
    (tx.currency ?? 'COP') === order.currency
  );
}

/**
 * Aplica el estado de una transacción al pedido. Idempotente: si el pedido ya
 * está en un estado final igual, no hace nada. Notifica al cliente cuando el
 * pedido pasa a aprobado, y avisa a la tienda por correo.
 * @param {any} db
 * @param {any} order
 * @param {any} tx
 * @returns {Promise<{order: any, changed: boolean, previousStatus: string}>}
 */
export async function applyTransactionToOrder(db, order, tx) {
  const status = mapStatus(tx.status);
  const previousStatus = order.status;
  if (isFinalStatus(previousStatus) && previousStatus === status) {
    return {order, changed: false, previousStatus};
  }
  const [updated] = await db
    .update(orders)
    .set({
      status,
      wompiTransactionId: String(tx.id),
      wompiPaymentMethod: tx.payment_method_type ?? tx.payment_method?.type ?? null,
      updatedAt: new Date(),
    })
    // Solo si nadie lo cambió entretanto: el webhook y la página de gracias pueden
    // llegar a la vez, y los avisos de pago deben salir una sola vez.
    .where(and(eq(orders.id, order.id), eq(orders.status, previousStatus)))
    .returning();
  if (!updated) {
    const current = await findOrderByReference(db, order.reference);
    return {order: current ?? order, changed: false, previousStatus};
  }

  if (status === 'approved' && previousStatus !== 'approved') {
    const customer = await findCustomer(db, updated.customerId);
    if (customer) {
      await notifyOrderPaid(updated, customer).catch((err) =>
        console.error('notifyOrderPaid failed', err),
      );
      await emailOrderConfirmation(updated, customer).catch((err) =>
        console.error('emailOrderConfirmation failed', err),
      );
    }
    await notifyMerchantOrderPaid(updated, customer).catch((err) =>
      console.error('notifyMerchantOrderPaid failed', err),
    );
  }

  // Las suscripciones tienen su propio correo de cobro fallido.
  if (previousStatus === 'pending' && status !== 'approved' && isFinalStatus(status) && !updated.subscriptionId) {
    const customer = await findCustomer(db, updated.customerId);
    await emailOrderPaymentFailed(updated, customer).catch((err) =>
      console.error('emailOrderPaymentFailed failed', err),
    );
  }
  return {order: updated, changed: previousStatus !== status, previousStatus};
}

/** Canales del aviso de "va en camino", en el orden en que los muestra el panel. */
export const NOTICE_CHANNELS = ['email', 'whatsapp'];

const NOTICE_SENDERS = {email: emailOrderShipped, whatsapp: whatsappOrderShipped};

/**
 * Manda el aviso por cada canal pedido y devuelve qué pasó con cada uno. Un canal que
 * falla no detiene al otro.
 * @param {any} order
 * @param {any} customer
 * @param {string[]} channels
 */
async function sendShippedNotice(order, customer, channels) {
  const at = new Date().toISOString();
  const results = await Promise.all(
    channels.map(async (channel) => {
      try {
        const result = await NOTICE_SENDERS[channel](order, customer);
        return [channel, result.sent ? {status: 'sent', at} : {status: 'skipped', reason: result.reason, at}];
      } catch (err) {
        console.error(`shipped notice (${channel}) failed`, err);
        return [channel, {status: 'failed', error: String(err?.message ?? err).slice(0, 200), at}];
      }
    }),
  );
  return Object.fromEntries(results);
}

/**
 * Envía el aviso y guarda el resultado en el pedido. Devuelve `notice`, lo que queda
 * registrado, y `outcome`, lo que pasó en este intento con cada canal.
 * @param {any} db
 * @param {any} order pedido con `shippedNoticeAt` ya actualizado
 * @param {string[]} channels
 */
async function notifyShipped(db, order, channels) {
  const customer = await findCustomer(db, order.customerId);
  const attempt = await sendShippedNotice(order, customer, channels);
  const previous = order.shippedNotice ?? {};
  const notice = {...previous};
  for (const [channel, entry] of Object.entries(attempt)) {
    // Un reenvío que no sale no borra que el cliente ya recibió el aviso por ese canal.
    if (entry.status === 'sent' || previous[channel]?.status !== 'sent') notice[channel] = entry;
  }
  const [saved] = await db
    .update(orders)
    .set({shippedNotice: notice})
    .where(eq(orders.id, order.id))
    .returning();
  return {
    order: saved ?? {...order, shippedNotice: notice},
    customer,
    notice,
    outcome: {...notice, ...attempt},
    emailSent: attempt.email?.status === 'sent',
  };
}

/**
 * Marca un pedido pagado como despachado y le avisa al cliente por correo y WhatsApp,
 * una sola vez aunque el formulario del panel se envíe dos veces.
 * @param {any} db
 * @param {string} id
 * @param {string} [tracking]
 * @returns {Promise<{order: any|null, customer?: any, notice: any, outcome?: any, emailSent: boolean}>}
 */
export async function shipOrder(db, id, tracking) {
  const now = new Date();
  const [updated] = await db
    .update(orders)
    .set({
      fulfilledAt: now,
      tracking: tracking || null,
      shippedNoticeAt: now,
      shippedNotice: null,
      updatedAt: now,
    })
    .where(and(eq(orders.id, id), eq(orders.status, 'approved'), isNull(orders.fulfilledAt)))
    .returning();
  if (!updated) return {order: null, notice: null, emailSent: false};
  return notifyShipped(db, updated, NOTICE_CHANNELS);
}

/**
 * Repite el aviso de un pedido ya despachado. `lastNoticeAt` es la fecha del último aviso
 * que mostraba el panel: si otro envío ya la cambió (doble clic, dos pestañas), este no
 * sale. Con `only: 'pending'` solo se intentan los canales que no llegaron a enviarse.
 * @param {any} db
 * @param {string} id
 * @param {{lastNoticeAt?: string|null, only?: 'all'|'pending'}} [options]
 * @returns {Promise<{order: any|null, customer?: any, notice: any, outcome?: any, emailSent: boolean}>}
 */
export async function resendShippedNotice(db, id, {lastNoticeAt, only = 'all'} = {}) {
  const nothing = {order: null, notice: null, emailSent: false};
  const last = lastNoticeAt ? new Date(lastNoticeAt) : null;
  if (last && Number.isNaN(last.getTime())) return nothing;

  const now = new Date();
  const [claimed] = await db
    .update(orders)
    .set({shippedNoticeAt: now, updatedAt: now})
    .where(
      and(
        eq(orders.id, id),
        eq(orders.status, 'approved'),
        isNotNull(orders.fulfilledAt),
        last ? eq(orders.shippedNoticeAt, last) : isNull(orders.shippedNoticeAt),
      ),
    )
    .returning();
  if (!claimed) return nothing;

  const previous = claimed.shippedNotice ?? {};
  const channels =
    only === 'pending' ? NOTICE_CHANNELS.filter((c) => previous[c]?.status !== 'sent') : NOTICE_CHANNELS;
  return notifyShipped(db, claimed, channels);
}

/**
 * Consulta la transacción en Wompi y sincroniza el pedido (redirect-url y
 * respaldo del webhook).
 * @param {any} db
 * @param {{reference?: string, transactionId?: string}} input
 */
export async function syncOrderWithTransaction(db, {reference, transactionId}) {
  const order =
    (await findOrderByReference(db, reference)) ??
    (await findOrderByTransactionId(db, transactionId));
  if (!order) return {order: null, tx: null, matches: false};

  const id = transactionId ?? order.wompiTransactionId;
  if (!id) return {order, tx: null, matches: false};

  const tx = await getTransaction(id);
  if (!transactionMatchesOrder(order, tx)) {
    console.warn('[wompi] transaction does not match order', {
      reference: order.reference,
      tx: tx?.id,
    });
    return {order, tx, matches: false};
  }
  const result = await applyTransactionToOrder(db, order, tx);
  return {...result, tx, matches: true};
}

/** Título legible de un pedido para emails y páginas de gracias. */
export function describeItems(items) {
  return (items ?? [])
    .map((i) => `${i.quantity}× ${i.title}${optionSuffix(i.options)}`)
    .join(', ');
}

function optionSuffix(options) {
  if (!options?.length) return '';
  return ` (${options.map((o) => o.value).join(', ')})`;
}

/** Recalcula el monto de un carrito en centavos (defensa contra manipulación). */
export function cartAmountCents(cart) {
  const subtotal = cart.lines.reduce(
    (acc, l) => acc + (getProduct(l.handle) ? l.totalPrice : 0),
    0,
  );
  return toCents(subtotal + cart.shipping);
}
