App.boot({ role: 'owner', page: 'riders', init: async () => {
  let riders = [];
  let performance = [];
  async function load() {
    riders = (await API.get('/admin/riders')).riders || [];
    try { performance = (await API.get('/admin/riders/performance')).riders || []; } catch (_) { performance = []; }
    render();
  }
  function render() {
    UI.setMain(`
      <div class="page-header"><div><h1>Riders</h1><p>Manage rider accounts, delivery history and COD collections.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-rider">＋ Add rider</button></div></div>
      <div class="card mb-2"><div class="card-head"><h2>Performance</h2></div>
        ${UI.table([
          { key: 'rider_name', label: 'Rider' },
          { key: 'assigned', label: 'Assigned', render: row => UI.number(row.assigned) },
          { key: 'completed', label: 'Completed', render: row => UI.number(row.completed) },
          { key: 'collected', label: 'COD collected', render: row => UI.money(row.collected) },
          { key: 'is_active', label: 'Status', render: row => row.is_active ? UI.badge('approved') : UI.badge('cancelled') }
        ], performance, { emptyTitle: 'No performance data' })}
      </div>
      <div class="card">${UI.table([
        { key: 'full_name', label: 'Rider', render: row => '<strong>' + UI.esc(row.full_name) + '</strong>' },
        { key: 'phone', label: 'Contact' },
        { key: 'email', label: 'Email' },
        { key: 'assigned', label: 'Assigned deliveries', render: row => (row.deliveries || []).length },
        { key: 'completed', label: 'Completed', render: row => (row.deliveries || []).filter(item => item.status === 'delivered').length },
        { key: 'is_active', label: 'Status', render: row => row.is_active ? UI.badge('approved') : UI.badge('cancelled') },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button><button class="btn small" data-history="' + row.id + '">History</button>' }
      ], riders, { emptyTitle: 'No riders yet', emptyMessage: 'Add a rider account to start assigning deliveries.' })}</div>`);
    document.getElementById('add-rider').addEventListener('click', () => riderForm());
    document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => riderForm(riders.find(row => row.id === button.dataset.edit))));
    document.querySelectorAll('[data-history]').forEach(button => button.addEventListener('click', () => {
      const rider = riders.find(row => row.id === button.dataset.history);
      const deliveries = rider.deliveries || [];
      const cod = deliveries.reduce((sum, item) => sum + Number(item.order && item.order.cod && item.order.cod.amount || 0), 0);
      UI.modal({ title: rider.full_name + ' — delivery history', large: true, showConfirm: false, cancelLabel: 'Close',
        content: `<div class="stack"><div class="grid cols-3">
          ${UI.statCard('Assigned', deliveries.length, 'Total')}
          ${UI.statCard('Completed', deliveries.filter(item => item.status === 'delivered').length, 'Delivered', 'teal')}
          ${UI.statCard('COD collected', UI.money(cod), 'Recorded cash')}
        </div>${UI.table([
          { key: 'order', label: 'Order', render: row => UI.esc(row.order && row.order.order_number) },
          { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
          { key: 'date', label: 'Assigned', render: row => UI.date(row.created_at, true) },
          { key: 'amount', label: 'Order value', render: row => UI.money(row.order && row.order.total_amount) }
        ], deliveries)}</div>` });
    }));
  }
  function riderForm(rider) {
    UI.modal({ title: rider ? 'Edit rider' : 'Add rider', confirmLabel: rider ? 'Save changes' : 'Create account',
      content: `<div class="form-grid">
        <label class="field">Full name<input name="fullName" required minlength="2" value="${UI.esc(rider && rider.full_name || '')}"></label>
        <label class="field">Contact number<input name="phone" required pattern="[0-9+\-\s()]{7,20}" value="${UI.esc(rider && rider.phone || '')}"></label>
        <label class="field">Email<input name="email" type="email" required value="${UI.esc(rider && rider.email || '')}" ${rider ? 'disabled' : ''}></label>
        ${rider ? '' : '<label class="field">Temporary password<input name="password" type="password" minlength="8" required></label>'}
        ${rider ? '<label class="field checkbox-line"><input name="isActive" type="checkbox" ' + (rider.is_active ? 'checked' : '') + '> Active account</label>' : ''}
      </div>`,
      onConfirm: async (form) => {
        if (rider) {
          await API.patch('/admin/riders/' + rider.id, { fullName: form.fullName.value, phone: form.phone.value, isActive: form.isActive ? form.isActive.checked : true });
        } else {
          await API.post('/admin/riders', { fullName: form.fullName.value, phone: form.phone.value, email: form.email.value, password: form.password.value });
        }
        UI.toast(rider ? 'Rider updated.' : 'Rider account created.', 'success'); load();
      }
    });
  }
  await load();
}
});
