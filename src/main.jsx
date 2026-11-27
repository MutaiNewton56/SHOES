import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import AdminApp from './admin/AdminApp.jsx';
import SellerApp from './seller/SellerApp.jsx';

// Local development should exercise the checked-out API, even if .env.local
// contains the deployed API URL. Production builds use VITE_API_URL.
const API_URL = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_URL || '');
async function readApiJson(response) {
  const type = response.headers.get('content-type') || '';
  if (type.includes('application/json')) return response.json();
  const body = await response.text();
  if (response.status === 404 || /<!doctype html|<html/i.test(body)) {
    throw new Error('This sign-in endpoint is not available on the connected API. Start the updated Asili server locally, or deploy the latest server before using this account.');
  }
  throw new Error(`The API returned an unexpected response (${response.status}). Please try again.`);
}
const money = (value) => `KSh ${Number(value || 0).toLocaleString()}`;
const readStore = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
};
const CATEGORIES = [
  ['all', 'All shoes', '✳'], ['sneakers', 'Sneakers', '◉'], ['sports', 'Running & sports', '↗'], ['casual', 'Casual', '◌'],
  ['formal', 'Formal & office', '▱'], ['boots', 'Boots', '⌑'], ['sandals', 'Sandals & slides', '⌁'], ['heels', 'Heels', '✦'],
  ['loafers', 'Loafers', '◇'], ['flats', 'Flats', '▭'], ['school', 'School shoes', '✎'],
];
const GENDERS = [['all', 'Everyone'], ['men', 'Men'], ['women', 'Women'], ['kids', 'Kids'], ['unisex', 'Unisex']];
const GENDER_PHRASE = { all: 'great', men: 'men’s', women: 'women’s', kids: 'kids’', unisex: 'unisex' };
const OCCASIONS = [
  { id: 'sports', label: 'Sport & training', phrase: 'sport', blurb: 'Grip, bounce and breathability for the pitch, the track and the gym.' },
  { id: 'official', label: 'Office & official', phrase: 'the office', blurb: 'Polished pairs for work, interviews, church and ceremonies.' },
  { id: 'casual', label: 'Everyday casual', phrase: 'everyday wear', blurb: 'Easy pairs for town, campus and slow weekends.' },
  { id: 'party', label: 'Parties & weddings', phrase: 'a party', blurb: 'Statement pairs for the dance floor and the photos.' },
  { id: 'outdoor', label: 'Outdoor & rugged', phrase: 'the outdoors', blurb: 'Tough soles for mud, gravel, hikes and site work.' },
  { id: 'school', label: 'School', phrase: 'school', blurb: 'Hard-wearing pairs that last the whole term.' },
];
const occasionOf = (id) => OCCASIONS.find((item) => item.id === id);
const excerpt = (text, length) => (text && text.length > length ? `${text.slice(0, text.lastIndexOf(' ', length))}…` : text || '');
const sizeStock = (product, size) => Number(product?.size_stock?.[String(size)] || 0);
const PAYMENT_LABELS = { unpaid: 'Pay on delivery', pending: 'Waiting for M-Pesa', paid: 'Paid', failed: 'Payment not completed', refunded: 'Refunded' };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function App() {
  const [products, setProducts] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const [cart, setCart] = React.useState(() => readStore('asili_cart', []));
  const [activeCategory, setActiveCategory] = React.useState('all');
  const [gender, setGender] = React.useState('all');
  const [brand, setBrand] = React.useState('all');
  const [sizeFilter, setSizeFilter] = React.useState('all');
  const [occasion, setOccasion] = React.useState('all');
  const [checkoutOptions, setCheckoutOptions] = React.useState({ zones: [], paymentMethods: [] });
  const [deliveryZoneId, setDeliveryZoneId] = React.useState(() => localStorage.getItem('asili_zone') || '');
  const [paymentMethod, setPaymentMethod] = React.useState('');
  const [payment, setPayment] = React.useState(null);
  const watchingOrder = React.useRef(null);
  const [search, setSearch] = React.useState('');
  const [sort, setSort] = React.useState('Featured');
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const [portalOpen, setPortalOpen] = React.useState(false);
  const [customerToken, setCustomerToken] = React.useState(() => sessionStorage.getItem('asili_customer_token') || '');
  const [customerAccount, setCustomerAccount] = React.useState(null);
  const [accountMode, setAccountMode] = React.useState('login');
  const [accountPassword, setAccountPassword] = React.useState('');
  const [accountBusy, setAccountBusy] = React.useState(false);
  const [accountError, setAccountError] = React.useState('');
  const [selectedProduct, setSelectedProduct] = React.useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = React.useState(0);
  const [detailSize, setDetailSize] = React.useState('');
  const [accountEmail, setAccountEmail] = React.useState(() => localStorage.getItem('asili_customer_email') || '');
  const [accountDraft, setAccountDraft] = React.useState(accountEmail);
  const [views, setViews] = React.useState(() => readStore('asili_views', []));
  const [history, setHistory] = React.useState(() => readStore('asili_orders', []));
  const [customer, setCustomer] = React.useState({ name: '', email: accountEmail, phone: '', address: '' });
  const [orderStatus, setOrderStatus] = React.useState('');
  const checkoutKey = React.useRef(localStorage.getItem('asili_checkout_key'));
  const [messageStatus, setMessageStatus] = React.useState('');
  const [messageForm, setMessageForm] = React.useState({ name: '', email: '', message: '' });

  React.useEffect(() => { localStorage.setItem('asili_cart', JSON.stringify(cart)); }, [cart]);
  React.useEffect(() => { localStorage.setItem('asili_views', JSON.stringify(views)); }, [views]);
  React.useEffect(() => {
    if (!customerToken) return;
    const headers = { Authorization: `Bearer ${customerToken}` };
    Promise.all([
      fetch(`${API_URL}/api/auth/me`, { headers }).then((res) => res.json()),
      fetch(`${API_URL}/api/customers/me/orders`, { headers }).then((res) => res.json()),
      fetch(`${API_URL}/api/customers/me/views`, { headers }).then((res) => res.json()),
    ]).then(([me, orderData, viewData]) => {
      const account = me.account;
      if (!account || account.type !== 'customer') throw new Error('Customer session expired.');
      setCustomerAccount(account);
      setCustomer((current) => ({ ...current, name: account.name, email: account.email, phone: account.phone || current.phone }));
      setHistory((orderData.orders || []).map((order) => ({ ...order, date: order.created_at, items: order.items || [] })));
      setViews((viewData.views || []).map((view) => ({ ...view, id: view.product_id, viewedAt: view.viewed_at })));
    }).catch(() => {
      sessionStorage.removeItem('asili_customer_token');
      setCustomerToken('');
      setCustomerAccount(null);
    });
  }, [customerToken]);
  React.useEffect(() => {
    if (!selectedProduct) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setSelectedProduct(null); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedProduct]);

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/products`);
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.message || 'Could not load shoes.');
      setProducts(Array.isArray(data) ? data : []);
      setLoadError('');
    } catch (error) {
      setLoadError('We could not reach the shoe collection. Please try again in a moment.');
    } finally { setLoading(false); }
  }
  React.useEffect(() => { loadProducts(); }, []);
  React.useEffect(() => {
    fetch(`${API_URL}/api/checkout-options`).then(readApiJson).then((data) => {
      const zones = data.zones || [];
      const methods = data.paymentMethods || [];
      setCheckoutOptions({ zones, paymentMethods: methods });
      setDeliveryZoneId((current) => zones.some((zone) => String(zone.id) === String(current)) ? current : '');
      setPaymentMethod((current) => methods.some((method) => method.id === current) ? current : (methods[0]?.id || ''));
    }).catch(() => {});
  }, []);

  const brands = [...new Set(products.map((product) => product.brand).filter(Boolean))].sort((x, y) => x.localeCompare(y));
  const allSizes = [...new Set(products.flatMap((product) => product.sizes || []))].sort((x, y) => x - y);
  const filteredProducts = products.filter((product) => {
    const text = `${product.name} ${product.brand || ''} ${product.description || ''}`.toLowerCase();
    return text.includes(search.trim().toLowerCase())
      && (activeCategory === 'all' || product.category === activeCategory)
      && (gender === 'all' || product.gender === gender || (gender !== 'kids' && product.gender === 'unisex'))
      && (brand === 'all' || product.brand === brand)
      && (sizeFilter === 'all' || sizeStock(product, sizeFilter) > 0)
      && (occasion === 'all' || (product.occasions || []).includes(occasion));
  }).sort((a, b) => sort === 'Price: low to high' ? Number(a.price) - Number(b.price) : sort === 'Price: high to low' ? Number(b.price) - Number(a.price) : 0);
  const clearFilters = () => { setSearch(''); setActiveCategory('all'); setGender('all'); setBrand('all'); setSizeFilter('all'); setOccasion('all'); };
  const filtersActive = activeCategory !== 'all' || gender !== 'all' || brand !== 'all' || sizeFilter !== 'all' || occasion !== 'all' || search;
  const storyProducts = products.filter((product) => product.story && product.story.trim().length > 40).slice(0, 4);
  const featured = storyProducts.find((product) => product.image) || storyProducts[0] || products.find((product) => product.image) || products[0];
  const occasionCount = (id) => products.filter((product) => (product.occasions || []).includes(id)).length;
  const rulerSizes = allSizes.length ? Array.from({ length: allSizes[allSizes.length - 1] - allSizes[0] + 1 }, (_, i) => allSizes[0] + i) : [];
  const shopTitle = occasion !== 'all' ? `${occasionOf(occasion)?.label} shoes` : activeCategory !== 'all' ? CATEGORIES.find(([id]) => id === activeCategory)?.[1] : 'All shoes';
  const goToShoes = () => document.getElementById('shop-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => total + item.price * item.quantity, 0);
  const selectedZone = checkoutOptions.zones.find((zone) => String(zone.id) === String(deliveryZoneId));
  const deliveryFee = selectedZone ? Number(selectedZone.fee) : 0;

  function recordView(product) {
    setSelectedProduct(product);
    setSelectedImageIndex(0);
    setDetailSize(product.sizes?.[0]?.toString() || '');
    setViews((current) => [
      { id: product.id, name: product.name, image: product.image, price: product.price, viewedAt: Date.now() },
      ...current.filter((item) => item.id !== product.id),
    ].slice(0, 20));
    if (customerToken) {
      fetch(`${API_URL}/api/customers/me/views`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: product.id }),
      }).catch(() => {});
    }
  }
  function addToCart(product, size) {
    const available = sizeStock(product, size);
    setCart((current) => {
      const existing = current.find((item) => item.productId === product.id && item.size === Number(size));
      if (existing) return current.map((item) => item === existing ? { ...item, quantity: Math.min(available, item.quantity + 1) } : item);
      if (!available) return current;
      return [...current, { productId: product.id, name: product.name, brand: product.brand, image: product.image, price: Number(product.price), size: Number(size), quantity: 1 }];
    });
    setOrderStatus('');
  }
  function updateQuantity(productId, size, change) {
    const available = sizeStock(products.find((product) => product.id === productId), size);
    setCart((current) => current.map((item) => item.productId === productId && item.size === size ? { ...item, quantity: Math.min(available, Math.max(0, item.quantity + change)) } : item).filter((item) => item.quantity));
  }
  async function saveAccount(e) {
    e.preventDefault();
    setAccountError(''); setAccountBusy(true);
    const email = accountDraft.trim().toLowerCase();
    try {
      const res = await fetch(`${API_URL}/api/auth/${accountMode === 'register' ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: customer.name, email, phone: customer.phone, password: accountPassword }),
      });
      const data = await readApiJson(res);
      if (!res.ok) throw new Error(data.message || 'Unable to sign in.');
      sessionStorage.setItem('asili_customer_token', data.token);
      localStorage.setItem('asili_customer_email', data.customer.email);
      setCustomerToken(data.token); setAccountEmail(data.customer.email); setCustomerAccount({ type: 'customer', id: data.customer.id, name: data.customer.name, email: data.customer.email, phone: data.customer.phone });
      setCustomer((current) => ({ ...current, name: data.customer.name, email: data.customer.email, phone: data.customer.phone || current.phone }));
      setAccountPassword('');
    } catch (error) { setAccountError(error.message || 'Unable to sign in.'); }
    finally { setAccountBusy(false); }
  }
  function signOutCustomer() {
    sessionStorage.removeItem('asili_customer_token');
    setCustomerToken(''); setCustomerAccount(null); setAccountError('');
    setCustomer((current) => ({ ...current, name: '', email: '', phone: '' }));
    setHistory([]); setViews([]); setAccountMode('login');
  }
  async function placeOrder(e) {
    e.preventDefault();
    if (!cart.length) return setOrderStatus('Your bag is empty. Find your next pair first.');
    if (!selectedZone) return setOrderStatus('Choose your delivery area first.');
    if (!paymentMethod) return setOrderStatus('Online checkout is not available right now. Please contact the Asili team.');
    setOrderStatus('Placing your order…');
    if (!checkoutKey.current) {
      checkoutKey.current = crypto.randomUUID();
      localStorage.setItem('asili_checkout_key', checkoutKey.current);
    }
    try {
      const res = await fetch(`${API_URL}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': checkoutKey.current, ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}) }, body: JSON.stringify({ customer, deliveryZoneId: Number(deliveryZoneId), paymentMethod, items: cart.map(({ productId, size, quantity }) => ({ productId, size, quantity })) }) });
      const data = await res.json();
      if (!res.ok) {
        if (res.status < 500 && res.status !== 429) { checkoutKey.current = null; localStorage.removeItem('asili_checkout_key'); }
        if (res.status === 400) loadProducts();
        return setOrderStatus(data.message || 'Could not place your order.');
      }
      const order = data.order;
      const saved = { id: order.id, total: Number(order.total), items: cart, date: new Date().toISOString(), status: order.status, payment_status: order.paymentStatus, payment_method: order.paymentMethod, accessToken: order.accessToken };
      checkoutKey.current = null;
      localStorage.removeItem('asili_checkout_key');
      localStorage.setItem('asili_zone', String(deliveryZoneId));
      const nextHistory = [saved, ...history.filter((item) => item.id !== saved.id)];
      setHistory(nextHistory); localStorage.setItem('asili_orders', JSON.stringify(nextHistory.slice(0, 30)));
      setOrderStatus('');
      if (customer.email) { localStorage.setItem('asili_customer_email', customer.email.trim().toLowerCase()); setAccountEmail(customer.email.trim().toLowerCase()); }
      setCart([]); loadProducts();
      const next = { orderId: order.id, token: order.accessToken, total: Number(order.total), method: order.paymentMethod, phone: customer.phone, phase: order.paymentMethod === 'mpesa' ? 'sending' : 'cod', message: '' };
      setPayment(next);
      if (order.paymentMethod === 'mpesa') requestMpesa(next, customer.phone);
    } catch { setOrderStatus('We could not connect to checkout. Please try again.'); }
  }
  const orderHeaders = (target) => ({ 'Content-Type': 'application/json', 'X-Order-Token': target.token, ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}) });
  async function requestMpesa(target, phone) {
    setPayment({ ...target, phone, phase: 'sending', message: 'Sending an M-Pesa prompt to your phone…' });
    try {
      const res = await fetch(`${API_URL}/api/orders/${target.orderId}/pay/mpesa`, { method: 'POST', headers: orderHeaders(target), body: JSON.stringify({ phone }) });
      const data = await res.json();
      if (!res.ok && res.status !== 409) return setPayment({ ...target, phone, phase: 'failed', message: data.message || 'We could not start the M-Pesa payment.' });
      setPayment({ ...target, phone, phase: 'waiting', message: data.message || 'Check your phone and enter your M-Pesa PIN.' });
      watchPayment({ ...target, phone });
    } catch { setPayment({ ...target, phone, phase: 'failed', message: 'We could not reach M-Pesa. Please try again.' }); }
  }
  async function watchPayment(target) {
    if (watchingOrder.current === target.orderId) return;
    watchingOrder.current = target.orderId;
    try { await pollPayment(target); } finally { if (watchingOrder.current === target.orderId) watchingOrder.current = null; }
  }
  async function pollPayment(target) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await delay(attempt < 3 ? 6000 : 5000);
      try {
        const res = await fetch(`${API_URL}/api/orders/${target.orderId}`, { headers: orderHeaders(target) });
        const data = await res.json();
        if (!res.ok) continue;
        const status = data.order.payment_status;
        setHistory((current) => { const next = current.map((item) => item.id === target.orderId ? { ...item, status: data.order.status, payment_status: status } : item); localStorage.setItem('asili_orders', JSON.stringify(next.slice(0, 30))); return next; });
        if (status === 'paid') return setPayment((current) => current?.orderId === target.orderId ? { ...current, phase: 'paid', message: `Payment received${data.order.mpesa_receipt ? ` · M-Pesa ref ${data.order.mpesa_receipt}` : ''}.` } : current);
        if (status === 'failed' || status === 'unpaid') return setPayment((current) => current?.orderId === target.orderId ? { ...current, phase: 'failed', message: data.order.lastPayment?.result_desc || 'The M-Pesa payment was not completed.' } : current);
      } catch { /* keep waiting */ }
    }
    setPayment((current) => current?.orderId === target.orderId && current.phase === 'waiting' ? { ...current, phase: 'failed', message: 'We have not received the payment yet. You can resend the prompt.' } : current);
  }
  async function switchToCod(target) {
    try {
      const res = await fetch(`${API_URL}/api/orders/${target.orderId}/payment-method`, { method: 'POST', headers: orderHeaders(target), body: JSON.stringify({ method: 'cod' }) });
      const data = await res.json();
      if (!res.ok) return setPayment({ ...target, message: data.message || 'Could not switch to pay on delivery.' });
      setPayment({ ...target, phase: 'cod', method: 'cod', message: '' });
      setHistory((current) => current.map((item) => item.id === target.orderId ? { ...item, payment_status: 'unpaid', payment_method: 'cod' } : item));
    } catch { setPayment({ ...target, message: 'We could not connect. Please try again.' }); }
  }
  async function sendMessage(e) {
    e.preventDefault(); setMessageStatus('Sending…');
    try {
      const res = await fetch(`${API_URL}/api/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(messageForm) });
      const data = await res.json(); setMessageStatus(data.message || (res.ok ? 'Message sent.' : 'Could not send your message.'));
      if (res.ok) setMessageForm({ name: '', email: '', message: '' });
    } catch { setMessageStatus('We could not connect. Please try again.'); }
  }

  return <div className="ak-store">
    <a className="skip-link" href="#shop-grid">Skip to the shoes</a>
    <div className="topbar"><span>Delivery across Kenya</span><span>Pay with M-Pesa or on delivery</span><a href="/seller">Sell your shoes on Asili</a></div>
    <header className="store-header">
      <a className="logo" href="#top" aria-label="Asili Kicks home"><span className="logo-mark">A</span><span className="logo-word">asili<b>kicks</b></span></a>
      <nav className="store-nav" aria-label="Main"><a href="#shop">Shop</a><a href="#made-for">Made for</a>{storyProducts.length > 0 && <a href="#stories">Shoe stories</a>}<a href="#how">How it works</a></nav>
      <div className="store-actions"><button className="account-link" onClick={() => { setAccountDraft(accountEmail); setPortalOpen(true); }}>{customerAccount ? 'My Asili' : 'Sign in'}</button><button className="bag-link" onClick={() => setCheckoutOpen(true)} aria-label={`Bag, ${cartCount} ${cartCount === 1 ? 'pair' : 'pairs'}`}>Bag <b>{cartCount}</b></button></div>
    </header>

    <main id="top">
      <section className="hero" aria-labelledby="finder-title">
        <div className="hero-finder">
          <h1 id="finder-title" className="finder-sentence">
            <span className="w">I’m looking for</span>{' '}
            <Picker label="Who the shoes are for" value={gender} onChange={setGender} options={GENDERS.map(([id]) => [id, GENDER_PHRASE[id]])}/>{' '}
            <span className="w">shoes for</span>{' '}
            <Picker label="What the shoes are for" value={occasion} onChange={setOccasion} options={[['all', 'any day'], ...OCCASIONS.map((item) => [item.id, item.phrase])]}/>{' '}
            <span className="w">in</span>{' '}
            <Picker label="Shoe size (EU)" value={sizeFilter} onChange={setSizeFilter} options={[['all', 'any size'], ...allSizes.map((size) => [String(size), `size ${size}`])]}/>
          </h1>
          <div className="finder-actions">
            <button className="btn btn-lime" onClick={goToShoes} disabled={loading}>{loading ? 'Finding shoes…' : filteredProducts.length ? `Show ${filteredProducts.length} ${filteredProducts.length === 1 ? 'shoe' : 'shoes'}` : 'No match yet — see all shoes'}</button>
            {filtersActive && <button className="btn-quiet" onClick={clearFilters}>Start over</button>}
          </div>
          <p className="hero-note">Every kind of shoe from Asili Kicks and trusted Kenyan sellers, delivered to your door.</p>
        </div>
        {featured && <FeaturedPair product={featured} onOpen={() => recordView(featured)}/>}
        {rulerSizes.length > 0 && <div className="size-ruler" role="group" aria-label="Pick your EU size">
          <span className="ruler-label">EU size</span>
          {rulerSizes.map((size) => { const has = allSizes.includes(size); return <button key={size} className={String(size) === String(sizeFilter) ? 'on' : ''} disabled={!has} aria-pressed={String(size) === String(sizeFilter)} onClick={() => setSizeFilter(String(size) === String(sizeFilter) ? 'all' : String(size))}>{size}</button>; })}
        </div>}
      </section>

      <section className="made-for" id="made-for" aria-labelledby="made-for-title">
        <div className="section-head"><h2 id="made-for-title">What are they for?</h2><p>Every pair on Asili is tagged with what it’s made for, so you can shop by the day you have planned.</p></div>
        <div className="occasion-grid">{OCCASIONS.map((item) => <button key={item.id} className={`occasion occasion-${item.id}${occasion === item.id ? ' on' : ''}`} aria-pressed={occasion === item.id} onClick={() => { setOccasion(occasion === item.id ? 'all' : item.id); goToShoes(); }}>
          <span className="occasion-name">{item.label}</span><span className="occasion-blurb">{item.blurb}</span><span className="occasion-count">{occasionCount(item.id)} {occasionCount(item.id) === 1 ? 'shoe' : 'shoes'}</span>
        </button>)}</div>
      </section>

      <section className="shop" id="shop" aria-labelledby="shop-title">
        <div className="shop-head" id="shop-grid">
          <h2 id="shop-title">{shopTitle} <span className="count">{loading ? '' : filteredProducts.length}</span></h2>
          <div className="shop-tools"><label className="search"><span className="sr-only">Search shoes</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or brand"/></label><label><span className="sr-only">Sort</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option>Featured</option><option>Price: low to high</option><option>Price: high to low</option></select></label></div>
        </div>
        <div className="filters">
          <div className="type-chips" role="group" aria-label="Type of shoe">{CATEGORIES.map(([id, label]) => <button key={id} className={activeCategory === id ? 'on' : ''} aria-pressed={activeCategory === id} onClick={() => setActiveCategory(id)}>{label}</button>)}</div>
          <div className="filter-line">
            <div className="segmented" role="group" aria-label="Who it’s for">{GENDERS.map(([id, label]) => <button key={id} className={gender === id ? 'on' : ''} aria-pressed={gender === id} onClick={() => setGender(id)}>{label}</button>)}</div>
            <label className="filter-select">Made for<select value={occasion} onChange={(e) => setOccasion(e.target.value)}><option value="all">Anything</option>{OCCASIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <label className="filter-select">Brand<select value={brand} onChange={(e) => setBrand(e.target.value)}><option value="all">All brands</option>{brands.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="filter-select">Size<select value={sizeFilter} onChange={(e) => setSizeFilter(e.target.value)}><option value="all">Any size</option>{allSizes.map((value) => <option key={value} value={value}>EU {value}</option>)}</select></label>
            {filtersActive && <button className="btn-quiet" onClick={clearFilters}>Clear filters</button>}
          </div>
        </div>
        {loading && <div className="empty"><p>Finding the good pairs…</p></div>}
        {loadError && <div className="empty"><p>{loadError}</p><button className="btn btn-ink" onClick={loadProducts}>Try again</button></div>}
        {!loading && !loadError && filteredProducts.length > 0 && <div className="product-grid">{filteredProducts.map((product) => <ProductCard key={product.id} product={product} onAdd={addToCart} onView={recordView}/>)}</div>}
        {!loading && !loadError && filteredProducts.length === 0 && <div className="empty"><h3>No shoes match all of that yet.</h3><p>Try another size or occasion, or see everything we have.</p><button className="btn btn-ink" onClick={clearFilters}>Show all shoes</button></div>}
      </section>

      {storyProducts.length > 0 && <section className="stories" id="stories" aria-labelledby="stories-title">
        <div className="section-head"><h2 id="stories-title">Shoe stories</h2><p>The makers, places and ideas behind the pairs.</p></div>
        <div className="story-layout">{storyProducts.map((product, index) => <article key={product.id} className={index === 0 ? 'story story-lead' : 'story'}>
          <button className="story-image" onClick={() => recordView(product)} aria-label={`Read the story of ${product.name}`}>{product.image ? <img src={product.image} alt="" loading="lazy"/> : <ShoeLabel product={product}/>}</button>
          <div className="story-copy">
            <MadeFor ids={product.occasions}/>
            <h3>{product.name}</h3>
            <p>{excerpt(product.story, index === 0 ? 420 : 180)}</p>
            <button className="text-btn" onClick={() => recordView(product)}>Read the story and shop</button>
          </div>
        </article>)}</div>
      </section>}

      <section className="how" id="how" aria-labelledby="how-title">
        <h2 id="how-title">How buying on Asili works</h2>
        <ol className="steps">
          <li><b>Pick your pair</b><p>Shop by what it’s for, your size, or the brand you love. Every pair is checked by Asili before it reaches you.</p></li>
          <li><b>Pay your way</b><p>Pay with an M-Pesa prompt on your phone, or pay when the shoes arrive.</p></li>
          <li><b>We bring it to you</b><p>Choose your area and address. Our riders deliver across Nairobi, and couriers cover the rest of Kenya.</p></li>
        </ol>
      </section>

      <section className="sell" id="sell"><div><h2>Got great shoes to sell?</h2><p>List your stock on Asili. We sell it, collect it from you, deliver it to the buyer and pay you on M-Pesa.</p></div><a className="btn btn-lime" href="/seller">Apply to sell on Asili</a></section>

      <section className="contact" id="contact" aria-labelledby="contact-title"><div><h2 id="contact-title">Questions about a pair or an order?</h2><p>Write to the Asili team. A person reads every message and replies by email.</p></div>
        <form onSubmit={sendMessage} className="contact-form"><label>Your name<input required value={messageForm.name} onChange={(e) => setMessageForm({ ...messageForm, name: e.target.value })}/></label><label>Email address<input required type="email" value={messageForm.email} onChange={(e) => setMessageForm({ ...messageForm, email: e.target.value })}/></label><label className="wide">Message<textarea required rows="4" value={messageForm.message} onChange={(e) => setMessageForm({ ...messageForm, message: e.target.value })}/></label><div className="wide contact-submit"><button className="btn btn-ink">Send message</button>{messageStatus && <small role="status">{messageStatus}</small>}</div></form>
      </section>
    </main>
    <footer className="store-footer"><a className="logo" href="#top"><span className="logo-mark">A</span><span className="logo-word">asili<b>kicks</b></span></a><p>Every kind of shoe, delivered across Kenya. © {new Date().getFullYear()} Asili Kicks</p><span className="footer-links"><a href="/seller">Seller portal</a><a href="/admin">Team sign in</a></span></footer>

    {checkoutOpen && <CartDrawer cart={cart} subtotal={cartTotal} deliveryFee={deliveryFee} zones={checkoutOptions.zones} zoneId={deliveryZoneId} setZoneId={setDeliveryZoneId} paymentMethods={checkoutOptions.paymentMethods} paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod} customer={customer} setCustomer={setCustomer} updateQuantity={updateQuantity} placeOrder={placeOrder} orderStatus={orderStatus} payment={payment} onResend={(phone) => requestMpesa(payment, phone)} onSwitchToCod={() => switchToCod(payment)} canPayOnDelivery={checkoutOptions.paymentMethods.some((method) => method.id === 'cod')} onDone={() => { setPayment(null); setCheckoutOpen(false); }} onClose={() => setCheckoutOpen(false)} />}
    {portalOpen && <AccountDrawer account={customerAccount} accountMode={accountMode} setAccountMode={setAccountMode} accountDraft={accountDraft} setAccountDraft={setAccountDraft} password={accountPassword} setPassword={setAccountPassword} customer={customer} setCustomer={setCustomer} busy={accountBusy} error={accountError} onSubmit={saveAccount} onSignOut={signOutCustomer} history={history} views={views} onClose={() => setPortalOpen(false)} />}
    {selectedProduct && <ProductDetails product={selectedProduct} imageIndex={selectedImageIndex} setImageIndex={setSelectedImageIndex} size={detailSize} setSize={setDetailSize} onClose={() => setSelectedProduct(null)} onAdd={() => { addToCart(selectedProduct, detailSize); setSelectedProduct(null); setCheckoutOpen(true); }} />}
  </div>;
}

