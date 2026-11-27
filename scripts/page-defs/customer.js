'use strict';

module.exports = {
  index: `
App.boot({ role: 'customer', page: 'index', init: async () => {
  let products = [];
  const cart = new Map();
  try {
    const payload = await API.get('/catalog/products');
    products = (payload.products || []).filter(product => product.is_available && !product.is_archived);
  } catch (error) {
    UI.setMain('<div class="alert danger">Unable to load products: ' + UI.esc(error.message) + '</div>');
    return;
  }

  function render() {
    const cards = products.map(product => \`
      <div class="card product-card">
        <div class="product-art">💧</div>
        <div class="name">\${UI.esc(product.name)}</div>
        <div class="desc">\${UI.esc(product.description || product.category)}</div>
        <div class="spread"><span class="price">\${UI.money(product.price)}</span><span class="tiny muted">\${UI.esc(product.unit)}</span></div>
        <button class="btn primary block" data-add="\${product.id}">Add to cart</button>
      </div>\`).join('');
    const items = Array.from(cart.entries()).map(([id, quantity]) => {
      const product = products.find(item => item.id === id);
      if (!product) return '';
      return \`<div class="cart-line">
        <div><strong>\${UI.esc(product.name)}</strong><div class="tiny muted">\${UI.money(product.price)} / \${UI.esc(product.unit)}</div></div>
        <div class="qty-control"><button data-minus="\${id}">−</button><span>\${quantity}</span><button data-plus="\${id}">+</button></div>
        <strong>\${UI.money(product.price * quantity)}</strong>
        <button class="btn small danger" data-remove="\${id}">Remove</button>
      </div>\`;
    }).join('');
    const total = Array.from(cart.entries()).reduce((sum, [id, quantity]) => {
      const product = products.find(item => item.id === id);
      return sum + (product ? Number(product.price) * quantity : 0);
    }, 0);
    UI.setMain(\`
      <section class="hero">
        <div><h1>Fresh water, delivered on your schedule.</h1>
          <p>Choose from our available water products, add them to your cart and choose rush or scheduled delivery at checkout. Payment is collected on delivery (COD).</p></div>
        <div class="hero-art">💧</div>
      </section>
      <div class="page-header"><div><h1>Available products</h1><p>Prices shown are per unit. Stock is updated in real time from the station inventory.</p></div></div>
      <div class="grid cols-3 mb-2">\${cards || UI.empty('No products available', 'Please check back soon.')}</div>
      <div class="card" id="cart-card">
        <div class="card-head"><h2>Your cart</h2><span class="badge primary">\${cart.size} item(s)</span></div>
        \${items || UI.empty('Your cart is empty', 'Add a product above to get started.', '🛒')}
        <div class="spread mt-2"><div><span class="muted">Total payable (COD)</span><div style="font-size:24px;font-weight:800">\${UI.money(total)}</div></div>
          <button class="btn primary" id="checkout" \${cart.size ? '' : 'disabled'}>Confirm order</button></div>
      </div>\`);

    document.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.add; cart.set(id, (cart.get(id) || 0) + 1); render();
    }));
    document.querySelectorAll('[data-plus]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.plus; cart.set(id, (cart.get(id) || 0) + 1); render();
    }));
    document.querySelectorAll('[data-minus]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.minus; const next = (cart.get(id) || 0) - 1;
      if (next <= 0) cart.delete(id); else cart.set(id, next); render();
    }));
    document.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => {
      cart.delete(button.dataset.remove); render();
    }));
    const checkout = document.getElementById('checkout');
    if (checkout) checkout.addEventListener('click', () => checkoutModal(total));
  }

  function checkoutModal(total) {
    const today = new Date().toISOString().slice(0, 10);
    UI.modal({
      title: 'Confirm your order',
      confirmLabel: 'Place order',
      content: \`
        <div class="stack">
          <div class="alert info">Payment method: <strong>Cash on Delivery (COD)</strong>. Total payable: <strong>\${UI.money(total)}</strong></div>
          <label class="field">Delivery type
            <select name="deliveryType" id="delivery-type" required>
              <option value="rush">Rush order — priority delivery</option>
              <option value="scheduled">Scheduled order — choose date & time</option>
            </select>
          </label>
          <div class="form-grid hidden" id="schedule-fields">
            <label class="field">Delivery date<input type="date" name="scheduledDate" min="\${today}"></label>
            <label class="field">Delivery time<input type="time" name="scheduledTime"></label>
          </div>
          <label class="field">Special instructions<textarea name="instructions" maxlength="500" placeholder="Landmark, gate code, preferred contact time..."></textarea></label>
        </div>\`,
      onConfirm: async (form) => {
        const deliveryType = form.deliveryType.value;
        const scheduledDate = form.scheduledDate ? form.scheduledDate.value : '';
        const scheduledTime = form.scheduledTime ? form.scheduledTime.value : '';
        if (deliveryType === 'scheduled' && (!scheduledDate || !scheduledTime)) throw new Error('Choose a date and time for scheduled delivery.');
        const items = Array.from(cart.entries()).map(([productId, quantity]) => ({ productId, quantity }));
        const result = await API.post('/orders', {
          customerId: App.user.id, deliveryType, items,
          instructions: form.instructions.value.trim() || null,
          scheduledDate: scheduledDate || null, scheduledTime: scheduledTime || null
        });
        UI.toast('Order placed: ' + result.order.orderNumber, 'success');
        cart.clear();
        window.location.replace('/customer/tracking.html?ref=' + encodeURIComponent(result.order.orderNumber));
      }
    });
    const select = document.getElementById('delivery-type');
    const fields = document.getElementById('schedule-fields');
    if (select && fields) {
      select.addEventListener('change', () => {
        fields.classList.toggle('hidden', select.value !== 'scheduled');
        const dateInput = fields.querySelector('input[type=date]');
        const timeInput = fields.querySelector('input[type=time]');
        if (select.value === 'scheduled') { dateInput.required = true; timeInput.required = true; }
        else { dateInput.required = false; timeInput.required = false; }
      });
    }
  }

  render();
} });
`,

  dashboard: `
function trackingCard(order) {
  const steps = ['order_received','preparing','assigned','out_for_delivery','delivered'];
  const current = steps.indexOf(order.status);
  const rider = order.delivery && order.delivery.rider ? order.delivery.rider.full_name : 'Not assigned yet';
  return \`<div class="stack">
    <div class="spread"><strong>\${UI.esc(order.order_number)}</strong>\${UI.badge(order.status)}</div>
    <div class="small muted">\${UI.esc(order.delivery_type)} delivery · \${UI.money(order.total_amount)} · COD \${UI.badge(order.cod_status)}</div>
    <div class="row">\${steps.map((step, index) => '<span class="badge ' + (index <= current ? 'success' : '') + '">' + (index + 1) + '</span>').join('')}</div>
    <div class="small">Rider: <strong>\${UI.esc(rider)}</strong></div>
    <a class="btn primary block" href="/customer/tracking.html?ref=\${encodeURIComponent(order.order_number)}">Open live tracking</a>
  </div>\`;
}

App.boot({ role: 'customer', page: 'dashboard', init: async (user) => {
  const payload = await API.get('/orders/mine');
  const orders = payload.orders || [];
  const active = orders.filter(order => !['delivered', 'cancelled', 'rejected'].includes(order.status));
  const delivered = orders.filter(order => order.status === 'delivered');
  const spent = delivered.reduce((sum, order) => sum + Number(order.total_amount), 0);
  const latest = orders.slice(0, 5);
  UI.setMain(\`
    <section class="hero">
      <div><h1>Hello, \${UI.esc(user.fullName)} 👋</h1><p>Track your water orders, make new reservations and review your delivery history — all in one place.</p>
        <div class="row mt-2"><a class="btn primary" href="/customer/index.html">Order water</a><a class="btn" href="/customer/tracking.html">Track delivery</a></div></div>
      <div class="hero-art">🚰</div>
    </section>
    <div class="grid cols-4 mb-2">
      \${UI.statCard('Total orders', orders.length, 'All time')}
      \${UI.statCard('Active orders', active.length, 'In progress', 'teal')}
      \${UI.statCard('Delivered', delivered.length, 'Completed orders', 'teal')}
      \${UI.statCard('Total spent', UI.money(spent), 'COD purchases')}
    </div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Recent orders</h2><a class="small" href="/customer/orders.html">View all</a></div>
        \${UI.table([
          { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
          { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
          { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
          { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
        ], latest, { emptyTitle: 'No orders yet', emptyMessage: 'Place your first water order to see it here.' })}
      </div>
      <div class="card"><div class="card-head"><h2>Current delivery</h2></div>
        \${active.length ? trackingCard(active[0]) : UI.empty('No active delivery', 'Your active orders will appear here.', '🚚')}
      </div>
    </div>\`);
}
`,

  orders: `
App.boot({ role: 'customer', page: 'orders', init: async () => {
  let orders = [];
  try { orders = (await API.get('/orders/mine')).orders || []; }
  catch (error) { UI.setMain('<div class="alert danger">' + UI.esc(error.message) + '</div>'); return; }
  function render(filtered) {
    UI.setMain(\`
      <div class="page-header"><div><h1>My orders</h1><p>Review all orders, payment status and delivery progress.</p></div>
        <div class="header-actions"><a class="btn primary" href="/customer/index.html">＋ New order</a></div></div>
      <div class="card mb-2"><div class="row">
        <input id="search" placeholder="Search order number or date" style="max-width:320px">
        <select id="status-filter" style="max-width:220px"><option value="">All statuses</option>
          \${['order_received','preparing','assigned','out_for_delivery','delivered','cancelled','rejected'].map(status => '<option value="' + status + '">' + status.replace(/_/g,' ') + '</option>').join('')}
        </select></div></div>
      <div class="card">\${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
        { key: 'created_at', label: 'Placed', render: row => UI.date(row.created_at, true) },
        { key: 'delivery_type', label: 'Type', render: row => row.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'items', label: 'Items', render: row => (row.items || []).reduce((sum, item) => sum + Number(item.quantity), 0) + ' pcs' },
        { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
        { key: 'cod_status', label: 'COD', render: row => UI.badge(row.cod_status) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'actions', label: '', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button><a class="btn small primary" href="/customer/tracking.html?ref=' + encodeURIComponent(row.order_number) + '">Track</a>' }
      ], filtered, { emptyTitle: 'No orders found', emptyMessage: 'Try a different filter or place a new order.' })}</div>\`);
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const order = orders.find(item => item.id === button.dataset.view);
      viewOrder(order);
    }));
  }
  function viewOrder(order) {
    UI.modal({
      title: 'Order ' + order.order_number, showConfirm: false, cancelLabel: 'Close', large: true,
      content: \`<div class="stack">
        <div class="row">\${UI.badge(order.status)} \${UI.badge(order.cod_status)} \${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
        <div class="small muted">Placed \${UI.date(order.created_at, true)} · Delivery address: \${UI.esc(order.customer && order.customer.address)}</div>
        \${UI.table([
          { key: 'name', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'quantity', label: 'Qty' },
          { key: 'unit_price', label: 'Unit price', render: row => UI.money(row.unit_price) },
          { key: 'line_total', label: 'Line total', render: row => UI.money(row.line_total) }
        ], order.items || [])}
        <div class="spread"><strong>Total</strong><strong>\${UI.money(order.total_amount)}</strong></div>
        \${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
        \${order.delivery && order.delivery.rider ? '<div class="small">Rider: <strong>' + UI.esc(order.delivery.rider.full_name) + '</strong> · ' + UI.esc(order.delivery.rider.phone || '') + '</div>' : ''}
      </div>\`
    });
  }
  render(orders);
  document.getElementById('search').addEventListener('input', (event) => apply(event));
  document.getElementById('status-filter').addEventListener('change', () => apply());
  function apply() {
    const search = document.getElementById('search').value.toLowerCase();
    const status = document.getElementById('status-filter').value;
    render(orders.filter(order => (!status || order.status === status) &&
      (!search || order.order_number.toLowerCase().includes(search) || UI.date(order.created_at).toLowerCase().includes(search))));
  }
}
`,

  tracking: `
App.boot({ role: 'customer', page: 'tracking', init: async () => {
  const params = new URLSearchParams(location.search);
  let reference = params.get('ref') || '';
  const steps = [
    ['order_received', 'Order Received', 'Your order is recorded in our system.'],
    ['preparing', 'Preparing Order', 'The station is preparing your water order.'],
    ['assigned', 'Assigned to Rider', 'A rider has been assigned to your delivery.'],
    ['out_for_delivery', 'Out for Delivery', 'Your rider is on the way.'],
    ['delivered', 'Delivered', 'Your order has been delivered. Thank you!']
  ];
  async function load() {
    if (!reference) {
      const orders = (await API.get('/orders/mine')).orders || [];
      if (!orders.length) {
        UI.setMain('<div class="page-header"><h1>Delivery tracking</h1></div>' + UI.empty('No orders to track', 'Place an order first, then come back here.', '◎'));
        return;
      }
      reference = orders[0].order_number;
    }
    let order;
    try { order = (await API.get('/orders/track/' + encodeURIComponent(reference))).order; }
    catch (error) {
      UI.setMain('<div class="page-header"><h1>Delivery tracking</h1></div><div class="alert danger">' + UI.esc(error.message) + '</div>');
      return;
    }
    const currentIndex = steps.findIndex(step => step[0] === order.status);
    const rider = order.delivery && order.delivery.rider;
    const history = order.history || [];
    UI.setMain(\`
      <div class="page-header"><div><h1>Delivery tracking</h1><p>Live status for order <strong>\${UI.esc(order.order_number)}</strong>. Updates automatically.</p></div>
        <div class="header-actions"><a class="btn" href="/customer/orders.html">All orders</a></div></div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><h2>Current status</h2>\${UI.badge(order.status)}</div>
          <ul class="timeline">\${steps.map((step, index) => {
            const state = currentIndex >= index ? (index === currentIndex ? 'current' : 'done') : '';
            const event = history.find(item => item.status === step[0]);
            return \`<li class="\${state}"><span class="dot">\${index + 1}</span>
              <div><div class="step-title">\${step[1]}</div><div class="step-meta">\${step[2]}</div>
              \${event ? '<div class="tiny muted">' + UI.date(event.created_at, true) + '</div>' : ''}</div></li>\`;
          }).join('')}</ul>
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h2>Order details</h2></div>
            <div class="stack small">
              <div class="spread"><span class="muted">Order number</span><strong>\${UI.esc(order.order_number)}</strong></div>
              <div class="spread"><span class="muted">Delivery type</span>\${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
              \${order.scheduled_date ? '<div class="spread"><span class="muted">Schedule</span><strong>' + UI.esc(order.scheduled_date) + ' ' + UI.esc(order.scheduled_time || '') + '</strong></div>' : ''}
              <div class="spread"><span class="muted">Total (COD)</span><strong>\${UI.money(order.total_amount)}</strong></div>
              <div class="spread"><span class="muted">Payment</span>\${UI.badge(order.cod_status)}</div>
              <div class="spread"><span class="muted">Address</span><span class="right">\${UI.esc(order.customer && order.customer.address)}</span></div>
              \${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
            </div>
          </div>
          <div class="card"><div class="card-head"><h2>Rider information</h2></div>
            \${rider ? '<div class="stack small"><div class="spread"><span class="muted">Name</span><strong>' + UI.esc(rider.full_name) + '</strong></div><div class="spread"><span class="muted">Contact</span><strong>' + UI.esc(rider.phone || '—') + '</strong></div><div class="spread"><span class="muted">Assigned</span><span>' + UI.date(order.delivery.assigned_at, true) + '</span></div></div>'
              : UI.empty('No rider assigned yet', 'You will see rider details here once assigned.')}
          </div>
          \${order.status === 'delivered' ? '<a class="btn teal block" href="/customer/feedback.html?order=' + order.id + '">Rate this delivery</a>' : ''}
        </div>
      </div>\`);
  }
  load();
  App.watch(20000, load);
}
`,

  reservations: `
App.boot({ role: 'customer', page: 'reservations', init: async () => {
  const orders = (await API.get('/orders/mine')).orders || [];
  const rows = orders.filter(order => order.delivery_type === 'scheduled');
  UI.setMain(\`
    <div class="page-header"><div><h1>Reservations</h1><p>Scheduled delivery requests and owner review decisions.</p></div>
      <div class="header-actions"><a class="btn primary" href="/customer/index.html">＋ New scheduled order</a></div></div>
    <div class="card">\${UI.table([
      { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
      { key: 'scheduled_date', label: 'Requested date' },
      { key: 'scheduled_time', label: 'Time' },
      { key: 'reservation_status', label: 'Review', render: row => UI.badge(row.reservation_status || 'pending') },
      { key: 'status', label: 'Delivery status', render: row => UI.badge(row.status) },
      { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
      { key: 'actions', label: '', actions: true, render: row => UI.esc(row.reservation && row.reservation.notes ? row.reservation.notes.slice(0, 60) : '') }
    ], rows, { emptyTitle: 'No reservations yet', emptyMessage: 'Choose scheduled delivery when ordering water.' })}</div>
    <div class="alert info mt-2">Need to change a schedule? Contact the station. The owner can approve, reject or reschedule a request from the Orders module.</div>\`);
}
`,

  feedback: `
App.boot({ role: 'customer', page: 'feedback', init: async () => {
  let orders = [];
  let rows = [];
  async function load() {
    orders = (await API.get('/orders/mine')).orders || [];
    rows = (await API.get('/feedback/mine')).feedback || [];
    const delivered = orders.filter(order => order.status === 'delivered');
    const params = new URLSearchParams(location.search);
    const preselect = params.get('order') || '';
    UI.setMain(\`
      <div class="page-header"><div><h1>Ratings & feedback</h1><p>Rate completed deliveries, send complaints or share suggestions.</p></div></div>
      <div class="grid cols-2">
        <div class="card"><div class="card-head"><h2>Send feedback</h2></div>
          <form id="feedback-form" class="stack" novalidate>
            <label class="field">Completed order
              <select name="orderId" required><option value="">Select a delivered order</option>
                \${delivered.map(order => '<option value="' + order.id + '" ' + (order.id === preselect ? 'selected' : '') + '>' + UI.esc(order.order_number) + ' — ' + UI.date(order.created_at) + '</option>').join('')}
              </select></label>
            <label class="field">Type<select name="type" required><option value="feedback">Feedback</option><option value="complaint">Complaint</option><option value="suggestion">Suggestion</option></select></label>
            <label class="field">Rating<select name="rating" required><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
            <label class="field">Satisfaction<select name="satisfaction"><option value="very_satisfied">Very satisfied</option><option value="satisfied">Satisfied</option><option value="neutral">Neutral</option><option value="dissatisfied">Dissatisfied</option></select></label>
            <label class="field">Comments<textarea name="comment" required minlength="3" maxlength="1000"></textarea></label>
            <div class="field-error" id="feedback-error"></div>
            <button class="btn primary" type="submit">Submit feedback</button>
          </form>
        </div>
        <div class="card"><div class="card-head"><h2>Your submissions</h2></div>
          \${UI.table([
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'type', label: 'Type', render: row => UI.esc(row.type) },
            { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
            { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 80)) },
            { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
          ], rows, { emptyTitle: 'Nothing submitted yet', emptyMessage: 'Your feedback history will appear here.' })}
        </div>
      </div>\`);
    document.getElementById('feedback-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const error = document.getElementById('feedback-error'); error.textContent = '';
      try {
        await API.post('/feedback', {
          orderId: form.orderId.value, type: form.type.value, rating: Number(form.rating.value),
          satisfaction: form.satisfaction.value, comment: form.comment.value.trim()
        });
        UI.toast('Thank you for your feedback!', 'success');
        load();
      } catch (err) { error.textContent = err.message; }
    });
  }
  await load();
}
`,

  profile: `
App.boot({ role: 'customer', page: 'profile', init: async (user) => {
  const profile = (await API.get('/auth/profile')).profile || {};
  UI.setMain(\`
    <div class="page-header"><div><h1>My profile</h1><p>Manage your personal details and password.</p></div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Contact details</h2></div>
        <form id="profile-form" class="stack" novalidate>
          <label class="field">Full name<input name="fullName" value="\${UI.esc(profile.full_name || user.fullName)}" required minlength="2"></label>
          <label class="field">Contact number<input name="phone" value="\${UI.esc(profile.phone || '')}" required pattern="[0-9+\\-\\s()]{7,20}"></label>
          <label class="field">Email<input value="\${UI.esc(user.email)}" disabled></label>
          <label class="field">Delivery address<textarea name="address" required minlength="5">\${UI.esc(profile.address || '')}</textarea></label>
          <button class="btn primary" type="submit">Save changes</button>
        </form>
      </div>
      <div class="card"><div class="card-head"><h2>Security</h2></div>
        <form id="password-form" class="stack" novalidate>
          <div class="alert info">Use a password of at least 8 characters. Never share your login details.</div>
          <label class="field">New password<input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></label>
          <label class="field">Confirm new password<input name="confirm" type="password" minlength="8" required autocomplete="new-password"></label>
          <div class="field-error" id="password-error"></div>
          <button class="btn" type="submit">Change password</button>
        </form>
        <div class="mt-3"><button class="btn" id="logout">Log out</button></div>
      </div>
    </div>\`);
  document.getElementById('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try {
      await API.patch('/auth/profile', { fullName: form.fullName.value, phone: form.phone.value, address: form.address.value });
      UI.toast('Profile updated.', 'success');
    } catch (error) { UI.toast(error.message, 'error'); }
  });
  document.getElementById('password-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const error = document.getElementById('password-error'); error.textContent = '';
    if (form.newPassword.value !== form.confirm.value) { error.textContent = 'Passwords do not match.'; return; }
    try { await API.patch('/auth/password', { newPassword: form.newPassword.value }); UI.toast('Password updated.', 'success'); form.reset(); }
    catch (err) { error.textContent = err.message; }
  });
  document.getElementById('logout').addEventListener('click', App.logout);
}
`
};
