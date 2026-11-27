App.boot({ role: 'rider', page: 'dashboard', init: async (user) => {
  const deliveries = (await API.get('/deliveries/mine')).deliveries || [];
  const active = deliveries.filter(item => ['assigned', 'out_for_delivery'].includes(item.status));
  const completed = deliveries.filter(item => item.status === 'delivered');
  const pendingCod = active.filter(item => item.order && item.order.cod_status === 'unpaid');
  const collected = deliveries.reduce((sum, item) => sum + Number(item.order && item.order.cod && item.order.cod.amount || 0), 0);
  UI.setMain(`
    <div class="page-header"><div><h1>Hi, ${UI.esc(user.fullName)} 🚲</h1><p>Your assigned deliveries and collection summary.</p></div>
      <div class="header-actions"><a class="btn primary" href="/rider/deliveries.html">Open deliveries</a></div></div>
    <div class="grid cols-4 mb-2">
      ${UI.statCard('Assigned to me', deliveries.length, 'All deliveries')}
      ${UI.statCard('Active', active.length, 'Assigned + on the way', 'teal')}
      ${UI.statCard('Completed', completed.length, 'Delivered successfully', 'teal')}
      ${UI.statCard('COD to collect', UI.money(pendingCod.reduce((sum, item) => sum + Number(item.order && item.order.total_amount || 0), 0)), pendingCod.length + ' pending', 'warning')}
    </div>
    <div class="card mb-2"><div class="card-head"><h2>Collected so far</h2>${UI.statCard('Total COD', UI.money(collected), 'Recorded collections', 'teal')}</div></div>
    <div class="card"><div class="card-head"><h2>Active deliveries</h2><a class="small" href="/rider/deliveries.html">View all</a></div>
      <div class="stack">${active.length ? active.map(card).join('') : UI.empty('No active deliveries', 'New assignments will show up here.', '📦')}</div>
    </div>`);
  function card(delivery) {
    const order = delivery.order || {};
    return `<div class="delivery-card">
      <div class="dc-head"><div><div class="dc-title">${UI.esc(order.order_number)}</div><div class="small muted">${UI.esc(order.customer && order.customer.full_name || '')}</div></div>${UI.badge(delivery.status)}</div>
      <div class="dc-meta">
        <div><div class="label">Address</div><div>${UI.esc(order.customer && order.customer.address || '—')}</div></div>
        <div><div class="label">Contact</div><div>${UI.esc(order.customer && order.customer.phone || '—')}</div></div>
        <div><div class="label">Priority</div>${delivery.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
        <div><div class="label">COD</div><strong>${UI.money(order.total_amount)}</strong></div>
      </div>
      <div class="dc-actions"><a class="btn small primary" href="/rider/deliveries.html?open=${delivery.id}">Open details</a></div>
    </div>`;
  }
}
});
