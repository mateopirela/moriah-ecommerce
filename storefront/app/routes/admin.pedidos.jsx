import {getTaxRegime} from '~/data/billing';
import {and, count, desc, eq, isNotNull, isNull} from 'drizzle-orm';
import {Form, Link, redirect, useActionData, useLoaderData, useNavigation} from 'react-router';
import {getDb} from '~/db/client.server';
import {customers, orders} from '~/db/schema';
import {logoutHeaders, requireAdmin} from '~/lib/admin.server';
import {formatCop} from '~/lib/catalog';
import {customerEmailConfigured} from '~/lib/notify.server';
import {NOTICE_CHANNELS, resendShippedNotice, shipOrder} from '~/lib/orders.server';
import {orderShippedWhatsappText, whatsappConfigured, whatsappLink} from '~/lib/whatsapp.server';
import {invoiceOrder, siigoConfigured} from '~/lib/siigo.server';
import adminStyles from '~/styles/admin.css?url';

export const links = () => [{rel: 'stylesheet', href: adminStyles}];

export const meta = () => [
  {title: 'Pedidos · MORIAH Admin'},
  {name: 'robots', content: 'noindex, nofollow'},
];

const VIEWS = {
  'por-enviar': {
    label: 'Por enviar',
    where: and(eq(orders.status, 'approved'), isNull(orders.fulfilledAt)),
  },
  enviados: {
    label: 'Enviados',
    where: and(eq(orders.status, 'approved'), isNotNull(orders.fulfilledAt)),
  },
  todos: {label: 'Todos', where: undefined},
};

const TRACKING_MAX = 120;

const STATUS_LABELS = {
  pending: 'Pago pendiente',
  approved: 'Pagado',
  declined: 'Rechazado',
  voided: 'Anulado',
  error: 'Error en el pago',
};

/** Canales por los que hoy puede salir un aviso sin que la tienda lo escriba a mano. */
function activeChannels() {
  return {email: customerEmailConfigured(), whatsapp: whatsappConfigured()};
}

/**
 * El aviso de "va en camino" de un pedido, como lo muestra el panel.
 * @param {any} order
 * @param {any} customer
 * @param {{email: boolean, whatsapp: boolean}} active
 */
function panelNotice(order, customer, active) {
  const channels = order.shippedNotice ?? null;
  return {
    at: order.shippedNoticeAt?.toISOString() ?? null,
    channels,
    // Vale la pena reintentar lo que falló y lo que estaba apagado y ya no lo está.
    retry: NOTICE_CHANNELS.filter(
      (c) => channels?.[c]?.status === 'failed' || (channels?.[c]?.reason === 'not-configured' && active[c]),
    ),
    // Si el WhatsApp no salió, la tienda puede enviar el mismo mensaje desde su celular.
    link:
      channels?.whatsapp?.status === 'sent'
        ? null
        : whatsappLink(order.shipping?.phone ?? customer?.phone, orderShippedWhatsappText(order, customer)),
  };
}

/** @param {import('react-router').LoaderFunctionArgs} args */
export async function loader({request}) {
  await requireAdmin(request);
  const param = new URL(request.url).searchParams.get('ver');
  const view = VIEWS[param] ? param : 'por-enviar';

  const db = await getDb();
  const [rows, [{pending}]] = await Promise.all([
    db
      .select({order: orders, customer: customers})
      .from(orders)
      .leftJoin(customers, eq(orders.customerId, customers.id))
      .where(VIEWS[view].where)
      .orderBy(desc(orders.createdAt))
      .limit(200),
    db.select({pending: count()}).from(orders).where(VIEWS['por-enviar'].where),
  ]);

  const active = activeChannels();
  return {
    view,
    toShip: pending,
    active,
    siigoEnabled: siigoConfigured(),
    orders: rows.map(({order, customer}) => ({
      id: order.id,
      reference: order.reference,
      status: order.status,
      subscription: Boolean(order.subscriptionId),
      total: order.amountCents / 100,
      shippingCost: order.shippingCents / 100,
      paymentMethod: order.wompiPaymentMethod,
      items: order.items ?? [],
      shipping: order.shipping ?? {},
      notes: order.notes,
      createdAt: order.createdAt.toISOString(),
      fulfilledAt: order.fulfilledAt?.toISOString() ?? null,
      tracking: order.tracking,
      invoiceName: order.siigoInvoiceName ?? (order.siigoInvoiceId ? 'Creada' : null),
      invoiceUrl: order.siigoInvoiceUrl,
      invoiceError: order.siigoError,
      email: customer?.email ?? null,
      whatsapp: whatsappLink(order.shipping?.phone),
      notice: order.fulfilledAt ? panelNotice(order, customer, active) : null,
    })),
  };
}

