import {useState} from 'react';
import {Form, data, redirect, useActionData, useLoaderData, useNavigation} from 'react-router';
import {BillingFields} from '~/components/BillingFields';
import {ShippingFields} from '~/components/ShippingFields';
import {CAFES} from '~/data/cafes';
import {whatsappUrl} from '~/data/contact';
import {BUSINESS_TYPES, COMBOS} from '~/data/negocios';
import {getDb} from '~/db/client.server';
import {GRINDS, formatCop, toCents} from '~/lib/catalog';
import {BusinessContactSchema, consentErrors, parseShipping, toShippingRecord} from '~/lib/checkout-form';
import {ConsentFields} from '~/components/ConsentFields';
import {databaseConfigured, siteUrl} from '~/lib/env.server';
import {businessNotes, parseBusinessOrder, priceCombo, wholesalePrice} from '~/lib/negocios';
import {createOrder, upsertCustomer} from '~/lib/orders.server';
import {seoMeta} from '~/lib/seo';
import {useFocusFirstError} from '~/lib/useFocusFirstError';
import {buildCheckoutUrl, wompiConfig} from '~/lib/wompi.server';

export const meta = ({data: d}) =>
  seoMeta({
    origin: d?.origin ?? '',
    path: '/negocios',
    title: 'Café para negocios al por mayor | MORIAH',
    description:
      'Café de especialidad de Pitalito, Huila, para cafeterías, restaurantes, hoteles y oficinas. Arma tu combo y paga en línea.',
  });

const paymentsOn = () => wompiConfig().configured && databaseConfigured();

/** @param {import('react-router').LoaderFunctionArgs} args */
export function loader({request}) {
  return {origin: siteUrl(request), paymentsEnabled: paymentsOn()};
}

/** @param {import('react-router').ActionFunctionArgs} args */
export async function action({request}) {
  if (!paymentsOn()) {
    return data({errors: {general: 'El pago en línea no está disponible en este momento.'}}, {status: 503});
  }
  const formData = await request.formData();
  const order = parseBusinessOrder(formData);
  const contact = parseShipping(formData, BusinessContactSchema);
  const errors = {
    ...order.errors,
    ...(contact.success ? {} : contact.errors),
    ...consentErrors(formData),
  };
  if (Object.keys(errors).length) {
    return data({errors, values: Object.fromEntries(formData)}, {status: 422});
  }
  const form = contact.data;
  // Precios y envío se calculan aquí: lo que muestre el navegador no decide el cobro.
  const priced = priceCombo({
    comboId: order.comboId,
    quantities: order.quantities,
    grind: order.grind,
    place: {city: form.city, region: form.region},
  });

  const db = await getDb();
  const customer = await upsertCustomer(db, {email: form.email, name: form.name, phone: form.phone});
  const shipping = {
    ...toShippingRecord(form),
    name: `${order.business.name} (${form.name})`,
    // Para la factura de Siigo: a nombre del negocio y con su NIT.
    businessName: form.docType === 'NIT' ? form.razonSocial : order.business.name,
    taxId: order.business.taxId,
    dataConsentAt: new Date().toISOString(),
  };
  const saved = await createOrder(db, {
    prefix: 'NEG',
    customerId: customer.id,
    items: priced.lines,
    amountCents: toCents(priced.total),
    shippingCents: toCents(priced.shipping),
    shipping,
    notes: businessNotes({business: order.business, combo: priced.combo, notes: form.notes}),
  });

  return redirect(
    buildCheckoutUrl({
      reference: saved.reference,
      amountInCents: saved.amountCents,
      currency: 'COP',
      redirectUrl: `${siteUrl(request)}/checkout/gracias?ref=${encodeURIComponent(saved.reference)}`,
      customer: {email: customer.email, fullName: customer.name, phone: customer.phone ?? undefined},
      shipping: {
        addressLine1: form.address,
        addressLine2: form.address2 || undefined,
        city: form.city,
        region: form.region,
        country: 'CO',
        name: form.name,
        phone: form.phone,
      },
    }),
  );
}

