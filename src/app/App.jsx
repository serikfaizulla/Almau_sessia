import { Link, Route, Routes } from 'react-router-dom';
import { StoreProvider, useCart, useWishlist } from '../contexts/StoreContext.jsx';
import CartPage from '../pages/CartPage.jsx';
import CatalogPage from '../pages/CatalogPage.jsx';
import CheckoutPage from '../pages/CheckoutPage.jsx';
import ProductPage from '../pages/ProductPage.jsx';
import WishlistPage from '../pages/WishlistPage.jsx';
import { useProducts } from '../hooks/useProducts.js';
import ProductCard from '../features/catalog/ProductCard.jsx';
import { LocaleProvider, useLocale } from '../contexts/LocaleContext.jsx';

function HomePage() {
  const { t } = useLocale();
  const { products, isLoading, error } = useProducts();
  const featuredProducts = products.slice(0, 3);

  return (
    <main className="home-page">
      <section className="home-hero page-shell">
        <div className="home-hero-copy">
          <p className="eyebrow">{t('homeEyebrow')}</p>
          <h1>{t('heroTitle')}<br /><span>{t('heroTitle2')}</span></h1>
          <p className="hero-copy">{t('heroCopy')}</p>
          <Link className="button button-primary" to="/catalog">{t('explore')} <span aria-hidden="true">↗</span></Link>
          <div className="hero-note"><span className="status-dot" /> {t('curated')}</div>
        </div>
        <div className="home-hero-art">
          <img className="hero-laptop" src={`${import.meta.env.BASE_URL}images/laptop.svg`} alt="" />
          <div className="hero-product-note"><span className="hero-note-mark">N</span><span><strong>Made for your every day</strong><small>Good design. Good decisions.</small></span></div>
          <div className="hero-art-stamp">DESIGNED<br />TO WORK<br /><span>BETTER.</span></div>
        </div>
      </section>
      <section className="home-categories page-shell" aria-label="Shop by category">
        <div className="section-kicker"><p className="eyebrow">{t('categories')}</p><span>{t('sorted')}</span></div>
        <div className="category-tiles">{['Computers', 'Smartphones', 'Tablets', 'Accessories'].map((category, index) => <Link className={`category-tile category-tile-${index + 1}`} to={`/catalog?category=${encodeURIComponent(category)}`} key={category}><span className="category-tile-number">0{index + 1}</span><strong>{({Computers: t('computers'), Smartphones: t('smartphones'), Tablets: t('tablets'), Accessories: t('accessories')})[category]}</strong><span className="category-tile-arrow" aria-hidden="true">↗</span></Link>)}</div>
      </section>
      <section className="home-featured page-shell">
        <div className="section-kicker"><div><p className="eyebrow">{t('featured')}</p><h2>{t('picked')}</h2></div><Link className="text-link" to="/catalog">{t('viewAll')}</Link></div>
        {isLoading ? <div className="home-loading"><span className="loading-spinner" />Finding a few favorites…</div> : error ? <p className="home-load-error">The collection is taking a moment. <Link to="/catalog">Open the catalog →</Link></p> : <div className="product-grid">{featuredProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div>}
      </section>
      <section className="home-promise page-shell"><span>01 / SEKATECH</span><p>Thoughtful technology for work, play, and everyday life.</p></section>
    </main>
  );
}

function NotFoundPage() {
  return <main className="page-shell simple-page"><p className="eyebrow">Page not found</p><h1>That link went quiet.</h1><Link className="text-link" to="/">Back to home →</Link></main>;
}

function AppLayout() {
  const { t, language, setLanguage } = useLocale();
  const { cartCount } = useCart();
  const { wishlistIds } = useWishlist();

  return (
    <div className="site-frame">
      <header className="site-header page-shell">
        <Link className="brand" to="/" aria-label="SekaTech home"><span className="brand-mark">S</span>SekaTech<span className="brand-period">.</span></Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link to="/catalog">{t('shop')}</Link>
        </nav>
        <div className="header-actions"><label className="language-select"><span className="visually-hidden">{t('language')}</span><select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label={t('language')}><option value="kk">ҚАЗ</option><option value="ru">РУС</option><option value="en">ENG</option></select></label><Link className="wishlist-nav" to="/wishlist" aria-label={`${t('wishlist')}, ${wishlistIds.length}`}>♡ <span>{wishlistIds.length}</span></Link><Link className="cart-link" to="/cart">{t('bag')} <span>{cartCount}</span></Link></div>
      </header>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <footer className="site-footer page-shell"><span>© 2026 SekaTech</span><span>{t('source')}</span><Link to="/catalog">{t('shop')}</Link></footer>
    </div>
  );
}

export default function App() {
  return <LocaleProvider><StoreProvider><AppLayout /></StoreProvider></LocaleProvider>;
}
