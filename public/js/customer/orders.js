App.boot({ role: 'customer', page: 'orders', init: async () => {
  let orders = [];
  try { orders = (await API.get('/orders/mine')).orders || []; }
  catch (error) { UI.setMain('<div class="alert danger">' + UI.esc(error.message) + '</div>'); return; }
  function render(filtered) {
    UI.setMain(`
      <div class="page-header"><div><h1>My orders</h1><p>Review all orders, payment status and delivery progress.</p></div>
        <div class="header-actions"><a class="btn primary" href="/customer/index.html">＋ New order</a></div></div>
      <div class="card mb-2"><div class="row">
        <input id="search" placeholder="Search order number or date" style="max-width:320px">
        <select id="status-filter" style="max-width:220px"><option value="">All statuses</option>
          ${['order_received','preparing','assigned','out_for_delivery','delivered','cancelled','rejected'].map(status => '<option value="' + status + '">' + status.replace(/_/g,' ') + '</option>').join('')}
        </select></div></div>
      <div class="card">${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
        { key: 'created_at', label: 'Placed', render: row => UI.date(row.created_at, true) },
        { key: 'delivery_type', label: 'Type', render: row => row.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'items', label: 'Items', render: row => (row.items || []).reduce((sum, item) => sum + Number(item.quantity), 0) + ' pcs' },
        { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
        { key: 'cod_status', label: 'COD', render: row => UI.badge(row.cod_status) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'actions', label: '', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button><a class="btn small primary" href="/customer/tracking.html?ref=' + encodeURIComponent(row.order_number) + '">Track</a>' }
      ], filtered, { emptyTitle: 'No orders found', emptyMessage: 'Try a different filter or place a new order.' })}</div>`);
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const order = orders.find(item => item.id === button.dataset.view);
      viewOrder(order);
    }));
  }
  function viewOrder(order) {
    UI.modal({
      title: 'Order ' + order.order_number, showConfirm: false, cancelLabel: 'Close', large: true,
      content: `<div class="stack">
        <div class="row">${UI.badge(order.status)} ${UI.badge(order.cod_status)} ${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
        <div class="small muted">Placed ${UI.date(order.created_at, true)} · Delivery address: ${UI.esc(order.customer && order.customer.address)}</div>
        ${UI.table([
          { key: 'name', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'quantity', label: 'Qty' },
          { key: 'unit_price', label: 'Unit price', render: row => UI.money(row.unit_price) },
          { key: 'line_total', label: 'Line total', render: row => UI.money(row.line_total) }
        ], order.items || [])}
        <div class="spread"><strong>Total</strong><strong>${UI.money(order.total_amount)}</strong></div>
        ${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
        ${order.delivery && order.delivery.rider ? '<div class="small">Rider: <strong>' + UI.esc(order.delivery.rider.full_name) + '</strong> · ' + UI.esc(order.delivery.rider.phone || '') + '</div>' : ''}
      </div>`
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
});
