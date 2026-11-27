App.boot({ role: 'rider', page: 'deliveries', init: async () => {
  let all = (await API.get('/deliveries/mine')).deliveries || [];
  let filter = new URLSearchParams(location.search).get('filter') || 'active';
  const groups = {
    pending: item => item.status === 'order_received' || item.status === 'preparing',
    active: item => ['assigned', 'out_for_delivery'].includes(item.status),
    completed: item => item.status === 'delivered',
    all: () => true
  };
  function render() {
    const rows = all.filter(groups[filter] || groups.all);
    UI.setMain(`
      <div class="page-header"><div><h1>Assigned deliveries</h1><p>Open an order to view customer details, update status and record COD.</p></div></div>
      <nav class="rider-nav">${Object.keys(groups).map(key => '<a href="#" data-filter="' + key + '" class="' + (filter === key ? 'active' : '') + '">' + key.charAt(0).toUpperCase() + key.slice(1) + '</a>').join('')}</nav>
      <div class="grid cols-2 mt-2">${rows.length ? rows.map(card).join('') : UI.empty('No ' + filter + ' deliveries', 'Deliveries assigned to you will appear here.', '📦')}</div>`);
    document.querySelectorAll('[data-filter]').forEach(link => link.addEventListener('click', (event) => {
      event.preventDefault(); filter = link.dataset.filter; render();
    }));
    document.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => {
      const delivery = all.find(item => item.id === button.dataset.open); openDelivery(delivery);
    }));
    const requested = new URLSearchParams(location.search).get('open');
    if (requested) {
      const delivery = all.find(item => item.id === requested);
      if (delivery) { openDelivery(delivery); history.replaceState(null, '', '/rider/deliveries.html'); }
    }
  }
  function card(delivery) {
    const order = delivery.order || {};
    return `<div class="delivery-card">
      <div class="dc-head"><div><div class="dc-title">${UI.esc(order.order_number || 'Order')}</div>
        <div class="small muted">${UI.esc(order.customer && order.customer.full_name || '')} · ${UI.date(order.created_at)}</div></div>
        <div class="row">${delivery.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}${UI.badge(delivery.status)}</div></div>
      <div class="dc-meta">
        <div><div class="label">Address</div><div>${UI.esc(order.customer && order.customer.address || '—')}</div></div>
        <div><div class="label">Contact</div><div>${UI.esc(order.customer && order.customer.phone || '—')}</div></div>
        <div><div class="label">Items</div><div>${(order.items || []).map(item => UI.esc(item.product && item.product.name) + ' × ' + item.quantity).join(', ')}</div></div>
        <div><div class="label">COD to collect</div><strong>${UI.money(order.total_amount)}</strong></div>
      </div>
      ${order.instructions ? '<div class="alert info small">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
      <div class="dc-actions"><button class="btn small primary" data-open="${delivery.id}">View details</button>
        ${delivery.status === 'assigned' ? '<button class="btn small teal" data-start="${delivery.id}">Start delivery</button>' : ''}
        ${delivery.status === 'out_for_delivery' ? '<button class="btn small teal" data-finish="${delivery.id}">Mark delivered</button>' : ''}
        ${['out_for_delivery', 'delivered'].includes(delivery.status) && order.cod_status === 'unpaid' ? '<button class="btn small" data-cod="${delivery.id}">Record COD</button>' : ''}
      </div>
    </div>`;
  }
  function wire() {
    document.querySelectorAll('[data-start]').forEach(button => button.addEventListener('click', async () => {
      try { await API.patch('/deliveries/' + button.dataset.start + '/status', { status: 'out_for_delivery' }); UI.toast('Delivery started.', 'success'); await reload(); }
      catch (error) { UI.toast(error.message, 'error'); }
    }));
    document.querySelectorAll('[data-finish]').forEach(button => button.addEventListener('click', async () => {
      if (!(await UI.confirm('Mark this order as delivered?'))) return;
      try { await API.patch('/deliveries/' + button.dataset.finish + '/status', { status: 'delivered' }); UI.toast('Delivery completed.', 'success'); await reload(); }
      catch (error) { UI.toast(error.message, 'error'); }
    }));
    document.querySelectorAll('[data-cod]').forEach(button => button.addEventListener('click', () => {
      const delivery = all.find(item => item.id === button.dataset.cod); codModal(delivery);
    }));
    document.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => {
      openDelivery(all.find(item => item.id === button.dataset.open));
    }));
  }
  async function reload() { all = (await API.get('/deliveries/mine')).deliveries || []; render(); wire(); }
  function openDelivery(delivery) {
    if (!delivery) return;
    const order = delivery.order || {};
    UI.modal({
      title: 'Order ' + (order.order_number || ''), large: true, showConfirm: false, cancelLabel: 'Close',
      content: `<div class="stack">
        <div class="row">${UI.badge(delivery.status)} ${delivery.priority === 'rush' ? '<span class="badge danger">Rush order</span>' : '<span class="badge primary">Scheduled</span>'} ${UI.badge(order.cod_status || 'unpaid')}</div>
        <div class="form-grid">
          <div><div class="tiny muted">Customer</div><strong>${UI.esc(order.customer && order.customer.full_name || '—')}</strong></div>
          <div><div class="tiny muted">Contact</div><strong>${UI.esc(order.customer && order.customer.phone || '—')}</strong></div>
          <div class="full"><div class="tiny muted">Delivery address</div><strong>${UI.esc(order.customer && order.customer.address || '—')}</strong></div>
          ${order.scheduled_date ? '<div><div class="tiny muted">Scheduled</div><strong>' + UI.esc(order.scheduled_date) + ' ' + UI.esc(order.scheduled_time || '') + '</strong></div>' : ''}
          <div><div class="tiny muted">Amount to collect</div><strong>${UI.money(order.total_amount)}</strong></div>
        </div>
        ${UI.table([
          { key: 'name', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'quantity', label: 'Quantity' },
          { key: 'line_total', label: 'Amount', render: row => UI.money(row.line_total) }
        ], order.items || [])}
        ${order.instructions ? '<div class="alert info">Special instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
        <div class="cod-highlight"><span>COD collection status<strong style="display:block">${UI.esc(order.cod_status || 'unpaid')}</strong></span>
          ${order.cod_status === 'unpaid' ? '<button class="btn teal" id="modal-cod">Record cash received</button>' : '<span class="badge success">Collected</span>'}</div>
      </div>`
    });
    const codButton = document.getElementById('modal-cod');
    if (codButton) codButton.addEventListener('click', () => {
      const close = document.querySelector('.modal-backdrop [data-close]');
      if (close) close.click();
      codModal(delivery);
    });
  }
  function codModal(delivery) {
    const amount = Number(delivery.order && delivery.order.total_amount || 0);
    UI.modal({
      title: 'Record COD collection', confirmLabel: 'Confirm collection',
      content: `<div class="stack">
        <div class="alert success">Amount to collect: <strong>${UI.money(amount)}</strong></div>
        <label class="field">Cash received<input name="amount" type="number" step="0.01" min="${amount}" max="${amount}" value="${amount}" required></label>
        <label class="field">Note (optional)<input name="note" maxlength="200"></label>
        <div class="tiny muted">A unique collection record is created with the current date, time and your rider account. Duplicate collections are blocked.</div>
      </div>`,
      onConfirm: async (form) => {
        await API.post('/orders/cod', { orderId: delivery.order_id, amount: Number(form.amount.value), note: form.note.value || null });
        UI.toast('COD collection recorded.', 'success'); await reload();
      }
    });
  }
  render(); wire();
}
});
