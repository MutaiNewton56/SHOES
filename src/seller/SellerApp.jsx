import React from 'react';

const API_URL = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_URL || '');
const money = (value) => `KSh ${Number(value || 0).toLocaleString()}`;
const CATEGORIES = [
  ['sneakers', 'Sneakers'], ['sports', 'Running & sports'], ['casual', 'Casual'], ['formal', 'Formal & office'],
  ['boots', 'Boots'], ['sandals', 'Sandals & slides'], ['heels', 'Heels'], ['loafers', 'Loafers'], ['flats', 'Flats'], ['school', 'School shoes'],
];
const GENDERS = [['men', 'Men'], ['women', 'Women'], ['kids', 'Kids'], ['unisex', 'Unisex']];
const OCCASIONS = [
  ['sports', 'Sport & training'], ['official', 'Office & official'], ['casual', 'Everyday casual'],
  ['party', 'Parties & weddings'], ['outdoor', 'Outdoor & rugged'], ['school', 'School'],
];
const FULFILMENT = {
  awaiting_seller: ['Prepare this pair', 'bg-amber-100 text-amber-800'],
  ready_for_pickup: ['Ready — Asili will collect', 'bg-blue-100 text-blue-800'],
  collected: ['Collected by Asili', 'bg-emerald-100 text-emerald-800'],
  cancelled: ['Order cancelled', 'bg-neutral-200 text-neutral-600'],
  in_stock: ['In stock', 'bg-neutral-100 text-neutral-700'],
};
const input = 'mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-normal outline-none focus:border-neutral-900 focus:bg-white';
const primary = 'rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300';
const secondary = 'rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold transition hover:bg-neutral-50';

async function api(path, { token, method = 'GET', body, form } = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : {};
  if (!res.ok) {
    const error = new Error(data.message || (res.status === 404 ? 'The seller portal is not available on this server yet.' : 'Something went wrong. Please try again.'));
    error.status = res.status;
    throw error;
  }
  return data;
}

