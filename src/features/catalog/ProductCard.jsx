import { Link } from 'react-router-dom';
import { useWishlist } from '../../contexts/StoreContext.jsx';
import { useProducts } from '../../hooks/useProducts.js';
import { useLocale } from '../../contexts/LocaleContext.jsx';

export default function ProductCard({ product }) {
  const { wishlistIds, toggleWishlist } = useWishlist();
  const { formatPrice } = useProducts();
  const { t } = useLocale();
  const isSaved = wishlistIds.includes(product.id);

  return (
    <article className="product-card">
      <div className="product-art">
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <Link className="product-art-link" to={`/product/${product.slug}`} aria-label={`${t('details')}: ${product.name}`}>
          <img src={product.imageIsRemote ? product.image : `${import.meta.env.BASE_URL}${product.image}`} alt={product.name} loading="lazy" />
          <span className="quick-view">{t('details')} <span aria-hidden="true">↗</span></span>
        </Link>
        <button className={`wishlist-toggle${isSaved ? ' is-saved' : ''}`} type="button" aria-label={isSaved ? `${t('saved')}: ${product.name}` : `${t('save')}: ${product.name}`} aria-pressed={isSaved} onClick={() => toggleWishlist(product.id)}>{isSaved ? '♥' : '♡'}</button>
      </div>
      <Link className="product-card-link" to={`/product/${product.slug}`}>
        <div className="product-card-info">
          <span className="product-category">{({ Computers: t('computers'), Smartphones: t('smartphones'), Tablets: t('tablets'), Accessories: t('accessories') })[product.category] || product.category}</span>
          <h2>{product.name}</h2>
          <p>{product.shortDescription}</p>
          <div className="product-card-meta">
            <strong>{formatPrice(product.price)}</strong>
            <span className="product-rating"><span aria-hidden="true">★</span> {product.rating.toFixed(1)} <span className="review-count">({product.reviewCount})</span></span>
          </div>
        </div>
      </Link>
    </article>
  );
}
