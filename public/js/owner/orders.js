App.boot({ role: 'owner', page: 'orders', init: async () => {
  let orders = [];
  let riders = [];
  async function load() {
    orders = (await API.get('/orders')).orders || [];
    riders = (await API.get('/admin/riders')).riders || [];
    render(orders);
  }
  function render(rows) {
    UI.setMain(`
      <div class="page-header"><div><h1>Order management</h1><p>Approve reservations, assign riders and manage every order status.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=orders">Order report</a></div></div>
      <div class="card mb-2"><div class="row">
        <input id="search" placeholder="Search order, customer, address" style="max-width:300px">
        <select id="status-filter" style="max-width:190px"><option value="">All statuses</option>
          ${['order_received','preparing','assigned','out_for_delivery','delivered','rejected','cancelled'].map(s => '<option value="' + s + '">' + s.replace(/_/g,' ') + '</option>').join('')}</select>
        <select id="type-filter" style="max-width:180px"><option value="">All types</option><option value="rush">Rush</option><option value="scheduled">Scheduled</option></select>
        <input id="date-filter" type="date" style="max-width:180px">
      </div></div>
      <div class="card">${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.customer && row.customer.full_name || '—') },
        { key: 'created_at', label: 'Placed', render: row => UI.date(row.created_at, true) },
        { key: 'delivery_type', label: 'Type', render: row => row.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
        { key: 'cod_status', label: 'COD', render: row => UI.badge(row.cod_status) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'rider', label: 'Rider', render: row => UI.esc(row.delivery && row.delivery.rider && row.delivery.rider.full_name || '—') },
        { key: 'actions', label: 'Actions', actions: true, render: row => actions(row) }
      ], rows, { emptyTitle: 'No orders found', emptyMessage: 'New customer orders will appear here.' })}</div>`);
    wire();
    ['search', 'status-filter', 'type-filter', 'date-filter'].forEach(id => document.getElementById(id).addEventListener('input', apply));
  }
  function actions(row) {
    let buttons = '<button class="btn small" data-view="' + row.id + '">Details</button>';
    if (row.status === 'order_received') buttons += '<button class="btn small teal" data-approve="' + row.id + '">Approve</button><button class="btn small danger" data-reject="' + row.id + '">Reject</button>';
    if (['preparing', 'assigned'].includes(row.status)) buttons += '<button class="btn small primary" data-assign="' + row.id + '">' + (row.status === 'assigned' ? 'Reassign' : 'Assign rider') + '</button>';
    if (!['delivered', 'cancelled', 'rejected'].includes(row.status)) buttons += '<button class="btn small danger" data-cancel="' + row.id + '">Cancel</button>';
    if (row.reservation && ['pending', 'rescheduled'].includes(row.reservation.status)) buttons += '<button class="btn small" data-review="' + row.id + '">Review reservation</button>';
    return buttons;
  }
  function apply() {
    const search = document.getElementById('search').value.toLowerCase();
    const status = document.getElementById('status-filter').value;
    const type = document.getElementById('type-filter').value;
    const date = document.getElementById('date-filter').value;
    render(orders.filter(row => (!status || row.status === status) && (!type || row.delivery_type === type) &&
      (!date || String(row.created_at).slice(0, 10) === date) &&
      (!search || [row.order_number, row.customer && row.customer.full_name, row.customer && row.customer.address].some(value => value && String(value).toLowerCase().includes(search)))));
  }
  function wire() {
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => view(orders.find(row => row.id === button.dataset.view))));
    document.querySelectorAll('[data-approve]').forEach(button => button.addEventListener('click', async () => {
      if (!(await UI.confirm('Approve this order? Stock will be deducted and a sales record created.'))) return;
      try { await API.post('/orders/' + button.dataset.approve + '/approve', {}); UI.toast('Order approved.', 'success'); load(); }
      catch (error) { UI.toast(error.message, 'error'); }
    }));
    document.querySelectorAll('[data-reject]').forEach(button => button.addEventListener('click', () => {
      UI.modal({ title: 'Reject order', confirmLabel: 'Reject order', danger: true,
        content: '<label class="field">Reason<textarea name="reason" required minlength="3"></textarea></label>',
        onConfirm: async (form) => { await API.post('/orders/' + button.dataset.reject + '/reject', { reason: form.reason.value }); UI.toast('Order rejected.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-cancel]').forEach(button => button.addEventListener('click', () => {
      UI.modal({ title: 'Cancel order', confirmLabel: 'Cancel order', danger: true,
        content: '<label class="field">Reason<textarea name="reason" required minlength="3"></textarea></label>',
        onConfirm: async (form) => { await API.post('/orders/' + button.dataset.cancel + '/cancel', { reason: form.reason.value }); UI.toast('Order cancelled.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-assign]').forEach(button => button.addEventListener('click', () => {
      const order = orders.find(row => row.id === button.dataset.assign);
      UI.modal({ title: 'Assign a rider', confirmLabel: 'Assign rider',
        content: `<div class="stack"><div class="alert info">Order ${UI.esc(order.order_number)} · ${UI.money(order.total_amount)}</div>
          <label class="field">Rider<select name="riderId" required><option value="">Select an active rider</option>
            ${riders.filter(rider => rider.is_active).map(rider => '<option value="' + rider.id + '">' + UI.esc(rider.full_name) + ' — ' + UI.esc(rider.phone || '') + '</option>').join('')}
          </select></label></div>`,
        onConfirm: async (form) => { await API.post('/deliveries/assign', { orderId: order.id, riderId: form.riderId.value }); UI.toast('Rider assigned.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-review]').forEach(button => button.addEventListener('click', () => {
      const order = orders.find(row => row.id === button.dataset.review);
      UI.modal({ title: 'Review reservation', confirmLabel: 'Save decision',
        content: `<div class="stack"><div class="alert info">Requested: ${UI.esc(order.scheduled_date)} at ${UI.esc(order.scheduled_time)}</div>
          <label class="field">Decision<select name="decision" required><option value="approved">Approve</option><option value="rescheduled">Reschedule</option><option value="rejected">Reject</option></select></label>
          <div class="form-grid"><label class="field">New date<input type="date" name="date"></label><label class="field">New time<input type="time" name="time"></label></div>
          <label class="field">Note<textarea name="note" maxlength="300"></textarea></label></div>`,
        onConfirm: async (form) => {
          await API.post('/orders/' + order.id + '/reservation/review', {
            decision: form.decision.value, date: form.date.value || null, time: form.time.value || null, note: form.note.value || null
          });
          UI.toast('Reservation updated.', 'success'); load();
        }
      });
    }));
  }
  function view(order) {
    if (!order) return;
    UI.modal({ title: 'Order ' + order.order_number, large: true, showConfirm: false, cancelLabel: 'Close',
      content: `<div class="stack">
        <div class="row">${UI.badge(order.status)} ${UI.badge(order.cod_status)} ${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'} ${order.stock_deducted ? '<span class="badge teal">Stock deducted</span>' : '<span class="badge">Stock pending</span>'}</div>
        <div class="form-grid">
          <div><div class="tiny muted">Customer</div><strong>${UI.esc(order.customer && order.customer.full_name)}</strong></div>
          <div><div class="tiny muted">Contact</div><strong>${UI.esc(order.customer && order.customer.phone)}</strong></div>
          <div class="full"><div class="tiny muted">Address</div><strong>${UI.esc(order.customer && order.customer.address)}</strong></div>
          <div><div class="tiny muted">Placed</div><strong>${UI.date(order.created_at, true)}</strong></div>
          <div><div class="tiny muted">Rider</div><strong>${UI.esc(order.delivery && order.delivery.rider && order.delivery.rider.full_name || 'Not assigned')}</strong></div>
          ${order.scheduled_date ? '<div><div class="tiny muted">Schedule</div><strong>' + UI.esc(order.scheduled_date) + ' ' + UI.esc(order.scheduled_time || '') + '</strong></div>' : ''}
        </div>
        ${UI.table([
          { key: 'name', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'quantity', label: 'Qty' },
          { key: 'unit_price', label: 'Unit price', render: row => UI.money(row.unit_price) },
          { key: 'line_total', label: 'Total', render: row => UI.money(row.line_total) }
        ], order.items || [])}
        <div class="spread"><strong>Order total</strong><strong style="font-size:20px">${UI.money(order.total_amount)}</strong></div>
        ${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
        ${order.reservation ? '<div class="alert warning">Reservation: ' + UI.badge(order.reservation.status) + ' · Notes: ' + UI.esc(order.reservation.notes || '—') + '</div>' : ''}
        <div class="small muted">Status history: ${(order.history || []).map(item => UI.esc(item.status) + ' (' + UI.date(item.created_at, true) + ')').join(' → ') || 'No updates yet'}</div>
      </div>` });
  }
  await load();
}
});
