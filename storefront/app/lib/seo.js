/**
 * Etiquetas SEO y de vista previa al compartir (Open Graph y Twitter Card).
 * Las direcciones deben ser ABSOLUTAS: WhatsApp, Instagram y Facebook ignoran las
 * rutas relativas. `origin` viene del loader (`siteUrl(request)`).
 */
import {FREE_SHIP_THRESHOLD, SHIPPING_FEE} from '~/lib/catalog';
export const DEFAULT_OG_IMAGE = '/images/og-moriah.jpg';

/** @param {string} origin @param {string} path */
export function absoluteUrl(origin, path) {
  if (!path) return origin;
  if (/^https?:\/\//.test(path)) return path;
  return `${origin.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * @param {{
 *   origin: string, path: string, title: string, description: string,
 *   image?: string, imageAlt?: string, type?: 'website' | 'article',
 * }} input
 */
export function seoMeta({
  origin,
  path,
  title,
  description,
  image = DEFAULT_OG_IMAGE,
  imageAlt = 'MORIAH Café: café de especialidad colombiano',
  type = 'website',
}) {
  const url = absoluteUrl(origin, path);
  const img = absoluteUrl(origin, image);
  return [
    {title},
    {name: 'description', content: description},
    {tagName: 'link', rel: 'canonical', href: url},
    {property: 'og:site_name', content: 'MORIAH Café'},
    {property: 'og:locale', content: 'es_CO'},
    {property: 'og:type', content: type},
    {property: 'og:url', content: url},
    {property: 'og:title', content: title},
    {property: 'og:description', content: description},
    {property: 'og:image', content: img},
    {property: 'og:image:alt', content: imageAlt},
    {name: 'twitter:card', content: 'summary_large_image'},
    {name: 'twitter:title', content: title},
    {name: 'twitter:description', content: description},
    {name: 'twitter:image', content: img},
  ];
}

/** Entrada de datos estructurados (JSON-LD) para el arreglo `meta`. */
export const jsonLd = (data) => ({'script:ld+json': {'@context': 'https://schema.org', ...data}});

/** Marca y sitio: va en el home. */
export function siteLd(origin) {
  return [
    jsonLd({
      '@type': 'Organization',
      name: 'MORIAH Café',
      url: absoluteUrl(origin, '/'),
      logo: absoluteUrl(origin, '/images/logo-moriah.png'),
    }),
    jsonLd({
      '@type': 'WebSite',
      name: 'MORIAH Café',
      url: absoluteUrl(origin, '/'),
      inLanguage: 'es-CO',
    }),
  ];
}

/** Migas de pan. `items`: [{name, path}] de lo general a lo particular. */
export function breadcrumbLd(origin, items) {
  return jsonLd({
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(origin, item.path),
    })),
  });
}

/** Artículo del blog. `date` es ISO 'YYYY-MM-DD'. */
export function articleLd(origin, {title, excerpt, date, img, handle}) {
  return jsonLd({
    '@type': 'Article',
    headline: title,
    description: excerpt,
    datePublished: date,
    image: absoluteUrl(origin, img),
    mainEntityOfPage: absoluteUrl(origin, `/blog/${handle}`),
    author: {'@type': 'Organization', name: 'MORIAH Café'},
    publisher: {'@type': 'Organization', name: 'MORIAH Café'},
  });
}

/** Páginas que no deben aparecer en Google (robots.txt solo evita el rastreo). */
export const NOINDEX = {name: 'robots', content: 'noindex'};

/**
 * Envío y devoluciones de una oferta, según app/data/policies.js. Si cambian las políticas o
 * las tarifas, revisar aquí. Google no admite tarifas por departamento en Colombia, así que
 * se declara la del resto del país (la más alta) y gratis desde `FREE_SHIP_THRESHOLD`.
 * @param {{kind?: string, price: number}} product
 */
export function offerPolicies({kind, price}) {
  const dias = (minValue, maxValue) => ({
    '@type': 'QuantitativeValue',
    minValue,
    maxValue,
    unitCode: 'DAY',
  });
  return {
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: price >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE,
        currency: 'COP',
      },
      shippingDestination: {'@type': 'DefinedRegion', addressCountry: 'CO'},
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: dias(0, 1),
        transitTime: dias(2, 5),
      },
    },
    // Merch: derecho de retracto (5 días hábiles). Café: alimento, sin devolución.
    hasMerchantReturnPolicy:
      kind === 'merch'
        ? {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'CO',
            returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
            merchantReturnDays: 5,
            returnMethod: 'https://schema.org/ReturnByMail',
            returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
          }
        : {
            '@type': 'MerchantReturnPolicy',
            applicableCountry: 'CO',
            returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
          },
  };
}
