function trackingCard(order) {
  const steps = ['order_received','preparing','assigned','out_for_delivery','delivered'];
  const current = steps.indexOf(order.status);
  const rider = order.delivery && order.delivery.rider ? order.delivery.rider.full_name : 'Not assigned yet';
  return `<div class="stack">
    <div class="spread"><strong>${UI.esc(order.order_number)}</strong>${UI.badge(order.status)}</div>
    <div class="small muted">${UI.esc(order.delivery_type)} delivery · ${UI.money(order.total_amount)} · COD ${UI.badge(order.cod_status)}</div>
    <div class="row">${steps.map((step, index) => '<span class="badge ' + (index <= current ? 'success' : '') + '">' + (index + 1) + '</span>').join('')}</div>
    <div class="small">Rider: <strong>${UI.esc(rider)}</strong></div>
    <a class="btn primary block" href="/customer/tracking.html?ref=${encodeURIComponent(order.order_number)}">Open live tracking</a>
  </div>`;
}

App.boot({ role: 'customer', page: 'dashboard', init: async (user) => {
  const payload = await API.get('/orders/mine');
  const orders = payload.orders || [];
  const active = orders.filter(order => !['delivered', 'cancelled', 'rejected'].includes(order.status));
  const delivered = orders.filter(order => order.status === 'delivered');
  const spent = delivered.reduce((sum, order) => sum + Number(order.total_amount), 0);
  const latest = orders.slice(0, 5);
  UI.setMain(`
    <section class="hero">
      <div><h1>Hello, ${UI.esc(user.fullName)} 👋</h1><p>Track your water orders, make new reservations and review your delivery history — all in one place.</p>
        <div class="row mt-2"><a class="btn primary" href="/customer/index.html">Order water</a><a class="btn" href="/customer/tracking.html">Track delivery</a></div></div>
      <div class="hero-art">🚰</div>
    </section>
    <div class="grid cols-4 mb-2">
      ${UI.statCard('Total orders', orders.length, 'All time')}
      ${UI.statCard('Active orders', active.length, 'In progress', 'teal')}
      ${UI.statCard('Delivered', delivered.length, 'Completed orders', 'teal')}
      ${UI.statCard('Total spent', UI.money(spent), 'COD purchases')}
    </div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Recent orders</h2><a class="small" href="/customer/orders.html">View all</a></div>
        ${UI.table([
          { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
          { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
          { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
          { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
        ], latest, { emptyTitle: 'No orders yet', emptyMessage: 'Place your first water order to see it here.' })}
      </div>
      <div class="card"><div class="card-head"><h2>Current delivery</h2></div>
        ${active.length ? trackingCard(active[0]) : UI.empty('No active delivery', 'Your active orders will appear here.', '🚚')}
      </div>
    </div>`);
}
});