export default function SellerApp() {
  const [token, setToken] = React.useState(() => sessionStorage.getItem('asili_seller_token') || '');
  const [me, setMe] = React.useState(null);
  const [tab, setTab] = React.useState('overview');
  const [notice, setNotice] = React.useState('');
  const [error, setError] = React.useState('');

  const signOut = React.useCallback(() => {
    sessionStorage.removeItem('asili_seller_token');
    setToken(''); setMe(null); setTab('overview');
  }, []);
  const call = React.useCallback(async (path, options = {}) => {
    try { return await api(path, { ...options, token }); }
    catch (err) { if (err.status === 401) signOut(); throw err; }
  }, [token, signOut]);
  const loadMe = React.useCallback(() => call('/api/seller/me').then(setMe).catch((err) => setError(err.message)), [call]);
  React.useEffect(() => { if (token) loadMe(); }, [token, loadMe]);
  const flash = (text) => { setNotice(text); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const fail = (err) => { setError(err.message || String(err)); setNotice(''); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  if (!token) return <SellerAuth onSignedIn={(value) => { sessionStorage.setItem('asili_seller_token', value); setToken(value); }} />;

  const tabs = [['overview', 'Overview'], ['stock', 'My stock'], ['new', 'Add a new shoe'], ['orders', 'Orders'], ['earnings', 'Earnings'], ['account', 'Account']];
  return <div className="ak-admin min-h-screen bg-[#f1f0e8] text-neutral-950">
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div><p className="text-xl font-black tracking-tight">asili<span className="text-[#9aa58a]">kicks</span> <span className="text-sm font-bold text-neutral-400">seller</span></p><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">{me?.seller.businessName || 'Seller portal'}</p></div>
        <div className="flex gap-2"><a href="/" className={secondary}>View store</a><button onClick={signOut} className={primary}>Sign out</button></div>
      </div>
      <nav className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-5 pb-3">{tabs.map(([id, label]) => <button key={id} onClick={() => { setTab(id); setNotice(''); setError(''); }} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${tab === id ? 'bg-neutral-950 text-white' : 'bg-white text-neutral-600 ring-1 ring-neutral-200'}`}>{label}{id === 'orders' && me?.summary.toPrepare ? <span className="ml-2 rounded-full bg-amber-300 px-2 text-xs text-neutral-950">{me.summary.toPrepare}</span> : null}</button>)}</nav>
    </header>
    <main className="mx-auto max-w-6xl p-5 sm:p-8">
      {notice && <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800">{notice}</div>}
      {error && <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-700">{error}</div>}
      {tab === 'overview' && <Overview me={me} goTo={setTab} />}
      {tab === 'stock' && <StockTab call={call} flash={(text) => { flash(text); loadMe(); }} fail={fail} />}
      {tab === 'new' && <NewShoeTab call={call} token={token} flash={(text) => { flash(text); setTab('stock'); }} fail={fail} />}
      {tab === 'orders' && <OrdersTab call={call} flash={(text) => { flash(text); loadMe(); }} fail={fail} />}
      {tab === 'earnings' && <EarningsTab call={call} />}
      {tab === 'account' && me && <AccountTab call={call} me={me} flash={(text) => { flash(text); loadMe(); }} fail={fail} onPasswordChanged={signOut} />}
    </main>
  </div>;
}

function SellerAuth({ onSignedIn }) {
  const [mode, setMode] = React.useState(window.location.hash === '#apply' ? 'apply' : 'login');
  const [form, setForm] = React.useState({ businessName: '', contactName: '', email: '', phone: '', mpesaNumber: '', pickupLocation: '', password: '' });
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'apply') {
        const data = await api('/api/sellers/apply', { method: 'POST', body: form });
        setMessage(data.message); setMode('login'); setForm({ ...form, password: '' });
      } else {
        const data = await api('/api/sellers/login', { method: 'POST', body: { email: form.email, password: form.password } });
        onSignedIn(data.token);
      }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="min-h-screen bg-[#22281f] px-5 py-10">
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-2 lg:items-center">
      <div className="text-[#f4f2e9]">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#d4ef63]">Sell on Asili Kicks</p>
        <h1 className="mt-4 text-4xl font-black leading-tight sm:text-5xl">Your shoes.<br/>Our buyers.<br/>We deliver.</h1>
        <ul className="mt-8 space-y-4 text-sm leading-6 text-[#cfd3c7]">
          <li>✳ <b className="text-white">List your stock by size.</b> Add pairs to shoes already on Asili, or propose a new shoe for review.</li>
          <li>✳ <b className="text-white">Asili sells and delivers.</b> When our own stock runs out, buyers get your pairs. We collect from you and deliver to the buyer.</li>
          <li>✳ <b className="text-white">Get paid to M-Pesa.</b> You set the price you want per pair. Payouts follow delivery.</li>
        </ul>
        <a href="/" className="mt-8 inline-block text-sm font-bold text-[#d4ef63]">← Back to the store</a>
      </div>
      <form onSubmit={submit} className="rounded-3xl bg-white p-7 shadow-2xl sm:p-9">
        <div className="mb-6 flex gap-2 rounded-full bg-neutral-100 p-1">{[['login', 'Sign in'], ['apply', 'Apply to sell']].map(([id, label]) => <button type="button" key={id} onClick={() => { setMode(id); setError(''); }} className={`flex-1 rounded-full px-4 py-2 text-sm font-bold ${mode === id ? 'bg-neutral-950 text-white' : 'text-neutral-600'}`}>{label}</button>)}</div>
        {message && <p className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{message}</p>}
        {mode === 'apply' && <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold sm:col-span-2">Shop / business name<input required className={input} value={form.businessName} onChange={set('businessName')} placeholder="e.g. Kamau Shoes, Gikomba"/></label>
          <label className="text-sm font-bold">Contact person<input required className={input} value={form.contactName} onChange={set('contactName')} placeholder="Full name"/></label>
          <label className="text-sm font-bold">Phone<input required className={input} value={form.phone} onChange={set('phone')} placeholder="07XX XXX XXX"/></label>
          <label className="text-sm font-bold sm:col-span-2">M-Pesa number for payouts <span className="font-normal text-neutral-400">(if different)</span><input className={input} value={form.mpesaNumber} onChange={set('mpesaNumber')} placeholder="07XX XXX XXX"/></label>
          <label className="text-sm font-bold sm:col-span-2">Where can Asili collect shoes from you?<textarea required rows="2" className={input} value={form.pickupLocation} onChange={set('pickupLocation')} placeholder="Shop, building, street, town"/></label>
        </div>}
        <label className="mt-4 block text-sm font-bold">Email<input required type="email" className={input} value={form.email} onChange={set('email')} placeholder="you@example.com"/></label>
        <label className="mt-4 block text-sm font-bold">Password<input required type="password" minLength={mode === 'apply' ? 12 : undefined} autoComplete={mode === 'apply' ? 'new-password' : 'current-password'} className={input} value={form.password} onChange={set('password')} placeholder={mode === 'apply' ? 'At least 12 characters' : 'Your password'}/></label>
        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button disabled={busy} className={`${primary} mt-6 w-full py-4`}>{busy ? 'Please wait…' : mode === 'apply' ? 'Send my application' : 'Sign in to my seller account'}</button>
        {mode === 'apply' && <p className="mt-3 text-xs leading-5 text-neutral-500">The Asili team reviews every seller before they can list stock.</p>}
      </form>
    </div>
  </div>;
}

function Card({ label, value, note }) {
  return <div className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm"><p className="text-sm font-bold text-neutral-500">{label}</p><p className="mt-2 text-3xl font-black tracking-tight">{value}</p>{note && <p className="mt-1 text-xs text-neutral-400">{note}</p>}</div>;
}

function Overview({ me, goTo }) {
  if (!me) return <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading your seller account…</p>;
  return <section>
    <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Welcome back</p>
    <h1 className="mt-2 text-4xl font-black tracking-tight">{me.seller.businessName}</h1>
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card label="Pairs listed" value={me.summary.pairsListed.toLocaleString()} note={`${me.summary.shoesListed} shoes`} />
      <Card label="Pairs to prepare" value={me.summary.toPrepare} note="Get these ready for collection" />
      <Card label="Payout due" value={money(me.summary.payoutDue)} note="For delivered orders" />
      <Card label="Payouts go to" value={me.seller.mpesaNumber ? `0${me.seller.mpesaNumber.slice(3)}` : '—'} note="M-Pesa" />
    </div>
    {me.summary.toPrepare > 0 && <button onClick={() => goTo('orders')} className="mt-6 w-full rounded-2xl bg-amber-100 p-5 text-left text-sm font-bold text-amber-900">You have {me.summary.toPrepare} {me.summary.toPrepare === 1 ? 'pair' : 'pairs'} sold. Open Orders and mark them ready when packed →</button>}
    <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-black">How selling on Asili works</h2>
      <ol className="mt-4 grid gap-4 text-sm leading-6 text-neutral-600 md:grid-cols-4">
        <li><b className="block text-neutral-950">1. List stock</b>In <i>My stock</i>, pick a shoe and enter how many pairs you have in each size and your price per pair.</li>
        <li><b className="block text-neutral-950">2. A buyer orders</b>Asili sells its own pairs first. When they run out, your pairs are used.</li>
        <li><b className="block text-neutral-950">3. Hand over</b>Pack the pair and mark it ready. An Asili rider collects it from your pickup point.</li>
        <li><b className="block text-neutral-950">4. Get paid</b>After delivery, Asili pays your price to your M-Pesa number.</li>
      </ol>
    </div>
  </section>;
}

function StockTab({ call, flash, fail }) {
  const [query, setQuery] = React.useState('');
  const [products, setProducts] = React.useState(null);
  const [open, setOpen] = React.useState(null);
  const load = React.useCallback((q = '') => call(`/api/seller/catalog${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((data) => setProducts(data.products)).catch(fail), [call]);
  React.useEffect(() => { load(); }, [load]);
  return <section>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Inventory</p><h1 className="mt-2 text-4xl font-black tracking-tight">My stock</h1><p className="mt-2 max-w-2xl text-sm text-neutral-500">Find the shoe you have, then enter your pairs per size and the price you want per pair. Buyers pay the Asili price; you receive your price.</p></div></div>
    <form onSubmit={(e) => { e.preventDefault(); load(query); }} className="mt-6 flex gap-2"><input value={query} onChange={(e) => setQuery(e.target.value)} className={`${input} mt-0`} placeholder="Search shoes by name, brand or type"/><button className={primary}>Search</button></form>
    {!products && <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading shoes…</p>}
    {products && !products.length && <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">No shoes found. If your shoe is not on Asili yet, add it under <b>Add a new shoe</b>.</p>}
    <div className="mt-6 space-y-3">{(products || []).map((product) => {
      const mine = Object.values(product.my_stock || {}).reduce((total, value) => total + Number(value), 0);
      return <article key={product.id} className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <button onClick={() => setOpen(open === product.id ? null : product.id)} className="flex w-full items-center gap-4 text-left">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-neutral-100">{product.image ? <img src={product.image} alt="" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-2xl">👟</div>}</div>
          <div className="min-w-0 flex-1"><p className="font-black">{product.name}{product.status === 'pending' && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Awaiting Asili review</span>}</p><p className="text-xs text-neutral-500">{[product.brand, CATEGORIES.find(([id]) => id === product.category)?.[1], product.gender].filter(Boolean).join(' · ')} · Asili price {money(product.price)}</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${mine ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500'}`}>{mine ? `${mine} pairs listed` : 'Not stocked'}</span>
        </button>
        {open === product.id && <StockEditor product={product} call={call} onSaved={(text) => { flash(text); setOpen(null); load(query); }} fail={fail}/>}
      </article>;
    })}</div>
  </section>;
}

function StockEditor({ product, call, onSaved, fail }) {
  const [sizes, setSizes] = React.useState(() => Object.fromEntries(product.sizes.map((size) => [size, product.my_stock?.[String(size)] ?? ''])));
  const [price, setPrice] = React.useState(product.my_price ?? '');
  const [saving, setSaving] = React.useState(false);
  async function save(e) {
    e.preventDefault(); setSaving(true);
    try { const data = await call('/api/seller/stock', { method: 'PUT', body: { productId: product.id, sellerPrice: Number(price), sizes } }); onSaved(data.message); }
    catch (err) { fail(err); } finally { setSaving(false); }
  }
  return <form onSubmit={save} className="mt-4 border-t border-neutral-100 pt-4">
    <p className="text-sm font-bold">Pairs you have in each size (EU)</p>
    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">{product.sizes.map((size) => <label key={size} className="rounded-xl bg-neutral-50 p-2 text-center text-xs font-bold">{size}<input type="number" min="0" step="1" value={sizes[size]} onChange={(e) => setSizes({ ...sizes, [size]: e.target.value })} className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2 py-2 text-center text-sm" placeholder="0"/></label>)}</div>
    <div className="mt-4 flex flex-wrap items-end gap-4"><label className="text-sm font-bold">Your price per pair (KSh)<input required type="number" min="1" max={Number(product.price)} value={price} onChange={(e) => setPrice(e.target.value)} className={`${input} w-48`} placeholder={`Up to ${Number(product.price).toLocaleString()}`}/></label><button disabled={saving} className={primary}>{saving ? 'Saving…' : 'Save stock'}</button></div>
    <p className="mt-2 text-xs text-neutral-400">Set a size to 0 to stop selling it. Your price cannot be more than the Asili price of {money(product.price)}.</p>
  </form>;
}