export default function Negocios() {
  const {paymentsEnabled} = useLoaderData();
  const actionData = useActionData();
  const navigation = useNavigation();
  const submitting = navigation.state !== 'idle';
  const errors = actionData?.errors ?? {};
  const values = actionData?.values ?? {};
  useFocusFirstError(actionData?.errors);

  const [comboId, setComboId] = useState(values.combo ?? COMBOS[0].id);
  const [quantities, setQuantities] = useState(() =>
    Object.fromEntries(CAFES.map((c) => [c.handle, Number(values[`qty-${c.handle}`] ?? 0)])),
  );
  const [place, setPlace] = useState({city: values.city ?? '', region: values.region ?? ''});

  const priced = priceCombo({comboId, quantities, place});
  const {combo, bags} = priced;
  const missing = combo.bags - bags;

  const change = (handle, delta) =>
    setQuantities((q) => ({...q, [handle]: Math.max(0, q[handle] + delta)}));

  const field = (name, label, props = {}) => (
    <div className={`field${errors[name] ? ' field--error' : ''}`}>
      <label htmlFor={`f-${name}`}>{label}</label>
      <input
        id={`f-${name}`}
        name={name}
        defaultValue={values[name] ?? ''}
        aria-invalid={errors[name] ? 'true' : undefined}
        required
        {...props}
      />
      {errors[name] && (
        <p className="field__error" role="alert">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <div className="neg">
      <header className="neg__hero">
        <div className="container">
          <span className="neg__eyebrow">Moriah Negocios</span>
          <h1>Café de origen para tu barra, con precio de negocio.</h1>
          <p>
            Para cafeterías, restaurantes, hoteles, panaderías y oficinas. Arma tu combo con los
            cafés que quieras y paga aquí mismo, sin registro previo.
          </p>
          <a className="btn btn--lg" href="#armar">
            Armar mi combo
          </a>
        </div>
      </header>

      <Form method="post" className="neg__form container" id="armar" replace>
        {Object.keys(errors).length > 0 && (
          <div className="form-errors" role="alert">
            <p>{errors.general ?? errors.mix ?? 'Revisa los campos marcados para continuar.'}</p>
          </div>
        )}

        <section aria-labelledby="neg-combo">
          <h2 id="neg-combo">1. Elige tu combo</h2>
          <div className="neg__combos">
            {COMBOS.map((c) => (
              <label key={c.id} className="neg__combo" data-active={c.id === comboId}>
                <input
                  type="radio"
                  name="combo"
                  value={c.id}
                  checked={c.id === comboId}
                  onChange={() => setComboId(c.id)}
                />
                <strong>{c.bags} bolsas</strong>
                <span>250 g cada una</span>
                <em>{Math.round(c.discount * 100)} % de descuento</em>
                {c.freeShipping ? <em>Envío gratis</em> : null}
              </label>
            ))}
          </div>
        </section>

        <section aria-labelledby="neg-mix">
          <h2 id="neg-mix">2. Arma la mezcla</h2>
          <p className="neg__contador" role="status" data-ok={missing === 0}>
            {missing === 0
              ? `¡Listo! ${bags} de ${combo.bags} bolsas`
              : missing > 0
                ? `${bags} de ${combo.bags} bolsas · faltan ${missing}`
                : `${bags} de ${combo.bags} bolsas · sobran ${-missing}`}
          </p>
          <ul className="neg__cafes">
            {CAFES.map((c) => (
              <li key={c.handle}>
                <img src={c.heroImage ?? c.image} alt="" width={64} height={80} loading="lazy" />
                <div>
                  <strong>{c.title}</strong>
                  <span>
                    {formatCop(wholesalePrice(c, combo))} <s>{formatCop(c.price)}</s>
                  </span>
                </div>
                <div className="neg__stepper">
                  <button
                    type="button"
                    onClick={() => change(c.handle, -1)}
                    disabled={quantities[c.handle] === 0}
                    aria-label={`Quitar una bolsa de ${c.title}`}
                  >
                    −
                  </button>
                  <output aria-label={`Bolsas de ${c.title}`}>{quantities[c.handle]}</output>
                  <button
                    type="button"
                    onClick={() => change(c.handle, 1)}
                    disabled={missing <= 0}
                    aria-label={`Agregar una bolsa de ${c.title}`}
                  >
                    +
                  </button>
                </div>
                <input type="hidden" name={`qty-${c.handle}`} value={quantities[c.handle]} />
              </li>
            ))}
          </ul>
          <div className="field">
            <label htmlFor="f-grind">Molienda (para todo el combo)</label>
            <select id="f-grind" name="grind" defaultValue={values.grind ?? GRINDS[0]}>
              {GRINDS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section aria-labelledby="neg-datos">
          <h2 id="neg-datos">3. Datos del negocio y entrega</h2>
          {field('businessName', 'Nombre del negocio', {autoComplete: 'organization'})}
          <div className="field-row">
            <div className={`field${errors.businessType ? ' field--error' : ''}`}>
              <label htmlFor="f-businessType">Tipo de negocio</label>
              <select id="f-businessType" name="businessType" defaultValue={values.businessType ?? ''} required>
                <option value="" disabled>
                  Selecciona…
                </option>
                {BUSINESS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <BillingFields errors={errors} values={values} numberName="taxId" defaultType="NIT" />
          <ShippingFields
            errors={errors}
            values={values}
            onPlaceChange={setPlace}
            pedirCedula={false}
            contactLegend="Persona de contacto"
            addressLegend="¿A dónde lo enviamos?"
          />
        </section>

        <section className="neg__resumen" aria-label="Resumen del pedido">
          <dl>
            <div>
              <dt>Café ({bags} bolsas)</dt>
              <dd>{formatCop(priced.subtotal)}</dd>
            </div>
            {priced.savings > 0 && (
              <div className="neg__ahorro">
                <dt>Estás ahorrando</dt>
                <dd>{formatCop(priced.savings)}</dd>
              </div>
            )}
            <div>
              <dt>Envío</dt>
              <dd>
                {priced.shippingPending
                  ? priced.combo.freeShipping
                    ? 'Gratis (zonas alejadas: tarifa especial)'
                    : 'Según tu ciudad'
                  : priced.shippingFree
                    ? 'Gratis'
                    : `${formatCop(priced.shipping)}${priced.remote ? ' · zona alejada' : ''}`}
              </dd>
            </div>
            <div className="neg__total">
              <dt>{priced.shippingPending ? 'Total sin envío' : 'Total'}</dt>
              <dd>{formatCop(priced.total)}</dd>
            </div>
          </dl>
          <button
            type="submit"
            className="btn btn--lg btn--block"
            disabled={submitting || !paymentsEnabled || !priced.complete}
          >
            {submitting
              ? 'Preparando tu pago…'
              : priced.complete
                ? 'Pagar con Wompi'
                : `Completa las ${combo.bags} bolsas`}
          </button>
          {!paymentsEnabled && (
            <p className="form-error" role="alert">
              El pago en línea no está disponible en este momento. Escríbenos por WhatsApp.
            </p>
          )}
          <ConsentFields errors={errors} values={values} />
          <p className="neg__ayuda">
            ¿Más de 24 bolsas o un pedido recurrente?{' '}
            <a
              href={whatsappUrl('Hola MORIAH, tengo un negocio y quiero cotizar un volumen mayor.')}
              target="_blank"
              rel="noopener noreferrer"
            >
              Hablemos por WhatsApp
            </a>
          </p>
        </section>
      </Form>
    </div>
  );
}
