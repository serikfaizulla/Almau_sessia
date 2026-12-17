import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../features/catalog/ProductCard.jsx';
import { useWishlist } from '../contexts/StoreContext.jsx';
import { useProducts } from '../hooks/useProducts.js';
import { useLocale } from '../contexts/LocaleContext.jsx';

export default function WishlistPage() {
  const { wishlistIds, toggleWishlist } = useWishlist();
  const { products, isLoading, error } = useProducts();
  const { t } = useLocale();
  const savedProducts = products.filter((product) => wishlistIds.includes(product.id));

  useEffect(() => {
    if (!isLoading && !error) {
      const knownProductIds = new Set(products.map((product) => product.id));
      wishlistIds.filter((id) => !knownProductIds.has(id)).forEach((id) => toggleWishlist(id));
    }
  }, [error, isLoading, products, toggleWishlist, wishlistIds]);

  if (isLoading) return <main className="page-shell product-state" role="status"><span className="loading-spinner" />Loading your wishlist…</main>;
  if (error) return <main className="page-shell product-state" role="alert"><h1>We couldn't load your wishlist.</h1><p>{error}</p></main>;

  return (
    <main className="page-shell shopping-page">
      <div className="shopping-heading"><div><p className="eyebrow">{t('wishlist')}</p><h1>{t('wishlist')}<span>.</span></h1></div><span className="wishlist-count">{savedProducts.length} · {t('saved')}</span></div>
      {savedProducts.length === 0 ? (
        <section className="shopping-empty"><span className="empty-bag-icon" aria-hidden="true">♡</span><h2>{t('emptyWishlist')}</h2><p>{t('emptyWishlistCopy')}</p><Link className="button button-primary" to="/catalog">{t('shop')} <span aria-hidden="true">↗</span></Link></section>
      ) : <section className="product-grid wishlist-grid">{savedProducts.map((product) => <ProductCard key={product.id} product={product} />)}</section>}
    </main>
  );
}
