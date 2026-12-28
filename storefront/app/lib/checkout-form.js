import {z} from 'zod';
import {getTaxRegime} from '~/data/billing';
import {DEPARTAMENTOS} from '~/data/colombia';

const phone = z
  .string()
  .trim()
  .min(7, 'Ingresa un teléfono válido')
  .max(20, 'Ingresa un teléfono válido')
  .regex(/^[+\d\s()-]+$/, 'Ingresa un teléfono válido');

/** Cédula o NIT: se aceptan puntos, espacios y guion, y se guarda solo con dígitos. */
const cedula = z
  .string()
  .trim()
  .transform((v) => v.replace(/[.\s-]/g, ''))
  .pipe(z.string().regex(/^\d{5,12}$/, 'Ingresa tu cédula o NIT, solo números'));

/** Datos de contacto + envío compartidos por checkout y suscripción. */
export const ShippingSchema = z.object({
  name: z.string().trim().min(2, 'Ingresa tu nombre completo').max(120),
  email: z.string().trim().toLowerCase().email('Ingresa un correo válido'),
  phone,
  cedula,
  docType: z.enum(['CC', 'NIT']).optional().default('CC'),
  razonSocial: z.string().trim().max(100, 'Máximo 100 caracteres').optional().default(''),
  taxRegime: z.string().trim().optional().default(''),
  address: z.string().trim().min(5, 'Ingresa la dirección de entrega').max(200),
  address2: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().min(2, 'Ingresa la ciudad').max(80),
  region: z.enum(DEPARTAMENTOS, {errorMap: () => ({message: 'Selecciona el departamento'})}),
  notes: z.string().trim().max(500, 'Máximo 500 caracteres').optional().default(''),
});

/** Contacto de pedidos de negocio: el NIT ya se pide en su propio campo. */
export const BusinessContactSchema = ShippingSchema.omit({cedula: true});

/** Con NIT la factura necesita además razón social y régimen. */
function billingErrors(values) {
  const errors = {};
  if (values.docType !== 'NIT') return errors;
  if (String(values.razonSocial ?? '').trim().length < 3) {
    errors.razonSocial = 'Escribe la razón social';
  }
  if (!getTaxRegime(values.taxRegime)) errors.taxRegime = 'Elige el régimen tributario';
  return errors;
}

/**
 * @param {FormData} formData
 * @param {z.ZodTypeAny} [schema] el de negocios omite la cédula: ya piden el NIT.
 * @returns {{success: true, data: z.infer<typeof ShippingSchema>} | {success: false, errors: Record<string,string>, values: Record<string,string>}}
 */
export function parseShipping(formData, schema = ShippingSchema) {
  const values = Object.fromEntries(
    [...formData.entries()].filter(([, v]) => typeof v === 'string'),
  );
  const result = schema.safeParse(values);
  const errors = billingErrors(values);
  if (result.success && !Object.keys(errors).length) return {success: true, data: result.data};
  if (result.success) return {success: false, errors, values};
  for (const [key, messages] of Object.entries(result.error.flatten().fieldErrors)) {
    errors[key] = messages?.[0] ?? 'Revisa este campo';
  }
  return {success: false, errors, values};
}

/**
 * Casillas de aceptación del checkout. Se validan en el servidor: la autorización
 * de datos (Ley 1581 de 2012) debe ser previa y expresa, no basta con "al pagar aceptas".
 * @param {FormData} formData
 * @returns {Record<string,string>}
 */
export function consentErrors(formData) {
  const errors = {};
  if (formData.get('acceptTerms') !== 'on') {
    errors.acceptTerms = 'Acepta los términos y condiciones para continuar';
  }
  if (formData.get('acceptData') !== 'on') {
    errors.acceptData = 'Autoriza el tratamiento de tus datos personales para continuar';
  }
  return errors;
}

/**
 * Lo que se puede mostrar o mandar fuera de la tienda de un envío guardado: la cédula, el
 * NIT y la razón social son solo para la factura y no salen de aquí.
 * @param {Record<string, any>} [shipping]
 */
export function publicShipping(shipping) {
  const {name, phone, address, address2, city, region, country} = shipping ?? {};
  return {name, phone, address, address2, city, region, country};
}

/** Objeto de envío que se guarda en el pedido / la suscripción. */
export function toShippingRecord(data) {
  return {
    name: data.name,
    cedula: data.cedula,
    ...(data.docType === 'NIT'
      ? {docType: 'NIT', razonSocial: data.razonSocial, taxRegime: data.taxRegime}
      : {}),
    phone: data.phone,
    address: data.address,
    address2: data.address2 || null,
    city: data.city,
    region: data.region,
    country: 'CO',
  };
}