/** A word in the hero sentence that is really a dropdown. */
function Picker({ label, value, onChange, options }) {
  const current = options.find(([id]) => String(id) === String(value))?.[1] || options[0]?.[1];
  return <label className="picker"><span className="sr-only">{label}</span><span className="picker-text" aria-hidden="true">{current}</span><select value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>;
}

function MadeFor({ ids }) {
  const items = (ids || []).map(occasionOf).filter(Boolean);
  if (!items.length) return null;
  return <ul className="made-for-tags" aria-label="Made for">{items.map((item) => <li key={item.id} className={`tag-${item.id}`}>{item.label}</li>)}</ul>;
}

/** Shoebox-end label shown when a shoe has no photo yet. */
function ShoeLabel({ product }) {
  const sizes = product.sizes || [];
  const type = CATEGORIES.find(([id]) => id === product.category)?.[1] || 'Shoes';
  return <div className={`shoe-label label-${product.occasions?.[0] || 'casual'}`} aria-hidden="true"><span className="label-top"><span>{product.brand || 'Asili Kicks'}</span><span className="label-size">{sizes.length ? `EU ${sizes[0]}${sizes.length > 1 ? `–${sizes[sizes.length - 1]}` : ''}` : 'EU'}</span></span><span className="label-name">{type}</span><span className="label-note">Photo coming soon</span></div>;
}

