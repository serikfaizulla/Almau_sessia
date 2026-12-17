import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useCart } from '../contexts/StoreContext.jsx';
import { useProducts } from '../hooks/useProducts.js';
import { useLocale } from '../contexts/LocaleContext.jsx';

const phonePattern = '[0-9+().\\s-]{7,24}';
const checkoutApi = import.meta.env.VITE_CHECKOUT_API_URL?.replace(/\/$/, '');

export default function CheckoutPage() {
  const { cartItems, clearCart } = useCart();
  const { products, isLoading, error, formatPrice } = useProducts();
  const { t } = useLocale();
  const [searchParams] = useSearchParams();
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [savedCard, setSavedCard] = useState(null);
  const orderId = searchParams.get('orderId');
  const providerReportedFailure = searchParams.get('payment') === 'failed';
  const hasPaymentFailed = providerReportedFailure || paymentStatus === 'failed';
  const productById = new Map(products.map((product) => [product.id, product]));
  const items = cartItems.map((item) => ({ ...item, product: productById.get(item.id) })).filter((item) => item.product);
  const subtotal = items.reduce((total, item) => total + item.product.price * item.quantity, 0);
  const shipping = subtotal === 0 || subtotal >= 100 ? 0 : 8;

  useEffect(() => {
    if (!orderId || !checkoutApi) return undefined;
    let active = true;
    let timer;
    let attempts = 0;
    async function refreshStatus() {
      try {
        const response = await fetch(`${checkoutApi}/api/payments/status/${encodeURIComponent(orderId)}`, { cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || t('paymentUnavailable'));
        if (!active) return;
        setPaymentStatus(result.status);
        if (result.status === 'paid') clearCart();
        if (result.status === 'pending' && attempts < 20) {
          attempts += 1;
          timer = window.setTimeout(refreshStatus, 2500);
        }
      } catch (statusError) {
        if (active) setPaymentError(statusError.message || t('paymentUnavailable'));
      }
    }
    refreshStatus();
    return () => { active = false; window.clearTimeout(timer); };
  }, [orderId, clearCart, t]);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    if (!checkoutApi) { setPaymentError(t('paymentUnavailable')); return; }

    setIsPaying(true);
    setPaymentError('');
    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());
    payload.items = cartItems.map(({ id, quantity }) => ({ id, quantity }));

    try {
      const response = await fetch(`${checkoutApi}/api/payments/create`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.redirectUrl) throw new Error(result.error || t('paymentUnavailable'));
      window.location.assign(result.redirectUrl);
    } catch (startError) {
      setPaymentError(startError.message || t('paymentUnavailable'));
      setIsPaying(false);
    }
  }

  function handleBindCard(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const number = String(new FormData(form).get('cardNumber')).replace(/\D/g, '');
    const brand = /^4/.test(number) ? 'Visa' : /^(5[1-5]|2)/.test(number) ? 'Mastercard' : 'Bank card';
    setSavedCard({ brand, last4: number.slice(-4) });
    form.reset();
  }

  if (isLoading) return <main className="page-shell product-state" role="status"><span className="loading-spinner" />{t('loading')}</main>;
  if (error) return <main className="page-shell product-state" role="alert"><h1>{t('loadError')}</h1><p>{error}</p></main>;
  if (orderId && paymentStatus === 'paid') {
    return <main className="page-shell order-success"><span className="success-check" aria-hidden="true">✓</span><p className="eyebrow">{t('paymentConfirmed')}</p><h1>{t('paymentReceived')}</h1><div className="order-number">{t('orderNumber')} <strong>{orderId}</strong></div><Link className="button button-primary" to="/catalog">{t('shop')} <span aria-hidden="true">↗</span></Link></main>;
  }
  if (orderId && (paymentStatus === 'pending' || (!paymentStatus && !providerReportedFailure))) {
    return <main className="page-shell order-success"><span className="loading-spinner" /><p className="eyebrow">{t('paymentStatus')}</p><h1>{t('paymentChecking')}</h1><p>{t('paymentCheckingCopy')}</p>{paymentError && <p role="alert">{paymentError}</p>}<Link className="text-link" to="/catalog">{t('shop')}</Link></main>;
  }
  if (!orderId && !providerReportedFailure && items.length === 0) return <Navigate to="/cart" replace />;

  return (
    <main className="page-shell checkout-page">
      <div className="shopping-heading"><div><p className="eyebrow">{t('paymentSecure')}</p><h1>{t('checkout')}<span>.</span></h1></div><Link className="text-link" to="/cart">{t('backBag')}</Link></div>
      {hasPaymentFailed && <p className="catalog-error" role="alert">{t('paymentFailed')}</p>}
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit}>
          <section className="checkout-section"><h2>{t('contactDetails')}</h2><div className="form-grid"><label>{t('firstName')}<input name="firstName" autoComplete="given-name" required maxLength="60" /></label><label>{t('lastName')}<input name="lastName" autoComplete="family-name" required maxLength="60" /></label><label className="form-wide">{t('email')}<input name="email" type="email" autoComplete="email" required maxLength="120" /></label><label className="form-wide">{t('phone')}<input name="phone" type="tel" autoComplete="tel" pattern={phonePattern} title={t('phone')} required maxLength="24" /></label></div></section>
          <section className="checkout-section"><h2>{t('deliveryAddress')}</h2><div className="form-grid"><label className="form-wide">{t('streetAddress')}<input name="address" autoComplete="street-address" required minLength="6" maxLength="120" /></label><label>{t('city')}<input name="city" autoComplete="address-level2" required maxLength="80" /></label><label>{t('postalCode')}<input name="postalCode" autoComplete="postal-code" required maxLength="16" /></label></div></section>
          <section className="checkout-section"><h2>{t('paymentMethod')}</h2>{savedCard ? <div className="saved-card"><span className="saved-card-chip" aria-hidden="true">▦</span><span><strong>{savedCard.brand}</strong><small>•••• •••• •••• {savedCard.last4}</small></span><button type="button" className="remove-item" onClick={() => setSavedCard(null)}>{t('changeCard')}</button></div> : <form className="card-bind-form" onSubmit={handleBindCard}><label className="form-wide">{t('cardNumber')}<input name="cardNumber" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" pattern="[0-9 ]{13,23}" minLength="13" maxLength="23" required /></label><div className="form-grid"><label>{t('cardExpiry')}<input name="expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM / YY" pattern="(0[1-9]|1[0-2])\\s?[/]\\s?[0-9]{2}" required /></label><label>{t('cardCvc')}<input name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="•••" pattern="[0-9]{3,4}" minLength="3" maxLength="4" required /></label></div><button className="button button-light" type="submit">{t('bindCard')}</button></form>}</section>
          <section className="checkout-section payment-provider-note"><h2>{t('paySecure')}</h2><p>{t('paymentProviderCopy')}</p><p>{t('acceptedPayments')}</p></section>
          {paymentError && <p className="filter-error" role="alert">{paymentError}</p>}
          <button className="button button-primary place-order-button" type="submit" disabled={isPaying}>{isPaying ? t('paymentStarting') : t('paySecure')} <span aria-hidden="true">→</span></button>
        </form>
        <aside className="order-summary checkout-summary"><h2>{t('orderSummary')}</h2>{items.map(({ id, quantity, product }) => <div className="checkout-line" key={id}><span>{product.name} <small>× {quantity}</small></span><strong>{formatPrice(product.price * quantity)}</strong></div>)}<div><span>{t('subtotal')}</span><strong>{formatPrice(subtotal)}</strong></div><div><span>{t('shipping')}</span><strong>{shipping === 0 ? t('free') : formatPrice(shipping)}</strong></div><div className="summary-total"><span>{t('total')}</span><strong>{formatPrice(subtotal + shipping)}</strong></div></aside>
      </div>
    </main>
  );
}