/** @param {import('react-router').ActionFunctionArgs} args */
export async function action({request}) {
  const form = await request.formData();
  const intent = form.get('intent');
  if (intent === 'logout') {
    throw redirect('/admin/login', {headers: await logoutHeaders(request)});
  }
  await requireAdmin(request);

  const id = String(form.get('id') ?? '');
  if (id && intent === 'fulfill') {
    const db = await getDb();
    const tracking = String(form.get('tracking') ?? '').trim().slice(0, TRACKING_MAX);
    return noticeResult(await shipOrder(db, id, tracking));
  }
  if (id && intent === 'renotify') {
    const only = form.get('only') === 'pending' ? 'pending' : 'all';
    // Reenviar todo le repite el mensaje al cliente: solo sale con la confirmación del panel.
    if (only === 'all' && form.get('confirm') !== 'yes') return null;
    const db = await getDb();
    const lastNoticeAt = String(form.get('noticeAt') ?? '');
    return noticeResult(await resendShippedNotice(db, id, {lastNoticeAt, only}));
  }
  if (id && intent === 'invoice') {
    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (order) await invoiceOrder(db, order);
    return null;
  }
  if (id && intent === 'unfulfill') {
    const db = await getDb();
    await db
      .update(orders)
      .set({fulfilledAt: null, tracking: null, shippedNoticeAt: null, shippedNotice: null, updatedAt: new Date()})
      .where(eq(orders.id, id));
  }
  return null;
}

/**
 * Lo que el panel muestra arriba de la lista después de avisar: el resultado de este
 * intento. Null si el aviso no salió porque otro envío se le adelantó.
 * @param {{order: any|null, customer?: any, outcome?: any}} sent
 */
function noticeResult({order, customer, outcome}) {
  if (!order) return null;
  const attempted = {...order, shippedNotice: outcome};
  return {result: {reference: order.reference, ...panelNotice(attempted, customer, activeChannels())}};
}

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const CHANNEL_LABELS = {email: 'Correo', whatsapp: 'WhatsApp'};
const CHANNELS = Object.keys(CHANNEL_LABELS);
/** El nombre del canal en medio de una frase. */
const CHANNEL_NAMES = {email: 'correo', whatsapp: 'WhatsApp'};

/** @param {string} channel @param {{status: string, reason?: string, at: string}|undefined} entry */
function channelText(channel, entry) {
  if (!entry) return 'sin registro';
  if (entry.status === 'sent') return `enviado el ${dateFormat.format(new Date(entry.at))}`;
  if (entry.status === 'failed') return 'no salió, el envío falló';
  if (entry.reason === 'no-email') return 'el pedido no tiene correo';
  if (entry.reason === 'no-phone') return 'el pedido no tiene un celular válido';
  return channel === 'whatsapp' ? 'el envío automático no está activo' : 'el envío de correos no está activo';
}

