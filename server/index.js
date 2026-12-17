import { createCipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const PORT = Number(process.env.PORT || 8787);
const FRONTEND_URL = process.env.FRONTEND_URL;
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean));
const MERCHANT_ID = process.env.FREEDOMPAY_MERCHANT_ID;
const SECRET_KEY = process.env.FREEDOMPAY_SECRET_KEY;
const DATA_ENCRYPTION_KEY = process.env.DATA_ENCRYPTION_KEY;
const PAYMENTS_ENABLED = process.env.PAYMENTS_ENABLED === 'true';
const PUBLIC_API_URL = process.env.PUBLIC_API_URL;
const PAYMENT_URL = process.env.FREEDOMPAY_URL || 'https://api.freedompay.kz/init_payment.php';
const ORDERS_PATH = resolve(process.env.ORDERS_PATH || 'server/data/orders.json');
const MAX_BODY_BYTES = 20_000;
const MAX_QUANTITY = 10;
let writeQueue = Promise.resolve();
const attemptsByIp = new Map();

function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}

function xmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

function sendXml(response, fields, status = 200) {
  const body = `<?xml version="1.0" encoding="utf-8"?><response>${Object.entries(fields).map(([key, value]) => `<${key}>${xmlEscape(value)}</${key}>`).join('')}</response>`;
  response.writeHead(status, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'no-store' });
  response.end(body);
}

function sign(script, fields, secret = SECRET_KEY) {
  const values = Object.keys(fields).filter((key) => key !== 'pg_sig').sort().map((key) => String(fields[key]));
  return createHash('md5').update([script, ...values, secret].join(';'), 'utf8').digest('hex');
}

function isValidSignature(script, fields) {
  if (!fields.pg_sig || !fields.pg_salt) return false;
  const expected = Buffer.from(sign(script, fields));
  const received = Buffer.from(String(fields.pg_sig));
  return expected.length === received.length && timingSafeEqual(expected, received);
}

