'use strict';

module.exports = {
  customers: `
App.boot({ role: 'owner', page: 'customers', init: async () => {
  const customers = (await API.get('/admin/customers')).customers || [];
  function render(rows) {
    UI.setMain(\`
      <div class="page-header"><div><h1>Customers</h1><p>Registered customers, contact details and purchase history.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=customers">Customer report</a></div></div>
      <div class="card mb-2"><input id="search" placeholder="Search name, phone, email or address" style="max-width:360px"></div>
      <div class="card">\${UI.table([
        { key: 'full_name', label: 'Customer', render: row => '<strong>' + UI.esc(row.full_name) + '</strong>' },
        { key: 'phone', label: 'Contact' },
        { key: 'email', label: 'Email' },
        { key: 'address', label: 'Address' },
        { key: 'orders', label: 'Orders', render: row => (row.orders || []).length },
        { key: 'purchases', label: 'Total purchases', render: row => UI.money((row.orders || []).reduce((sum, order) => sum + Number(order.total_amount), 0)) },
        { key: 'joined', label: 'Joined', render: row => UI.date(row.created_at) },
        { key: 'actions', label: '', actions: true, render: row => '<button class="btn small" data-view="' + row.id + '">Details</button>' }
      ], rows, { emptyTitle: 'No customers yet', emptyMessage: 'Registered customers will appear here.' })}</div>\`);
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const customer = customers.find(row => row.id === button.dataset.view);
      UI.modal({ title: customer.full_name, large: true, showConfirm: false, cancelLabel: 'Close',
        content: \`<div class="stack">
          <div class="form-grid">
            <div><div class="tiny muted">Contact</div><strong>\${UI.esc(customer.phone)}</strong></div>
            <div><div class="tiny muted">Email</div><strong>\${UI.esc(customer.email)}</strong></div>
            <div class="full"><div class="tiny muted">Delivery address</div><strong>\${UI.esc(customer.address)}</strong></div>
          </div>
          <h3>Order history</h3>
          \${UI.table([
            { key: 'order_number', label: 'Order' },
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'total_amount', label: 'Total', render: row => UI.money(row.total_amount) },
            { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
          ], customer.orders || [])}
          <h3>Feedback</h3>
          \${UI.table([
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'type', label: 'Type' },
            { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
            { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 100)) }
          ], customer.feedback || [])}
        </div>\` });
    }));
  }
  render(customers);
  document.getElementById('search').addEventListener('input', (event) => {
    const needle = event.target.value.toLowerCase();
    render(customers.filter(row => [row.full_name, row.phone, row.email, row.address].some(value => value && String(value).toLowerCase().includes(needle))));
  });
}
`,

  riders: `
App.boot({ role: 'owner', page: 'riders', init: async () => {
  let riders = [];
  let performance = [];
  async function load() {
    riders = (await API.get('/admin/riders')).riders || [];
    try { performance = (await API.get('/admin/riders/performance')).riders || []; } catch (_) { performance = []; }
    render();
  }
  function render() {
    UI.setMain(\`
      <div class="page-header"><div><h1>Riders</h1><p>Manage rider accounts, delivery history and COD collections.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-rider">＋ Add rider</button></div></div>
      <div class="card mb-2"><div class="card-head"><h2>Performance</h2></div>
        \${UI.table([
          { key: 'rider_name', label: 'Rider' },
          { key: 'assigned', label: 'Assigned', render: row => UI.number(row.assigned) },
          { key: 'completed', label: 'Completed', render: row => UI.number(row.completed) },
          { key: 'collected', label: 'COD collected', render: row => UI.money(row.collected) },
          { key: 'is_active', label: 'Status', render: row => row.is_active ? UI.badge('approved') : UI.badge('cancelled') }
        ], performance, { emptyTitle: 'No performance data' })}
      </div>
      <div class="card">\${UI.table([
        { key: 'full_name', label: 'Rider', render: row => '<strong>' + UI.esc(row.full_name) + '</strong>' },
        { key: 'phone', label: 'Contact' },
        { key: 'email', label: 'Email' },
        { key: 'assigned', label: 'Assigned deliveries', render: row => (row.deliveries || []).length },
        { key: 'completed', label: 'Completed', render: row => (row.deliveries || []).filter(item => item.status === 'delivered').length },
        { key: 'is_active', label: 'Status', render: row => row.is_active ? UI.badge('approved') : UI.badge('cancelled') },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button><button class="btn small" data-history="' + row.id + '">History</button>' }
      ], riders, { emptyTitle: 'No riders yet', emptyMessage: 'Add a rider account to start assigning deliveries.' })}</div>\`);
    document.getElementById('add-rider').addEventListener('click', () => riderForm());
    document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => riderForm(riders.find(row => row.id === button.dataset.edit))));
    document.querySelectorAll('[data-history]').forEach(button => button.addEventListener('click', () => {
      const rider = riders.find(row => row.id === button.dataset.history);
      const deliveries = rider.deliveries || [];
      const cod = deliveries.reduce((sum, item) => sum + Number(item.order && item.order.cod && item.order.cod.amount || 0), 0);
      UI.modal({ title: rider.full_name + ' — delivery history', large: true, showConfirm: false, cancelLabel: 'Close',
        content: \`<div class="stack"><div class="grid cols-3">
          \${UI.statCard('Assigned', deliveries.length, 'Total')}
          \${UI.statCard('Completed', deliveries.filter(item => item.status === 'delivered').length, 'Delivered', 'teal')}
          \${UI.statCard('COD collected', UI.money(cod), 'Recorded cash')}
        </div>\${UI.table([
          { key: 'order', label: 'Order', render: row => UI.esc(row.order && row.order.order_number) },
          { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
          { key: 'date', label: 'Assigned', render: row => UI.date(row.created_at, true) },
          { key: 'amount', label: 'Order value', render: row => UI.money(row.order && row.order.total_amount) }
        ], deliveries)}</div>\` });
    }));
  }
  function riderForm(rider) {
    UI.modal({ title: rider ? 'Edit rider' : 'Add rider', confirmLabel: rider ? 'Save changes' : 'Create account',
      content: \`<div class="form-grid">
        <label class="field">Full name<input name="fullName" required minlength="2" value="\${UI.esc(rider && rider.full_name || '')}"></label>
        <label class="field">Contact number<input name="phone" required pattern="[0-9+\\-\\s()]{7,20}" value="\${UI.esc(rider && rider.phone || '')}"></label>
        <label class="field">Email<input name="email" type="email" required value="\${UI.esc(rider && rider.email || '')}" \${rider ? 'disabled' : ''}></label>
        \${rider ? '' : '<label class="field">Temporary password<input name="password" type="password" minlength="8" required></label>'}
        \${rider ? '<label class="field checkbox-line"><input name="isActive" type="checkbox" ' + (rider.is_active ? 'checked' : '') + '> Active account</label>' : ''}
      </div>\`,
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
`,

  expenses: `
App.boot({ role: 'owner', page: 'expenses', init: async () => {
  let expenses = [];
  async function load() {
    const params = new URLSearchParams();
    const category = document.getElementById('category-filter') && document.getElementById('category-filter').value;
    const from = document.getElementById('date-from') && document.getElementById('date-from').value;
    const to = document.getElementById('date-to') && document.getElementById('date-to').value;
    if (category) params.set('category', category);
    if (from) params.set('dateFrom', from);
    if (to) params.set('dateTo', to);
    const query = params.toString();
    expenses = (await API.get('/admin/expenses' + (query ? '?' + query : ''))).expenses || [];
    render();
  }
  function render() {
    const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
    const byCategory = {};
    expenses.forEach(item => { byCategory[item.category] = (byCategory[item.category] || 0) + Number(item.amount); });
    UI.setMain(\`
      <div class="page-header"><div><h1>Expenses</h1><p>Record and monitor business spending.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-expense">＋ Record expense</button></div></div>
      <div class="grid cols-3 mb-2">
        \${UI.statCard('Total expenses', UI.money(total), expenses.length + ' records', 'warning')}
        \${UI.statCard('Fuel & utilities', UI.money((byCategory.Fuel || 0) + (byCategory.Electricity || 0) + (byCategory['Water Utilities'] || 0)), 'Combined categories')}
        \${UI.statCard('Monthly summary', UI.money(expenses.filter(item => String(item.expense_date).slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((sum, item) => sum + Number(item.amount), 0)), 'Current month')}
      </div>
      <div class="card mb-2"><div class="row">
        <select id="category-filter" style="max-width:200px"><option value="">All categories</option>
          \${['Fuel','Electricity','Water Utilities','Maintenance','Supplies','Salaries','Other'].map(c => '<option>' + c + '</option>').join('')}</select>
        <input id="date-from" type="date" style="max-width:180px"><input id="date-to" type="date" style="max-width:180px">
      </div></div>
      <div class="card">\${UI.table([
        { key: 'name', label: 'Expense' },
        { key: 'category', label: 'Category', render: row => UI.esc(row.category) },
        { key: 'amount', label: 'Amount', render: row => UI.money(row.amount) },
        { key: 'expense_date', label: 'Date', render: row => UI.date(row.expense_date) },
        { key: 'description', label: 'Description' },
        { key: 'recorded_by_profile', label: 'Recorded by', render: row => UI.esc(row.recorded_by_profile && row.recorded_by_profile.full_name || '—') },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button><button class="btn small danger" data-delete="' + row.id + '">Delete</button>' }
      ], expenses, { emptyTitle: 'No expenses recorded', emptyMessage: 'Record fuel, utilities, supplies and other costs.' })}</div>\`);
    document.getElementById('add-expense').addEventListener('click', () => form());
    document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => form(expenses.find(item => item.id === button.dataset.edit))));
    document.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', async () => {
      if (!(await UI.confirm('Delete this expense record?'))) return;
      try { await API.del('/admin/expenses/' + button.dataset.delete); UI.toast('Expense deleted.', 'success'); load(); }
      catch (error) { UI.toast(error.message, 'error'); }
    }));
    ['category-filter', 'date-from', 'date-to'].forEach(id => document.getElementById(id).addEventListener('change', load));
  }
  function form(expense) {
    const e = expense || {};
    UI.modal({ title: expense ? 'Edit expense' : 'Record expense', confirmLabel: expense ? 'Save changes' : 'Save expense',
      content: \`<div class="form-grid">
        <label class="field">Expense name<input name="name" required minlength="2" value="\${UI.esc(e.name || '')}"></label>
        <label class="field">Category<select name="category" required>
          \${['Fuel','Electricity','Water Utilities','Maintenance','Supplies','Salaries','Other'].map(c => '<option ' + (e.category === c ? 'selected' : '') + '>' + c + '</option>').join('')}
        </select></label>
        <label class="field">Amount<input name="amount" type="number" step="0.01" min="0.01" required value="\${e.amount || ''}"></label>
        <label class="field">Date<input name="expenseDate" type="date" required value="\${e.expense_date || new Date().toISOString().slice(0, 10)}"></label>
        <label class="field full">Description<textarea name="description" maxlength="500">\${UI.esc(e.description || '')}</textarea></label>
      </div>\`,
      onConfirm: async (formEl) => {
        const payload = { name: formEl.name.value.trim(), category: formEl.category.value, amount: Number(formEl.amount.value), expenseDate: formEl.expenseDate.value, description: formEl.description.value.trim() || null };
        if (expense) await API.patch('/admin/expenses/' + expense.id, payload); else await API.post('/admin/expenses', payload);
        UI.toast(expense ? 'Expense updated.' : 'Expense recorded.', 'success'); load();
      }
    });
  }
  await load();
}
`,

  reports: `
App.boot({ role: 'owner', page: 'reports', init: async () => {
  const types = [
    ['sales', 'Daily / weekly / monthly sales'], ['orders', 'Order report'], ['deliveries', 'Delivery report'],
    ['inventory', 'Inventory report'], ['expenses', 'Expense report'], ['cod', 'COD collection report'],
    ['riders', 'Rider performance'], ['customers', 'Customer report'], ['profit', 'Profit summary']
  ];
  const requested = new URLSearchParams(location.search).get('type') || 'sales';
  let current = requested;
  UI.setMain(\`
    <div class="page-header"><div><h1>Business reports</h1><p>Reports are generated directly from Supabase records.</p></div></div>
    <div class="card mb-2"><div class="row">
      <select id="report-type" style="max-width:260px">\${types.map(([key, label]) => '<option value="' + key + '" ' + (key === current ? 'selected' : '') + '>' + label + '</option>').join('')}</select>
      <input id="date-from" type="date"><input id="date-to" type="date">
      <button class="btn primary" id="generate">Generate</button>
      <button class="btn" id="print">Print</button>
      <a class="btn" id="export" href="#">Export CSV</a>
    </div></div>
    <div id="report-output">\${UI.loading()}</div>\`);
  document.getElementById('report-type').addEventListener('change', (event) => { current = event.target.value; generate(); });
  document.querySelectorAll('#date-from,#date-to').forEach(input => input.addEventListener('change', generate));
  document.getElementById('generate').addEventListener('click', generate);
  document.getElementById('print').addEventListener('click', () => window.print());
  async function generate() {
    const output = document.getElementById('report-output');
    output.innerHTML = UI.loading();
    const from = document.getElementById('date-from').value;
    const to = document.getElementById('date-to').value;
    const params = new URLSearchParams();
    if (from) params.set('dateFrom', from);
    if (to) params.set('dateTo', to);
    document.getElementById('export').href = '/api/reports/' + current + '/export' + (params.toString() ? '?' + params : '');
    try {
      const data = (await API.get('/reports/' + current + (params.toString() ? '?' + params : ''))).data || {};
      const rows = data.rows || data.products || [];
      const summary = data.summary || {};
      const columns = rows.length ? Object.keys(rows[0]).filter(key => typeof rows[0][key] !== 'object' && key !== 'id').slice(0, 10) : [];
      output.innerHTML = \`<div class="card">
        <div class="card-head"><div><h2>\${UI.esc(types.find(item => item[0] === current)[1])}</h2>
          <div class="small muted">Generated \${UI.date(new Date(), true)} · \${rows.length} record(s)</div></div></div>
        <div class="grid cols-4 mb-2">\${Object.keys(summary).filter(key => typeof summary[key] !== 'object').slice(0, 4).map(key =>
          UI.statCard(key.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase()), typeof summary[key] === 'number' && key.toLowerCase().includes('total') || key.toLowerCase().includes('revenue') || key.toLowerCase().includes('profit') || key.toLowerCase().includes('collected') || key.toLowerCase().includes('purchases') ? UI.money(summary[key]) : UI.number(summary[key]))
        ).join('')}</div>
        \${summary.byCategory ? '<div class="alert info mb-2">By category: ' + UI.esc(Object.entries(summary.byCategory).map(([key, value]) => key + ': ' + UI.money(value)).join(' · ')) + '</div>' : ''}
        \${UI.table(columns.map(key => ({ key, label: key.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase()), render: row => typeof row[key] === 'number' ? UI.number(row[key]) : UI.esc(row[key]) })), rows,
          { emptyTitle: 'No records for this period', emptyMessage: 'Adjust the date filters and generate again.' })}
      </div>\`;
    } catch (error) { output.innerHTML = '<div class="alert danger">' + UI.esc(error.message) + '</div>'; }
  }
  await generate();
}
`,

  feedback: `
App.boot({ role: 'owner', page: 'feedback', init: async () => {
  let rows = [];
  async function load() {
    const type = document.getElementById('type-filter') ? document.getElementById('type-filter').value : '';
    const status = document.getElementById('status-filter') ? document.getElementById('status-filter').value : '';
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (status) params.set('status', status);
    rows = (await API.get('/feedback' + (params.toString() ? '?' + params : ''))).feedback || [];
    render();
  }
  function render() {
    UI.setMain(\`
      <div class="page-header"><div><h1>Feedback & complaints</h1><p>Customer ratings, suggestions and complaint resolution.</p></div></div>
      <div class="grid cols-3 mb-2">
        \${UI.statCard('Total submissions', rows.length, 'All feedback')}
        \${UI.statCard('Complaints', rows.filter(row => row.type === 'complaint').length, 'Submitted by customers', 'warning')}
        \${UI.statCard('Average rating', (rows.reduce((sum, row) => sum + Number(row.rating), 0) / (rows.length || 1)).toFixed(1) + ' / 5', 'Customer satisfaction', 'teal')}
      </div>
      <div class="card mb-2"><div class="row">
        <select id="type-filter" style="max-width:200px"><option value="">All types</option><option value="feedback">Feedback</option><option value="complaint">Complaint</option><option value="suggestion">Suggestion</option></select>
        <select id="status-filter" style="max-width:200px"><option value="">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select>
      </div></div>
      <div class="card">\${UI.table([
        { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at, true) },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.customer && row.customer.full_name || '—') },
        { key: 'order', label: 'Order', render: row => UI.esc(row.order && row.order.order_number || '—') },
        { key: 'type', label: 'Type', render: row => UI.esc(row.type) },
        { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
        { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 120)) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'actions', label: 'Actions', actions: true, render: row => row.type === 'complaint' && row.status !== 'resolved' ? '<button class="btn small primary" data-resolve="' + row.id + '">Resolve</button>' : '<button class="btn small" data-view="' + row.id + '">View</button>' }
      ], rows, { emptyTitle: 'No feedback yet', emptyMessage: 'Customer ratings and complaints will appear here.' })}</div>\`);
    ['type-filter', 'status-filter'].forEach(id => document.getElementById(id).addEventListener('change', load));
    document.querySelectorAll('[data-resolve]').forEach(button => button.addEventListener('click', () => {
      UI.modal({ title: 'Resolve complaint', confirmLabel: 'Save resolution',
        content: \`<div class="stack"><label class="field">Response or resolution note<textarea name="response" required minlength="3"></textarea></label>
          <div class="tiny muted">The customer will receive a notification when the complaint is resolved.</div></div>\`,
        onConfirm: async (form) => { await API.post('/feedback/' + button.dataset.resolve + '/resolve', { response: form.response.value.trim() }); UI.toast('Complaint resolved.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const row = rows.find(item => item.id === button.dataset.view);
      UI.modal({ title: 'Feedback detail', showConfirm: false, cancelLabel: 'Close',
        content: \`<div class="stack"><div class="row">\${UI.badge(row.type)} \${UI.badge(row.status)} <strong>\${'★'.repeat(row.rating)}</strong></div>
          <p>\${UI.esc(row.comment)}</p>
          \${row.resolution ? '<div class="alert success">Resolution: ' + UI.esc(row.resolution.response) + ' · ' + UI.date(row.resolution.resolved_at, true) + '</div>' : ''}
        </div>\` });
    }));
  }
  await load();
}
`,

  settings: `
App.boot({ role: 'owner', page: 'settings', init: async (user) => {
  const settings = (await API.get('/admin/settings')).settings || {};
  UI.setMain(\`
    <div class="page-header"><div><h1>Settings</h1><p>Business information and account security.</p></div></div>
    <div class="grid cols-2">
      <div class="card"><div class="card-head"><h2>Business details</h2></div>
        <form id="settings-form" class="stack" novalidate>
          <label class="field">Business name<input name="businessName" value="\${UI.esc(settings.business_name || 'AquaLink Water Refilling Station')}" required></label>
          <label class="field">Contact number<input name="contactNumber" value="\${UI.esc(settings.contact_number || '')}" pattern="[0-9+\\-\\s()]{7,20}"></label>
          <label class="field">Email<input name="email" type="email" value="\${UI.esc(settings.email || '')}"></label>
          <label class="field">Address<textarea name="address">\${UI.esc(settings.address || '')}</textarea></label>
          <label class="field">Default low-stock threshold<input name="lowStockThreshold" type="number" min="0" value="\${settings.low_stock_threshold || 10}"></label>
          <button class="btn primary" type="submit">Save settings</button>
        </form>
      </div>
      <div class="stack">
        <div class="card"><div class="card-head"><h2>Owner account</h2></div>
          <form id="owner-form" class="stack" novalidate>
            <label class="field">Full name<input name="fullName" value="\${UI.esc(user.fullName)}" required></label>
            <label class="field">Contact number<input name="phone" value="\${UI.esc(user.profile && user.profile.phone || '')}" pattern="[0-9+\\-\\s()]{7,20}"></label>
            <button class="btn" type="submit">Save profile</button>
          </form>
        </div>
        <div class="card"><div class="card-head"><h2>Change password</h2></div>
          <form id="password-form" class="stack" novalidate>
            <label class="field">New password<input name="newPassword" type="password" minlength="8" required></label>
            <label class="field">Confirm password<input name="confirm" type="password" minlength="8" required></label>
            <div class="field-error" id="password-error"></div>
            <button class="btn" type="submit">Update password</button>
          </form>
        </div>
      </div>
    </div>\`);
  document.getElementById('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try {
      await API.patch('/admin/settings', {
        businessName: form.businessName.value.trim(), contactNumber: form.contactNumber.value.trim(),
        email: form.email.value.trim(), address: form.address.value.trim(), lowStockThreshold: Number(form.lowStockThreshold.value)
      });
      UI.toast('Business settings saved.', 'success');
    } catch (error) { UI.toast(error.message, 'error'); }
  });
  document.getElementById('owner-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    try { await API.patch('/auth/profile', { fullName: form.fullName.value, phone: form.phone.value }); UI.toast('Profile saved.', 'success'); }
    catch (error) { UI.toast(error.message, 'error'); }
  });
  document.getElementById('password-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const error = document.getElementById('password-error'); error.textContent = '';
    if (form.newPassword.value !== form.confirm.value) { error.textContent = 'Passwords do not match.'; return; }
    try { await API.patch('/auth/password', { newPassword: form.newPassword.value }); UI.toast('Password updated.', 'success'); form.reset(); }
    catch (err) { error.textContent = err.message; }
  });
}
`
};
