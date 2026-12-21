/**
 * Revisa, sin crear ni cambiar nada en Siigo, que las credenciales funcionan y que lo
 * configurado en app/data/siigo.js existe en la cuenta: `npm run siigo:check`.
 */
import 'dotenv/config';
import {SIIGO, SIIGO_PRODUCTS} from '../app/data/siigo.js';

const BASE_URL = 'https://api.siigo.com';
const partnerId = process.env.SIIGO_PARTNER_ID?.trim() || 'MoriahCafe';
const username = process.env.SIIGO_USERNAME?.trim();
const accessKey = process.env.SIIGO_ACCESS_KEY?.trim();

if (!username || !accessKey) {
  console.error('Faltan SIIGO_USERNAME y SIIGO_ACCESS_KEY en el .env.');
  process.exit(1);
}

const auth = await fetch(`${BASE_URL}/auth`, {
  method: 'POST',
  headers: {'Content-Type': 'application/json', 'Partner-Id': partnerId},
  body: JSON.stringify({username, access_key: accessKey}),
});
const {access_token: token} = await auth.json().catch(() => ({}));
if (!token) {
  console.error(`Siigo rechazó las credenciales (HTTP ${auth.status}).`);
  process.exit(1);
}
const get = async (path) => {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: {Authorization: `Bearer ${token}`, 'Partner-Id': partnerId},
  });
  if (!response.ok) throw new Error(`${path} → HTTP ${response.status}`);
  return response.json();
};

let problems = 0;
const ok = (text) => console.log(`  ok   ${text}`);
const bad = (text) => {
  problems += 1;
  console.log(`  FALTA ${text}`);
};
const pending = (text) => console.log(`  pendiente ${text}`);

console.log('Credenciales: ok\n\nCuenta');
const [documents, payments, costCenters, users, products] = await Promise.all([
  get('/v1/document-types?type=FV'),
  get('/v1/payment-types?document_type=FV'),
  get('/v1/cost-centers'),
  get('/v1/users'),
  get('/v1/products?page_size=100'),
]);

const document = documents.find((d) => d.id === SIIGO.documentId && d.active);
if (document) ok(`documento ${document.id}: ${document.name} (consecutivo ${document.consecutive})`);
else bad(`documento ${SIIGO.documentId} activo`);

const costCenter = costCenters.find((c) => c.id === SIIGO.costCenter && c.active);
if (costCenter) ok(`centro de costo ${costCenter.id}: ${costCenter.name}`);
else bad(`centro de costo ${SIIGO.costCenter} activo`);

const seller = users.results.find((u) => u.id === SIIGO.seller && u.active);
if (seller) ok(`vendedor ${seller.id}: ${seller.first_name} ${seller.last_name}`);
else bad(`vendedor ${SIIGO.seller} activo`);

if (!SIIGO.paymentId) {
  pending('forma de pago (paymentId). Activas para FV:');
  for (const p of payments.filter((x) => x.active)) console.log(`         ${p.id} ${p.name} (${p.type})`);
} else {
  const payment = payments.find((p) => p.id === SIIGO.paymentId && p.active);
  if (payment) ok(`forma de pago ${payment.id}: ${payment.name}`);
  else bad(`forma de pago ${SIIGO.paymentId} activa`);
}

const byCode = new Map(products.results.map((p) => [p.code, p]));
const checkProduct = (label, {code, tax}) => {
  const product = byCode.get(code);
  if (!product?.active) return bad(`${label}: producto ${code} activo`);
  if (!tax) {
    if (product.taxes?.length) return bad(`${label}: ${code} tiene impuestos en Siigo y aquí va sin IVA`);
    return ok(`${label} → ${code} ${product.name} (sin IVA)`);
  }
  const taxOk = (product.taxes ?? []).some((t) => t.id === tax.id);
  if (!taxOk) return bad(`${label}: ${code} no tiene el impuesto ${tax.id} (${tax.rate} %)`);
  return ok(`${label} → ${code} ${product.name} (IVA ${tax.rate} %)`);
};

console.log('\nProductos');
for (const [handle, mapping] of Object.entries(SIIGO_PRODUCTS)) checkProduct(handle, mapping);
if (SIIGO.shipping) checkProduct('envío', SIIGO.shipping);
else pending('producto para facturar el envío (shipping)');

console.log(`\nEnvío a la DIAN al crear: ${SIIGO.stamp ? 'sí' : 'no (queda guardada en Siigo)'}`);
console.log(problems ? `\n${problems} cosa(s) por corregir.` : '\nTodo lo configurado existe en la cuenta.');
process.exit(problems ? 1 : 0);