function FeaturedPair({ product, onOpen }) {
  return <aside className="featured" aria-label="Featured pair">
    <button className="featured-image" onClick={onOpen} aria-label={`View ${product.name}`}>{product.image ? <img src={product.image} alt={product.name}/> : <ShoeLabel product={product}/>}<span className="price-tag">{money(product.price)}</span></button>
    <div className="featured-copy">
      <p className="featured-kicker">{product.story ? 'The story behind this pair' : 'A pair we love'}</p>
      <h2>{product.name}</h2>
      <MadeFor ids={product.occasions}/>
      <p>{excerpt(product.story || product.description || 'A good pair for wherever you’re headed.', 170)}</p>
      <button className="text-btn" onClick={onOpen}>{product.story ? 'Read the story' : 'See this pair'}</button>
    </div>
  </aside>;
}

function ProductCard({ product, onAdd, onView }) {
  const [size, setSize] = React.useState(product.sizes?.[0]?.toString() || '');
  const leftInSize = size ? sizeStock(product, size) : 0;
  return <article className="card">
    <button className="card-image" onClick={() => onView(product)} aria-label={`View ${product.name}`}>
      {product.image ? <img src={product.image} alt="" loading="lazy"/> : <ShoeLabel product={product}/>}
      <span className="price-tag">{money(product.price)}</span>
      {product.story && <span className="story-flag">Has a story</span>}
    </button>
    <div className="card-body">
      {product.brand && <p className="card-brand">{product.brand}</p>}
      <h3><button onClick={() => onView(product)}>{product.name}</button></h3>
      <MadeFor ids={product.occasions}/>
      <div className="card-buy">
        <label><span className="sr-only">Size for {product.name}</span><select value={size} onChange={(e) => setSize(e.target.value)} disabled={!product.sizes?.length}>{(product.sizes || []).map((value) => <option key={value} value={value}>EU {value}</option>)}</select></label>
        <button className="btn btn-ink btn-small" disabled={!leftInSize} onClick={() => onAdd(product, size)}>Add to bag</button>
      </div>
      <p className="low-stock">{size && leftInSize > 0 && leftInSize <= 3 ? `Only ${leftInSize} left in EU ${size}` : '\u00a0'}</p>
    </div>
  </article>;
}

