/**
 * Siigo — cliente del API y creación de la factura de un pedido pagado.
 *
 * Variables: SIIGO_USERNAME y SIIGO_ACCESS_KEY (Siigo → Configuración → Alianzas e
 * integraciones → Credenciales de integración) y, opcional, SIIGO_PARTNER_ID. Lo demás
 * (forma de pago, productos, si se envía a la DIAN) está en `app/data/siigo.js`.
 * Sin credenciales o sin forma de pago no hace nada.
 */
import {and, eq, isNull} from 'drizzle-orm';
import {SIIGO} from '~/data/siigo';
import {customers, orders} from '~/db/schema';
import {env} from '~/lib/env.server';
import {
  SiigoOrderError,
  orderIdentification,
  siigoCustomerPayload,
  siigoIdempotencyKey,
  siigoInvoicePayload,
} from '~/lib/siigo';

const BASE_URL = 'https://api.siigo.com';
/** Siigo recomienda esperas largas al crear facturas (la DIAN puede tardar). */
const TIMEOUT_MS = 90_000;

export function siigoConfigured() {
  return Boolean(env('SIIGO_USERNAME') && env('SIIGO_ACCESS_KEY') && SIIGO.paymentId);
}

/** Error que devolvió el API de Siigo. */
export class SiigoApiError extends Error {
  /** @param {number} status @param {any} body */
  constructor(status, body) {
    const messages = (body?.Errors ?? []).map((e) => e.Message).filter(Boolean);
    super(messages.length ? messages.join(' · ') : `Siigo respondió ${status}`);
    this.status = status;
    this.codes = (body?.Errors ?? []).map((e) => e.Code);
  }
}

/** El token dura 24 h; se reutiliza mientras viva la instancia. */
let cached = {token: '', expiresAt: 0};

/** Solo para pruebas. */
export function __resetSiigoToken() {
  cached = {token: '', expiresAt: 0};
}

const partnerId = () => env('SIIGO_PARTNER_ID', 'MoriahCafe');

async function accessToken() {
  if (cached.token && Date.now() < cached.expiresAt) return cached.token;
  const response = await fetch(`${BASE_URL}/auth`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'Partner-Id': partnerId()},
    body: JSON.stringify({username: env('SIIGO_USERNAME'), access_key: env('SIIGO_ACCESS_KEY')}),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.access_token) throw new SiigoApiError(response.status, body);
  // Una hora de margen sobre lo que diga Siigo.
  cached = {token: body.access_token, expiresAt: Date.now() + (Number(body.expires_in ?? 3600) - 3600) * 1000};
  return cached.token;
}

/**
 * @param {string} path
 * @param {{method?: string, body?: object, idempotencyKey?: string}} [options]
 */
async function siigoFetch(path, {method = 'GET', body, idempotencyKey} = {}, retried = false) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Partner-Id': partnerId(),
      ...(body ? {'Content-Type': 'application/json'} : {}),
      ...(idempotencyKey ? {'Idempotency-Key': idempotencyKey} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401 && !retried) {
    __resetSiigoToken();
    return siigoFetch(path, {method, body, idempotencyKey}, true);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new SiigoApiError(response.status, data);
  return data;
}

/**
 * Busca al comprador en Siigo por su identificación y lo crea si no existe. A un
 * cliente que ya existe no se le toca nada: contabilidad puede haberlo ajustado.
 * @param {any} order
 * @param {{email: string, name: string, phone?: string|null}|null} customer
 */
export async function ensureSiigoCustomer(order, customer) {
  const id = orderIdentification(order);
  const found = await siigoFetch(`/v1/customers?identification=${encodeURIComponent(id.identification)}`);
  if (found?.results?.length) return id;
  if (id.generic) throw new SiigoOrderError('No existe el cliente Consumidor Final en Siigo.');
  await siigoFetch('/v1/customers', {method: 'POST', body: siigoCustomerPayload(order, customer)});
  return id;
}

/**
 * Crea en Siigo la factura de un pedido pagado y la guarda en el pedido. No lanza: si
 * algo falla, el motivo queda en `siigoError` y se ve en /admin/pedidos, desde donde se
 * puede reintentar. La llave de idempotencia evita una segunda factura si se repite.
 * @param {any} db
 * @param {any} order
 * @returns {Promise<{status: 'skipped'|'created'|'failed', order: any, error?: string}>}
 */
export async function invoiceOrder(db, order) {
  if (!siigoConfigured() || order.status !== 'approved' || order.siigoInvoiceId) {
    return {status: 'skipped', order};
  }
  try {
    const [customer] = order.customerId
      ? await db.select().from(customers).where(eq(customers.id, order.customerId)).limit(1)
      : [];
    const id = await ensureSiigoCustomer(order, customer ?? null);
    const invoice = await siigoFetch('/v1/invoices', {
      method: 'POST',
      body: siigoInvoicePayload(order, id),
      idempotencyKey: siigoIdempotencyKey(order.reference),
    });
    const [updated] = await db
      .update(orders)
      .set({
        siigoInvoiceId: String(invoice.id),
        siigoInvoiceName: invoice.name ?? null,
        siigoInvoiceUrl: invoice.public_url ?? null,
        siigoError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(orders.id, order.id), isNull(orders.siigoInvoiceId)))
      .returning();
    return {status: 'created', order: updated ?? order};
  } catch (error) {
    const known = error instanceof SiigoOrderError || error instanceof SiigoApiError;
    const message = known ? error.message : 'No se pudo conectar con Siigo.';
    console.error(`[siigo] invoice failed for ${order.reference}`, error);
    const [updated] = await db
      .update(orders)
      .set({siigoError: message.slice(0, 500), updatedAt: new Date()})
      .where(eq(orders.id, order.id))
      .returning();
    return {status: 'failed', order: updated ?? order, error: message};
  }
}
