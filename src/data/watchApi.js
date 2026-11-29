
import { useState, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { formatPrice } from '../data/catalog.js';
import { requestOrders } from '../data/ordersApi.js';

// ================================
// EMPTY CART
// ================================

function EmptyCart() {
  return (
    <section className="container empty-state page-space">
      <h1>Your cart is empty</h1>
      <p className="muted">
        You haven't added any watches yet.
      </p>
      <Link to="/shop" className="button button-primary">
        Browse watches
      </Link>
    </section>
  );
}

// ================================
// PRODUCT IMAGE
// ================================

function ProductImage({ item, className = '' }) {
  const image = item.image || item.detailImage;

  return (
    <img
      src={image}
      alt={item.name}
      className={className}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.style.visibility = 'hidden';
      }}
    />
  );
}

// ================================
// ORDER SUMMARY
// ================================

function OrderSummary({ items, subtotal, children }) {
  return (
    <aside className="summary-panel order-summary">
      <h2>Order Summary</h2>

      <div className="order-summary-list">
        {items.map((item) => (
          <div key={item.id} className="order-summary-item">
            <ProductImage
              item={item}
              className="order-summary-image"
            />

            <div className="order-summary-details">
              <span>
                {item.name} × {item.qty}
              </span>

              <strong>
                {formatPrice(item.priceCents * item.qty)}
              </strong>
            </div>
          </div>
        ))}
      </div>

      <div className="summary-total">
        <strong>Subtotal</strong>
        <strong>{formatPrice(subtotal)}</strong>
      </div>

      {children}
    </aside>
  );
}

// ================================
// CART PAGE
// ================================

export function CartPage({ cart }) {
  if (!cart.items.length) {
    return <EmptyCart />;
  }

  return (
    <section className="container page-space">
      <Link to="/shop" className="text-link back-link">
        Continue shopping
      </Link>

      <h1>Shopping Cart</h1>

      <div className="checkout-layout">
        <div className="form-stack">

          {cart.items.map((item) => (
            <article
              className="summary-panel cart-product-item"
              key={item.id}
            >
              <div className="cart-product-info">

                <ProductImage
                  item={item}
                  className="cart-product-image"
                />

                <div className="cart-product-details">
                  <h2>{item.name}</h2>

                  <p className="price">
                    {formatPrice(item.priceCents)}
                  </p>

                  <p>
                    Quantity: {item.qty}
                  </p>
                </div>

              </div>

              <div className="cart-actions">

                <button
                  type="button"
                  className="button"
                  disabled={item.qty <= 1}
                  onClick={() =>
                    cart.changeQuantity(item.id, -1)
                  }
                >
                  -
                </button>

                <span>{item.qty}</span>

                <button
                  type="button"
                  className="button"
                  disabled={item.qty >= item.stock}
                  onClick={() =>
                    cart.changeQuantity(item.id, 1)
                  }
                >
                  +
                </button>

                <button
                  type="button"
                  className="button"
                  onClick={() => cart.removeItem(item.id)}
                >
                  Remove
                </button>

              </div>

              <p>
                Subtotal: {
                  formatPrice(item.priceCents * item.qty)
                }
              </p>

            </article>
          ))}

        </div>

        <OrderSummary
          items={cart.items}
          subtotal={cart.subtotal}
        >
          <Link
            to="/checkout"
            className="button button-primary full-width"
          >
            Proceed to checkout
          </Link>
        </OrderSummary>

      </div>
    </section>
  );
}

// ================================
// PAYMENT RESULT PAGE
// ================================

export function PaymentPage() {
  const location = useLocation();

  const success = location.pathname.endsWith('/success');
  const failure = location.pathname.endsWith('/failure');
  const pending = location.pathname.endsWith('/pending');

  const { orderId, orderRef } = location.state || {};

  const title = success
    ? 'Payment Successful!'
    : failure
      ? 'Payment Failed'
      : 'Payment Pending';

  const message = success
    ? 'Thank you for your order. Your payment was successful.'
    : failure
      ? 'Your payment could not be completed. Please try again.'
      : 'Your payment is being processed.';

  return (
    <section className="container empty-state page-space">
      <h1>{title}</h1>

      <p>{message}</p>

      {orderRef && (
        <p>Order reference: {orderRef}</p>
      )}

      {orderId && (
        <p>Order ID: {orderId}</p>
      )}

      {success && orderId && (
        <Link
          to={`/orders/${orderId}`}
          className="button button-primary"
        >
          View order
        </Link>
      )}

      {!success && (
        <Link
          to="/cart"
          className="button button-primary"
        >
          Return to cart
        </Link>
      )}

      {success && !orderId && (
        <Link to="/shop" className="button button-primary">
          Continue shopping
        </Link>
      )}
    </section>
  );
}

// ================================
// CHECKOUT PAGE
// ================================