function ProductDetails({ product, imageIndex, setImageIndex, size, setSize, onClose, onAdd }) {
  const gallery = [...new Set([product.image, ...(Array.isArray(product.images) ? product.images : [])].filter(Boolean))];
  const currentIndex = Math.min(imageIndex, Math.max(0, gallery.length - 1));
  const left = size ? sizeStock(product, size) : 0;
  const occasions = (product.occasions || []).map(occasionOf).filter(Boolean);
  const closeRef = React.useRef(null);
  React.useEffect(() => { closeRef.current?.focus(); }, []);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="pair-title">
      <button ref={closeRef} className="modal-close" onClick={onClose} aria-label="Close">×</button>
      <div className="pair-gallery">
        <div className="pair-main">{gallery.length ? <img src={gallery[currentIndex]} alt={`${product.name}, photo ${currentIndex + 1} of ${gallery.length}`}/> : <ShoeLabel product={product}/>}
          {gallery.length > 1 && <><button className="gallery-arrow prev" onClick={() => setImageIndex((currentIndex - 1 + gallery.length) % gallery.length)} aria-label="Previous photo">‹</button><button className="gallery-arrow next" onClick={() => setImageIndex((currentIndex + 1) % gallery.length)} aria-label="Next photo">›</button></>}
        </div>
        {gallery.length > 1 && <div className="pair-thumbs">{gallery.map((image, index) => <button key={image} className={currentIndex === index ? 'on' : ''} onClick={() => setImageIndex(index)} aria-label={`Show photo ${index + 1}`}><img src={image} alt=""/></button>)}</div>}
      </div>
      <div className="pair-info">
        {product.brand && <p className="card-brand">{product.brand}</p>}
        <h2 id="pair-title">{product.name}</h2>
        <p className="pair-price">{money(product.price)}</p>
        {occasions.length > 0 && <div className="pair-made-for"><h3>Made for</h3><ul>{occasions.map((item) => <li key={item.id} className={`tag-${item.id}`}><b>{item.label}</b><span>{item.blurb}</span></li>)}</ul></div>}
        <div className="pair-sizes"><h3>Choose your EU size</h3><div>{(product.sizes || []).map((shoeSize) => <button key={shoeSize} className={String(shoeSize) === String(size) ? 'on' : ''} aria-pressed={String(shoeSize) === String(size)} disabled={!sizeStock(product, shoeSize)} onClick={() => setSize(String(shoeSize))}>{shoeSize}</button>)}</div>
          <p className="stock-line">{size ? (left > 0 ? `${left} ${left === 1 ? 'pair' : 'pairs'} left in size ${size}` : `Sold out in size ${size}`) : 'Pick a size to see what’s left'}</p></div>
        <button className="btn btn-ink btn-wide" disabled={!size || !left} onClick={onAdd}>Add to bag</button>
        <p className="pair-delivery">Delivered to your door anywhere in Kenya. Pay with M-Pesa or on delivery.</p>
        {product.description && <p className="pair-description">{product.description}</p>}
      </div>
      {product.story && <div className="pair-story"><h3>The story</h3>{product.story.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>}
    </section>
  </div>;
}

function CartDrawer({ cart, subtotal, deliveryFee, zones, zoneId, setZoneId, paymentMethods, paymentMethod, setPaymentMethod, customer, setCustomer, updateQuantity, placeOrder, orderStatus, payment, onResend, onSwitchToCod, canPayOnDelivery, onDone, onClose }) {
  const zone = zones.find((item) => String(item.id) === String(zoneId));
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="drawer" role="dialog" aria-modal="true" aria-label="Your Asili bag"><button className="drawer-close" onClick={onClose} aria-label="Close bag">×</button>
    {payment ? <PaymentPanel payment={payment} onResend={onResend} onSwitchToCod={onSwitchToCod} canPayOnDelivery={canPayOnDelivery} onDone={onDone}/> : <>
    <div className="eyebrow">Your bag</div><h2>Good choice.</h2><div className="drawer-items">{cart.length ? cart.map((item) => <div className="drawer-item" key={`${item.productId}-${item.size}`}><div className="drawer-thumb">{item.image && <img src={item.image} alt=""/>}</div><div className="drawer-item-main"><b>{item.name}</b><small>Size {item.size}, {money(item.price)} each</small><div className="drawer-qty"><button type="button" onClick={() => updateQuantity(item.productId, item.size, -1)}>−</button><span>{item.quantity}</span><button type="button" onClick={() => updateQuantity(item.productId, item.size, 1)}>+</button></div></div><b>{money(item.price * item.quantity)}</b></div>) : <p className="empty-bag">Your bag is waiting for its first pair.</p>}</div>
    {cart.length > 0 && <form className="checkout-form" onSubmit={placeOrder}>
      <div className="eyebrow">Delivery details</div>
      <input required placeholder="Full name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })}/>
      <input required type="email" placeholder="Email address" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })}/>
      <input required placeholder="Phone number (07XX XXX XXX)" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}/>
      <select required className="zone-select" value={zoneId} onChange={(e) => setZoneId(e.target.value)} aria-label="Delivery area"><option value="">Choose your delivery area…</option>{zones.map((item) => <option key={item.id} value={item.id}>{item.name} — {money(item.fee)}{item.eta ? ` · ${item.eta}` : ''}</option>)}</select>
      {zone?.description && <small className="zone-note">{zone.description}</small>}
      <textarea required rows="2" placeholder="Estate, street, building and any directions for the rider" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })}/>
      <div className="eyebrow pay-heading">Payment</div>
      <div className="pay-options">{paymentMethods.map((method) => <label key={method.id} className={paymentMethod === method.id ? 'selected' : ''}><input type="radio" name="payment" value={method.id} checked={paymentMethod === method.id} onChange={() => setPaymentMethod(method.id)}/><span><b>{method.label}</b><small>{method.note}</small></span></label>)}{!paymentMethods.length && <small className="zone-note">Checkout is temporarily unavailable.</small>}</div>
      <div className="drawer-sum"><span>Shoes</span><b>{money(subtotal)}</b></div>
      <div className="drawer-sum"><span>Delivery{zone ? ` · ${zone.name}` : ''}</span><b>{zone ? money(deliveryFee) : '—'}</b></div>
      <div className="drawer-total"><span>Order total</span><b>{money(subtotal + deliveryFee)}</b></div>
      <button className="button button-dark">{paymentMethod === 'mpesa' ? 'Pay with M-Pesa' : 'Place my order'} · {money(subtotal + deliveryFee)}</button>
      {orderStatus && <small className="status-message">{orderStatus}</small>}
    </form>}</>}
  </section></div>;
}

