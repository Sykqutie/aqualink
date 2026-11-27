App.boot({ role: 'owner', page: 'deliveries', init: async () => {
  let deliveries = [];
  let riders = [];
  async function load() {
    deliveries = (await API.get('/deliveries')).deliveries || [];
    riders = (await API.get('/admin/riders')).riders || [];
    render(deliveries);
  }
  function render(rows) {
    UI.setMain(`
      <div class="page-header"><div><h1>Delivery management</h1><p>Monitor and reassign deliveries across your riders.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=deliveries">Delivery report</a></div></div>
      <div class="card mb-2"><div class="row">
        <select id="status-filter" style="max-width:200px"><option value="">All statuses</option>
          ${['order_received','preparing','assigned','out_for_delivery','delivered','cancelled'].map(s => '<option value="' + s + '">' + s.replace(/_/g,' ') + '</option>').join('')}</select>
        <input id="date-filter" type="date" style="max-width:180px">
      </div></div>
      <div class="card">${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order && row.order.order_number) + '</strong>' },
        { key: 'priority', label: 'Priority', render: row => row.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.order && row.order.customer && row.order.customer.full_name || '—') },
        { key: 'address', label: 'Address', render: row => UI.esc(row.order && row.order.customer && row.order.customer.address || '—') },
        { key: 'rider', label: 'Rider', render: row => UI.esc(row.rider && row.rider.full_name || 'Unassigned') },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'cod', label: 'COD', render: row => UI.money(row.order && row.order.cod && row.order.cod.amount || row.order && row.order.total_amount || 0) },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button>' +
          (['preparing','assigned'].includes(row.status) ? '<button class="btn small primary" data-assign="' + row.id + '">' + (row.rider ? 'Reassign' : 'Assign') + '</button>' : '') }
      ], rows, { emptyTitle: 'No deliveries found', emptyMessage: 'Deliveries are created when customers place orders.' })}</div>`);
    wire();
    document.getElementById('status-filter').addEventListener('change', apply);
    document.getElementById('date-filter').addEventListener('input', apply);
  }
  function apply() {
    const status = document.getElementById('status-filter').value;
    const date = document.getElementById('date-filter').value;
    render(deliveries.filter(row => (!status || row.status === status) && (!date || String(row.created_at).slice(0, 10) === date)));
  }
  function wire() {
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const delivery = deliveries.find(row => row.id === button.dataset.view);
      UI.modal({ title: 'Delivery details', large: true, showConfirm: false, cancelLabel: 'Close',
        content: `<div class="stack">
          <div class="row">${UI.badge(delivery.status)} ${delivery.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
          <div class="form-grid">
            <div><div class="tiny muted">Order</div><strong>${UI.esc(delivery.order && delivery.order.order_number)}</strong></div>
            <div><div class="tiny muted">Rider</div><strong>${UI.esc(delivery.rider && delivery.rider.full_name || 'Unassigned')}</strong></div>
            <div><div class="tiny muted">Customer</div><strong>${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.full_name)}</strong></div>
            <div><div class="tiny muted">Contact</div><strong>${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.phone)}</strong></div>
            <div class="full"><div class="tiny muted">Address & instructions</div><strong>${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.address)}</strong>
              <div class="small muted">${UI.esc(delivery.order && delivery.order.instructions || '')}</div></div>
          </div>
          <div class="small muted">Timeline: ${(delivery.history || []).map(item => UI.esc(item.status) + ' (' + UI.date(item.created_at, true) + ')').join(' → ') || 'No updates'}</div>
        </div>` });
    }));
    document.querySelectorAll('[data-assign]').forEach(button => button.addEventListener('click', () => {
      const delivery = deliveries.find(row => row.id === button.dataset.assign);
      UI.modal({ title: 'Assign rider', confirmLabel: 'Assign',
        content: `<label class="field">Rider<select name="riderId" required><option value="">Choose rider</option>
          ${riders.filter(rider => rider.is_active).map(rider => '<option value="' + rider.id + '" ' + (delivery.rider_id === rider.id ? 'selected' : '') + '>' + UI.esc(rider.full_name) + '</option>').join('')}</select></label>`,
        onConfirm: async (form) => { await API.post('/deliveries/assign', { orderId: delivery.order_id, riderId: form.riderId.value }); UI.toast('Rider assigned.', 'success'); load(); }
      });
    }));
  }
  await load();
}
});