function NewShoeTab({ call, token, flash, fail }) {
  const empty = { name: '', brand: '', category: 'sneakers', gender: 'unisex', price: '', sizes: '38, 39, 40, 41, 42, 43, 44', description: '', story: '', occasions: [], image: '', images: '' };
  const [form, setForm] = React.useState(empty);
  const [busy, setBusy] = React.useState(false);
  const [mine, setMine] = React.useState([]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  React.useEffect(() => { call('/api/seller/products').then((data) => setMine(data.products)).catch(() => {}); }, [call]);
  async function upload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return fail(new Error('Image must be 5 MB or smaller.'));
    const body = new FormData(); body.append('image', file);
    setBusy(true);
    try { const data = await api('/api/seller/upload-image', { token, method: 'POST', form: body }); setForm((current) => ({ ...current, image: data.url })); }
    catch (err) { fail(err); } finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    try {
      const data = await call('/api/seller/products', { method: 'POST', body: {
        ...form, price: Number(form.price),
        sizes: form.sizes.split(',').map((size) => Number(size.trim())).filter(Number.isInteger),
        images: form.images.split('\n').map((url) => url.trim()).filter(Boolean),
      } });
      setForm(empty); flash(data.message);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }
  const statusChip = { pending: 'bg-amber-100 text-amber-800', active: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-700', hidden: 'bg-neutral-200 text-neutral-600' };
  return <section>
    <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Catalogue</p><h1 className="mt-2 text-4xl font-black tracking-tight">Add a new shoe</h1>
    <p className="mt-2 max-w-2xl text-sm text-neutral-500">Only use this if the shoe is not on Asili yet (search <b>My stock</b> first). Asili reviews the photos and details, may adjust the selling price, then makes it live.</p>
    <form onSubmit={submit} className="mt-6 grid gap-4 rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:grid-cols-2 sm:p-8">
      <label className="text-sm font-bold">Shoe name<input required className={input} value={form.name} onChange={set('name')} placeholder="e.g. Air Force 1 Low White"/></label>
      <label className="text-sm font-bold">Brand<input className={input} value={form.brand} onChange={set('brand')} placeholder="e.g. Nike, Bata, Clarks"/></label>
      <label className="text-sm font-bold">Type of shoe<select className={input} value={form.category} onChange={set('category')}>{CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label className="text-sm font-bold">Who it’s for<select className={input} value={form.gender} onChange={set('gender')}>{GENDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label className="text-sm font-bold">Suggested selling price for buyers (KSh)<input required type="number" min="1" className={input} value={form.price} onChange={set('price')} placeholder="4500"/></label>
      <label className="text-sm font-bold">Sizes it comes in (EU)<input required className={input} value={form.sizes} onChange={set('sizes')} placeholder="38, 39, 40, 41"/></label>
      <label className="text-sm font-bold sm:col-span-2">Description<textarea rows="3" className={input} value={form.description} onChange={set('description')} placeholder="Material, fit, colour"/></label>
      <div className="sm:col-span-2"><p className="text-sm font-bold">Made for</p><div className="mt-2 flex flex-wrap gap-2">{OCCASIONS.map(([id, label]) => <label key={id} className={`flex cursor-pointer items-center rounded-full border px-3 py-2 text-xs font-bold ${form.occasions.includes(id) ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-neutral-50'}`}><input type="checkbox" className="sr-only" checked={form.occasions.includes(id)} onChange={() => setForm({ ...form, occasions: form.occasions.includes(id) ? form.occasions.filter((item) => item !== id) : [...form.occasions, id] })}/>{label}</label>)}</div></div>
      <label className="text-sm font-bold sm:col-span-2">The story behind this shoe <span className="font-normal text-neutral-400">(optional)</span><textarea rows="4" maxLength="3000" className={input} value={form.story} onChange={set('story')} placeholder="What inspired it, who makes it, where it’s worn. Good stories help buyers fall for a pair."/></label>
      <label className="text-sm font-bold">Main photo<input type="file" accept="image/*" onChange={upload} className={`${input} file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-900 file:px-3 file:py-1.5 file:text-white`}/>{form.image && <img src={form.image} alt="" className="mt-3 h-24 w-24 rounded-xl object-cover"/>}</label>
      <label className="text-sm font-bold">More photo links <span className="font-normal text-neutral-400">(optional, one per line)</span><textarea rows="3" className={input} value={form.images} onChange={set('images')} placeholder="https://…"/></label>
      <div className="sm:col-span-2"><button disabled={busy} className={primary}>{busy ? 'Please wait…' : 'Send for review'}</button></div>
    </form>
    {mine.length > 0 && <div className="mt-8"><h2 className="text-xl font-black">Shoes you submitted</h2><div className="mt-3 space-y-2">{mine.map((product) => <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4"><div><b>{product.name}</b><p className="text-xs text-neutral-500">{money(product.price)} · {new Date(product.created_at).toLocaleDateString()}{product.review_note ? ` · Note from Asili: ${product.review_note}` : ''}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${statusChip[product.status]}`}>{product.status === 'active' ? 'Live' : product.status}</span></div>)}</div></div>}
  </section>;
}

function OrdersTab({ call, flash, fail }) {
  const [items, setItems] = React.useState(null);
  const load = React.useCallback(() => call('/api/seller/orders').then((data) => setItems(data.items)).catch(fail), [call]);
  React.useEffect(() => { load(); }, [load]);
  async function mark(item, status) {
    try { const data = await call(`/api/seller/order-items/${item.id}`, { method: 'PATCH', body: { status } }); flash(data.message); load(); }
    catch (err) { fail(err); }
  }
  return <section>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Sales</p><h1 className="mt-2 text-4xl font-black tracking-tight">Orders</h1><p className="mt-2 text-sm text-neutral-500">Pairs Asili has sold from your stock. Pack each pair and mark it ready — an Asili rider will collect it and deliver to the buyer.</p></div><button onClick={load} className={secondary}>Refresh</button></div>
    {!items && <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading orders…</p>}
    {items && !items.length && <p className="mt-6 rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">No sales yet. Orders appear here when buyers get pairs from your stock.</p>}
    <div className="mt-6 space-y-3">{(items || []).map((item) => {
      const [label, chip] = item.order_status === 'cancelled' ? FULFILMENT.cancelled : FULFILMENT[item.fulfilment_status] || ['', ''];
      return <article key={item.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-neutral-100">{item.image ? <img src={item.image} alt="" className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center">👟</div>}</div>
        <div className="min-w-0 flex-1"><p className="font-black">{item.product_name}</p><p className="text-xs text-neutral-500">Order #{item.order_id} · Size {item.size} · {item.quantity} {item.quantity === 1 ? 'pair' : 'pairs'} · You earn {money(Number(item.seller_price) * item.quantity)} · {new Date(item.created_at).toLocaleString()}</p></div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${chip}`}>{label}</span>
        {item.order_status !== 'cancelled' && item.fulfilment_status === 'awaiting_seller' && <button onClick={() => mark(item, 'ready_for_pickup')} className={primary}>Mark ready for pickup</button>}
        {item.order_status !== 'cancelled' && item.fulfilment_status === 'ready_for_pickup' && <button onClick={() => mark(item, 'awaiting_seller')} className={secondary}>Not ready yet</button>}
      </article>;
    })}</div>
  </section>;
}

function EarningsTab({ call }) {
  const [data, setData] = React.useState(null);
  React.useEffect(() => { call('/api/seller/earnings').then(setData).catch(() => {}); }, [call]);
  if (!data) return <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading earnings…</p>;
  return <section>
    <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Money</p><h1 className="mt-2 text-4xl font-black tracking-tight">Earnings</h1>
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card label="Due to you" value={money(data.due)} note="Delivered orders, not yet paid out" />
      <Card label="On the way" value={money(data.upcoming)} note="Orders not delivered yet" />
      <Card label="Paid out so far" value={money(data.paid)} />
      <Card label="Pairs sold" value={data.pairsSold} />
    </div>
    <p className="mt-6 text-sm text-neutral-500">Asili sends payouts to your M-Pesa number after delivery. Contact the Asili team if anything looks wrong.</p>
  </section>;
}

function AccountTab({ call, me, flash, fail, onPasswordChanged }) {
  const [form, setForm] = React.useState({ phone: me.seller.phone ? `0${me.seller.phone.slice(3)}` : '', mpesaNumber: me.seller.mpesaNumber ? `0${me.seller.mpesaNumber.slice(3)}` : '', pickupLocation: me.seller.pickupLocation || '' });
  const [passwords, setPasswords] = React.useState({ currentPassword: '', newPassword: '' });
  async function save(e) { e.preventDefault(); try { const data = await call('/api/seller/me', { method: 'PATCH', body: form }); flash(data.message); } catch (err) { fail(err); } }
  async function changePassword(e) {
    e.preventDefault();
    try { await call('/api/auth/change-password', { method: 'POST', body: passwords }); onPasswordChanged(); } catch (err) { fail(err); }
  }
  return <section className="grid gap-6 lg:grid-cols-2">
    <form onSubmit={save} className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-black">Business details</h2><p className="mt-1 text-sm text-neutral-500">{me.seller.businessName} · {me.seller.email}</p>
      <label className="mt-4 block text-sm font-bold">Phone<input required className={input} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label>
      <label className="mt-4 block text-sm font-bold">M-Pesa number for payouts<input required className={input} value={form.mpesaNumber} onChange={(e) => setForm({ ...form, mpesaNumber: e.target.value })}/></label>
      <label className="mt-4 block text-sm font-bold">Pickup location<textarea required rows="3" className={input} value={form.pickupLocation} onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}/></label>
      <button className={`${primary} mt-5`}>Save details</button></form>
    <form onSubmit={changePassword} className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm"><h2 className="text-xl font-black">Change password</h2><p className="mt-1 text-sm text-neutral-500">You’ll be signed out and can sign in with the new password.</p>
      <label className="mt-4 block text-sm font-bold">Current password<input required type="password" autoComplete="current-password" className={input} value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}/></label>
      <label className="mt-4 block text-sm font-bold">New password<input required minLength="12" type="password" autoComplete="new-password" className={input} value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}/></label>
      <button className={`${primary} mt-5`}>Change password</button></form>
  </section>;
}