function PaymentPanel({ payment, onResend, onSwitchToCod, canPayOnDelivery, onDone }) {
  const [phone, setPhone] = React.useState(payment.phone || '');
  const titles = { sending: 'Sending your M-Pesa prompt…', waiting: 'Check your phone.', paid: 'Paid. Thank you!', failed: 'Payment not completed.', cod: 'Your order is in.' };
  return <div className="payment-panel">
    <div className="eyebrow">Order #{payment.orderId}, {money(payment.total)}</div>
    <h2>{titles[payment.phase]}</h2>
    {payment.phase === 'waiting' && <><div className="payment-pulse"><span/></div><p>Enter your M-Pesa PIN on <b>{phone}</b> to pay {money(payment.total)}. This page updates by itself once the payment arrives.</p></>}
    {payment.phase === 'sending' && <p>{payment.message}</p>}
    {payment.phase === 'paid' && <p>{payment.message} We’ll confirm your order and get your shoes moving. Updates go to your phone and email.</p>}
    {payment.phase === 'cod' && <p>We’ll call you to confirm, then deliver. You pay {money(payment.total)} when your shoes arrive.</p>}
    {payment.phase === 'failed' && <><p>{payment.message}</p><form className="checkout-form" onSubmit={(e) => { e.preventDefault(); onResend(phone); }}><input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="M-Pesa number (07XX XXX XXX)"/><button className="button button-dark">Send the M-Pesa prompt again</button></form>{canPayOnDelivery && <button className="text-link pay-switch" onClick={onSwitchToCod}>Pay on delivery instead</button>}</>}
    {payment.phase === 'waiting' && payment.message && <small className="status-message">{payment.message}</small>}
    {['paid', 'cod'].includes(payment.phase) && <button className="button button-dark pay-done" onClick={onDone}>Keep shopping</button>}
    {payment.phase === 'waiting' && <button className="text-link pay-switch" onClick={() => onResend(phone)}>Didn’t get a prompt? Resend</button>}
  </div>;
}

