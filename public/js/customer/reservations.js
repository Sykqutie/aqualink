App.boot({ role: 'customer', page: 'reservations', init: async () => {
  const orders = (await API.get('/orders/mine')).orders || [];
  const rows = orders.filter(order => order.delivery_type === 'scheduled');
  UI.setMain(`
    <div class="page-header"><div><h1>Reservations</h1><p>Scheduled delivery requests and owner review decisions.</p></div>
      <div class="header-actions"><a class="btn primary" href="/customer/index.html">＋ New scheduled order</a></div></div>
    <div class="card">${UI.table([
      { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
      { key: 'scheduled_date', label: 'Requested date' },
      { key: 'scheduled_time', label: 'Time' },
      { key: 'reservation_status', label: 'Review', render: row => UI.badge(row.reservation_status || 'pending') },
      { key: 'status', label: 'Delivery status', render: row => UI.badge(row.status) },
      { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
      { key: 'actions', label: '', actions: true, render: row => UI.esc(row.reservation && row.reservation.notes ? row.reservation.notes.slice(0, 60) : '') }
    ], rows, { emptyTitle: 'No reservations yet', emptyMessage: 'Choose scheduled delivery when ordering water.' })}</div>
    <div class="alert info mt-2">Need to change a schedule? Contact the station. The owner can approve, reject or reschedule a request from the Orders module.</div>`);
}
});
