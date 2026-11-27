'use strict';

module.exports = {
  dashboard: `
App.boot({ role: 'owner', page: 'dashboard', init: async () => {
  const data = (await API.get('/reports/dashboard')).data || {};
  const cards = data.cards || {};
  const charts = data.charts || {};
  UI.setMain(\`
    <div class="page-header"><div><h1>Business dashboard</h1><p>Live figures from your AquaLink database · updated \${UI.date(data.generatedAt, true)}</p></div>
      <div class="header-actions"><button class="btn" id="refresh-dashboard" type="button">Refresh</button><a class="btn" href="/owner/reports.html">View reports</a><a class="btn primary" href="/owner/orders.html">Manage orders</a></div></div>
    <div class="grid cols-4 mb-2">
      \${UI.statCard("Today's sales", UI.money(cards.todaySales), 'Recorded today')}
      \${UI.statCard('Orders today', UI.number(cards.todayOrders), 'All order types', 'teal')}
      \${UI.statCard('Pending orders', UI.number(cards.pendingOrders), 'Received + preparing', 'warning')}
      \${UI.statCard('Active deliveries', UI.number(cards.activeDeliveries), 'Assigned + on the way', 'teal')}
      \${UI.statCard('Completed deliveries', UI.number(cards.completedDeliveries), 'Delivered orders')}
      \${UI.statCard('Total customers', UI.number(cards.totalCustomers), 'Registered accounts')}
      \${UI.statCard('Active riders', UI.number(cards.activeRiders), 'Ready for assignment')}
      \${UI.statCard('Low stock products', UI.number(cards.lowStockProducts), (cards.outOfStockProducts || 0) + ' out of stock', 'danger')}
      \${UI.statCard('Total expenses', UI.money(cards.totalExpenses), 'All recorded expenses', 'warning')}
      \${UI.statCard('Net income', UI.money(cards.netIncome), 'Sales minus expenses', 'teal')}
    </div>
    <div class="grid cols-2 mb-2">
      <div class="card"><div class="card-head"><h2>Daily sales (last 7 days)</h2><span class="badge primary">₱</span></div>\${UI.chart(charts.dailySales)}</div>
      <div class="card"><div class="card-head"><h2>Monthly sales</h2></div>\${UI.chart(charts.monthlySales, { color: 'teal' })}</div>
      <div class="card"><div class="card-head"><h2>Weekly sales (last 4 weeks)</h2></div>\${UI.chart(charts.weeklySales)}</div>
      <div class="card"><div class="card-head"><h2>Expenses vs income</h2></div>
        \${UI.chart((charts.expensesVsIncome || []).map(row => ({ label: row.label, total: row.income })))}
        <div class="chart-legend"><span>Income</span><span class="teal">Expenses: \${UI.money((charts.expensesVsIncome || []).reduce((sum, row) => sum + Number(row.expense || 0), 0))}</span></div>
      </div>
      <div class="card"><div class="card-head"><h2>Order status distribution</h2></div>
        \${UI.table([
          { key: 'label', label: 'Status', render: row => UI.badge(row.status) },
          { key: 'count', label: 'Orders', render: row => UI.number(row.count) }
        ], charts.statusDistribution || [])}
      </div>
      <div class="card"><div class="card-head"><h2>Top products</h2></div>
        \${UI.table([
          { key: 'name', label: 'Product' },
          { key: 'quantity', label: 'Units sold', render: row => UI.number(row.quantity) },
          { key: 'total', label: 'Sales', render: row => UI.money(row.total) }
        ], charts.productSales || [])}
      </div>
    </div>
    <div class="card"><div class="card-head"><h2>Needs attention</h2><a class="small" href="/owner/inventory.html">Go to inventory</a></div>
      \${UI.table([
        { key: 'name', label: 'Product' },
        { key: 'stock_quantity', label: 'In stock', render: row => '<strong>' + UI.number(row.stock_quantity) + '</strong> ' + UI.esc(row.unit) },
        { key: 'low_stock_threshold', label: 'Threshold' },
        { key: 'state', label: 'Alert', render: row => Number(row.stock_quantity) <= 0 ? '<span class="badge danger">Out of stock</span>' : '<span class="badge warning">Low stock</span>' }
      ], data.alerts || [], { emptyTitle: 'Stock levels are healthy', emptyMessage: 'Products at or below their low-stock threshold appear here.' })}
    </div>\`);
  const refresh = document.getElementById('refresh-dashboard');
  if (refresh) refresh.addEventListener('click', () => location.reload());
}
`,

  orders: `
App.boot({ role: 'owner', page: 'orders', init: async () => {
  let orders = [];
  let riders = [];
  async function load() {
    orders = (await API.get('/orders')).orders || [];
    riders = (await API.get('/admin/riders')).riders || [];
    render(orders);
  }
  function render(rows) {
    UI.setMain(\`
      <div class="page-header"><div><h1>Order management</h1><p>Approve reservations, assign riders and manage every order status.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=orders">Order report</a></div></div>
      <div class="card mb-2"><div class="row">
        <input id="search" placeholder="Search order, customer, address" style="max-width:300px">
        <select id="status-filter" style="max-width:190px"><option value="">All statuses</option>
          \${['order_received','preparing','assigned','out_for_delivery','delivered','rejected','cancelled'].map(s => '<option value="' + s + '">' + s.replace(/_/g,' ') + '</option>').join('')}</select>
        <select id="type-filter" style="max-width:180px"><option value="">All types</option><option value="rush">Rush</option><option value="scheduled">Scheduled</option></select>
        <input id="date-filter" type="date" style="max-width:180px">
      </div></div>
      <div class="card">\${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order_number) + '</strong>' },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.customer && row.customer.full_name || '—') },
        { key: 'created_at', label: 'Placed', render: row => UI.date(row.created_at, true) },
        { key: 'delivery_type', label: 'Type', render: row => row.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
        { key: 'cod_status', label: 'COD', render: row => UI.badge(row.cod_status) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'rider', label: 'Rider', render: row => UI.esc(row.delivery && row.delivery.rider && row.delivery.rider.full_name || '—') },
        { key: 'actions', label: 'Actions', actions: true, render: row => actions(row) }
      ], rows, { emptyTitle: 'No orders found', emptyMessage: 'New customer orders will appear here.' })}</div>\`);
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
        content: \`<div class="stack"><div class="alert info">Order \${UI.esc(order.order_number)} · \${UI.money(order.total_amount)}</div>
          <label class="field">Rider<select name="riderId" required><option value="">Select an active rider</option>
            \${riders.filter(rider => rider.is_active).map(rider => '<option value="' + rider.id + '">' + UI.esc(rider.full_name) + ' — ' + UI.esc(rider.phone || '') + '</option>').join('')}
          </select></label></div>\`,
        onConfirm: async (form) => { await API.post('/deliveries/assign', { orderId: order.id, riderId: form.riderId.value }); UI.toast('Rider assigned.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-review]').forEach(button => button.addEventListener('click', () => {
      const order = orders.find(row => row.id === button.dataset.review);
      UI.modal({ title: 'Review reservation', confirmLabel: 'Save decision',
        content: \`<div class="stack"><div class="alert info">Requested: \${UI.esc(order.scheduled_date)} at \${UI.esc(order.scheduled_time)}</div>
          <label class="field">Decision<select name="decision" required><option value="approved">Approve</option><option value="rescheduled">Reschedule</option><option value="rejected">Reject</option></select></label>
          <div class="form-grid"><label class="field">New date<input type="date" name="date"></label><label class="field">New time<input type="time" name="time"></label></div>
          <label class="field">Note<textarea name="note" maxlength="300"></textarea></label></div>\`,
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
      content: \`<div class="stack">
        <div class="row">\${UI.badge(order.status)} \${UI.badge(order.cod_status)} \${order.delivery_type === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'} \${order.stock_deducted ? '<span class="badge teal">Stock deducted</span>' : '<span class="badge">Stock pending</span>'}</div>
        <div class="form-grid">
          <div><div class="tiny muted">Customer</div><strong>\${UI.esc(order.customer && order.customer.full_name)}</strong></div>
          <div><div class="tiny muted">Contact</div><strong>\${UI.esc(order.customer && order.customer.phone)}</strong></div>
          <div class="full"><div class="tiny muted">Address</div><strong>\${UI.esc(order.customer && order.customer.address)}</strong></div>
          <div><div class="tiny muted">Placed</div><strong>\${UI.date(order.created_at, true)}</strong></div>
          <div><div class="tiny muted">Rider</div><strong>\${UI.esc(order.delivery && order.delivery.rider && order.delivery.rider.full_name || 'Not assigned')}</strong></div>
          \${order.scheduled_date ? '<div><div class="tiny muted">Schedule</div><strong>' + UI.esc(order.scheduled_date) + ' ' + UI.esc(order.scheduled_time || '') + '</strong></div>' : ''}
        </div>
        \${UI.table([
          { key: 'name', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'quantity', label: 'Qty' },
          { key: 'unit_price', label: 'Unit price', render: row => UI.money(row.unit_price) },
          { key: 'line_total', label: 'Total', render: row => UI.money(row.line_total) }
        ], order.items || [])}
        <div class="spread"><strong>Order total</strong><strong style="font-size:20px">\${UI.money(order.total_amount)}</strong></div>
        \${order.instructions ? '<div class="alert info">Instructions: ' + UI.esc(order.instructions) + '</div>' : ''}
        \${order.reservation ? '<div class="alert warning">Reservation: ' + UI.badge(order.reservation.status) + ' · Notes: ' + UI.esc(order.reservation.notes || '—') + '</div>' : ''}
        <div class="small muted">Status history: \${(order.history || []).map(item => UI.esc(item.status) + ' (' + UI.date(item.created_at, true) + ')').join(' → ') || 'No updates yet'}</div>
      </div>\` });
  }
  await load();
}
`,

  deliveries: `
App.boot({ role: 'owner', page: 'deliveries', init: async () => {
  let deliveries = [];
  let riders = [];
  async function load() {
    deliveries = (await API.get('/deliveries')).deliveries || [];
    riders = (await API.get('/admin/riders')).riders || [];
    render(deliveries);
  }
  function render(rows) {
    UI.setMain(\`
      <div class="page-header"><div><h1>Delivery management</h1><p>Monitor and reassign deliveries across your riders.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=deliveries">Delivery report</a></div></div>
      <div class="card mb-2"><div class="row">
        <select id="status-filter" style="max-width:200px"><option value="">All statuses</option>
          \${['order_received','preparing','assigned','out_for_delivery','delivered','cancelled'].map(s => '<option value="' + s + '">' + s.replace(/_/g,' ') + '</option>').join('')}</select>
        <input id="date-filter" type="date" style="max-width:180px">
      </div></div>
      <div class="card">\${UI.table([
        { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order && row.order.order_number) + '</strong>' },
        { key: 'priority', label: 'Priority', render: row => row.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>' },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.order && row.order.customer && row.order.customer.full_name || '—') },
        { key: 'address', label: 'Address', render: row => UI.esc(row.order && row.order.customer && row.order.customer.address || '—') },
        { key: 'rider', label: 'Rider', render: row => UI.esc(row.rider && row.rider.full_name || 'Unassigned') },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'cod', label: 'COD', render: row => UI.money(row.order && row.order.cod && row.order.cod.amount || row.order && row.order.total_amount || 0) },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button>' +
          (['preparing','assigned'].includes(row.status) ? '<button class="btn small primary" data-assign="' + row.id + '">' + (row.rider ? 'Reassign' : 'Assign') + '</button>' : '') }
      ], rows, { emptyTitle: 'No deliveries found', emptyMessage: 'Deliveries are created when customers place orders.' })}</div>\`);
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
        content: \`<div class="stack">
          <div class="row">\${UI.badge(delivery.status)} \${delivery.priority === 'rush' ? '<span class="badge danger">Rush</span>' : '<span class="badge primary">Scheduled</span>'}</div>
          <div class="form-grid">
            <div><div class="tiny muted">Order</div><strong>\${UI.esc(delivery.order && delivery.order.order_number)}</strong></div>
            <div><div class="tiny muted">Rider</div><strong>\${UI.esc(delivery.rider && delivery.rider.full_name || 'Unassigned')}</strong></div>
            <div><div class="tiny muted">Customer</div><strong>\${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.full_name)}</strong></div>
            <div><div class="tiny muted">Contact</div><strong>\${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.phone)}</strong></div>
            <div class="full"><div class="tiny muted">Address & instructions</div><strong>\${UI.esc(delivery.order && delivery.order.customer && delivery.order.customer.address)}</strong>
              <div class="small muted">\${UI.esc(delivery.order && delivery.order.instructions || '')}</div></div>
          </div>
          <div class="small muted">Timeline: \${(delivery.history || []).map(item => UI.esc(item.status) + ' (' + UI.date(item.created_at, true) + ')').join(' → ') || 'No updates'}</div>
        </div>\` });
    }));
    document.querySelectorAll('[data-assign]').forEach(button => button.addEventListener('click', () => {
      const delivery = deliveries.find(row => row.id === button.dataset.assign);
      UI.modal({ title: 'Assign rider', confirmLabel: 'Assign',
        content: \`<label class="field">Rider<select name="riderId" required><option value="">Choose rider</option>
          \${riders.filter(rider => rider.is_active).map(rider => '<option value="' + rider.id + '" ' + (delivery.rider_id === rider.id ? 'selected' : '') + '>' + UI.esc(rider.full_name) + '</option>').join('')}</select></label>\`,
        onConfirm: async (form) => { await API.post('/deliveries/assign', { orderId: delivery.order_id, riderId: form.riderId.value }); UI.toast('Rider assigned.', 'success'); load(); }
      });
    }));
  }
  await load();
}
`,

  products: `
App.boot({ role: 'owner', page: 'products', init: async () => {
  let products = [];
  async function load() { products = (await API.get('/catalog/inventory')).products || []; render(); }
  function render() {
    UI.setMain(\`
      <div class="page-header"><div><h1>Products</h1><p>Manage the water products offered to customers.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-product">＋ Add product</button></div></div>
      <div class="card">\${UI.table([
        { key: 'name', label: 'Product', render: row => '<strong>' + UI.esc(row.name) + '</strong><div class="tiny muted">' + UI.esc(row.category) + '</div>' },
        { key: 'price', label: 'Price', render: row => UI.money(row.price) },
        { key: 'unit', label: 'Unit' },
        { key: 'stock_quantity', label: 'Stock', render: row => UI.number(row.stock_quantity) + ' ' + UI.esc(row.unit) },
        { key: 'availability', label: 'Available', render: row => row.is_available ? UI.badge('approved') : UI.badge('unpaid') },
        { key: 'state', label: 'State', render: row => row.is_archived ? UI.badge('cancelled') : '<span class="badge teal">Active</span>' },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button>' + (row.is_archived ? '' : '<button class="btn small danger" data-archive="' + row.id + '">Archive</button>') }
      ], products, { emptyTitle: 'No products', emptyMessage: 'Add your first water product.' })}</div>\`);
    document.getElementById('add-product').addEventListener('click', () => form());
    document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => form(products.find(row => row.id === button.dataset.edit))));
    document.querySelectorAll('[data-archive]').forEach(button => button.addEventListener('click', async () => {
      if (!(await UI.confirm('Archive this product? It will no longer be available for new orders.'))) return;
      try { await API.post('/catalog/products/' + button.dataset.archive + '/archive', {}); UI.toast('Product archived.', 'success'); load(); }
      catch (error) { UI.toast(error.message, 'error'); }
    }));
  }
  function form(product) {
    const p = product || {};
    UI.modal({ title: product ? 'Edit product' : 'Add product', confirmLabel: product ? 'Save changes' : 'Create product',
      content: \`<div class="form-grid">
        <label class="field">Name<input name="name" required minlength="2" value="\${UI.esc(p.name || '')}"></label>
        <label class="field">Category<input name="category" required minlength="2" value="\${UI.esc(p.category || '')}"></label>
        <label class="field full">Description<textarea name="description" maxlength="500">\${UI.esc(p.description || '')}</textarea></label>
        <label class="field">Price<input name="price" type="number" step="0.01" min="0.01" required value="\${p.price || ''}"></label>
        <label class="field">Unit<input name="unit" required maxlength="20" value="\${UI.esc(p.unit || 'pcs')}"></label>
        <label class="field">Stock quantity<input name="stockQuantity" type="number" min="0" required value="\${p.stock_quantity || 0}"></label>
        <label class="field">Low stock threshold<input name="lowStockThreshold" type="number" min="0" required value="\${p.low_stock_threshold || 10}"></label>
        <label class="field checkbox-line full"><input name="isAvailable" type="checkbox" \${p.is_available === false ? '' : 'checked'}> Available for ordering</label>
      </div>\`,
      onConfirm: async (formEl) => {
        const payload = {
          name: formEl.name.value.trim(), category: formEl.category.value.trim(),
          description: formEl.description.value.trim() || null, price: Number(formEl.price.value),
          unit: formEl.unit.value.trim(), stockQuantity: Number(formEl.stockQuantity.value),
          lowStockThreshold: Number(formEl.lowStockThreshold.value), isAvailable: formEl.isAvailable.checked
        };
        if (product) await API.patch('/catalog/products/' + product.id, payload);
        else await API.post('/catalog/products', payload);
        UI.toast(product ? 'Product updated.' : 'Product created.', 'success'); load();
      }
    });
  }
  await load();
}
`,

  inventory: `
App.boot({ role: 'owner', page: 'inventory', init: async () => {
  async function load() {
    const products = (await API.get('/catalog/inventory')).products || [];
    const movements = (await API.get('/catalog/inventory/movements')).movements || [];
    const low = products.filter(item => !item.is_archived && item.stock_quantity <= item.low_stock_threshold);
    const out = products.filter(item => !item.is_archived && item.stock_quantity <= 0);
    const value = products.filter(item => !item.is_archived).reduce((sum, item) => sum + Number(item.stock_quantity) * Number(item.price), 0);
    UI.setMain(\`
      <div class="page-header"><div><h1>Inventory</h1><p>Stock levels, restocking and movement history.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=inventory">Inventory report</a></div></div>
      <div class="grid cols-4 mb-2">
        \${UI.statCard('Products', products.length, 'Catalog items')}
        \${UI.statCard('Low stock', low.length, 'At or below threshold', 'warning')}
        \${UI.statCard('Out of stock', out.length, 'Needs restocking', 'danger')}
        \${UI.statCard('Inventory value', UI.money(value), 'Based on current prices', 'teal')}
      </div>
      \${out.length ? '<div class="alert danger mb-2">Out of stock: ' + UI.esc(out.map(item => item.name).join(', ')) + '</div>' : ''}
      \${low.length && !out.length ? '<div class="alert warning mb-2">Low stock: ' + UI.esc(low.map(item => item.name).join(', ')) + '</div>' : ''}
      <div class="card mb-2"><div class="card-head"><h2>Current stock</h2></div>
        \${UI.table([
          { key: 'name', label: 'Product', render: row => '<strong>' + UI.esc(row.name) + '</strong><div class="tiny muted">' + UI.esc(row.category) + '</div>' },
          { key: 'stock_quantity', label: 'Quantity', render: row => row.stock_quantity + ' ' + UI.esc(row.unit) },
          { key: 'low_stock_threshold', label: 'Threshold' },
          { key: 'state', label: 'State', render: row => row.stock_quantity <= 0 ? UI.badge('unpaid') : (row.stock_quantity <= row.low_stock_threshold ? UI.badge('pending') : UI.badge('approved')) },
          { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small primary" data-restock="' + row.id + '">Restock</button>' }
        ], products.filter(item => !item.is_archived), { emptyTitle: 'No inventory items' })}
      </div>
      <div class="card"><div class="card-head"><h2>Inventory movements</h2></div>
        \${UI.table([
          { key: 'created_at', label: 'When', render: row => UI.date(row.created_at, true) },
          { key: 'product', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'movement_type', label: 'Type', render: row => UI.esc(row.movement_type.replace(/_/g, ' ')) },
          { key: 'change_quantity', label: 'Change', render: row => (row.change_quantity > 0 ? '+' : '') + row.change_quantity },
          { key: 'note', label: 'Note' }
        ], movements, { emptyTitle: 'No stock movements', emptyMessage: 'Restocks and approved orders are recorded here.' })}
      </div>\`);
    document.querySelectorAll('[data-restock]').forEach(button => button.addEventListener('click', () => {
      const product = products.find(item => item.id === button.dataset.restock);
      UI.modal({ title: 'Restock ' + product.name, confirmLabel: 'Add stock',
        content: \`<div class="stack"><div class="alert info">Current stock: <strong>\${product.stock_quantity} \${UI.esc(product.unit)}</strong></div>
          <label class="field">Quantity to add<input name="quantity" type="number" min="1" required></label>
          <label class="field">Note<input name="note" maxlength="200" placeholder="Delivery from supplier"></label></div>\`,
        onConfirm: async (form) => { await API.post('/catalog/products/' + product.id + '/restock', { quantity: Number(form.quantity.value), note: form.note.value || null }); UI.toast('Stock updated.', 'success'); load(); }
      });
    }));
  }
  await load();
}
`,

  sales: `
App.boot({ role: 'owner', page: 'sales', init: async () => {
  const summary = (await API.get('/sales/summary')).data || {};
  const sales = (await API.get('/sales')).sales || [];
  UI.setMain(\`
    <div class="page-header"><div><h1>Sales</h1><p>Order-based sales and COD cash records. Cash on Delivery is the only payment method.</p></div>
      <div class="header-actions"><a class="btn" href="/api/sales/export.csv">Export CSV</a><a class="btn primary" href="/owner/reports.html?type=sales">Sales report</a></div></div>
    <div class="grid cols-4 mb-2">
      \${UI.statCard('Today', UI.money(summary.today && summary.today.total), (summary.today && summary.today.orders || 0) + ' sales')}
      \${UI.statCard('This week', UI.money(summary.week && summary.week.total), (summary.week && summary.week.orders || 0) + ' sales', 'teal')}
      \${UI.statCard('This month', UI.money(summary.month && summary.month.total), (summary.month && summary.month.orders || 0) + ' sales', 'teal')}
      \${UI.statCard('Unpaid COD', UI.money(summary.all && summary.all.unpaid), (summary.unpaidOrders || 0) + ' orders awaiting cash', 'warning')}
    </div>
    <div class="card">\${UI.table([
      { key: 'order_number', label: 'Order', render: row => '<strong>' + UI.esc(row.order && row.order.order_number) + '</strong>' },
      { key: 'customer', label: 'Customer', render: row => UI.esc(row.order && row.order.customer && row.order.customer.full_name || '—') },
      { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at, true) },
      { key: 'items', label: 'Products', render: row => (row.order && row.order.items || []).map(item => UI.esc(item.product && item.product.name) + ' × ' + item.quantity).join(', ') },
      { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
      { key: 'cod_collected_amount', label: 'Collected', render: row => UI.money(row.cod_collected_amount) },
      { key: 'payment_status', label: 'Payment', render: row => UI.badge(row.payment_status) },
      { key: 'sold_at', label: 'Sold on delivery', render: row => UI.date(row.sold_at, true) }
    ], sales, { emptyTitle: 'No sales recorded', emptyMessage: 'Approved customer orders create sales records.' })}</div>\`);
}
`
};
