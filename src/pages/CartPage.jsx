import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../contexts/StoreContext.jsx';
import { useProducts } from '../hooks/useProducts.js';
import { useLocale } from '../contexts/LocaleContext.jsx';

export default function CartPage() {
  const { cartItems, updateCartQuantity, removeFromCart } = useCart();
  const { products, isLoading, error, formatPrice } = useProducts();
  const { t } = useLocale();
  const productById = new Map(products.map((product) => [product.id, product]));
  const items = cartItems
    .map((item) => ({ ...item, product: productById.get(item.id) }))
    .filter((item) => item.product);

  useEffect(() => {
    if (!isLoading && !error) {
      cartItems.filter((item) => !productById.has(item.id)).forEach((item) => removeFromCart(item.id));
    }
  }, [cartItems, error, isLoading, removeFromCart]);
  const subtotal = items.reduce((total, item) => total + item.product.price * item.quantity, 0);
  const shipping = subtotal === 0 || subtotal >= 100 ? 0 : 8;
  const total = subtotal + shipping;

  if (isLoading) return <main className="page-shell product-state" role="status"><span className="loading-spinner" />Loading your bag…</main>;
  if (error) return <main className="page-shell product-state" role="alert"><h1>We couldn't load your bag.</h1><p>{error}</p></main>;

  return (
    <main className="page-shell shopping-page">
      <div className="shopping-heading"><div><p className="eyebrow">{t('yourBag')}</p><h1>{t('yourBag')}<span>.</span></h1></div><Link className="text-link" to="/catalog">{t('continueShop')}</Link></div>
      {items.length === 0 ? (
        <section className="shopping-empty"><span className="empty-bag-icon" aria-hidden="true">⌑</span><h2>{t('bagEmptyTitle')}</h2><p>{t('bagEmptyCopy')}</p><Link className="button button-primary" to="/catalog">{t('shop')} <span aria-hidden="true">↗</span></Link></section>
      ) : (
        <div className="shopping-layout">
          <section className="bag-items" aria-label="Items in your bag">
            <div className="bag-table-heading"><span>{t('product')}</span><span>{t('quantity')}</span><span>{t('total')}</span></div>
            {items.map(({ id, quantity, product }) => (
              <article className="bag-item" key={id}>
                <Link className="bag-item-image" to={`/product/${product.slug}`}><img src={product.imageIsRemote ? product.image : `${import.meta.env.BASE_URL}${product.image}`} alt="" /></Link>
                <div className="bag-item-info"><span className="product-category">{product.category}</span><Link to={`/product/${product.slug}`}><h2>{product.name}</h2></Link><span className="bag-unit-price">{formatPrice(product.price)}</span><button className="remove-item" type="button" onClick={() => removeFromCart(id)}>{t('remove')}</button></div>
                <label className="quantity-control"><span className="visually-hidden">Quantity of {product.name}</span><button type="button" aria-label={`Decrease quantity of ${product.name}`} onClick={() => quantity <= 1 ? removeFromCart(id) : updateCartQuantity(id, quantity - 1)}>−</button><span>{quantity}</span><button type="button" aria-label={`Increase quantity of ${product.name}`} onClick={() => updateCartQuantity(id, quantity + 1)}>+</button></label>
                <strong className="bag-line-total">{formatPrice(product.price * quantity)}</strong>
              </article>
            ))}
            <p className="bag-footnote">{t('source')}</p>
          </section>
          <aside className="order-summary">
            <h2>{t('orderSummary')}</h2>
            <div><span>{t('subtotal')}</span><strong>{formatPrice(subtotal)}</strong></div>
            <div><span>{t('shipping')}</span><strong>{shipping === 0 ? t('free') : formatPrice(shipping)}</strong></div>
            {subtotal > 0 && subtotal < 100 && <p className="shipping-note">{t('addForShipping').replace('{amount}', formatPrice(100 - subtotal))}</p>}
            <div className="summary-total"><span>{t('total')}</span><strong>{formatPrice(total)}</strong></div>
            <Link className="button button-primary checkout-button" to="/checkout">{t('checkout')} <span aria-hidden="true">→</span></Link>
          </aside>
        </div>
      )}
    </main>
  );
}
