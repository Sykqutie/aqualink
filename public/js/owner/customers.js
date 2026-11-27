App.boot({ role: 'owner', page: 'customers', init: async () => {
  const customers = (await API.get('/admin/customers')).customers || [];
  function render(rows) {
    UI.setMain(`
      <div class="page-header"><div><h1>Customers</h1><p>Registered customers, contact details and purchase history.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=customers">Customer report</a></div></div>
      <div class="card mb-2"><input id="search" placeholder="Search name, phone, email or address" style="max-width:360px"></div>
      <div class="card">${UI.table([
        { key: 'full_name', label: 'Customer', render: row => '<strong>' + UI.esc(row.full_name) + '</strong>' },
        { key: 'phone', label: 'Contact' },
        { key: 'email', label: 'Email' },
        { key: 'address', label: 'Address' },
        { key: 'orders', label: 'Orders', render: row => (row.orders || []).length },
        { key: 'purchases', label: 'Total purchases', render: row => UI.money((row.orders || []).reduce((sum, order) => sum + Number(order.total_amount), 0)) },
        { key: 'joined', label: 'Joined', render: row => UI.date(row.created_at) },
        { key: 'actions', label: '', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button>' }
      ], rows, { emptyTitle: 'No customers yet', emptyMessage: 'Registered customers will appear here.' })}</div>`);
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const customer = customers.find(row => row.id === button.dataset.view);
      UI.modal({ title: customer.full_name, large: true, showConfirm: false, cancelLabel: 'Close',
        content: `<div class="stack">
          <div class="form-grid">
            <div><div class="tiny muted">Contact</div><strong>${UI.esc(customer.phone)}</strong></div>
            <div><div class="tiny muted">Email</div><strong>${UI.esc(customer.email)}</strong></div>
            <div class="full"><div class="tiny muted">Delivery address</div><strong>${UI.esc(customer.address)}</strong></div>
          </div>
          <h3>Order history</h3>
          ${UI.table([
            { key: 'order_number', label: 'Order' },
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
            { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
          ], customer.orders || [])}
          <h3>Feedback</h3>
          ${UI.table([
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'type', label: 'Type' },
            { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
            { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 100)) }
          ], customer.feedback || [])}
        </div>` });
    }));
  }
  render(customers);
  document.getElementById('search').addEventListener('input', (event) => {
    const needle = event.target.value.toLowerCase();
    render(customers.filter(row => [row.full_name, row.phone, row.email, row.address].some(value => value && String(value).toLowerCase().includes(needle))));
  });
}
});