function AccountDrawer({ account, accountMode, setAccountMode, accountDraft, setAccountDraft, password, setPassword, customer, setCustomer, busy, error, onSubmit, onSignOut, history, views, onClose }) {
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="drawer" role="dialog" aria-modal="true" aria-label="My Asili customer account"><button className="drawer-close" onClick={onClose} aria-label="Close account">×</button><div className="eyebrow">Your shoe space</div><h2>{account ? 'My Asili.' : accountMode === 'register' ? 'Join Asili.' : 'Welcome back.'}</h2>{account ? <><p className="portal-intro">Signed in as {account.email}</p><button className="drawer-shop-link" onClick={onSignOut}>Sign out</button><div className="portal-note">Your orders and recently viewed shoes are saved to your Asili account.</div></> : <><p className="portal-intro">{accountMode === 'register' ? 'Create an account to keep your orders and shoe finds together.' : 'Sign in to see your orders and shoe activity.'}</p><div className="account-mode-tabs"><button className={accountMode === 'login' ? 'active' : ''} onClick={() => setAccountMode('login')}>Sign in</button><button className={accountMode === 'register' ? 'active' : ''} onClick={() => setAccountMode('register')}>Create account</button></div><form className="portal-form" onSubmit={onSubmit}>{accountMode === 'register' && <><label>Your name<input required minLength="2" maxLength="160" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Full name"/></label><label>Phone number <span className="optional-label">(optional)</span><input value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="07XX XXX XXX"/></label></>}<label>Email address<input required type="email" value={accountDraft} onChange={(e) => setAccountDraft(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={accountMode === 'register' ? 12 : undefined} type="password" autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={accountMode === 'register' ? 'At least 12 characters' : 'Your password'}/></label>{error && <p className="account-error">{error}</p>}<button disabled={busy} className="button button-dark">{busy ? 'Please wait…' : accountMode === 'register' ? 'Create my account' : 'Sign in to My Asili'}</button></form><div className="portal-note">Your password is securely stored by Asili. Account data is connected to your purchases when you place an order while signed in.</div></>}
    <div className="portal-block"><div className="portal-heading"><b>Recent orders</b><span>{history.length}</span></div>{history.length ? history.slice(0, 10).map((order) => <div className="portal-order" key={order.id}><div><b>Order #{order.id}</b><small>{new Date(order.date || order.created_at).toLocaleDateString()} · {order.items?.length || 0} pair{order.items?.length === 1 ? '' : 's'}</small></div><div><b>{money(order.total)}</b><small>{order.status}{order.payment_status ? ` · ${PAYMENT_LABELS[order.payment_status] || order.payment_status}` : ''}</small></div></div>) : <p className="portal-empty">Your orders will appear here after checkout.</p>}</div><div className="portal-block"><div className="portal-heading"><b>Recently viewed</b><span>{views.length}</span></div>{views.length ? <div className="recent-grid">{views.slice(0, 8).map((item) => <div className="recent-card" key={item.id}><div className="recent-image">{item.image && <img src={item.image} alt=""/>}</div><b>{item.name}</b><small>{money(item.price)}</small></div>)}</div> : <p className="portal-empty">Pairs you look at will be saved here.</p>}</div><button className="drawer-shop-link" onClick={() => { onClose(); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }}>Explore the shoe edit</button></section></div>;
}

const path = window.location.pathname;
createRoot(document.getElementById('root')).render(path.startsWith('/admin') ? <AdminApp/> : path.startsWith('/seller') ? <SellerApp/> : <App/>);
