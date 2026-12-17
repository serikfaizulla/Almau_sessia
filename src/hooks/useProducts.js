import { useEffect, useState } from 'react';

const API = 'https://dummyjson.com/products';
let productsRequest;
let tengeRateRequest;

async function loadProducts() {
  if (!productsRequest) {
    productsRequest = Promise.all(['laptops', 'smartphones', 'tablets', 'mobile-accessories'].map(async (category) => {
      const response = await fetch(`${API}/category/${category}?limit=100`);
      if (!response.ok) throw new Error(`Catalog request failed (${response.status}).`);
      return response.json();
    })).then((results) => results.flatMap((result) => result.products).map((item) => ({
      id: `api-${item.id}`,
      slug: `api-${item.id}`,
      name: item.title,
      category: ({ laptops: 'Computers', smartphones: 'Smartphones', tablets: 'Tablets', 'mobile-accessories': 'Accessories' })[item.category] || item.category,
      shortDescription: item.description,
      description: item.description,
      price: item.price,
      rating: item.rating || 0,
      reviewCount: item.reviews?.length || 0,
      badge: item.availabilityStatus === 'Low Stock' ? 'Low stock' : '',
      image: item.thumbnail || item.images?.[0] || '',
      imageIsRemote: true,
      inStock: item.stock > 0,
      specifications: { Brand: item.brand || '—', SKU: item.sku || '—', Availability: item.availabilityStatus || '—' },
      sourceUrl: `https://dummyjson.com/products/${item.id}`,
    })));
  }
  return productsRequest;
}

async function loadTengeRate() {
  if (!tengeRateRequest) {
    tengeRateRequest = fetch('https://open.er-api.com/v6/latest/USD')
      .then((response) => {
        if (!response.ok) throw new Error('Exchange-rate request failed.');
        return response.json();
      })
      .then((result) => {
        if (result.result !== 'success' || !Number.isFinite(result.rates?.KZT)) throw new Error('Tenge exchange rate is unavailable.');
        return result.rates.KZT;
      });
  }
  return tengeRateRequest;
}

export function useProducts() {
  const [products, setProducts] = useState([]);
  const [rate, setRate] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([loadProducts(), loadTengeRate()]).then(([nextProducts, nextRate]) => {
      if (active) {
        setProducts(nextProducts);
        setRate(nextRate);
      }
    }).catch((loadError) => {
      if (active) setError(loadError.message || 'The catalog could not be loaded.');
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => { active = false; };
  }, []);

  function formatPrice(usd) {
    if (rate === null) return '… ₸';
    return `${Math.round(usd * rate).toLocaleString()} ₸`;
  }

  return { products, isLoading, error, rate, formatPrice };
}
