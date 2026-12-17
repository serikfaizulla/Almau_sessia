import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useCart, useWishlist } from '../contexts/StoreContext.jsx';
import { useProducts } from '../hooks/useProducts.js';
import { useLocale } from '../contexts/LocaleContext.jsx';

export default function ProductPage() {
  const { slug } = useParams();
  const { products, isLoading, error, formatPrice } = useProducts();
  const { addToCart } = useCart();
  const { t } = useLocale();
  const { wishlistIds, toggleWishlist } = useWishlist();
  const [addedToBag, setAddedToBag] = useState(false);
  const product = products.find((item) => item.slug === slug);

  if (isLoading) {
    return <main className="page-shell product-state" role="status"><span className="loading-spinner" />Loading product…</main>;
  }

  if (error) {
    return <main className="page-shell product-state" role="alert"><p className="eyebrow">Something went wrong</p><h1>We couldn't load this product.</h1><Link className="text-link" to="/catalog">Return to the collection →</Link></main>;
  }

  if (!product) {
    return <main className="page-shell product-state"><p className="eyebrow">Product not found</p><h1>That pick isn't here.</h1><Link className="text-link" to="/catalog">Browse the collection →</Link></main>;
  }

  const isSaved = wishlistIds.includes(product.id);

  return (
    <main className="page-shell product-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/catalog">Shop</Link><span>/</span><span>{product.name}</span></nav>
      <div className="product-detail">
        <div className="product-detail-art"><img src={product.imageIsRemote ? product.image : `${import.meta.env.BASE_URL}${product.image}`} alt={product.name} /></div>
        <section className="product-detail-copy">
          <p className="eyebrow">{({ Computers: t('computers'), Smartphones: t('smartphones'), Tablets: t('tablets'), Accessories: t('accessories') })[product.category] || product.category}</p>
          <h1>{product.name}</h1>
          <p className="detail-rating"><span aria-hidden="true">★</span> {product.rating.toFixed(1)} <span>·</span> {product.reviewCount} thoughtful reviews</p>
          <p className="detail-description">{product.description}</p>
          <p className="detail-price">{formatPrice(product.price)}</p>
          <p className={`stock-status${product.inStock ? '' : ' out-of-stock'}`}><span />{product.inStock ? t('inStock') : t('outOfStock')}</p>
          <div className="detail-actions"><button className="button button-primary detail-add-button" type="button" disabled={!product.inStock} onClick={() => { addToCart(product.id); setAddedToBag(true); }}>{addedToBag ? t('added') : t('add')} <span aria-hidden="true">↗</span></button><button className={`detail-wishlist${isSaved ? ' is-saved' : ''}`} type="button" onClick={() => toggleWishlist(product.id)} aria-pressed={isSaved}>{isSaved ? `♥ ${t('saved')}` : `♡ ${t('save')}`}</button></div>
          {addedToBag && <p className="added-confirmation">This item is in your bag. <Link to="/cart">View bag →</Link></p>}
          <div className="specification-list"><h2>At a glance</h2>{Object.entries(product.specifications).map(([label, value]) => <div className="specification-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        </section>
      </div>
      <Link className="back-to-catalog" to="/catalog">← Back to the collection</Link>
    </main>
  );
}
