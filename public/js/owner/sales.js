App.boot({ role: 'owner', page: 'sales', init: async () => {
  const summary = (await API.get('/sales/summary')).data || {};
  const sales = (await API.get('/sales')).sales || [];
  UI.setMain(`
    <div class="page-header"><div><h1>Sales</h1><p>Order-based sales and COD cash records. Cash on Delivery is the only payment method.</p></div>
      <div class="header-actions"><a class="btn" href="/api/sales/export.csv">Export CSV</a><a class="btn primary" href="/owner/reports.html?type=sales">Sales report</a></div></div>
    <div class="grid cols-4 mb-2">
      ${UI.statCard('Today', UI.money(summary.today && summary.today.total), (summary.today && summary.today.orders || 0) + ' sales')}
      ${UI.statCard('This week', UI.money(summary.week && summary.week.total), (summary.week && summary.week.orders || 0) + ' sales', 'teal')}
      ${UI.statCard('This month', UI.money(summary.month && summary.month.total), (summary.month && summary.month.orders || 0) + ' sales', 'teal')}
      ${UI.statCard('Unpaid COD', UI.money(summary.all && summary.all.unpaid), (summary.unpaidOrders || 0) + ' orders awaiting cash', 'warning')}
    </div>
    <div class="card">${UI.table([
      { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order && row.order.order_number) + '</strong>' },
      { key: 'customer', label: 'Customer', render: row => UI.esc(row.order && row.order.customer && row.order.customer.full_name || '—') },
      { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at, true) },
      { key: 'items', label: 'Products', render: row => (row.order && row.order.items || []).map(item => UI.esc(item.product && item.product.name) + ' × ' + item.quantity).join(', ') },
      { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
      { key: 'cod_collected_amount', label: 'Collected', render: row => UI.money(row.cod_collected_amount) },
      { key: 'payment_status', label: 'Payment', render: row => UI.badge(row.payment_status) },
      { key: 'sold_at', label: 'Sold on delivery', render: row => UI.date(row.sold_at, true) }
    ], sales, { emptyTitle: 'No sales recorded', emptyMessage: 'Approved customer orders create sales records.' })}</div>`);
}
});
