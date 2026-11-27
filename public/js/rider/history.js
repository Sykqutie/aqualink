App.boot({ role: 'rider', page: 'history', init: async () => {
  const deliveries = (await API.get('/deliveries/history')).deliveries || [];
  const collected = deliveries.reduce((sum, item) => sum + Number(item.order && item.order.cod && item.order.cod.amount || 0), 0);
  UI.setMain(`
    <div class="page-header"><div><h1>Delivery history</h1><p>Your completed deliveries and COD records.</p></div></div>
    <div class="grid cols-3 mb-2">
      ${UI.statCard('Completed', deliveries.length, 'Deliveries finished', 'teal')}
      ${UI.statCard('COD collected', UI.money(collected), 'Recorded cash')}
      ${UI.statCard('Rush deliveries', deliveries.filter(item => item.priority === 'rush').length, 'Priority orders', 'warning')}
    </div>
    <div class="card">${UI.table([
      { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order && row.order.order_number || '—') + '</strong>' },
      { key: 'customer', label: 'Customer', render: row => UI.esc(row.order && row.order.customer && row.order.customer.full_name || '—') },
      { key: 'address', label: 'Address', render: row => UI.esc(row.order && row.order.customer && row.order.customer.address || '—') },
      { key: 'delivered_at', label: 'Delivered', render: row => UI.date(row.delivered_at || row.order && row.order.created_at, true) },
      { key: 'cod', label: 'COD', render: row => UI.money(row.order && row.order.cod && row.order.cod.amount || 0) },
      { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
    ], deliveries, { emptyTitle: 'No completed deliveries', emptyMessage: 'Finished deliveries will be listed here.' })}</div>`);
}
});
