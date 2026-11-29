import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { ProductImage } from '../components/ProductCard.jsx';
import { formatPrice, productPath } from '../data/catalog.js';
import { confirmPaymentSession, createPaymentSession, requestOrders } from '../data/ordersApi.js';
function EmptyCart() {
  return (
    <section className="container empty-state page-space">
      <div className="empty-cart-card">
        <ShoppingBag className="empty-cart-icon" size={34} strokeWidth={1.6} aria-hidden="true" />
        <h1 className="empty-cart-title">Your cart is empty.</h1>
        <p className="muted empty-cart-copy">You haven't added any watches yet.</p>
        <Link to="/shop" className="cart-checkout-btn empty-cart-btn">
          Browse watches
        </Link>
      </div>
    </section>
  );
}


const GOVERNORATES = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Mansoura',
  'Tanta',
  'Port Said',
  'Suez',
  'Luxor',
  'Aswan',
];

function CheckoutOrderSummary({ items, subtotal, governorate, children }) {
  return (
    <aside className="checkout-summary" aria-label="Order summary">
      <h2 className="checkout-summary-title">Order summary</h2>

      <div className="checkout-summary-items">
        {items.map((item) => {
          const refShort = item.ref ? item.ref.replace(/^REF\.\s*/i, '') : `WH-${String(item.id).padStart(3, '0')}`;
          return (
            <div className="checkout-summary-item" key={item.id}>
              <div className="checkout-summary-item-left">
                <div className="checkout-summary-thumb">
                  <ProductImage
                    src={item.image || item.detailImage}
                    alt={item.name}
                    className="checkout-summary-img"
                    priority
                  />
                </div>
                <div className="checkout-summary-item-copy">
                  <p className="checkout-summary-item-name">{item.name}</p>
                  <p className="checkout-summary-item-meta">{refShort} · Qty {item.qty}</p>
                </div>
              </div>
              <p className="checkout-summary-item-price">{formatPrice(item.priceCents * item.qty)}</p>
            </div>
          );
        })}
      </div>

      <div className="checkout-summary-breakdown">
        <div className="checkout-summary-row">
          <span className="checkout-summary-label">Subtotal</span>
          <span className="checkout-summary-value">{formatPrice(subtotal)}</span>
        </div>
        <div className="checkout-summary-row">
          <span className="checkout-summary-label">Discount</span>
          <span className="checkout-summary-value">{formatPrice(0)}</span>
        </div>
        <div className="checkout-summary-row">
          <span className="checkout-summary-label">Shipping ({governorate})</span>
          <span className="checkout-summary-value">Free</span>
        </div>
      </div>

      <div className="checkout-summary-total">
        <span className="checkout-summary-total-label">Total</span>
        <span className="checkout-summary-total-value">{formatPrice(subtotal)}</span>
      </div>

      {children}
    </aside>
  );
}