function parseXmlFields(xml) {
  const fields = {};
  for (const match of xml.matchAll(/<([a-z][a-z0-9_]*)>([\s\S]*?)<\/\1>/gi)) {
    fields[match[1]] = match[2].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  return fields;
}

async function readOrders() {
  try { return JSON.parse(await readFile(ORDERS_PATH, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

async function saveOrders(orders) {
  writeQueue = writeQueue.then(async () => {
    await mkdir(dirname(ORDERS_PATH), { recursive: true });
    const temporaryPath = `${ORDERS_PATH}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(orders, null, 2), { mode: 0o600 });
    await rename(temporaryPath, ORDERS_PATH);
  });
  return writeQueue;
}

function readBody(request) {
  return new Promise((resolveBody, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
    });
    request.on('end', () => resolveBody(body));
    request.on('error', reject);
  });
}

async function parseRequestFields(request) {
  const body = await readBody(request);
  const contentType = request.headers['content-type'] || '';
  if (contentType.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(body));
  if (contentType.includes('application/json')) return JSON.parse(body || '{}');
  throw Object.assign(new Error('Unsupported content type.'), { status: 415 });
}

async function getLivePrices() {
  const [productsResponse, ratesResponse] = await Promise.all([
    fetch('https://dummyjson.com/products?limit=0', { signal: AbortSignal.timeout(10000) }),
    fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10000) }),
  ]);
  if (!productsResponse.ok || !ratesResponse.ok) throw new Error('Catalog or exchange rate service is unavailable.');
  const [catalog, exchange] = await Promise.all([productsResponse.json(), ratesResponse.json()]);
  if (exchange.result !== 'success' || !Number.isFinite(exchange.rates?.KZT)) throw new Error('Tenge exchange rate is unavailable.');
  return { products: catalog.products, rate: exchange.rates.KZT };
}

function makeRateLimiter(ip) {
  const now = Date.now();
  const previous = attemptsByIp.get(ip) || [];
  const recent = previous.filter((time) => now - time < 60_000);
  if (recent.length >= 8) return false;
  attemptsByIp.set(ip, [...recent, now]);
  return true;
}

function safeText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function encryptCustomer(customer) {
  if (!/^[a-f0-9]{64}$/i.test(DATA_ENCRYPTION_KEY || '')) throw new Error('DATA_ENCRYPTION_KEY must be a 32-byte hex value.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(DATA_ENCRYPTION_KEY, 'hex'), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(customer), 'utf8'), cipher.final()]);
  return { iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), ciphertext: ciphertext.toString('hex') };
}

async function createPayment(request, response) {
  if (!PAYMENTS_ENABLED || !MERCHANT_ID || !SECRET_KEY || !/^[a-f0-9]{64}$/i.test(DATA_ENCRYPTION_KEY || '') || !PUBLIC_API_URL || !FRONTEND_URL || !PUBLIC_API_URL.startsWith('https://') || !FRONTEND_URL.startsWith('https://')) {
    sendJson(response, 503, { error: 'Online payments are not configured yet.' });
    return;
  }
  const ip = request.socket.remoteAddress || 'unknown';
  if (!makeRateLimiter(ip)) { sendJson(response, 429, { error: 'Too many payment attempts. Please wait and try again.' }); return; }

  const payload = await parseRequestFields(request);
  const customer = {
    firstName: safeText(payload.firstName, 60),
    lastName: safeText(payload.lastName, 60),
    email: safeText(payload.email, 120),
    phone: safeText(payload.phone, 24),
    address: safeText(payload.address, 120),
    city: safeText(payload.city, 80),
    postalCode: safeText(payload.postalCode, 16),
  };
  if (Object.values(customer).some((value) => !value) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
    sendJson(response, 400, { error: 'Please check your contact and delivery details.' }); return;
  }
  if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 30) {
    sendJson(response, 400, { error: 'The order contents are invalid.' }); return;
  }
  const requested = new Map();
  for (const item of payload.items) {
    const idMatch = /^api-(\d+)$/.exec(String(item?.id || ''));
    const quantity = Number(item?.quantity);
    if (!idMatch || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      sendJson(response, 400, { error: 'The order contents are invalid.' }); return;
    }
    const id = Number(idMatch[1]);
    requested.set(id, Math.min(MAX_QUANTITY, (requested.get(id) || 0) + quantity));
  }

  const { products, rate } = await getLivePrices();
  const orderItems = [...requested].map(([id, quantity]) => {
    const product = products.find((entry) => entry.id === id);
    if (!product || product.stock <= 0) throw Object.assign(new Error('One or more items are unavailable.'), { status: 400 });
    return { id, title: product.title, quantity, unitPriceUsd: product.price, linePriceUsd: product.price * quantity };
  });
  const subtotalUsd = orderItems.reduce((total, item) => total + item.linePriceUsd, 0);
  const shippingUsd = subtotalUsd >= 100 ? 0 : 8;
  const totalKzt = Math.round((subtotalUsd + shippingUsd) * rate);
  if (totalKzt < 100) throw Object.assign(new Error('The order total is invalid.'), { status: 400 });

  const orderId = `NX-${Date.now()}-${randomBytes(4).toString('hex')}`;
  const amount = String(totalKzt);
  const salt = randomBytes(12).toString('hex');
  const paymentFields = {
    pg_merchant_id: String(MERCHANT_ID),
    pg_order_id: orderId,
    pg_amount: amount,
    pg_currency: 'KZT',
    pg_description: `SekaTech order ${orderId}`,
    pg_salt: salt,
    pg_language: 'ru',
    pg_user_contact_email: customer.email,
    pg_result_url: `${PUBLIC_API_URL.replace(/\/$/, '')}/api/payments/result`,
    pg_check_url: `${PUBLIC_API_URL.replace(/\/$/, '')}/api/payments/check`,
    pg_success_url: `${FRONTEND_URL.replace(/\/$/, '')}/#/checkout?orderId=${encodeURIComponent(orderId)}`,
    pg_failure_url: `${FRONTEND_URL.replace(/\/$/, '')}/#/checkout?orderId=${encodeURIComponent(orderId)}&payment=failed`,
  };
  paymentFields.pg_sig = sign('init_payment.php', paymentFields);

  const providerResponse = await fetch(PAYMENT_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(paymentFields),
    signal: AbortSignal.timeout(15000),
  });
  const providerFields = parseXmlFields(await providerResponse.text());
  if (!providerResponse.ok || providerFields.pg_status !== 'ok' || !isValidSignature('init_payment.php', providerFields) || !providerFields.pg_redirect_url?.startsWith('https://')) {
    sendJson(response, 502, { error: 'The payment provider could not start this payment. Please try again later.' }); return;
  }

  const orders = await readOrders();
  orders[orderId] = { id: orderId, status: 'pending', amount: totalKzt, currency: 'KZT', customer: encryptCustomer(customer), items: orderItems, paymentId: providerFields.pg_payment_id || null, createdAt: new Date().toISOString() };
  await saveOrders(orders);
  sendJson(response, 200, { orderId, redirectUrl: providerFields.pg_redirect_url });
}

async function handleCheck(request, response) {
  const fields = await parseRequestFields(request);
  if (!isValidSignature('check', fields)) { sendXml(response, { pg_status: 'rejected' }); return; }
  const orders = await readOrders();
  const order = orders[fields.pg_order_id];
  const matches = order && order.status === 'pending' && String(order.amount) === String(fields.pg_amount) && order.currency === fields.pg_currency;
  sendXml(response, { pg_status: matches ? 'ok' : 'rejected' });
}

async function handleResult(request, response) {
  const fields = await parseRequestFields(request);
  if (!isValidSignature('result', fields)) { sendXml(response, { pg_status: 'rejected' }); return; }
  const orders = await readOrders();
  const order = orders[fields.pg_order_id];
  if (!order || String(order.amount) !== String(fields.pg_amount) || order.currency !== fields.pg_currency) {
    sendXml(response, { pg_status: 'rejected' }); return;
  }
  if (order.paymentId && fields.pg_payment_id && String(order.paymentId) !== String(fields.pg_payment_id)) {
    sendXml(response, { pg_status: 'rejected' }); return;
  }
  order.paymentId = fields.pg_payment_id || order.paymentId;
  order.status = fields.pg_result === '1' ? 'paid' : 'failed';
  order.updatedAt = new Date().toISOString();
  await saveOrders(orders);
  sendXml(response, { pg_status: 'ok' });
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('vary', 'Origin');
    response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    response.setHeader('access-control-allow-headers', 'content-type');
  } else if (origin && request.method !== 'OPTIONS') {
    sendJson(response, 403, { error: 'This website is not allowed to use the checkout service.' }); return;
  }
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }

  const url = new URL(request.url, 'http://localhost');
  try {
    if (request.method === 'POST' && url.pathname === '/api/payments/create') return await createPayment(request, response);
    if (request.method === 'POST' && url.pathname === '/api/payments/check') return await handleCheck(request, response);
    if (request.method === 'POST' && url.pathname === '/api/payments/result') return await handleResult(request, response);
    const statusMatch = /^\/api\/payments\/status\/(NX-[A-Za-z0-9-]+)$/.exec(url.pathname);
    if (request.method === 'GET' && statusMatch) {
      const order = (await readOrders())[statusMatch[1]];
      if (!order) return sendJson(response, 404, { error: 'Order not found.' });
      return sendJson(response, 200, { orderId: order.id, status: order.status });
    }
    return sendJson(response, 404, { error: 'Not found.' });
  } catch (error) {
    console.error(error);
    return sendJson(response, error.status || 500, { error: error.status ? error.message : 'Unable to start checkout right now.' });
  }
});

server.listen(PORT, () => console.log(`SekaTech checkout API listening on port ${PORT}`));
