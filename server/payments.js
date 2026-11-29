import crypto from 'node:crypto';
import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpError } from './http.js';
import {
  computeOrderIdentity,
  createOrderInTransaction,
  orderIdPattern,
  readCheckout,
  sha256,
  verifyCheckoutStockAndTotal,
} from './orders.js';

const PAYMOB_URL = 'https://accept.paymob.com';

function paymobConfig() {
  const secretKey = process.env.PAYMOB_SECRET_KEY;
  const publicKey = process.env.PAYMOB_PUBLIC_KEY;
  const integrationId = Number(process.env.PAYMOB_INTEGRATION_ID);
  const hmacSecret = process.env.PAYMOB_HMAC_SECRET || '';
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const usdToEgp = Number(process.env.PAYMOB_USD_TO_EGP || 1);

  const missing = [];
  if (!secretKey) missing.push('PAYMOB_SECRET_KEY');
  if (!publicKey) missing.push('PAYMOB_PUBLIC_KEY');
  if (!Number.isSafeInteger(integrationId) || integrationId <= 0) missing.push('PAYMOB_INTEGRATION_ID');

  return { secretKey, publicKey, integrationId, hmacSecret, frontendUrl, usdToEgp, missing };
}

function compareHmac(fields, receivedHmac, hmacSecret) {
  if (!hmacSecret || !receivedHmac || fields.some((v) => v === undefined || v === null)) {
    return false;
  }
  const message = fields.map(String).join('');
  const calculated = crypto.createHmac('sha512', hmacSecret).update(message).digest('hex');
  const received = String(receivedHmac).toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(received)) return false;
  return crypto.timingSafeEqual(Buffer.from(calculated, 'hex'), Buffer.from(received, 'hex'));
}

/** Verify Paymob webhook POST payload HMAC. */
export function verifyPaymobWebhookHmac(obj, receivedHmac, hmacSecret) {
  if (!obj) return false;
  return compareHmac([
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    obj.order?.id,
    obj.owner,
    obj.pending,
    obj.source_data?.pan,
    obj.source_data?.sub_type,
    obj.source_data?.type,
    obj.success,
  ], receivedHmac, hmacSecret);
}

/** Verify Paymob GET redirect query string HMAC. */
function verifyPaymobQueryHmac(query, receivedHmac, hmacSecret) {
  if (!query) return false;
  return compareHmac([
    query.amount_cents,
    query.created_at,
    query.currency,
    query.error_occured,
    query.has_parent_transaction,
    query.id,
    query.integration_id,
    query.is_3d_secure,
    query.is_auth,
    query.is_capture,
    query.is_refunded,
    query.is_standalone_payment,
    query.is_voided,
    query.order,
    query.owner,
    query.pending,
    query['source_data.pan'],
    query['source_data.sub_type'],
    query['source_data.type'],
    query.success,
  ], receivedHmac, hmacSecret);
}

function extractPaymobError(data) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.message === 'string' && data.message.trim()) return data.message.trim();
  if (typeof data.detail === 'string' && data.detail.trim()) return data.detail.trim();

  for (const value of Object.values(data)) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim()) return value[0].trim();
    if (value && typeof value === 'object') {
      const nested = extractPaymobError(value);
      if (nested) return nested;
    }
  }
  return null;
}