/** Qué pasó con el aviso en cada canal. */
function NoticeChannels({notice}) {
  return (
    <ul className="admin-notice__channels">
      {CHANNELS.map((channel) => {
        const entry = notice.channels?.[channel];
        const sent = entry?.status === 'sent';
        return (
          <li key={channel} className={sent ? 'is-sent' : 'is-missing'}>
            <span>
              <strong>{CHANNEL_LABELS[channel]}:</strong> {channelText(channel, entry)}
            </span>
            {channel === 'whatsapp' && !sent && notice.link ? (
              <a href={notice.link} target="_blank" rel="noreferrer">
                Enviarlo desde tu WhatsApp
              </a>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Registro del aviso de un pedido ya enviado, con las acciones para repetirlo. */
function ShippedNotice({order, busy}) {
  const {notice} = order;
  const recorded = Boolean(notice.channels);
  const anySent = CHANNELS.some((c) => notice.channels?.[c]?.status === 'sent');
  const hidden = (
    <>
      <input type="hidden" name="id" value={order.id} />
      <input type="hidden" name="noticeAt" value={notice.at ?? ''} />
    </>
  );

  return (
    <div className="admin-notice">
      <p className="admin-notice__title">Aviso al cliente</p>
      {recorded ? (
        <NoticeChannels notice={notice} />
      ) : (
        <p className="muted">No hay registro del aviso de este pedido.</p>
      )}
      <div className="admin-notice__actions">
        {notice.retry.length ? (
          <Form method="post">
            {hidden}
            <input type="hidden" name="only" value="pending" />
            <button className="btn" name="intent" value="renotify" disabled={busy}>
              {busy ? 'Enviando…' : `Reintentar ${notice.retry.map((c) => CHANNEL_NAMES[c]).join(' y ')}`}
            </button>
          </Form>
        ) : null}
        {anySent || !recorded ? (
          // La llave cierra la confirmación después de cada envío: reenviar siempre son dos toques.
          <details key={notice.at ?? 'sin-aviso'} className="admin-notice__resend">
            <summary>{recorded ? 'Reenviar aviso' : 'Avisar que va en camino'}</summary>
            <Form method="post">
              {hidden}
              <input type="hidden" name="confirm" value="yes" />
              <p>
                {recorded
                  ? 'El cliente ya recibió este aviso. Si lo reenvías, le llega otra vez.'
                  : 'No sabemos si el cliente ya recibió este aviso. Si confirmas, puede que le llegue por segunda vez.'}
              </p>
              <button className="btn btn--ghost" name="intent" value="renotify" disabled={busy}>
                {busy ? 'Enviando…' : recorded ? 'Sí, reenviar' : 'Sí, avisar'}
              </button>
            </Form>
          </details>
        ) : null}
      </div>
    </div>
  );
}

/** @param {{email: boolean, whatsapp: boolean}} active */
function shipHint(active) {
  const via = CHANNELS.filter((c) => active[c]).map((c) => CHANNEL_NAMES[c]);
  if (!via.length) {
    return 'El pedido queda como enviado. Los avisos automáticos no están activos: después verás un enlace para escribirle al cliente por WhatsApp.';
  }
  return `El pedido queda como enviado y el cliente recibe el aviso por ${via.join(' y ')}.${
    active.whatsapp ? '' : ' Después verás un enlace para enviarle el mismo mensaje desde tu WhatsApp.'
  }`;
}

export default function AdminOrders() {
  const {view, toShip, active, siigoEnabled, orders: list} = useLoaderData();
  const actionData = useActionData();
  const result = actionData?.result;
  const allSent = result ? CHANNELS.every((c) => result.channels?.[c]?.status === 'sent') : false;
  const navigation = useNavigation();
  const busyId = navigation.formData?.get('id');

  return (
    <div className="admin container">
      <header className="admin__header">
        <div>
          <span className="eyebrow">MORIAH Admin</span>
          <h1 className="display-h2">Pedidos</h1>
        </div>
        <Form method="post">
          <button className="btn btn--ghost" name="intent" value="logout">
            Salir
          </button>
        </Form>
      </header>

      <nav className="admin__tabs" aria-label="Filtrar pedidos">
        {Object.entries(VIEWS).map(([key, v]) => (
          <Link
            key={key}
            to={`?ver=${key}`}
            className={`admin__tab${view === key ? ' is-active' : ''}`}
            aria-current={view === key ? 'page' : undefined}
          >
            {v.label}
            {key === 'por-enviar' && toShip > 0 ? <span className="admin__count">{toShip}</span> : null}
          </Link>
        ))}
      </nav>

      {/* Arriba de la lista: el pedido recién enviado ya no aparece en "Por enviar". */}
      {result ? (
        <div className={allSent ? 'admin__ok' : 'admin__warning'} role={allSent ? 'status' : 'alert'}>
          <p>
            {allSent
              ? `Le avisamos al cliente del pedido ${result.reference}.`
              : `El aviso del pedido ${result.reference} no salió por todos los canales.`}
          </p>
          <NoticeChannels notice={result} />
        </div>
      ) : null}

      {list.length === 0 ? (
        <p className="admin__empty muted">
          {view === 'por-enviar' ? 'No hay pedidos pagados pendientes de envío.' : 'No hay pedidos aquí.'}
        </p>
      ) : (
        <ul className="admin__list">
          {list.map((o) => {
            const s = o.shipping;
            const busy = busyId === o.id;
            return (
              <li key={o.id} className={`admin-order admin-order--${o.status}`}>
                <div className="admin-order__top">
                  <div>
                    <strong className="admin-order__ref">{o.reference}</strong>
                    <span className="muted"> · {dateFormat.format(new Date(o.createdAt))}</span>
                    {o.subscription ? <span className="admin-badge">Suscripción</span> : null}
                  </div>
                  <span className={`admin-status admin-status--${o.status}`}>
                    {o.status === 'approved' && o.fulfilledAt ? 'Enviado' : STATUS_LABELS[o.status] ?? o.status}
                  </span>
                </div>

                <ul className="admin-order__items">
                  {o.items.map((item, i) => (
                    <li key={i}>
                      <span>
                        {item.quantity} × {item.title}
                        {item.options?.length ? (
                          <span className="muted"> ({item.options.map((op) => op.value).join(' · ')})</span>
                        ) : null}
                      </span>
                      <span>{formatCop(item.totalPrice)}</span>
                    </li>
                  ))}
                  <li className="admin-order__total">
                    <span>
                      Total{o.shippingCost ? <span className="muted"> (envío {formatCop(o.shippingCost)})</span> : null}
                      {o.paymentMethod ? <span className="muted"> · {o.paymentMethod}</span> : null}
                    </span>
                    <strong>{formatCop(o.total)}</strong>
                  </li>
                </ul>

                <div className="admin-order__ship">
                  <p>
                    <strong>{s.name}</strong>
                    <br />
                    {s.address}
                    {s.address2 ? `, ${s.address2}` : ''}
                    <br />
                    {s.city}, {s.region}
                    {s.cedula ? (
                      <>
                        <br />
                        Cédula/NIT: {s.cedula}
                      </>
                    ) : null}
                    {s.razonSocial ? (
                      <>
                        <br />
                        Factura a: {s.razonSocial} ({getTaxRegime(s.taxRegime)?.label})
                      </>
                    ) : null}
                  </p>
                  <p className="admin-order__contact">
                    {s.phone ? <a href={`tel:${s.phone}`}>{s.phone}</a> : null}
                    {o.whatsapp ? (
                      <a href={o.whatsapp} target="_blank" rel="noreferrer">
                        WhatsApp
                      </a>
                    ) : null}
                    {o.email ? <a href={`mailto:${o.email}`}>{o.email}</a> : null}
                  </p>
                  {o.notes ? <p className="admin-order__notes">Notas: {o.notes}</p> : null}
                </div>

                {o.status === 'approved' ? (
                  <Form method="post" className="admin-order__actions">
                    <input type="hidden" name="id" value={o.id} />
                    {o.fulfilledAt ? (
                      <>
                        <span className="muted">
                          Enviado el {dateFormat.format(new Date(o.fulfilledAt))}
                          {o.tracking ? ` · Guía: ${o.tracking}` : ''}
                        </span>
                        <button className="btn btn--ghost" name="intent" value="unfulfill" disabled={busy}>
                          Deshacer
                        </button>
                      </>
                    ) : (
                      <>
                        <input
                          className="admin-order__tracking"
                          name="tracking"
                          maxLength={TRACKING_MAX}
                          placeholder="Transportadora y guía"
                          aria-label={`Transportadora y número de guía del pedido ${o.reference}`}
                        />
                        <button className="btn" name="intent" value="fulfill" disabled={busy}>
                          {busy ? 'Avisando…' : 'Avisar que va en camino'}
                        </button>
                      </>
                    )}
                  </Form>
                ) : null}
                {o.status === 'approved' && !o.fulfilledAt ? (
                  <p className="admin-order__hint muted">{shipHint(active)}</p>
                ) : null}
                {o.status === 'approved' && o.notice ? <ShippedNotice order={o} busy={busy} /> : null}
                {o.status === 'approved' && (siigoEnabled || o.invoiceName) ? (
                  <Form method="post" className="admin-order__actions">
                    <input type="hidden" name="id" value={o.id} />
                    {o.invoiceName ? (
                      <span className="muted">
                        Factura Siigo:{' '}
                        {o.invoiceUrl ? (
                          <a href={o.invoiceUrl} target="_blank" rel="noreferrer">
                            {o.invoiceName}
                          </a>
                        ) : (
                          o.invoiceName
                        )}
                      </span>
                    ) : (
                      <>
                        <span className="muted">
                          {o.invoiceError ? `Factura Siigo sin crear: ${o.invoiceError}` : 'Sin factura en Siigo'}
                        </span>
                        <button className="btn btn--ghost" name="intent" value="invoice" disabled={busy}>
                          {busy ? 'Creando…' : o.invoiceError ? 'Reintentar factura' : 'Crear factura'}
                        </button>
                      </>
                    )}
                  </Form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
