
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';

const app = express();

// إعدادات السيرفر
const PORT = process.env.PORT || 5000;

// السماح باتصال React من البورتات المستخدمة
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173"
].filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // السماح بالطلبات التي لا تحتوي على Origin
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// إعدادات Paymob
const SECRET_KEY = process.env.PAYMOB_SECRET_KEY;
const PUBLIC_KEY = process.env.PAYMOB_PUBLIC_KEY;
const INTEGRATION_ID = process.env.PAYMOB_INTEGRATION_ID;
const HMAC_SECRET = process.env.PAYMOB_HMAC_SECRET;

const PAYMOB_URL = 'https://accept.paymob.com';

// التأكد من وجود المفاتيح المطلوبة
function checkPaymobConfig() {
    const missing = [];

    if (!SECRET_KEY) missing.push('PAYMOB_SECRET_KEY');
    if (!PUBLIC_KEY) missing.push('PAYMOB_PUBLIC_KEY');
    if (!INTEGRATION_ID) missing.push('PAYMOB_INTEGRATION_ID');

    return missing;
}

// الصفحة الرئيسية
app.get('/', (req, res) => {
    res.send('Real Estate Payment Server is running!');
});

// إنشاء جلسة دفع
app.post('/api/create-payment', async (req, res) => {
    try {
        const missing = checkPaymobConfig();

        if (missing.length > 0) {
            return res.status(500).json({
                success: false,
                message: 'Paymob configuration is incomplete',
                missing
            });
        }

        const {
            amount,
            firstName,
            lastName,
            email,
            phone
        } = req.body;

        const paymentAmount = Number(amount);

        if (
            !Number.isFinite(paymentAmount) ||
            paymentAmount <= 0 ||
            !firstName ||
            !lastName ||
            !email ||
            !phone
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please provide valid payment and customer data'
            });
        }

        // تحويل الجنيه إلى قروش
        const amountCents = Math.round(paymentAmount * 100);

        const paymentPayload = {
            amount: amountCents,
            currency: 'EGP',

            payment_methods: [
                Number(INTEGRATION_ID)
            ],

            items: [
                {
                    name: 'Real Estate Order',
                    amount: amountCents,
                    description: 'Real Estate Payment',
                    quantity: 1
                }
            ],

            billing_data: {
                first_name: firstName,
                last_name: lastName,
                email,
                phone_number: phone,
                apartment: 'NA',
                floor: 'NA',
                street: 'NA',
                building: 'NA',
                shipping_method: 'NA',
                postal_code: 'NA',
                city: 'Cairo',
                state: 'Cairo',
                country: 'EG'
            },

            special_reference: crypto.randomUUID(),
            expiration: 3600
        };

        if (process.env.APP_URL) {
            paymentPayload.notification_url =
                `${process.env.APP_URL}/api/paymob-webhook`;
        }

        // إرسال طلب إلى Paymob
        const response = await fetch(
            `${PAYMOB_URL}/v1/intention/`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Token ${SECRET_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(paymentPayload)
            }
        );

        const data = await response.json();

        if (!response.ok) {
            console.error('Paymob API Error:', data);

            return res.status(response.status).json({
                success: false,
                message: 'Failed to create payment',
                error: data
            });
        }

        if (!data.client_secret) {
            return res.status(502).json({
                success: false,
                message: 'Paymob did not return a client secret'
            });
        }

        // إنشاء رابط الدفع
        const checkoutUrl =
            `${PAYMOB_URL}/unifiedcheckout/` +
            `?publicKey=${encodeURIComponent(PUBLIC_KEY)}` +
            `&clientSecret=${encodeURIComponent(data.client_secret)}`;

        return res.status(200).json({
            success: true,
            message: 'Payment session created successfully',
            checkoutUrl,
            intentionId: data.id
        });

    } catch (error) {
        console.error('Create Payment Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Internal Server Error'
        });
    }
});












// التحقق من HMAC
function verifyPaymobHmac(obj, receivedHmac) {
    if (!HMAC_SECRET || !receivedHmac || !obj) {
        return false;
    }

    const fields = [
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
        obj.success
    ];

    if (fields.some(value => value === undefined || value === null)) {
        return false;
    }

    const message = fields.map(String).join('');

    const calculatedHmac = crypto
        .createHmac('sha512', HMAC_SECRET)
        .update(message)
        .digest('hex');

    const received = String(receivedHmac).toLowerCase();

    if (!/^[a-f0-9]{128}$/.test(received)) {
        return false;
    }

    return crypto.timingSafeEqual(
        Buffer.from(calculatedHmac, 'hex'),
        Buffer.from(received, 'hex')
    );
}

// استقبال إشعارات Paymob
app.post('/api/paymob-webhook', (req, res) => {
    try {
        const obj = req.body?.obj;
        const receivedHmac = req.query.hmac;

        const isValid = verifyPaymobHmac(
            obj,
            receivedHmac
        );

        if (!isValid) {
            console.error('Invalid Paymob HMAC');

            return res.status(401).json({
                success: false,
                message: 'Invalid HMAC'
            });
        }

        console.log('Verified Paymob Webhook');

        const transactionId = obj.id;
        const orderId = obj.order.id;
        const paymentSuccess = obj.success;

        console.log({
            transactionId,
            orderId,
            paymentSuccess,
            amount: obj.amount_cents / 100,
            currency: obj.currency
        });

        if (paymentSuccess && !obj.pending) {
            console.log('Payment successful');

            // هنا يتم تحديث الطلب في قاعدة البيانات
        } else {
            console.log('Payment failed or pending');
        }

        return res.sendStatus(200);

    } catch (error) {
        console.error('Webhook Error:', error);
        return res.sendStatus(500);
    }
});

// تشغيل السيرفر
app.listen(PORT, () => {
    console.log('=================================');
    console.log('Real Estate Payment Server');
    console.log(`Server running on port ${PORT}`);
    console.log('Allowed Origins:', allowedOrigins);
    console.log('=================================');
});