export function CheckoutPage({ cart, user, refreshCatalog }) {
  const navigate = useNavigate();

  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [pending, setPending] = useState(false);

  const sending = useRef(false);

  const requestKey = 'watch-heaven-checkout:' + user.uid;

  if (!cart.items.length) {
    return <EmptyCart />;
  }

  // ================================
  // PLACE ORDER
  // ================================

  async function placeOrder(event) {
    event.preventDefault();

    if (sending.current || failure?.existingOrderId) {
      return;
    }

    const form = event.currentTarget;
    const details = new FormData(form);

    const name = String(details.get('name') || '').trim();
    const phone = String(details.get('phone') || '').trim();
    const address = String(details.get('address') || '').trim();

    const paymentMethod =
      event.nativeEvent.submitter?.value || 'cash';

    const phoneDigits = phone.replace(/\D/g, '');

    const nextErrors = {};

    if (!name) {
      nextErrors.name = 'Enter your full name.';
    }

    if (
      !/^\+?[0-9 ()-]+$/.test(phone) ||
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      nextErrors.phone = 'Enter a valid phone number.';
    }

    if (!address) {
      nextErrors.address = 'Enter your delivery address.';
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

      // ================================
      // ONLINE PAYMENT - PAYMOB
      // ================================

      if (paymentMethod === 'online') {
        const nameParts = name.split(/\s+/);

        const firstName = nameParts.shift();
        const lastName = nameParts.join(' ') || firstName;

        const response = await fetch(
          'http://localhost:5000/api/create-payment',
          {
            method: 'POST',

            headers: {
              'Content-Type': 'application/json',
            },

            body: JSON.stringify({
              amount: cart.subtotal / 100,
              firstName,
              lastName,
              email: user.email,
              phone,
            }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          console.error('Paymob error:', data);

          throw new Error(
            data.message || 'Could not initialize payment.'
          );
        }

        if (!data.checkoutUrl) {
          throw new Error('Payment link was not returned.');
        }

        // Save customer data temporarily

        sessionStorage.setItem(
          'watch-heaven-pending-payment',
          JSON.stringify({
            name,
            phone,
            address,

            items: cart.items.map(({ id, qty }) => ({
              productId: id,
              quantity: qty,
            })),

            amount: cart.subtotal,
            intentionId: data.intentionId,
          })
        );

        // Redirect to Paymob

        window.location.assign(data.checkoutUrl);

        return;
      }

      // ================================
      // CASH ON DELIVERY
      // ================================

      let requestId = sessionStorage.getItem(requestKey);

      if (!requestId) {
        requestId = Array.from(
          crypto.getRandomValues(new Uint8Array(16)),
          byte => byte.toString(16).padStart(2, '0')
        ).join('');

        sessionStorage.setItem(requestKey, requestId);
      }

      const order = await requestOrders(user, '', {
        order: {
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
        },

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

  // ================================
  // CHECKOUT UI
  // ================================

  return (
    <section className="container page-space">

      <Link className="text-link back-link" to="/cart">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to cart
      </Link>

      <h1>Checkout</h1>

      <form
        className="checkout-layout"
        onSubmit={placeOrder}
        noValidate
      >

        {/* DELIVERY DETAILS */}

        <div className="form-stack">

          <h2>Delivery details</h2>

          <label>
            Full name

            <input
              name="name"
              autoComplete="name"
              required
              maxLength={120}
              aria-invalid={Boolean(errors.name)}
            />
          </label>

          {errors.name && (
            <p className="form-error" role="alert">
              {errors.name}
            </p>
          )}

          <label>
            Phone number

            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              maxLength={40}
              aria-invalid={Boolean(errors.phone)}
            />
          </label>

          {errors.phone && (
            <p className="form-error" role="alert">
              {errors.phone}
            </p>
          )}

          <label>
            Delivery address

            <textarea
              name="address"
              rows={3}
              autoComplete="street-address"
              required
              maxLength={500}
              aria-invalid={Boolean(errors.address)}
            />
          </label>

          {errors.address && (
            <p className="form-error" role="alert">
              {errors.address}
            </p>
          )}

        </div>

        {/* ORDER SUMMARY */}

        <OrderSummary
          items={cart.items}
          subtotal={cart.subtotal}
        >

          <p className="payment-method">
            Choose payment method
          </p>

          <p className="muted">
            Cash on Delivery or Pay Online using Paymob.
          </p>

          {failure && (
            <p className="form-error" role="alert">
              {failure.message}
            </p>
          )}

          {failure?.existingOrderId && (
            <Link
              className="underlined"
              to={'/orders/' + failure.existingOrderId}
              onClick={() =>
                sessionStorage.removeItem(requestKey)
              }
            >
              View saved order
            </Link>
          )}

          {/* CASH PAYMENT */}

          <button
            className="button button-primary full-width"
            type="submit"
            name="paymentMethod"
            value="cash"
            disabled={pending || Boolean(failure?.existingOrderId)}
          >
            {pending
              ? 'Processing…'
              : 'Place order - Cash on Delivery'}

            <ArrowRight size={17} aria-hidden="true" />
          </button>

          {/* ONLINE PAYMENT */}

          <button
            style={{ marginTop: '12px' }}
            className="button button-primary full-width"
            type="submit"
            name="paymentMethod"
            value="online"
            disabled={pending || Boolean(failure?.existingOrderId)}
          >
            {pending ? 'Redirecting to Paymob…' : 'Pay Online'}

            <ArrowRight size={17} aria-hidden="true" />
          </button>

        </OrderSummary>

      </form>
    </section>
  );
}