export function CartPage({ cart }) {
  if (!cart.items.length) {
    return <EmptyCart />;
  }

  const itemCountLabel = `${cart.count} ${cart.count === 1 ? 'TIMEPIECE' : 'TIMEPIECES'}`;

  return (
    <section className="container page-space">
      <div className="cart-page-header">
        <div>
          <p className="cart-page-eyebrow">{itemCountLabel}</p>
          <h1 className="cart-page-title">Your cart</h1>
        </div>
        <Link to="/shop" className="cart-continue-link">
          Continue shopping
        </Link>
      </div>

      <div className="cart-grid">
        <div className="cart-list">
          {cart.items.map((item) => {
            const refCode = item.ref || item.sku || `REF. WH-${String(item.id).padStart(3, '0')}`;
            const subtitle = item.strap || item.subtitle || item.categoryLabel || 'Timepiece';

            return (
              <article className="cart-row" key={item.id}>
                <Link to={productPath(item)} className="cart-row-media" aria-label={item.name}>
                  <ProductImage
                    src={item.image || item.detailImage}
                    alt={item.name}
                    className="cart-row-img"
                    priority
                  />
                </Link>

                <div className="cart-row-info">
                  <p className="cart-row-ref">{refCode}</p>
                  <h2 className="cart-row-title">
                    <Link to={productPath(item)}>{item.name}</Link>
                  </h2>
                  <p className="cart-row-subtitle">{subtitle}</p>
                  <p className="cart-row-price">{formatPrice(item.priceCents)}</p>
                </div>

                <div className="cart-row-controls">
                  <div className="cart-qty">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.name}`}
                      disabled={item.qty <= 1}
                      onClick={() => cart.changeQuantity(item.id, -1)}
                    >
                      −
                    </button>
                    <span>{item.qty}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.name}`}
                      disabled={item.qty >= item.stock}
                      onClick={() => cart.changeQuantity(item.id, 1)}
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className="cart-remove"
                    onClick={() => cart.removeItem(item.id)}
                  >
                    Remove
                  </button>
                </div>

                <div className="cart-row-total">
                  <p>{formatPrice(item.priceCents * item.qty)}</p>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="cart-summary" aria-label="Order summary">
          <h2 className="cart-summary-title">Order summary</h2>

          <div className="cart-summary-rows">
            <div className="cart-summary-row">
              <span className="cart-summary-label">Subtotal</span>
              <span className="cart-summary-value">{formatPrice(cart.subtotal)}</span>
            </div>
            <div className="cart-summary-row">
              <span className="cart-summary-label">Discount</span>
              <span className="cart-summary-value">{formatPrice(0)}</span>
            </div>
            <div className="cart-summary-row">
              <span className="cart-summary-label">Delivery</span>
              <span className="cart-summary-delivery">Calculated at checkout</span>
            </div>
          </div>

          <div className="cart-summary-total">
            <span className="cart-summary-total-label">Total</span>
            <span className="cart-summary-total-value">{formatPrice(cart.subtotal)}</span>
          </div>

          <Link to="/checkout" className="cart-checkout-btn">
            Proceed to checkout
          </Link>

          <p className="cart-payment-note">Cash on Delivery &amp; Paymob Card Payment</p>
        </aside>
      </div>
    </section>
  );
}



const PENDING_PAYMENT_STORAGE_KEY = 'watch-heaven-pending-payment';

function readPendingPayment() {
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function PaymentPage({ user, cart, refreshCatalog }) {
  const location = useLocation();
  const [params] = useSearchParams();
  const stateOrder = location.state || {};
  const pendingSession = readPendingPayment();

  const querySuccess = params.get('success');
  const queryPending = params.get('pending');
  const targetOrderId = stateOrder.orderId || params.get('merchant_order_id') || pendingSession?.orderId || null;

  const isExplicitFailure =
    location.pathname.endsWith('/failure') ||
    (querySuccess === 'false' && queryPending !== 'true');

  const needsConfirmation =
    !stateOrder.orderId &&
    !isExplicitFailure &&
    Boolean(targetOrderId) &&
    (querySuccess === 'true' || queryPending === 'true' || location.pathname.endsWith('/success'));

  const [confirmed, setConfirmed] = useState(null);
  const [confirmError, setConfirmError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const paramsString = params.toString();
  const cartRef = useRef(cart);
  const refreshRef = useRef(refreshCatalog);
  const userRef = useRef(user);
  cartRef.current = cart;
  refreshRef.current = refreshCatalog;
  userRef.current = user;
  const userUid = user?.uid ?? null;

  useEffect(() => {
    if (!needsConfirmation || !userUid || !targetOrderId) return;
    const controller = new AbortController();
    setConfirmError(null);

    confirmPaymentSession(
      userRef.current,
      { orderId: targetOrderId, queryParams: Object.fromEntries(new URLSearchParams(paramsString).entries()) },
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        sessionStorage.removeItem(PENDING_PAYMENT_STORAGE_KEY);
        sessionStorage.removeItem('watch-heaven-checkout:' + userUid);
        cartRef.current?.clearCart();
        refreshRef.current?.();
        setConfirmed({
          orderId: result.id,
          orderRef: result.orderRef,
          paymentStatus: result.paymentStatus,
        });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setConfirmError(error.message || 'Could not confirm your payment.');
        }
      });

    return () => controller.abort();
  }, [needsConfirmation, userUid, targetOrderId, attempt, paramsString]);

  if (needsConfirmation && user === undefined) {
    return (
      <section className="container empty-state page-space">
        <h1>Confirming your payment…</h1>
        <p role="status">Please wait while we verify your session and save your order.</p>
      </section>
    );
  }

  if (needsConfirmation && !user) {
    return <Navigate to="/login" state={{ returnTo: location.pathname + location.search }} replace />;
  }

  if (needsConfirmation && !confirmed && !confirmError) {
    return (
      <section className="container empty-state page-space">
        <h1>Saving your order…</h1>
        <p role="status">Please wait while we confirm your payment.</p>
      </section>
    );
  }

  if (confirmError) {
    return (
      <section className="container empty-state page-space">
        <h1>Payment confirmation issue</h1>
        <p className="form-error" role="alert">{confirmError}</p>
        <div className="cart-actions">
          <button type="button" className="button button-primary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
          <Link to="/orders" className="button">View order history</Link>
        </div>
      </section>
    );
  }

  const orderId = stateOrder.orderId || confirmed?.orderId;
  const orderRef = stateOrder.orderRef || confirmed?.orderRef;
  const success = !isExplicitFailure && (
    location.pathname.endsWith('/success') ||
    confirmed?.paymentStatus === 'paid' ||
    Boolean(stateOrder.orderId)
  );
  const failure = isExplicitFailure;

  const title = success
    ? 'Payment Successful!'
    : failure
      ? 'Payment Failed'
      : 'Payment Pending';

  const message = success
    ? 'Thank you for your order. Your order has been saved to your history.'
    : failure
      ? 'Your payment could not be completed. Please try again.'
      : 'Your payment is being processed and your order has been recorded.';

  return (
    <section className="container empty-state page-space">
      <h1>{title}</h1>

      <p>{message}</p>

      {orderRef && <p>Order reference: {orderRef}</p>}
      {orderId && <p>Order ID: {orderId}</p>}

      {!failure && orderId && (
        <Link
          to={`/orders/${orderId}`}
          className="button button-primary"
        >
          View order
        </Link>
      )}

      {failure && (
        <div className="cart-actions">
          <Link to="/checkout" className="button button-primary">
            Return to checkout
          </Link>
          <Link to="/cart" className="button">
            Return to cart
          </Link>
        </div>
      )}

      {!failure && !orderId && (
        <Link to="/shop" className="button button-primary">
          Continue shopping
        </Link>
      )}
    </section>
  );
}

export function CheckoutPage({ cart, user, refreshCatalog }) {
  const navigate = useNavigate();
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [pending, setPending] = useState(false);
  const [governorate, setGovernorate] = useState('Cairo');
  const [paymentMethod, setPaymentMethod] = useState('online');
  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const sending = useRef(false);

  const requestKey = 'watch-heaven-checkout:' + user.uid;

  if (!cart.items.length) return <EmptyCart />;

  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponMessage('Enter a coupon code.');
      return;
    }
    setCouponMessage(`Coupon ${code} is not valid or has expired.`);
  }

  async function placeOrder(event) {
    event.preventDefault();

    if (sending.current || failure?.existingOrderId) return;

    const form = event.currentTarget;
    const details = new FormData(form);

    const name = String(details.get('name') || '').trim();
    const phone = String(details.get('phone') || '').trim();
    const selectedGovernorate = String(details.get('governorate') || governorate).trim();
    const city = String(details.get('city') || '').trim();
    const apartment = String(details.get('apartment') || '').trim();
    const street = String(details.get('street') || '').trim();

    const address = [street, apartment, city, selectedGovernorate]
      .filter(Boolean)
      .join(', ');

    const phoneDigits = phone.replace(/\D/g, '');

    const nextErrors = {};

    if (!name) nextErrors.name = 'Enter your full name.';

    if (
      !/^\+?[0-9 ()-]+$/.test(phone) ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      nextErrors.phone = 'Enter a valid phone number.';
    }

    if (!street) {
      nextErrors.street = 'Enter your street address.';
    } else if (address.length > 500) {
      nextErrors.street = 'Delivery address is too long (maximum 500 characters).';
    }

    if (paymentMethod === 'online' && !user.email) {
      nextErrors.email = 'Your account needs an email address.';
    }

    setErrors(nextErrors);

    const firstError = Object.keys(nextErrors)[0];

    if (firstError) {
      if (firstError === 'email') {
        setFailure({
          message: nextErrors.email,
        });
      } else {
        form.elements.namedItem(firstError)?.focus();
      }
      return;
    }

    sending.current = true;
    setPending(true);
    setFailure(null);

    try {
      let requestId = sessionStorage.getItem(requestKey);

      if (!requestId) {
        requestId = Array.from(
          crypto.getRandomValues(new Uint8Array(16)),
          byte => byte.toString(16).padStart(2, '0')
        ).join('');

        sessionStorage.setItem(requestKey, requestId);
      }

      const orderPayload = {
        requestId,
        expectedTotalCents: cart.subtotal,
        delivery: {
          recipientName: name,
          phone,
          address,
        },
        items: cart.items.map(({ id, qty }) => ({
          productId: id,
          quantity: qty,
        })),
      };

      // =================================
      // ONLINE PAYMENT - PAYMOB
      // =================================

      if (paymentMethod === 'online') {
        const session = await createPaymentSession(user, orderPayload, {
          signal: AbortSignal.timeout(30000),
        });

        if (session.existingOrderId) {
          sessionStorage.removeItem(requestKey);
          sessionStorage.removeItem(PENDING_PAYMENT_STORAGE_KEY);
          cart.clearCart();
          refreshCatalog();

          navigate('/payment/success', {
            replace: true,
            state: {
              orderId: session.existingOrderId,
              orderRef: session.orderRef,
            },
          });
          return;
        }

        if (!session.checkoutUrl) {
          throw new Error('Payment link was not returned.');
        }

        sessionStorage.setItem(
          PENDING_PAYMENT_STORAGE_KEY,
          JSON.stringify({
            orderId: session.orderId,
            orderRef: session.orderRef,
            requestId,
            intentionId: session.intentionId,
          })
        );

        window.location.assign(session.checkoutUrl);
        return;
      }

      // =================================
      // CASH ON DELIVERY
      // =================================

      const order = await requestOrders(user, '', {
        order: orderPayload,
        signal: AbortSignal.timeout(30000),
      });

      sessionStorage.removeItem(requestKey);

      cart.clearCart();
      refreshCatalog();

      navigate('/payment/success', {
        replace: true,
        state: {
          orderId: order.id,
          orderRef: order.orderRef,
        },
      });

    } catch (error) {
      console.error('Checkout error:', error);

      if (error.catalogChanged) {
        refreshCatalog();
      }

      const message = error.status
        ? error.message
        : error.message || 'Something went wrong. Please try again.';

      setFailure({
        message,
        existingOrderId: error.existingOrderId,
      });

    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <section className="container page-space">
      <Link className="checkout-back-link" to="/cart">
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Back to cart</span>
      </Link>

      <form
        className="checkout-grid"
        onSubmit={placeOrder}
        noValidate
      >
        {/* Left Form Column */}
        <div className="checkout-form-column">
          {/* 1. Delivery Information */}
          <section className="checkout-form-section">
            <h1 className="checkout-section-title">Delivery information</h1>

            <div className="checkout-fields-grid">
              <label className="checkout-field checkout-field-full">
                <span className="checkout-field-label">Recipient name</span>
                <input
                  className="checkout-input"
                  name="name"
                  type="text"
                  placeholder="Full name"
                  autoComplete="name"
                  required
                  maxLength={120}
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && (
                  <span className="form-error checkout-field-error" role="alert">
                    {errors.name}
                  </span>
                )}
              </label>

              <label className="checkout-field">
                <span className="checkout-field-label">Phone number</span>
                <input
                  className="checkout-input checkout-input-mono"
                  name="phone"
                  type="tel"
                  placeholder="+20 100 000 0000"
                  autoComplete="tel"
                  required
                  maxLength={40}
                  aria-invalid={Boolean(errors.phone)}
                />
                {errors.phone && (
                  <span className="form-error checkout-field-error" role="alert">
                    {errors.phone}
                  </span>
                )}
              </label>

              <label className="checkout-field">
                <span className="checkout-field-label">Governorate</span>
                <select
                  className="checkout-input"
                  name="governorate"
                  value={governorate}
                  onChange={(event) => setGovernorate(event.target.value)}
                >
                  {GOVERNORATES.map((gov) => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>
              </label>

              <label className="checkout-field">
                <span className="checkout-field-label">City / District</span>
                <input
                  className="checkout-input"
                  name="city"
                  type="text"
                  placeholder="e.g. Zamalek"
                  maxLength={100}
                />
              </label>

              <label className="checkout-field">
                <span className="checkout-field-label">Apartment / building details</span>
                <input
                  className="checkout-input"
                  name="apartment"
                  type="text"
                  placeholder="e.g. Bldg 14, Floor 3, Apt 6"
                  maxLength={120}
                />
              </label>

              <label className="checkout-field checkout-field-full">
                <span className="checkout-field-label">Street address</span>
                <input
                  className="checkout-input"
                  name="street"
                  type="text"
                  placeholder="Street name and building number"
                  autoComplete="street-address"
                  required
                  maxLength={250}
                  aria-invalid={Boolean(errors.street)}
                />
                {errors.street && (
                  <span className="form-error checkout-field-error" role="alert">
                    {errors.street}
                  </span>
                )}
              </label>
            </div>
          </section>

          {/* 2. Coupon Code */}
          <section className="checkout-form-section checkout-section-divider">
            <h2 className="checkout-subsection-title">Coupon <p className="checkout-subsection-description text-sm text-red-700">* This field is required ex: 1m34</p></h2>
            <div className="checkout-coupon-row">
              <input
                type="text"
                value={couponInput}
                onChange={(event) => {
                  setCouponInput(event.target.value);
                  if (couponMessage) setCouponMessage('');
                }}
                placeholder="Enter coupon code"
                aria-label="Coupon code"
                className="checkout-input checkout-input-mono checkout-coupon-input"
              />
              <button
                type="button"
                className="checkout-coupon-btn"
                onClick={applyCoupon}
              >
                Apply
              </button>
            </div>
            {couponMessage && (
              <p className="checkout-coupon-feedback" role="status">
                {couponMessage}
              </p>
            )}
          </section>

          {/* 3. Payment Method */}
          <section className="checkout-form-section checkout-section-divider">
            <h2 className="checkout-subsection-title">Payment method</h2>
            <div className="checkout-payment-options">
              <label
                className={
                  'checkout-payment-option ' +
                  (paymentMethod === 'online' ? 'is-selected' : '')
                }
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="online"
                  checked={paymentMethod === 'online'}
                  onChange={() => setPaymentMethod('online')}
                />
                <div>
                  <p className="checkout-payment-title">Card Payment — Paymob</p>
                  <p className="checkout-payment-desc">Continue to secure card checkout.</p>
                </div>
              </label>

              <label
                className={
                  'checkout-payment-option ' +
                  (paymentMethod === 'cash' ? 'is-selected' : '')
                }
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cash"
                  checked={paymentMethod === 'cash'}
                  onChange={() => setPaymentMethod('cash')}
                />
                <div>
                  <p className="checkout-payment-title">Cash on Delivery</p>
                  <p className="checkout-payment-desc">Pay when your order arrives.</p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* Right Sticky Order Summary */}
        <CheckoutOrderSummary
          items={cart.items}
          subtotal={cart.subtotal}
          governorate={governorate}
        >
          {failure && (
            <p className="form-error checkout-submit-error" role="alert">
              {failure.message}
            </p>
          )}

          {failure?.existingOrderId && (
            <Link
              className="underlined checkout-existing-link"
              to={'/orders/' + failure.existingOrderId}
              onClick={() => sessionStorage.removeItem(requestKey)}
            >
              View saved order
            </Link>
          )}

          <button
            className="cart-checkout-btn"
            type="submit"
            disabled={pending || Boolean(failure?.existingOrderId)}
          >
            {pending
              ? paymentMethod === 'online'
                ? 'Redirecting to Paymob…'
                : 'Processing…'
              : 'Place order'}
          </button>
        </CheckoutOrderSummary>
      </form>
    </section>
  );
}
