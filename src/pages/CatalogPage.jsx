import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../features/catalog/ProductCard.jsx';
import { useProducts } from '../hooks/useProducts.js';
import { useLocale } from '../contexts/LocaleContext.jsx';

const categories = ['All products', 'Computers', 'Smartphones', 'Tablets', 'Accessories'];

export default function CatalogPage() {
  const { products, isLoading, error, rate } = useProducts();
  const { t } = useLocale();
  const [searchParams] = useSearchParams();
  const requestedCategory = searchParams.get('category');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(() => categories.includes(requestedCategory) ? requestedCategory : 'All products');
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [sortBy, setSortBy] = useState('featured');

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const minimum = minimumPrice === '' ? 0 : Number(minimumPrice);
    const maximum = maximumPrice === '' ? Infinity : Number(maximumPrice);

    const matchingProducts = products.filter((product) => {
      const matchesSearch = !query
        || product.name.toLowerCase().includes(query)
        || product.category.toLowerCase().includes(query)
        || product.shortDescription.toLowerCase().includes(query);
      const matchesCategory = category === 'All products' || product.category === category;
      const priceInTenge = product.price * (rate || 0);
      const matchesPrice = priceInTenge >= minimum && priceInTenge <= maximum;

      return matchesSearch && matchesCategory && matchesPrice;
    });

    if (sortBy === 'price-low') {
      matchingProducts.sort((first, second) => first.price - second.price);
    } else if (sortBy === 'price-high') {
      matchingProducts.sort((first, second) => second.price - first.price);
    } else if (sortBy === 'rating') {
      matchingProducts.sort((first, second) => second.rating - first.rating);
    } else {
      matchingProducts.sort((first, second) => second.rating - first.rating || second.reviewCount - first.reviewCount);
    }

    return matchingProducts;
  }, [products, rate, search, category, minimumPrice, maximumPrice, sortBy]);

  function resetFilters() {
    setSearch('');
    setCategory('All products');
    setMinimumPrice('');
    setMaximumPrice('');
    setSortBy('featured');
  }

  return (
    <main className="catalog-page page-shell">
      <section className="catalog-heading">
        <div>
          <p className="eyebrow">{t('collection')}</p>
          <h1>{t('catalogTitle')}</h1>
          <p className="catalog-intro">{t('catalogIntro')}</p>
        </div>
        <div className="catalog-count"><strong>{isLoading ? '—' : filteredProducts.length}</strong><span>{t('considered')}</span></div>
      </section>

      <section className="catalog-toolbar" aria-label="Product search and filters">
        <label className="search-field">
          <span className="visually-hidden">{t('search')}</span>
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('search')} />
          {search && <button className="clear-search" type="button" onClick={() => setSearch('')} aria-label="Clear search">×</button>}
        </label>
        <label className="sort-field">
          <span>{t('sort')}</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="featured">{t('featuredSort')}</option>
            <option value="price-low">{t('priceLow')}</option>
            <option value="price-high">{t('priceHigh')}</option>
            <option value="rating">{t('topRated')}</option>
          </select>
        </label>
      </section>

      <div className="catalog-layout">
        <aside className="catalog-filters" aria-label="Product filters">
          <div className="filter-title"><h2>{t('filters')}</h2><button type="button" onClick={resetFilters}>{t('reset')}</button></div>
          <fieldset className="filter-group category-filter">
            <legend>{t('category')}</legend>
            {categories.map((item) => (
              <button className={`category-option${category === item ? ' is-active' : ''}`} key={item} type="button" onClick={() => setCategory(item)}>
                <span>{({ 'All products': t('allProducts'), Computers: t('computers'), Smartphones: t('smartphones'), Tablets: t('tablets'), Accessories: t('accessories') })[item]}</span>{category === item && <span className="category-check" aria-hidden="true">✓</span>}
              </button>
            ))}
          </fieldset>
          <fieldset className="filter-group price-filter">
            <legend>{t('priceRange')}</legend>
            <div className="price-inputs">
              <label><span>{t('min')}</span><span className="price-input-wrap">₸<input type="number" min="0" placeholder="0" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} /></span></label>
              <span className="price-dash" aria-hidden="true">—</span>
              <label><span>{t('max')}</span><span className="price-input-wrap">₸<input type="number" min="0" placeholder="∞" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} /></span></label>
            </div>
            {minimumPrice && maximumPrice && Number(minimumPrice) > Number(maximumPrice) && <p className="filter-error">Minimum price must be below maximum price.</p>}
          </fieldset>
          <div className="filter-note"><span aria-hidden="true">✳</span><p>Every pick is chosen for quality, longevity, and thoughtful design.</p></div>
        </aside>

        <section className="catalog-results" aria-label="Products">
          {isLoading && <div className="catalog-state" role="status"><span className="loading-spinner" />{t('loading')}</div>}
          {error && <div className="catalog-state catalog-error" role="alert"><strong>{t('loadError')}</strong><span>{error}</span></div>}
          {!isLoading && !error && filteredProducts.length === 0 && (
            <div className="catalog-state empty-state"><span className="empty-symbol" aria-hidden="true">⌕</span><strong>{t('noMatches')}</strong><button className="button button-light" type="button" onClick={resetFilters}>{t('clearFilters')}</button></div>
          )}
          {!isLoading && !error && filteredProducts.length > 0 && <div className="product-grid">{filteredProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div>}
        </section>
      </div>
    </main>
  );
}
