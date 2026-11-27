import React from 'react';
import { useEffect, useState } from 'react';

const API_URL = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_URL || '');
async function readApiJson(response) {
  const type = response.headers.get('content-type') || '';
  if (type.includes('application/json')) return response.json();
  const body = await response.text();
  if (response.status === 404 || /<!doctype html|<html/i.test(body)) {
    throw new Error('This admin route is missing from the connected API. Run the updated local server or deploy the latest server code.');
  }
  throw new Error(`The API returned an unexpected response (${response.status}). Please try again.`);
}

const emptyProduct = {
  name: '',
  description: '',
  price: '',
  image: '',
  images: '',
  sizes: '39, 40, 41, 42, 43, 44',
  brand: '',
  category: 'sneakers',
  gender: 'unisex',
  houseStock: {},
  story: '',
  occasions: [],
};
const OCCASIONS = [
  ['sports', 'Sport & training'], ['official', 'Office & official'], ['casual', 'Everyday casual'],
  ['party', 'Parties & weddings'], ['outdoor', 'Outdoor & rugged'], ['school', 'School'],
];
const CATEGORIES = [
  ['sneakers', 'Sneakers'], ['sports', 'Running & sports'], ['casual', 'Casual'], ['formal', 'Formal & office'],
  ['boots', 'Boots'], ['sandals', 'Sandals & slides'], ['heels', 'Heels'], ['loafers', 'Loafers'], ['flats', 'Flats'], ['school', 'School shoes'],
];
const GENDERS = [['men', 'Men'], ['women', 'Women'], ['kids', 'Kids'], ['unisex', 'Unisex']];
const parseSizes = (text) => [...new Set(String(text).split(',').map((size) => Number(size.trim())).filter((size) => Number.isInteger(size) && size > 0))].sort((a, b) => a - b);
const PAYMENT_CHIP = { unpaid: 'bg-neutral-100 text-neutral-700', pending: 'bg-amber-100 text-amber-800', paid: 'bg-emerald-100 text-emerald-800', failed: 'bg-red-100 text-red-700', refunded: 'bg-neutral-200 text-neutral-600' };
const FULFILMENT_LABEL = { in_stock: 'Asili stock', awaiting_seller: 'Seller preparing', ready_for_pickup: 'Ready for pickup', collected: 'Collected', cancelled: 'Cancelled' };
async function adminRequest(path, { method = 'GET', body } = {}) {
  const token = sessionStorage.getItem('asili_admin_token');
  const res = await fetch(`${API_URL}${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await readApiJson(res);
  if (!res.ok) throw new Error(data.message || 'Request failed.');
  return data;
}

export default function AdminApp() {
  const [token, setToken] = React.useState(
    () => sessionStorage.getItem('asili_admin_token') || ''
  );
  const [account, setAccount] = React.useState(() => {
    try { return JSON.parse(sessionStorage.getItem('asili_admin_account')) || (sessionStorage.getItem('asili_admin_token') ? { role: 'admin', name: 'Administrator', permissions: ['*'] } : null); } catch { return null; }
  });

  const [section, setSection] = React.useState('dashboard');
  const [products, setProducts] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [loginForm, setLoginForm] = React.useState({
    email: '',
    password: '',
  });

  const [productForm, setProductForm] = React.useState(emptyProduct);
  const [editingId, setEditingId] = React.useState(null);
  const [showProductForm, setShowProductForm] = React.useState(false);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffMessage, setStaffMessage] = useState('');
  const [staffError, setStaffError] = useState('');
  const [staffEdits, setStaffEdits] = useState({});
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [staffForm, setStaffForm] = useState({ name: '', email: '', role: 'staff', department: 'operations', permissions: ['dashboard.read', 'orders.read'] });

  const can = (permission) => account?.role === 'admin' || (account?.permissions || []).includes(permission);

  React.useEffect(() => {
    if (token) {
      if (!account || can('products.read')) loadProducts();
    }
  }, [token, account]);

  useEffect(() => {
    if (section === 'dashboard' && can('dashboard.read')) {
      loadDashboard();
    }

    if (section === 'orders' && can('orders.read')) {
      loadOrders();
    }

    if (section === 'messages' && can('messages.read')) {
      loadMessages();
    }
    if (section === 'staff' && can('staff.manage')) loadStaff();
  }, [section, account]);

  async function login(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      let res = await fetch(`${API_URL}/api/admin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(loginForm),
      });

      let data = await readApiJson(res);

      if (res.status === 401) {
        res = await fetch(`${API_URL}/api/auth/staff/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(loginForm),
        });
        data = await readApiJson(res);
      }

      if (!res.ok) {
        throw new Error(data.message || 'Login failed.');
      }

      sessionStorage.setItem('asili_admin_token', data.token);
      const nextAccount = data.account || { role: 'admin', name: 'Administrator', permissions: ['*'] };
      sessionStorage.setItem('asili_admin_account', JSON.stringify(nextAccount));
      setAccount(nextAccount);
      setToken(data.token);

      setLoginForm({
        email: '',
        password: '',
      });
    } catch (err) {
      setError(err.message || 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    sessionStorage.removeItem('asili_admin_token');
    sessionStorage.removeItem('asili_admin_account');
    setToken('');
    setAccount(null);
    setProducts([]);
    setSection('dashboard');
  }

  async function loadProducts() {
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/admin/products`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(data.message || 'Could not load products.');
      }

      setProducts(data);
    } catch (err) {
      setError(err.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }

  function startAddProduct() {
    setEditingId(null);
    setProductForm(emptyProduct);
    setShowProductForm(true);
    setMessage('');
    setError('');
  }

  function startEditProduct(product) {
    setEditingId(product.id);

    setProductForm({
      name: product.name || '',
      description: product.description || '',
      price: product.price || '',
      image: product.image || '',
      images: (product.images || []).join('\n'),
      sizes: (product.sizes || []).join(', '),
      brand: product.brand || '',
      category: product.category || 'sneakers',
      gender: product.gender || 'unisex',
      houseStock: product.house_stock || {},
      story: product.story || '',
      occasions: product.occasions || [],
    });

    setShowProductForm(true);
    setMessage('');
    setError('');
  }

  function cancelProductForm() {
    setShowProductForm(false);
    setEditingId(null);
    setProductForm(emptyProduct);
  }

  async function saveProduct(e) {
    e.preventDefault();

    setLoading(true);
    setError('');
    setMessage('');

    const sizes = parseSizes(productForm.sizes);

    const payload = {
      name: productForm.name,
      description: productForm.description,
      price: Number(productForm.price),
      image: productForm.image,
      images: productForm.images.split('\n').map((url) => url.trim()).filter(Boolean),
      sizes,
      brand: productForm.brand,
      category: productForm.category,
      gender: productForm.gender,
      houseStock: Object.fromEntries(sizes.map((size) => [size, Number(productForm.houseStock[size] || 0)])),
      story: productForm.story,
      occasions: productForm.occasions,
    };

    try {
      const url = editingId
        ? `${API_URL}/api/admin/products/${editingId}`
        : `${API_URL}/api/admin/products`;

      const res = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(data.message || 'Could not save product.');
      }

      setMessage(
        editingId
          ? 'Product updated successfully.'
          : 'Product added successfully.'
      );

      cancelProductForm();
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Could not save product.');
    } finally {
      setLoading(false);
    }
  }

  async function deleteProduct(product) {
    const confirmed = window.confirm(
      `Delete "${product.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setLoading(true);
    setError('');
    setMessage('');

    try {
      const res = await fetch(
        `${API_URL}/api/admin/products/${product.id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(data.message || 'Could not delete product.');
      }

      setMessage('Product deleted successfully.');
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Could not delete product.');
    } finally {
      setLoading(false);
    }
  }

  async function reviewProduct(product, status) {
    const note = status === 'rejected' ? window.prompt(`Why is "${product.name}" being rejected? The seller will see this note.`, '') : '';
    if (note === null) return;
    setError(''); setMessage('');
    try {
      const data = await adminRequest(`/api/admin/products/${product.id}/review`, { method: 'PATCH', body: { status, note } });
      setMessage(data.message);
      await loadProducts();
    } catch (err) { setError(err.message); }
  }

  async function loadOrders() {
    setOrdersLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/admin/orders`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(data.message || 'Unable to load orders.');
      }

      setOrders(data);
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setOrdersLoading(false);
    }
  }

  async function loadMessages() {
    setMessagesLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/admin/messages`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(data.message || 'Unable to load messages.');
      }

      setMessages(data);
    } catch (err) {
      setError(err.message || 'Unable to load messages.');
    } finally {
      setMessagesLoading(false);
    }
  }

  async function loadDashboard() {
    setDashboardLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/admin/dashboard`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (res.status === 401) {
        logout();
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(
          data.message || 'Unable to load dashboard data.'
        );
      }

      setDashboard(data);
    } catch (err) {
      setError(
        err.message || 'Unable to load dashboard data.'
      );
    } finally {
      setDashboardLoading(false);
    }
  }

  async function loadStaff() {
    setStaffLoading(true); setStaffError('');
    try {
      const res = await fetch(`${API_URL}/api/admin/staff`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not load staff.');
      setStaff(data.staff || []);
      setStaffEdits(Object.fromEntries((data.staff || []).map((member) => [member.id, { role: member.role, department: member.department, permissions: member.permissions, isActive: member.isActive }])));
    } catch (err) { setStaffError(err.message || 'Could not load staff.'); }
    finally { setStaffLoading(false); }
  }

  async function createStaff(e) {
    e.preventDefault(); setStaffError(''); setStaffMessage(''); setTemporaryPassword('');
    try {
      const res = await fetch(`${API_URL}/api/admin/staff`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(staffForm) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create account.');
      setTemporaryPassword(data.temporaryPassword);
      setStaffMessage(`${data.staff.name} was added. Copy their temporary password now.`);
      setStaffForm({ name: '', email: '', role: 'staff', department: account?.department || 'operations', permissions: ['dashboard.read', 'orders.read'] });
      await loadStaff();
    } catch (err) { setStaffError(err.message || 'Could not create account.'); }
  }

  async function saveStaff(id) {
    setStaffError(''); setStaffMessage('');
    try {
      const res = await fetch(`${API_URL}/api/admin/staff/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(staffEdits[id]) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update staff access.');
      setStaffMessage(`Access updated for ${data.staff.name}. Their previous sessions are now signed out.`);
      await loadStaff();
    } catch (err) { setStaffError(err.message || 'Could not update staff.'); }
  }

  async function resetStaffPassword(member) {
    setStaffError(''); setStaffMessage(''); setTemporaryPassword('');
    try {
      const res = await fetch(`${API_URL}/api/admin/staff/${member.id}/reset-password`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not reset password.');
      setTemporaryPassword(data.temporaryPassword);
      setStaffMessage(`Temporary password created for ${member.name}. Copy it now.`);
    } catch (err) { setStaffError(err.message || 'Could not reset password.'); }
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-neutral-950 px-5 py-10 text-neutral-950">
        <div className="mx-auto flex min-h-[85vh] max-w-md items-center">
          <div className="w-full rounded-3xl border border-neutral-200 bg-white p-7 shadow-2xl sm:p-9">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
                Asili Kicks
              </p>

              <h1 className="mt-3 text-3xl font-black tracking-tight">
                Team sign in
              </h1>

              <p className="mt-2 text-sm leading-6 text-neutral-500">
                Sign in to your Asili workspace. Admin and staff accounts use this page.
              </p>
            </div>

            <form onSubmit={login} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-bold">
                  Email
                </label>

                <input
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) =>
                    setLoginForm({
                      ...loginForm,
                      email: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 outline-none transition focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
                  placeholder="admin@example.com"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">
                  Password
                </label>

                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) =>
                    setLoginForm({
                      ...loginForm,
                      password: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 outline-none transition focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
                  placeholder="Your admin password"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-neutral-950 px-6 py-4 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <a
              href="/"
              className="mt-6 block text-center text-sm font-semibold text-neutral-500 hover:text-neutral-950"
            >
              ← Back to store
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (account?.forcePasswordChange) {
    return <ChangePasswordGate token={token} name={account.name} onDone={() => { sessionStorage.removeItem('asili_admin_token'); sessionStorage.removeItem('asili_admin_account'); setToken(''); setAccount(null); }} />;
  }

  const totalStock = products.reduce(
    (total, product) => total + Number(product.stock),
    0
  );

  const inventoryValue = products.reduce(
    (total, product) =>
      total + Number(product.price) * Number(product.stock),
    0
  );

  return (
    <div className="ak-admin min-h-screen bg-[#f1f0e8] text-neutral-950">
      <header className="ak-admin-header sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-5 py-4 lg:px-8">
          <div>
            <p className="text-xl font-black tracking-tight">
              asili<span className="text-[#9aa58a]">kicks</span>
            </p>

            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400">
              {account?.role === 'admin' ? 'Admin dashboard' : `${account?.role || 'Staff'} dashboard`}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/"
              className="hidden rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-700 transition hover:bg-neutral-50 sm:block"
            >
              View store
            </a>

            <button
              onClick={logout}
              className="rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px]">
        <aside className="ak-admin-sidebar hidden min-h-[calc(100vh-73px)] w-64 shrink-0 border-r border-neutral-200 bg-white p-5 lg:block">
          <nav className="space-y-2">
            {can('dashboard.read') && <NavButton
              active={section === 'dashboard'}
              onClick={() => setSection('dashboard')}
            >
              📊 Dashboard
            </NavButton>}

            {can('products.read') && <NavButton
              active={section === 'products'}
              onClick={() => setSection('products')}
            >
              👟 Products
            </NavButton>}

            {can('orders.read') && <NavButton
              active={section === 'orders'}
              onClick={() => setSection('orders')}
            >
              📦 Orders
            </NavButton>}

            {can('messages.read') && <NavButton
              active={section === 'messages'}
              onClick={() => setSection('messages')}
            >
              💬 Messages
            </NavButton>}
            {can('customers.read') && <NavButton active={section === 'customers'} onClick={() => setSection('customers')}>👥 Customers</NavButton>}
            {can('sellers.manage') && <NavButton active={section === 'sellers'} onClick={() => setSection('sellers')}>🏪 Sellers</NavButton>}
            {can('settings.manage') && <NavButton active={section === 'zones'} onClick={() => setSection('zones')}>🛵 Delivery zones</NavButton>}
            {can('staff.manage') && <NavButton active={section === 'staff'} onClick={() => setSection('staff')}>🧑‍💼 Staff</NavButton>}
          </nav>
        </aside>

        <main className="ak-admin-main min-w-0 flex-1 p-5 sm:p-7 lg:p-10">
          <div className="mb-6 flex gap-2 overflow-x-auto lg:hidden">
            {can('dashboard.read') && <MobileNav
              active={section === 'dashboard'}
              onClick={() => setSection('dashboard')}
            >
              Dashboard
            </MobileNav>}

            {can('products.read') && <MobileNav
              active={section === 'products'}
              onClick={() => setSection('products')}
            >
              Products
            </MobileNav>}

            {can('orders.read') && <MobileNav
              active={section === 'orders'}
              onClick={() => setSection('orders')}
            >
              Orders
            </MobileNav>}

            {can('messages.read') && <MobileNav
              active={section === 'messages'}
              onClick={() => setSection('messages')}
            >
              Messages
            </MobileNav>}
            {can('customers.read') && <MobileNav active={section === 'customers'} onClick={() => setSection('customers')}>Customers</MobileNav>}
            {can('sellers.manage') && <MobileNav active={section === 'sellers'} onClick={() => setSection('sellers')}>Sellers</MobileNav>}
            {can('settings.manage') && <MobileNav active={section === 'zones'} onClick={() => setSection('zones')}>Delivery zones</MobileNav>}
            {can('staff.manage') && <MobileNav active={section === 'staff'} onClick={() => setSection('staff')}>Staff</MobileNav>}
          </div>

          {error && (
            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-700">
              {message}
            </div>
          )}

          {section === 'dashboard' && (
            <DashboardSection
              dashboard={dashboard}
              loading={dashboardLoading}
              onReload={loadDashboard}
            />
          )}

          {section === 'products' && (
            <ProductsSection
              products={products}
              loading={loading}
              showProductForm={showProductForm}
              productForm={productForm}
              editingId={editingId}
              onAdd={startAddProduct}
              onEdit={startEditProduct}
              onDelete={deleteProduct}
              onChange={setProductForm}
              onSubmit={saveProduct}
              onCancel={cancelProductForm}
              canManage={can('products.manage')}
              onReview={reviewProduct}
            />
          )}

          {section === 'orders' && (
            <OrdersSection
              orders={orders}
              loading={ordersLoading}
              onReload={loadOrders}
              canManage={can('orders.manage')}
            />
          )}

          {section === 'messages' && (
            <MessagesSection
              messages={messages}
              loading={messagesLoading}
              onReload={loadMessages}
            />
          )}
          {section === 'staff' && can('staff.manage') && <StaffSection account={account} staff={staff} loading={staffLoading} form={staffForm} setForm={setStaffForm} edits={staffEdits} setEdits={setStaffEdits} onCreate={createStaff} onSave={saveStaff} onReset={resetStaffPassword} onReload={loadStaff} message={staffMessage} error={staffError} temporaryPassword={temporaryPassword} />}
          {section === 'customers' && can('customers.read') && <CustomersSection token={token} />}
          {section === 'sellers' && can('sellers.manage') && <SellersSection />}
          {section === 'zones' && can('settings.manage') && <ZonesSection />}
        </main>
      </div>
    </div>
  );
}

function NavButton({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-xl px-4 py-3 text-left text-sm font-bold transition ${
        active
          ? 'bg-neutral-950 text-white'
          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
      }`}
    >
      {children}
    </button>
  );
}

function MobileNav({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold ${
        active
          ? 'bg-neutral-950 text-white'
          : 'bg-white text-neutral-600 ring-1 ring-neutral-200'
      }`}
    >
      {children}
    </button>
  );
}

function Dashboard({ products, totalStock, inventoryValue, onProducts }) {
  const inStock = products.filter(
    (product) => Number(product.stock) > 0
  ).length;

  const outOfStock = products.filter(
    (product) => Number(product.stock) <= 0
  ).length;

  return (
    <>
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
          Overview
        </p>

        <h1 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">
          Store dashboard
        </h1>

        <p className="mt-3 max-w-2xl text-neutral-500">
          Manage your Asili Kicks inventory and keep your store up to date.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Products"
          value={products.length}
          icon="👟"
        />

        <StatCard
          label="Pairs in stock"
          value={totalStock.toLocaleString()}
          icon="📦"
        />

        <StatCard
          label="In stock"
          value={inStock}
          icon="✓"
        />

        <StatCard
          label="Inventory value"
          value={`KSh ${inventoryValue.toLocaleString()}`}
          icon="KSh"
        />
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        <div className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                Inventory
              </p>

              <h2 className="mt-1 text-xl font-black">
                Current products
              </h2>
            </div>

            <button
              onClick={onProducts}
              className="rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-neutral-800"
            >
              Manage
            </button>
          </div>

          <div className="mt-6 space-y-3">
            {products.slice(0, 5).map((product) => (
              <div
                key={product.id}
                className="flex items-center justify-between rounded-2xl bg-neutral-50 px-4 py-4"
              >
                <div>
                  <p className="font-bold">{product.name}</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    KSh {Number(product.price).toLocaleString()}
                  </p>
                </div>

                <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold shadow-sm">
                  {product.stock} pairs
                </span>
              </div>
            ))}

            {products.length === 0 && (
              <p className="py-8 text-center text-sm text-neutral-500">
                No products yet.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Attention
          </p>

          <h2 className="mt-1 text-xl font-black">
            Inventory status
          </h2>

          <div className="mt-6 space-y-4">
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-2xl font-black text-emerald-700">
                {inStock}
              </p>
              <p className="mt-1 text-sm font-semibold text-emerald-700">
                Products available
              </p>
            </div>

            <div className="rounded-2xl bg-red-50 p-4">
              <p className="text-2xl font-black text-red-700">
                {outOfStock}
              </p>
              <p className="mt-1 text-sm font-semibold text-red-700">
                Out of stock
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-2xl">{icon}</span>
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
          Asili
        </span>
      </div>

      <p className="mt-7 text-3xl font-black tracking-tight">
        {value}
      </p>

      <p className="mt-1 text-sm font-semibold text-neutral-500">
        {label}
      </p>
    </div>
  );
}

function ProductsSection({
  products,
  loading,
  canManage = true,
  showProductForm,
  productForm,
  editingId,
  onAdd,
  onEdit,
  onDelete,
  onChange,
  onSubmit,
  onCancel,
  onReview,
}) {
  const [uploadingImage, setUploadingImage] = React.useState(false);
  const formSizes = parseSizes(productForm.sizes);

  async function onImageSelect(e) {
    const file = e.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      window.alert('Please select an image file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      window.alert('Image must be 5 MB or smaller.');
      return;
    }

    setUploadingImage(true);

    try {
      const token = sessionStorage.getItem('asili_admin_token');

      const formData = new FormData();
      formData.append('image', file);

      const res = await fetch(
        `${API_URL}/api/admin/products/upload-image`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      );

      const data = await res.json();

      if (res.status === 401) {
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(
          data.message || 'Unable to upload image.'
        );
      }

      onChange({
        ...productForm,
        image: data.url,
      });
    } catch (err) {
      window.alert(
        err.message || 'Unable to upload image.'
      );
    } finally {
      setUploadingImage(false);
    }
  }

  return (
    <>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
            Inventory
          </p>

          <h1 className="mt-2 text-4xl font-black tracking-tight">
            Products
          </h1>

          <p className="mt-3 text-neutral-500">
            Add and edit shoes, set Asili’s own stock per size, and review shoes proposed by sellers. When Asili runs out of a size, approved sellers’ stock is sold automatically.
          </p>
        </div>

        {canManage && <button
          onClick={onAdd}
          className="rounded-xl bg-neutral-950 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-neutral-800"
        >
          + Add product
        </button>}
      </div>

      {canManage && showProductForm && (
        <form
          onSubmit={onSubmit}
          className="mb-8 rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                {editingId ? 'Edit product' : 'New product'}
              </p>

              <h2 className="mt-1 text-2xl font-black">
                {editingId ? 'Update shoe' : 'Add a shoe'}
              </h2>
            </div>

            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-50"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Product name"
              value={productForm.name}
              onChange={(value) =>
                onChange({ ...productForm, name: value })
              }
              placeholder="Urban Runner"
              required
            />

            <Field
              label="Price (KSh)"
              type="number"
              min="0"
              value={productForm.price}
              onChange={(value) =>
                onChange({ ...productForm, price: value })
              }
              placeholder="4500"
              required
            />

            <Field
              label="Brand"
              value={productForm.brand}
              onChange={(value) => onChange({ ...productForm, brand: value })}
              placeholder="Nike, Bata, Clarks…"
            />

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-bold">Type of shoe
                <select value={productForm.category} onChange={(e) => onChange({ ...productForm, category: e.target.value })} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-3.5 font-normal outline-none">
                  {CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="block text-sm font-bold">For
                <select value={productForm.gender} onChange={(e) => onChange({ ...productForm, gender: e.target.value })} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-3.5 font-normal outline-none">
                  {GENDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-2 block text-sm font-bold">
                Description
              </label>

              <textarea
                value={productForm.description}
                onChange={(e) =>
                  onChange({
                    ...productForm,
                    description: e.target.value,
                  })
                }
                rows="3"
                placeholder="Comfortable everyday sneaker."
                className="w-full resize-none rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 outline-none focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
              />
            </div>

            <div className="sm:col-span-2">
              <p className="text-sm font-bold">Made for</p>
              <p className="mt-1 text-xs text-neutral-400">Buyers shop by these. Tick every occasion the shoe suits.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {OCCASIONS.map(([id, label]) => (
                  <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${productForm.occasions.includes(id) ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-neutral-50'}`}>
                    <input type="checkbox" className="sr-only" checked={productForm.occasions.includes(id)} onChange={() => onChange({ ...productForm, occasions: productForm.occasions.includes(id) ? productForm.occasions.filter((item) => item !== id) : [...productForm.occasions, id] })}/>
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-2 block text-sm font-bold">The story behind this shoe</label>
              <textarea
                value={productForm.story}
                onChange={(e) => onChange({ ...productForm, story: e.target.value })}
                rows="5"
                maxLength="3000"
                placeholder="Where the design comes from, who it was made for, what inspired it, how it feels on a long day. Shoes with a story appear in the Shoe stories section of the store."
                className="w-full resize-y rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-sm leading-6 outline-none focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
              />
              <p className="mt-1 text-xs text-neutral-400">{productForm.story.length}/3000 characters</p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-neutral-700">
                Product Image
              </label>

              <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={onImageSelect}
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm outline-none file:mr-4 file:rounded-lg file:border-0 file:bg-neutral-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-neutral-800"
                  />

                  <p className="mt-2 text-xs text-neutral-400">
                    Choose an image up to 5 MB.
                  </p>

                  {uploadingImage && (
                    <p className="mt-2 text-sm text-neutral-600">
                      Uploading image...
                    </p>
                  )}

                  {productForm.image && (
                    <p className="mt-2 break-all text-xs text-neutral-400">
                      Image uploaded successfully.
                    </p>
                  )}
                </div>

                {productForm.image && (
                  <img
                    src={productForm.image}
                    alt="Product preview"
                    className="h-28 w-28 rounded-xl border border-neutral-200 object-cover"
                  />
                )}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-2 block text-sm font-bold">
                More shoe photos (optional)
              </label>
              <textarea
                value={productForm.images}
                onChange={(e) => onChange({ ...productForm, images: e.target.value })}
                rows="3"
                placeholder="Paste one image URL per line"
                className="w-full resize-y rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 text-sm outline-none focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
              />
              <p className="mt-2 text-xs text-neutral-400">
                Add extra angles or detail photos. The uploaded product image remains the cover photo.
              </p>
            </div>

            <Field
              label="Sizes"
              value={productForm.sizes}
              onChange={(value) =>
                onChange({ ...productForm, sizes: value })
              }
              placeholder="39, 40, 41, 42, 43"
              required
            />

            <div className="sm:col-span-2">
              <p className="text-sm font-bold">Asili Kicks’ own stock per size</p>
              <p className="mt-1 text-xs text-neutral-400">Pairs Asili holds itself. These are sold first; sellers’ pairs are used when a size runs out here.</p>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9">
                {formSizes.map((size) => (
                  <label key={size} className="rounded-xl bg-neutral-50 p-2 text-center text-xs font-bold">
                    {size}
                    <input type="number" min="0" step="1" value={productForm.houseStock[size] ?? ''} onChange={(e) => onChange({ ...productForm, houseStock: { ...productForm.houseStock, [size]: e.target.value } })} placeholder="0" className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2 py-2 text-center text-sm"/>
                  </label>
                ))}
                {formSizes.length === 0 && <p className="col-span-full text-xs text-neutral-400">Enter sizes above first.</p>}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded-xl bg-neutral-950 px-6 py-4 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300"
          >
            {loading
              ? 'Saving...'
              : editingId
                ? 'Save changes'
                : 'Create product'}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-100 px-6 py-5">
          <p className="font-black">
            {products.length} {products.length === 1 ? 'product' : 'products'}
          </p>
        </div>

        <div className="divide-y divide-neutral-100">
          {products.map((product) => (
            <div
              key={product.id}
              className="p-5 sm:p-6"
            >
              <div className="flex flex-col gap-5 md:flex-row md:items-center">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-neutral-100">
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-4xl">
                      👟
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black">
                      {product.name}
                    </h3>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        Number(product.stock) > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {Number(product.stock) > 0
                        ? `${product.stock} in stock`
                        : 'Out of stock'}
                    </span>
                    {product.status !== 'active' && <span className={`rounded-full px-3 py-1 text-xs font-bold ${product.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-neutral-200 text-neutral-600'}`}>{product.status === 'pending' ? 'Awaiting review' : product.status === 'hidden' ? 'Hidden from store' : 'Rejected'}</span>}
                  </div>

                  <p className="mt-1 text-sm text-neutral-500">
                    KSh {Number(product.price).toLocaleString()} · {[product.brand, CATEGORIES.find(([id]) => id === product.category)?.[1], product.gender].filter(Boolean).join(' · ')}{product.occasions?.length ? ` · Made for ${product.occasions.map((id) => OCCASIONS.find(([key]) => key === id)?.[1] || id).join(', ')}` : ''}{product.story ? ' · Has a story' : ''}
                  </p>

                  <p className="mt-2 text-xs text-neutral-400">
                    Sizes: {(product.sizes || []).join(', ')} · Asili {Object.values(product.house_stock || {}).reduce((total, value) => total + Number(value), 0)} pairs · Sellers {product.seller_stock_total} pairs{product.seller_count ? ` (${product.seller_count} ${product.seller_count === 1 ? 'seller' : 'sellers'})` : ''}{product.submitted_by ? ` · Proposed by ${product.submitted_by}` : ''}
                  </p>
                </div>

                {canManage && <div className="flex flex-wrap gap-2">
                  {product.status === 'pending' && <>
                    <button onClick={() => onReview(product, 'active')} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">Approve</button>
                    <button onClick={() => onReview(product, 'rejected')} className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50">Reject</button>
                  </>}
                  {product.status === 'active' && <button onClick={() => onReview(product, 'hidden')} className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-50">Hide</button>}
                  {['hidden', 'rejected'].includes(product.status) && <button onClick={() => onReview(product, 'active')} className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 hover:bg-neutral-50">Make live</button>}
                  <button
                    onClick={() => onEdit(product)}
                    className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold hover:bg-neutral-50"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => onDelete(product)}
                    className="rounded-xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>}
              </div>
            </div>
          ))}

          {products.length === 0 && (
            <div className="px-6 py-16 text-center">
              <div className="text-5xl">👟</div>
              <h3 className="mt-4 text-xl font-black">
                No products yet
              </h3>
              <p className="mt-2 text-sm text-neutral-500">
                Add your first product to start building your inventory.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  min,
  required = false,
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-bold">
        {label}
      </label>

      <input
        type={type}
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3.5 outline-none transition focus:border-neutral-900 focus:bg-white focus:ring-2 focus:ring-neutral-900/10"
      />
    </div>
  );
}

function EmptySection({ icon, title, text }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
        Management
      </p>

      <h1 className="mt-2 text-4xl font-black tracking-tight">
        {title}
      </h1>

      <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
        <div className="text-5xl">{icon}</div>

        <h2 className="mt-5 text-xl font-black">
          {title} management
        </h2>

        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-500">
          {text}
        </p>
      </div>
    </div>
  );
}

function OrdersSection({ orders, loading, onReload, canManage = true }) {
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [updatingOrder, setUpdatingOrder] = useState(null);

  async function updateOrderStatus(orderId, status) {
    setUpdatingOrder(orderId);

    try {
      const token = sessionStorage.getItem('asili_admin_token');

      const res = await fetch(
        `${API_URL}/api/admin/orders/${orderId}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        }
      );

      const data = await res.json();

      if (res.status === 401) {
        throw new Error('Your admin session has expired.');
      }

      if (!res.ok) {
        throw new Error(
          data.message || 'Could not update order status.'
        );
      }

      await onReload();
    } catch (err) {
      window.alert(
        err.message || 'Could not update order status.'
      );
    } finally {
      setUpdatingOrder(null);
    }
  }

  async function markCollected(item) {
    try {
      await adminRequest(`/api/admin/order-items/${item.id}/fulfilment`, { method: 'PATCH', body: { status: 'collected' } });
      await onReload();
    } catch (err) { window.alert(err.message); }
  }

  if (loading) {
    return (
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
          Management
        </p>

        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Orders
        </h1>

        <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
          <p className="text-sm text-neutral-500">
            Loading orders...
          </p>
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
          Management
        </p>

        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Orders
        </h1>

        <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
          <div className="text-5xl">📦</div>

          <h2 className="mt-5 text-xl font-black">
            No orders yet
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-500">
            Customer orders will appear here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
            Management
          </p>

          <h1 className="mt-2 text-4xl font-black tracking-tight">
            Orders
          </h1>

          <p className="mt-2 text-sm text-neutral-500">
            {orders.length} order{orders.length === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          onClick={onReload}
          className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold transition hover:bg-neutral-50"
        >
          Refresh
        </button>
      </div>

      <div className="mt-8 space-y-4">
        {orders.map((order) => {
          const isExpanded = expandedOrder === order.id;

          return (
            <div
              key={order.id}
              className="overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() =>
                  setExpandedOrder(isExpanded ? null : order.id)
                }
                className="w-full p-5 text-left transition hover:bg-neutral-50 sm:p-6"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="font-black text-neutral-900">
                      Order #{order.id}
                    </p>

                    <p className="mt-1 text-sm font-medium text-neutral-700">
                      {order.customer_name}
                    </p>

                    <p className="mt-1 text-sm text-neutral-500">
                      {order.phone}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <p className="font-black text-neutral-900">
                        KSh {Number(order.total).toLocaleString()}
                      </p>

                      <p className="mt-1 text-xs text-neutral-500">
                        {new Date(order.created_at).toLocaleString()}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${
                        order.status === 'pending'
                          ? 'bg-amber-100 text-amber-800'
                          : order.status === 'confirmed'
                            ? 'bg-blue-100 text-blue-800'
                            : order.status === 'shipped'
                              ? 'bg-purple-100 text-purple-800'
                              : order.status === 'delivered'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {order.status}
                    </span>

                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${PAYMENT_CHIP[order.payment_status] || ''}`}>
                      {order.payment_method === 'mpesa' ? 'M-Pesa' : 'Pay on delivery'} · {order.payment_status}
                    </span>

                    {order.items.some((item) => ['awaiting_seller', 'ready_for_pickup'].includes(item.fulfilment_status)) && order.status !== 'cancelled' && <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-800">Collect from seller</span>}

                    <span className="text-neutral-400">
                      {isExpanded ? '▲' : '▼'}
                    </span>
                  </div>
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-neutral-200 bg-neutral-50 p-5 sm:p-6">
                  {canManage && <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-black text-neutral-900">
                      Order status
                    </p>

                    <p className="mt-1 text-xs text-neutral-500">
                      Collect pairs from sellers before marking shipped. Cancelling returns every pair to the stock it came from.
                    </p>
                  </div>

                  <select
                    value={order.status}
                    disabled={updatingOrder === order.id || order.status === 'cancelled'}
                    onChange={(e) =>
                      updateOrderStatus(order.id, e.target.value)
                    }
                    className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold outline-none transition focus:border-neutral-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>}
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div>
                      <h3 className="font-black text-neutral-900">
                        Customer details
                      </h3>

                      <div className="mt-3 space-y-2 text-sm text-neutral-600">
                        <p>
                          <span className="font-semibold">
                            Name:
                          </span>{' '}
                          {order.customer_name}
                        </p>

                        <p>
                          <span className="font-semibold">
                            Email:
                          </span>{' '}
                          {order.email || 'Not provided'}
                        </p>

                        <p>
                          <span className="font-semibold">
                            Phone:
                          </span>{' '}
                          {order.phone}
                        </p>

                        <p>
                          <span className="font-semibold">
                            Address:
                          </span>{' '}
                          {order.address}
                        </p>

                        <p><span className="font-semibold">Delivery area:</span> {order.delivery_zone_name || 'Not recorded'}</p>
                        <p><span className="font-semibold">Payment:</span> {order.payment_method === 'mpesa' ? 'M-Pesa' : 'Pay on delivery'} · {order.payment_status}{order.mpesa_receipt ? ` · Ref ${order.mpesa_receipt}` : ''}</p>
                        {order.status === 'cancelled' && order.payment_status === 'paid' && <p className="rounded-lg bg-red-50 p-2 font-semibold text-red-700">This cancelled order was paid. Refund the buyer.</p>}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-black text-neutral-900">
                        Order items
                      </h3>

                      <div className="mt-3 space-y-2">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-neutral-200 bg-white p-4"
                          >
                            <div className="flex justify-between gap-4">
                              <div>
                                <p className="font-bold text-neutral-900">
                                  {item.product_name}
                                </p>

                                <p className="mt-1 text-sm text-neutral-500">
                                  Size {item.size} · Qty {item.quantity}
                                </p>

                                <p className="mt-1 text-xs text-neutral-500">
                                  {item.seller_is_house ? 'From Asili stock' : <>From <b>{item.seller_name}</b>{item.seller_phone ? ` · ${item.seller_phone}` : ''}{item.seller_pickup ? ` · Pickup: ${item.seller_pickup}` : ''} · Pays seller KSh {Number(item.seller_price || 0).toLocaleString()}/pair</>}
                                </p>

                                {!item.seller_is_house && <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-bold">{FULFILMENT_LABEL[item.fulfilment_status] || item.fulfilment_status}</span>
                                  {canManage && order.status !== 'cancelled' && ['awaiting_seller', 'ready_for_pickup'].includes(item.fulfilment_status) && <button type="button" onClick={() => markCollected(item)} className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-bold text-white">Mark collected</button>}
                                </div>}
                              </div>

                              <p className="font-bold text-neutral-900">
                                KSh{' '}
                                {(
                                  Number(item.price) *
                                  item.quantity
                                ).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 flex justify-between border-t border-neutral-200 pt-4 text-sm text-neutral-600">
                        <span>Shoes</span>
                        <span>KSh {Number(order.subtotal ?? order.total).toLocaleString()}</span>
                      </div>
                      <div className="mt-1 flex justify-between text-sm text-neutral-600">
                        <span>Delivery</span>
                        <span>KSh {Number(order.delivery_fee || 0).toLocaleString()}</span>
                      </div>

                      <div className="mt-2 flex justify-between border-t border-neutral-200 pt-3">
                        <span className="font-black">
                          Total
                        </span>

                        <span className="font-black">
                          KSh {Number(order.total).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MessagesSection({ messages, loading, onReload }) {
  if (loading) {
    return (
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
          Management
        </p>

        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Messages
        </h1>

        <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
          <p className="text-sm text-neutral-500">
            Loading messages...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
            Management
          </p>

          <h1 className="mt-2 text-4xl font-black tracking-tight">
            Messages
          </h1>

          <p className="mt-2 text-sm text-neutral-500">
            {messages.length} message{messages.length === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          onClick={onReload}
          className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold transition hover:bg-neutral-50"
        >
          Refresh
        </button>
      </div>

      {messages.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
          <div className="text-5xl">💬</div>

          <h2 className="mt-5 text-xl font-black">
            No messages yet
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-500">
            Customer messages will appear here.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="font-black text-neutral-900">
                    {message.name}
                  </h2>

                  <p className="mt-1 text-sm text-neutral-500">
                    {message.email}
                  </p>
                </div>

                <p className="text-xs text-neutral-400">
                  {new Date(message.created_at).toLocaleString()}
                </p>
              </div>

              <div className="mt-5 rounded-2xl bg-neutral-50 p-4">
                <p className="whitespace-pre-wrap text-sm leading-6 text-neutral-700">
                  {message.message}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}



function DashboardSection({ dashboard, loading, onReload }) {
  if (loading || !dashboard) {
    return (
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
          Overview
        </p>

        <h1 className="mt-2 text-4xl font-black tracking-tight">
          Dashboard
        </h1>

        <div className="mt-8 rounded-3xl border border-neutral-200 bg-white p-12 text-center shadow-sm">
          <p className="text-sm text-neutral-500">
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  const { stats, recentOrders } = dashboard;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">
            Overview
          </p>

          <h1 className="mt-2 text-4xl font-black tracking-tight">
            Dashboard
          </h1>

          <p className="mt-2 text-sm text-neutral-500">
            Overview of your Asili Kicks store.
          </p>
        </div>

        <button
          type="button"
          onClick={onReload}
          className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold transition hover:bg-neutral-50"
        >
          Refresh
        </button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard
          icon="🛍️"
          label="Products"
          value={stats.totalProducts}
        />

        <DashboardCard
          icon="📦"
          label="Total Orders"
          value={stats.totalOrders}
        />

        <DashboardCard
          icon="⏳"
          label="Pending Orders"
          value={stats.pendingOrders}
        />

        <DashboardCard
          icon="💬"
          label="Messages"
          value={stats.totalMessages}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard icon="🏪" label="Active sellers" value={stats.activeSellers ?? 0} />
        <DashboardCard icon="📝" label="Seller applications" value={stats.pendingSellers ?? 0} />
        <DashboardCard icon="🔎" label="Shoes awaiting review" value={stats.pendingProducts ?? 0} />
        <DashboardCard icon="🛵" label="Pairs to collect from sellers" value={stats.pairsToCollect ?? 0} />
      </div>

      {stats.paidCancelledOrders > 0 && <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{stats.paidCancelledOrders} cancelled {stats.paidCancelledOrders === 1 ? 'order was' : 'orders were'} paid by M-Pesa. Check Orders and refund the buyer.</div>}

      <div className="mt-4 rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-bold text-neutral-500">
          Total Sales
        </p>

        <p className="mt-2 text-3xl font-black tracking-tight">
          KSh {Number(stats.totalSales).toLocaleString()}
        </p>

        <p className="mt-1 text-xs text-neutral-500">
          Cancelled orders are excluded.
        </p>
      </div>

      <div className="mt-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-black tracking-tight">
              Recent Orders
            </h2>

            <p className="mt-1 text-sm text-neutral-500">
              Your five most recent customer orders.
            </p>
          </div>
        </div>

        {recentOrders.length === 0 ? (
          <div className="mt-5 rounded-3xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-neutral-500">
              No orders yet.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {recentOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-black text-neutral-900">
                    Order #{order.id}
                  </p>

                  <p className="mt-1 text-sm text-neutral-600">
                    {order.customer_name}
                  </p>

                  <p className="mt-1 text-xs text-neutral-400">
                    {new Date(order.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <span className="font-black">
                    KSh {Number(order.total).toLocaleString()}
                  </span>

                  <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-bold capitalize">
                    {order.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardCard({ icon, label, value }) {
  return (
    <div className="ak-admin-stat rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm">
      <div className="text-3xl">{icon}</div>

      <p className="mt-5 text-sm font-bold text-neutral-500">
        {label}
      </p>

      <p className="mt-1 text-3xl font-black tracking-tight">
        {Number(value).toLocaleString()}
      </p>
    </div>
  );
}

const STAFF_PERMISSIONS = [
  ['dashboard.read', 'View dashboard'],
  ['products.read', 'View products'],
  ['products.manage', 'Manage products'],
  ['orders.read', 'View orders'],
  ['orders.manage', 'Update order status'],
  ['messages.read', 'View customer messages'],
  ['customers.read', 'View customer records'],
  ['staff.manage', 'Manage department staff'],
  ['sellers.manage', 'Approve & manage sellers'],
  ['settings.manage', 'Edit delivery zones & fees'],
];
const STAFF_DEPARTMENTS = ['operations', 'catalog', 'fulfilment', 'customer-care', 'marketing'];

function StaffSection({ account, staff, loading, form, setForm, edits, setEdits, onCreate, onSave, onReset, onReload, message, error, temporaryPassword }) {
  const admin = account?.role === 'admin';
  const managerDefaults = {
    operations: ['dashboard.read', 'products.read', 'products.manage', 'orders.read', 'orders.manage', 'messages.read', 'customers.read', 'staff.manage', 'sellers.manage', 'settings.manage'],
    catalog: ['dashboard.read', 'products.read', 'products.manage', 'sellers.manage', 'staff.manage'],
    fulfilment: ['dashboard.read', 'orders.read', 'orders.manage', 'staff.manage'],
    'customer-care': ['dashboard.read', 'orders.read', 'messages.read', 'customers.read', 'staff.manage'],
    marketing: ['dashboard.read', 'products.read', 'customers.read', 'staff.manage'],
  };
  const changeDepartment = (department) => setForm((current) => ({ ...current, department, ...(current.role === 'manager' ? { permissions: managerDefaults[department] } : {}) }));
  const changeRole = (role) => setForm((current) => ({ ...current, role, permissions: role === 'manager' ? managerDefaults[current.department] : ['dashboard.read', 'orders.read'] }));
  const toggleFormPermission = (permission) => setForm((current) => ({ ...current, permissions: current.permissions.includes(permission) ? current.permissions.filter((item) => item !== permission) : [...current.permissions, permission] }));
  const toggleEditPermission = (id, permission) => setEdits((current) => ({ ...current, [id]: { ...current[id], permissions: current[id].permissions.includes(permission) ? current[id].permissions.filter((item) => item !== permission) : [...current[id].permissions, permission] } }));
  return <section>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">People & access</p><h1 className="mt-2 text-4xl font-black tracking-tight">Staff accounts</h1><p className="mt-3 text-neutral-500">Add team members, assign department roles, and control what each account can access.</p></div><button onClick={onReload} className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm font-bold">Refresh team</button></div>
    {message && <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{message}</div>}
    {temporaryPassword && <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-5"><p className="text-sm font-bold text-amber-900">Temporary password — copy and share it securely now</p><code className="mt-3 block select-all break-all rounded-lg bg-white p-3 text-sm">{temporaryPassword}</code><p className="mt-2 text-xs text-amber-800">It is shown only this time. The team member must change it at their first sign in.</p></div>}
    {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
    <form onSubmit={onCreate} className="mb-8 rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-5"><p className="text-xs font-bold uppercase tracking-wider text-neutral-400">New account</p><h2 className="mt-1 text-xl font-black">Add a team member</h2></div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Full name<input required minLength="2" maxLength="160" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-normal" placeholder="Team member name"/></label><label className="text-sm font-bold">Email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-normal" placeholder="name@asilikicks.com"/></label>
        {admin && <label className="text-sm font-bold">Role<select value={form.role} onChange={(e) => changeRole(e.target.value)} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-normal"><option value="staff">Staff</option><option value="manager">Manager (2 positions)</option></select></label>}
        <label className="text-sm font-bold">Department<select value={form.department} disabled={!admin} onChange={(e) => changeDepartment(e.target.value)} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-normal">{STAFF_DEPARTMENTS.map((department) => <option key={department} value={department}>{department.replace('-', ' ')}</option>)}</select></label>
      </div>
      <div className="mt-6"><p className="text-sm font-bold">Permissions</p><p className="mt-1 text-xs text-neutral-500">Access is checked on the server for every request.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{STAFF_PERMISSIONS.map(([permission, label]) => <label key={permission} className="flex items-center gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-xs font-medium"><input type="checkbox" checked={form.permissions.includes(permission)} onChange={() => toggleFormPermission(permission)}/>{label}</label>)}</div></div>
      <button className="mt-6 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-bold text-white">Create account</button>
    </form>
    <div className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-xl font-black">Team access</h2><span className="text-xs text-neutral-500">{staff.length} accounts</span></div>
      {loading && <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading team…</p>}
      {!loading && staff.map((member) => { const edit = edits[member.id] || { role: member.role, department: member.department, permissions: member.permissions || [], isActive: member.isActive }; return <article key={member.id} className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-black">{member.name}</h3><p className="mt-1 text-sm text-neutral-500">{member.email}</p><p className="mt-1 text-xs capitalize text-neutral-400">{member.role} · {member.department.replace('-', ' ')}</p></div><div className="flex gap-2"><button onClick={() => onReset(member)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-bold">Reset password</button><button onClick={() => onSave(member.id)} className="rounded-lg bg-neutral-950 px-3 py-2 text-xs font-bold text-white">Save access</button></div></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="text-xs font-bold">Role<select disabled={!admin} value={edit.role} onChange={(e) => setEdits({ ...edits, [member.id]: { ...edit, role: e.target.value } })} className="mt-1 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"><option value="staff">Staff</option><option value="manager">Manager</option></select></label><label className="text-xs font-bold">Department<select disabled={!admin} value={edit.department} onChange={(e) => setEdits({ ...edits, [member.id]: { ...edit, department: e.target.value } })} className="mt-1 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs">{STAFF_DEPARTMENTS.map((department) => <option key={department} value={department}>{department.replace('-', ' ')}</option>)}</select></label><label className="flex items-center gap-2 pt-5 text-xs font-bold"><input type="checkbox" checked={edit.isActive} onChange={(e) => setEdits({ ...edits, [member.id]: { ...edit, isActive: e.target.checked } })}/> Account active</label></div>
        <details className="mt-4"><summary className="cursor-pointer text-xs font-bold text-neutral-600">Permissions ({edit.permissions.length})</summary><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{STAFF_PERMISSIONS.map(([permission, label]) => <label key={permission} className="flex items-center gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-xs"><input type="checkbox" checked={edit.permissions.includes(permission)} onChange={() => toggleEditPermission(member.id, permission)}/>{label}</label>)}</div></details>
      </article>; })}
      {!loading && staff.length === 0 && <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-500">No staff accounts have been added.</p>}
    </div>
  </section>;
}

function CustomersSection({ token }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [record, setRecord] = useState(null);
  useEffect(() => {
    fetch(`${API_URL}/api/admin/customers?limit=100`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => { const data = await res.json(); if (!res.ok) throw new Error(data.message || 'Could not load customers.'); return data; })
      .then((data) => setCustomers(data.customers || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);
  async function showCustomer(customer) {
    setSelected(customer.id); setRecord(null);
    try { const res = await fetch(`${API_URL}/api/admin/customers/${customer.id}`, { headers: { Authorization: `Bearer ${token}` } }); const data = await res.json(); if (!res.ok) throw new Error(data.message); setRecord(data); }
    catch (err) { setError(err.message || 'Could not load customer activity.'); }
  }
  return <section><p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Relationships</p><h1 className="mt-2 text-4xl font-black tracking-tight">Customers</h1><p className="mt-3 text-neutral-500">Registered buyers, their order history, and product views.</p>{error && <p className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}{loading ? <p className="mt-8 rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading customer records…</p> : <div className="mt-7 space-y-3">{customers.map((customer) => <article key={customer.id} className="rounded-2xl border border-neutral-200 bg-white p-5"><button onClick={() => showCustomer(customer)} className="flex w-full flex-wrap items-center justify-between gap-4 text-left"><div><b className="text-sm">{customer.full_name}</b><p className="mt-1 text-xs text-neutral-500">{customer.email} {customer.phone ? `· ${customer.phone}` : ''}</p></div><div className="flex gap-5 text-right text-xs"><span><b className="block">{customer.order_count}</b>orders</span><span><b className="block">{customer.view_count}</b>views</span><span><b className="block">KSh {Number(customer.lifetime_value).toLocaleString()}</b>lifetime spend</span></div></button>{selected === customer.id && record && <div className="mt-5 grid gap-6 border-t border-neutral-100 pt-5 md:grid-cols-2"><div><h3 className="font-bold">Recent orders</h3>{record.orders.length ? record.orders.slice(0, 5).map((order) => <p key={order.id} className="mt-2 text-xs text-neutral-600">#{order.id} · {order.status} · KSh {Number(order.total).toLocaleString()}</p>) : <p className="mt-2 text-xs text-neutral-400">No registered orders yet.</p>}</div><div><h3 className="font-bold">Recently viewed shoes</h3>{record.recentlyViewed.length ? record.recentlyViewed.slice(0, 8).map((view) => <p key={view.product_id} className="mt-2 text-xs text-neutral-600">{view.name} · {new Date(view.viewed_at).toLocaleDateString()}</p>) : <p className="mt-2 text-xs text-neutral-400">No recorded shoe views yet.</p>}</div></div>}</article>)}{customers.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Customer accounts appear here after registration.</p>}</div>}</section>;
}

const SELLER_CHIP = { pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-800', suspended: 'bg-red-100 text-red-700', rejected: 'bg-neutral-200 text-neutral-600' };

function SellersSection() {
  const [sellers, setSellers] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [openId, setOpenId] = useState(null);
  const [stock, setStock] = useState({});
  const load = React.useCallback(() => adminRequest(`/api/admin/sellers${filter ? `?status=${filter}` : ''}`).then((data) => setSellers(data.sellers)).catch((err) => setError(err.message)), [filter]);
  useEffect(() => { load(); }, [load]);
  async function act(seller, body, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(''); setNotice('');
    try { const data = await adminRequest(`/api/admin/sellers/${seller.id}`, { method: 'PATCH', body }); setNotice(data.message); load(); }
    catch (err) { setError(err.message); }
  }
  async function payout(seller) {
    const reference = window.prompt(`Record a payout of KSh ${Number(seller.payout_due).toLocaleString()} to ${seller.business_name} (M-Pesa ${seller.mpesa_number || 'number not set'}). Enter the M-Pesa transaction code:`, '');
    if (reference === null) return;
    try { const data = await adminRequest(`/api/admin/sellers/${seller.id}/payouts`, { method: 'POST', body: { reference } }); setNotice(data.message); load(); }
    catch (err) { setError(err.message); }
  }
  async function toggle(seller) {
    if (openId === seller.id) return setOpenId(null);
    setOpenId(seller.id);
    try { const data = await adminRequest(`/api/admin/sellers/${seller.id}/stock`); setStock((current) => ({ ...current, [seller.id]: data.stock })); }
    catch (err) { setError(err.message); }
  }
  return <section>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Marketplace</p><h1 className="mt-2 text-4xl font-black tracking-tight">Sellers</h1><p className="mt-3 max-w-2xl text-neutral-500">Approve shoe sellers, see their stock, and record payouts. Approved sellers’ pairs are sold automatically when Asili’s own stock runs out. Sellers apply at <b>/seller</b>.</p></div>
      <div className="flex gap-2"><select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm font-bold"><option value="">All sellers</option><option value="pending">Applications</option><option value="approved">Approved</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option></select><button onClick={load} className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-bold">Refresh</button></div></div>
    {notice && <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</div>}
    {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
    {!sellers && <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">Loading sellers…</p>}
    <div className="space-y-3">{(sellers || []).map((seller) => <article key={seller.id} className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-black">{seller.business_name}</h3>{seller.is_house ? <span className="rounded-full bg-[#d4ef63] px-3 py-1 text-xs font-bold">Asili’s own stock</span> : <span className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${SELLER_CHIP[seller.status]}`}>{seller.status}</span>}</div>
          {!seller.is_house && <p className="mt-1 text-sm text-neutral-500">{seller.contact_name} · {seller.email} · {seller.phone}</p>}
          {!seller.is_house && <p className="mt-1 text-xs text-neutral-400">Pickup: {seller.pickup_location || '—'} · Payouts to M-Pesa {seller.mpesa_number || '—'} · Applied {new Date(seller.created_at).toLocaleDateString()}</p>}
        </div>
        <div className="flex flex-wrap gap-4 text-right text-xs"><span><b className="block text-base">{seller.pairs_listed}</b>pairs in stock</span><span><b className="block text-base">{seller.pairs_sold}</b>sold</span><span><b className="block text-base">{seller.pairs_to_collect}</b>to collect</span>{!seller.is_house && <span><b className="block text-base">KSh {Number(seller.payout_due).toLocaleString()}</b>payout due</span>}</div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => toggle(seller)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-bold">{openId === seller.id ? 'Hide stock' : 'View stock'}</button>
        {!seller.is_house && seller.status === 'pending' && <><button onClick={() => act(seller, { status: 'approved' })} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Approve seller</button><button onClick={() => act(seller, { status: 'rejected' }, `Reject ${seller.business_name}?`)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600">Reject</button></>}
        {!seller.is_house && seller.status === 'approved' && <button onClick={() => act(seller, { status: 'suspended' }, `Suspend ${seller.business_name}? Their stock is removed from the store and they are signed out. Pairs already sold still need collecting.`)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-600">Suspend</button>}
        {!seller.is_house && ['suspended', 'rejected'].includes(seller.status) && <button onClick={() => act(seller, { status: 'approved' })} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-bold">Re-approve</button>}
        {!seller.is_house && Number(seller.payout_due) > 0 && <button onClick={() => payout(seller)} className="rounded-lg bg-neutral-950 px-3 py-2 text-xs font-bold text-white">Record payout</button>}
      </div>
      {openId === seller.id && <div className="mt-4 border-t border-neutral-100 pt-4">{!stock[seller.id] ? <p className="text-xs text-neutral-400">Loading…</p> : stock[seller.id].length === 0 ? <p className="text-xs text-neutral-400">No stock listed yet.</p> : <div className="space-y-2">{stock[seller.id].map((row) => <div key={row.product_id} className="rounded-xl bg-neutral-50 p-3 text-xs"><b className="text-sm">{row.name}</b>{row.product_status !== 'active' && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">{row.product_status}</span>}<p className="mt-1 text-neutral-500">{seller.is_house ? `Sells at KSh ${Number(row.price).toLocaleString()}` : `Seller price KSh ${Number(row.seller_price || 0).toLocaleString()} · Asili price KSh ${Number(row.price).toLocaleString()}`} · {row.pairs} pairs</p><p className="mt-1 text-neutral-600">{Object.entries(row.sizes).map(([size, qty]) => `${size}: ${qty}`).join(' · ')}</p></div>)}</div>}</div>}
    </article>)}</div>
    {sellers && sellers.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">No sellers in this list.</p>}
  </section>;
}

function ZonesSection() {
  const [zones, setZones] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const blank = { name: '', description: '', fee: '', eta: '', isActive: true, sortOrder: 0 };
  const [form, setForm] = useState(blank);
  const load = React.useCallback(() => adminRequest('/api/admin/delivery-zones').then((data) => {
    setZones(data.zones);
    setDrafts(Object.fromEntries(data.zones.map((zone) => [zone.id, { name: zone.name, description: zone.description || '', fee: zone.fee, eta: zone.eta || '', isActive: zone.is_active, sortOrder: zone.sort_order }])));
  }).catch((err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);
  async function save(id) {
    setError(''); setNotice('');
    try { const data = await adminRequest(`/api/admin/delivery-zones/${id}`, { method: 'PUT', body: { ...drafts[id], fee: Number(drafts[id].fee), sortOrder: Number(drafts[id].sortOrder) } }); setNotice(data.message); load(); }
    catch (err) { setError(err.message); }
  }
  async function create(e) {
    e.preventDefault(); setError(''); setNotice('');
    try { const data = await adminRequest('/api/admin/delivery-zones', { method: 'POST', body: { ...form, fee: Number(form.fee), sortOrder: Number(form.sortOrder) || Math.max(0, ...(zones || []).map((zone) => zone.sort_order)) + 1 } }); setNotice(data.message); setForm(blank); load(); }
    catch (err) { setError(err.message); }
  }
  const cell = 'w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm';
  const edit = (id, key, value) => setDrafts({ ...drafts, [id]: { ...drafts[id], [key]: value } });
  return <section>
    <p className="text-xs font-bold uppercase tracking-[0.25em] text-neutral-500">Settings</p><h1 className="mt-2 text-4xl font-black tracking-tight">Delivery zones</h1>
    <p className="mt-3 max-w-2xl text-neutral-500">Buyers choose one of these areas at checkout and pay its fee. The starting fees are examples — set your real prices.</p>
    {notice && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{notice}</div>}
    {error && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
    <div className="mt-6 space-y-3">{(zones || []).map((zone) => { const d = drafts[zone.id] || {}; return <div key={zone.id} className="grid gap-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm md:grid-cols-[1.2fr_2fr_0.8fr_1fr_0.5fr_auto_auto] md:items-end">
      <label className="text-xs font-bold">Area<input className={cell} value={d.name} onChange={(e) => edit(zone.id, 'name', e.target.value)}/></label>
      <label className="text-xs font-bold">Places covered<input className={cell} value={d.description} onChange={(e) => edit(zone.id, 'description', e.target.value)}/></label>
      <label className="text-xs font-bold">Fee (KSh)<input type="number" min="0" className={cell} value={d.fee} onChange={(e) => edit(zone.id, 'fee', e.target.value)}/></label>
      <label className="text-xs font-bold">Delivery time<input className={cell} value={d.eta} onChange={(e) => edit(zone.id, 'eta', e.target.value)}/></label>
      <label className="text-xs font-bold">Order<input type="number" className={cell} value={d.sortOrder} onChange={(e) => edit(zone.id, 'sortOrder', e.target.value)}/></label>
      <label className="flex items-center gap-2 pb-2 text-xs font-bold"><input type="checkbox" checked={d.isActive} onChange={(e) => edit(zone.id, 'isActive', e.target.checked)}/>Active</label>
      <button onClick={() => save(zone.id)} className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-bold text-white">Save</button>
    </div>; })}</div>
    <form onSubmit={create} className="mt-8 grid gap-3 rounded-2xl border border-dashed border-neutral-300 bg-white p-4 md:grid-cols-[1.2fr_2fr_0.8fr_1fr_auto] md:items-end">
      <label className="text-xs font-bold">New area<input required className={cell} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Nakuru town"/></label>
      <label className="text-xs font-bold">Places covered<input className={cell} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></label>
      <label className="text-xs font-bold">Fee (KSh)<input required type="number" min="0" className={cell} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })}/></label>
      <label className="text-xs font-bold">Delivery time<input className={cell} value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} placeholder="1–2 days"/></label>
      <button className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-bold text-white">Add zone</button>
    </form>
  </section>;
}

function ChangePasswordGate({ token, name, onDone }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit(e) {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.message || 'Could not change password.');
      onDone();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  return <div className="flex min-h-screen items-center justify-center bg-neutral-950 px-5 py-10"><form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">Secure your account</p><h1 className="mt-3 text-3xl font-black">Welcome, {name}</h1><p className="mt-3 text-sm leading-6 text-neutral-500">Set a new password before opening your staff workspace. Use at least 12 characters.</p><label className="mt-6 block text-sm font-bold">Temporary password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"/></label><label className="mt-4 block text-sm font-bold">New password<input required minLength="12" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"/></label>{error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}<button disabled={saving} className="mt-6 w-full rounded-xl bg-neutral-950 px-5 py-3.5 text-sm font-bold text-white">{saving ? 'Saving…' : 'Change password and sign in again'}</button></form></div>;
}