/** Express router for authenticated Paymob payment session creation and order confirmation. */
export function createPaymentsRouter(db) {
  const router = Router();
  const sessions = db.collection('paymentSessions');
  const orders = db.collection('orders');

  router.post('/session', async (req, res) => {
    const config = paymobConfig();
    if (config.missing.length) {
      throw new HttpError(500, 'Online payment configuration is incomplete.');
    }
    if (!req.identity.email) {
      throw new HttpError(400, 'Your account needs an email address for online payment.');
    }

    const checkout = readCheckout(req.body);
    if (!checkout) {
      throw new HttpError(400, 'Check the delivery details and quantities in your cart.');
    }

    const { items, delivery, requestId } = checkout;
    const expected = req.body.expectedTotalCents;
    if (expected !== undefined && (!Number.isSafeInteger(expected) || expected < 0)) {
      throw new HttpError(400, 'Invalid checkout total.');
    }

    const { orderId, orderRef } = computeOrderIdentity(req.identity.uid, requestId);
    const requestHash = sha256({ items, delivery });

    const existingOrder = await orders.doc(orderId).get();
    if (existingOrder.exists) {
      if (existingOrder.get('checkoutHash') !== requestHash) {
        return res.status(409).json({
          message: 'An order was already saved for this checkout with different details.',
          existingOrderId: orderId,
        });
      }
      return res.json({ existingOrderId: orderId, orderRef: existingOrder.get('orderRef') });
    }

    const { orderItems, subtotalCents } = await verifyCheckoutStockAndTotal(db, items, expected);
    if (subtotalCents <= 0) {
      throw new HttpError(400, 'Order total must be greater than zero for online payment.');
    }

    const rate = Number.isFinite(config.usdToEgp) && config.usdToEgp > 0 ? config.usdToEgp : 1;
    const paymobItems = orderItems.map((item) => ({
      name: String(item.productName || 'Watch').slice(0, 120),
      amount: Math.max(1, Math.round(item.unitPriceCents * rate)),
      description: String(item.productName || 'Watch').slice(0, 120),
      quantity: item.quantity,
    }));
    const paymobAmountCents = paymobItems.reduce(
      (sum, item) => sum + item.amount * item.quantity,
      0,
    );

    const nameParts = delivery.recipientName.split(/\s+/);
    const firstName = nameParts.shift();
    const lastName = nameParts.join(' ') || firstName;
    const specialReference = `${orderId}-${crypto.randomBytes(4).toString('hex')}`;

    const paymentPayload = {
      amount: paymobAmountCents,
      currency: 'EGP',
      payment_methods: [config.integrationId],
      items: paymobItems,
      billing_data: {
        first_name: firstName,
        last_name: lastName,
        email: req.identity.email,
        phone_number: delivery.phone,
        apartment: 'NA',
        floor: 'NA',
        street: delivery.address.slice(0, 100) || 'NA',
        building: 'NA',
        shipping_method: 'NA',
        postal_code: 'NA',
        city: 'Cairo',
        state: 'Cairo',
        country: 'EG',
      },
      special_reference: specialReference,
      expiration: 3600,
      redirection_url: `${config.frontendUrl}/payment/callback`,
    };

    if (process.env.APP_URL) {
      paymentPayload.notification_url = `${process.env.APP_URL.replace(/\/+$/, '')}/api/paymob-webhook`;
    }

    const response = await fetch(`${PAYMOB_URL}/v1/intention/`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${config.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(paymentPayload),
      signal: AbortSignal.timeout(15_000),
    });

    const data = await response.json();
    if (!response.ok || !data.client_secret) {
      console.error('Paymob intention error:', response.status, data);
      throw new HttpError(502, extractPaymobError(data) || 'Could not initialize online payment.');
    }

    await sessions.doc(orderId).set({
      orderId,
      orderRef,
      userId: req.identity.uid,
      delivery,
      items,
      expectedTotalCents: subtotalCents,
      checkoutHash: requestHash,
      intentionId: data.id ?? null,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
    });

    const checkoutUrl =
      `${PAYMOB_URL}/unifiedcheckout/` +
      `?publicKey=${encodeURIComponent(config.publicKey)}` +
      `&clientSecret=${encodeURIComponent(data.client_secret)}`;

    res.json({ checkoutUrl, orderId, orderRef, intentionId: data.id ?? null });
  });

  router.post('/confirm', async (req, res) => {
    const { orderId, queryParams } = req.body ?? {};
    if (typeof orderId !== 'string' || !orderIdPattern.test(orderId)) {
      throw new HttpError(400, 'Invalid payment session.');
    }

    const sessionSnap = await sessions.doc(orderId).get();
    const session = sessionSnap.data();
    if (!sessionSnap.exists || session?.userId !== req.identity.uid) {
      throw new HttpError(404, 'Payment session not found.');
    }

    const existingOrder = await orders.doc(orderId).get();
    if (existingOrder.exists) {
      return res.json({
        id: orderId,
        orderRef: existingOrder.get('orderRef'),
        paymentStatus: existingOrder.get('paymentStatus'),
      });
    }

    const { hmacSecret } = paymobConfig();
    if (hmacSecret && queryParams?.hmac) {
      if (!verifyPaymobQueryHmac(queryParams, queryParams.hmac, hmacSecret)) {
        throw new HttpError(401, 'Could not verify payment signature.');
      }
    }

    const success = String(queryParams?.success) === 'true';
    const pending = String(queryParams?.pending) === 'true';
    if (!success && !pending) {
      await sessions.doc(orderId).update({
        status: 'failed',
        updatedAt: FieldValue.serverTimestamp(),
      });
      throw new HttpError(402, 'Payment was not completed.');
    }

    const paymentStatus = success && !pending ? 'paid' : 'pending';
    const { orderRef } = await createOrderInTransaction(db, {
      uid: req.identity.uid,
      orderId: session.orderId,
      orderRef: session.orderRef,
      requestHash: session.checkoutHash,
      delivery: session.delivery,
      items: session.items,
      expectedTotalCents: session.expectedTotalCents,
      paymentMethod: 'online',
      paymentStatus,
      paymentMeta: {
        paymobTransactionId: queryParams?.id ? String(queryParams.id) : null,
        paymobOrderId: queryParams?.order ? String(queryParams.order) : null,
        paymobIntentionId: session.intentionId ?? null,
      },
    });

    await sessions.doc(orderId).update({
      status: paymentStatus,
      orderCreated: true,
      updatedAt: FieldValue.serverTimestamp(),
    });

    res.status(201).json({ id: orderId, orderRef, paymentStatus });
  });

  return router;
}

