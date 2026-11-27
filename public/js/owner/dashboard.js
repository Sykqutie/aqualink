App.boot({ role: 'owner', page: 'dashboard', init: async () => {
  const data = (await API.get('/reports/dashboard')).data || {};
  const cards = data.cards || {};
  const charts = data.charts || {};
  UI.setMain(`
    <div class="page-header"><div><h1>Business dashboard</h1><p>Live figures from your AquaLink database · updated ${UI.date(data.generatedAt, true)}</p></div>
      <div class="header-actions"><button class="btn" id="refresh-dashboard" type="button">Refresh</button><a class="btn" href="/owner/reports.html">View reports</a><a class="btn primary" href="/owner/orders.html">Manage orders</a></div></div>
    <div class="grid cols-4 mb-2">
      ${UI.statCard("Today's sales", UI.money(cards.todaySales), 'Recorded today')}
      ${UI.statCard('Orders today', UI.number(cards.todayOrders), 'All order types', 'teal')}
      ${UI.statCard('Pending orders', UI.number(cards.pendingOrders), 'Received + preparing', 'warning')}
      ${UI.statCard('Active deliveries', UI.number(cards.activeDeliveries), 'Assigned + on the way', 'teal')}
      ${UI.statCard('Completed deliveries', UI.number(cards.completedDeliveries), 'Delivered orders')}
      ${UI.statCard('Total customers', UI.number(cards.totalCustomers), 'Registered accounts')}
      ${UI.statCard('Active riders', UI.number(cards.activeRiders), 'Ready for assignment')}
      ${UI.statCard('Low stock products', UI.number(cards.lowStockProducts), (cards.outOfStockProducts || 0) + ' out of stock', 'danger')}
      ${UI.statCard('Total expenses', UI.money(cards.totalExpenses), 'All recorded expenses', 'warning')}
      ${UI.statCard('Net income', UI.money(cards.netIncome), 'Sales minus expenses', 'teal')}
    </div>
    <div class="grid cols-2 mb-2">
      <div class="card"><div class="card-head"><h2>Daily sales (last 7 days)</h2><span class="badge primary">₱</span></div>${UI.chart(charts.dailySales)}</div>
      <div class="card"><div class="card-head"><h2>Monthly sales</h2></div>${UI.chart(charts.monthlySales, { color: 'teal' })}</div>
      <div class="card"><div class="card-head"><h2>Weekly sales (last 4 weeks)</h2></div>${UI.chart(charts.weeklySales)}</div>
      <div class="card"><div class="card-head"><h2>Expenses vs income</h2></div>
        ${UI.chart((charts.expensesVsIncome || []).map(row => ({ label: row.label, total: row.income })))}
        <div class="chart-legend"><span>Income</span><span class="teal">Expenses: ${UI.money((charts.expensesVsIncome || []).reduce((sum, row) => sum + Number(row.expense || 0), 0))}</span></div>
      </div>
      <div class="card"><div class="card-head"><h2>Order status distribution</h2></div>
        ${UI.table([
          { key: 'label', label: 'Status', render: row => UI.badge(row.status) },
          { key: 'count', label: 'Orders', render: row => UI.number(row.count) }
        ], charts.statusDistribution || [])}
      </div>
      <div class="card"><div class="card-head"><h2>Top products</h2></div>
        ${UI.table([
          { key: 'name', label: 'Product' },
          { key: 'quantity', label: 'Units sold', render: row => UI.number(row.quantity) },
          { key: 'total', label: 'Sales', render: row => UI.money(row.total) }
        ], charts.productSales || [])}
      </div>
    </div>
    <div class="card"><div class="card-head"><h2>Needs attention</h2><a class="small" href="/owner/inventory.html">Go to inventory</a></div>
      ${UI.table([
        { key: 'name', label: 'Product' },
        { key: 'stock_quantity', label: 'In stock', render: row => '<strong>' + UI.number(row.stock_quantity) + '</strong> ' + UI.esc(row.unit) },
        { key: 'low_stock_threshold', label: 'Threshold' },
        { key: 'state', label: 'Alert', render: row => Number(row.stock_quantity) <= 0 ? '<span class="badge danger">Out of stock</span>' : '<span class="badge warning">Low stock</span>' }
      ], data.alerts || [], { emptyTitle: 'Stock levels are healthy', emptyMessage: 'Products at or below their low-stock threshold appear here.' })}
    </div>`);
  const refresh = document.getElementById('refresh-dashboard');
  if (refresh) refresh.addEventListener('click', () => location.reload());
}
});
