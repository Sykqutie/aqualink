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
    UI.setMain(`
      <div class="page-header"><div><h1>Delivery tracking</h1><p>Live status for order <strong>${UI.esc(order.order_number)}</strong>. Updates automatically.</p></div>
        <div class="header-actions"><a class="btn" href="/customer/orders.html">All orders</a></div></div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-head"><h2>Current status</h2>${UI.badge(order.status)}</div>
          <ul class="timeline">${steps.map((step, index) => {
            const state = currentIndex >= index ? (index === currentIndex ? 'current' : 'done') : '';
            const event = history.find(item => item.status === step[0]);
            return `<li class="${state}"><span class="dot">${index + 1}</span>
              <div><div class="step-title">${step[1]}</div><div class="step-meta">${step[2]}</div>
              ${event ? '<div class="tiny muted">' + UI.date(event.created_at, true) + '</div>' : ''}</div></li>`;
          }).join('')}</ul>
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h2>Order details</h2></div>
            <div class="stack small">
              <div class="spread"><span class="muted">Order number</span><strong>${UI.esc(order.order_number)}</strong></div>
              <div class="spread"><span class="muted">Delivery type</span>${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
              ${order.scheduled_date ? '<div class="spread"><span class="muted">Schedule</span><strong>' + UI.esc(order.scheduled_date) + ' ' + UI.esc(order.scheduled_time || '') + '</strong></div>' : ''}
              <div class="spread"><span class="muted">Total (COD)</span><strong>${UI.money(order.total_amount)}</strong></div>
              <div class="spread"><span class="muted">Payment</span>${UI.badge(order.cod_status)}</div>
              <div class="spread"><span class="muted">Address</span><span class="right">${UI.esc(order.customer && order.customer.address)}</span></div>
              ${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
            </div>
          </div>
          <div class="card"><div class="card-head"><h2>Rider information</h2></div>
            ${rider ? '<div class="stack small"><div class="spread"><span class="muted">Name</span><strong>' + UI.esc(rider.full_name) + '</strong></div><div class="spread"><span class="muted">Contact</span><strong>' + UI.esc(rider.phone || '—') + '</strong></div><div class="spread"><span class="muted">Assigned</span><span>' + UI.date(order.delivery.assigned_at, true) + '</span></div></div>'
              : UI.empty('No rider assigned yet', 'You will see rider details here once assigned.')}
          </div>
          ${order.status === 'delivered' ? '<a class="btn teal block" href="/customer/feedback.html?order=' + order.id + '">Rate this delivery</a>' : ''}
        </div>
      </div>`);
  }
  load();
  App.watch(20000, load);
}
});