/** Express handler for server-to-server Paymob transaction webhooks. */
export function createPaymobWebhookHandler(db) {
  const sessions = db.collection('paymentSessions');
  const orders = db.collection('orders');

  return async (req, res) => {
    try {
      const { hmacSecret } = paymobConfig();
      const obj = req.body?.obj;
      if (!verifyPaymobWebhookHmac(obj, req.query.hmac, hmacSecret)) {
        return res.status(401).json({ message: 'Invalid HMAC' });
      }

      const rawRef = obj.order?.merchant_order_id || obj.special_reference;
      const candidateOrderId = typeof rawRef === 'string' ? rawRef.split('-')[0] : null;
      if (!candidateOrderId || !orderIdPattern.test(candidateOrderId)) {
        return res.sendStatus(200);
      }

      const isPaid = Boolean(obj.success) && !obj.pending;
      const orderRef = orders.doc(candidateOrderId);
      const orderSnap = await orderRef.get();

      if (orderSnap.exists) {
        if (isPaid && orderSnap.get('paymentStatus') !== 'paid') {
          await orderRef.update({
            paymentStatus: 'paid',
            paymobTransactionId: String(obj.id),
            paymobOrderId: obj.order?.id ? String(obj.order.id) : null,
          });
        }
        return res.sendStatus(200);
      }

      if (!isPaid) return res.sendStatus(200);

      const sessionSnap = await sessions.doc(candidateOrderId).get();
      if (!sessionSnap.exists) return res.sendStatus(200);
      const session = sessionSnap.data();

      await createOrderInTransaction(db, {
        uid: session.userId,
        orderId: session.orderId,
        orderRef: session.orderRef,
        requestHash: session.checkoutHash,
        delivery: session.delivery,
        items: session.items,
        expectedTotalCents: session.expectedTotalCents,
        paymentMethod: 'online',
        paymentStatus: 'paid',
        paymentMeta: {
          paymobTransactionId: String(obj.id),
          paymobOrderId: obj.order?.id ? String(obj.order.id) : null,
          paymobIntentionId: session.intentionId ?? null,
        },
      });

      await sessions.doc(candidateOrderId).update({
        status: 'paid',
        orderCreated: true,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return res.sendStatus(200);
    } catch (error) {
      console.error('Paymob webhook failed:', error.message);
      return res.sendStatus(500);
    }
  };
}
