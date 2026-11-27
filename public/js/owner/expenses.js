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
    UI.setMain(`
      <div class="page-header"><div><h1>Expenses</h1><p>Record and monitor business spending.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-expense">＋ Record expense</button></div></div>
      <div class="grid cols-3 mb-2">
        ${UI.statCard('Total expenses', UI.money(total), expenses.length + ' records', 'warning')}
        ${UI.statCard('Fuel & utilities', UI.money((byCategory.Fuel || 0) + (byCategory.Electricity || 0) + (byCategory['Water Utilities'] || 0)), 'Combined categories')}
        ${UI.statCard('Monthly summary', UI.money(expenses.filter(item => String(item.expense_date).slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((sum, item) => sum + Number(item.amount), 0)), 'Current month')}
      </div>
      <div class="card mb-2"><div class="row">
        <select id="category-filter" style="max-width:200px"><option value="">All categories</option>
          ${['Fuel','Electricity','Water Utilities','Maintenance','Supplies','Salaries','Other'].map(c => '<option>' + c + '</option>').join('')}</select>
        <input id="date-from" type="date" style="max-width:180px"><input id="date-to" type="date" style="max-width:180px">
      </div></div>
      <div class="card">${UI.table([
        { key: 'name', label: 'Expense' },
        { key: 'category', label: 'Category', render: row => UI.esc(row.category) },
        { key: 'amount', label: 'Amount', render: row => UI.money(row.amount) },
        { key: 'expense_date', label: 'Date', render: row => UI.date(row.expense_date) },
        { key: 'description', label: 'Description' },
        { key: 'recorded_by_profile', label: 'Recorded by', render: row => UI.esc(row.recorded_by_profile && row.recorded_by_profile.full_name || '—') },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button><button class="btn small danger" data-delete="' + row.id + '">Delete</button>' }
      ], expenses, { emptyTitle: 'No expenses recorded', emptyMessage: 'Record fuel, utilities, supplies and other costs.' })}</div>`);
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
      content: `<div class="form-grid">
        <label class="field">Expense name<input name="name" required minlength="2" value="${UI.esc(e.name || '')}"></label>
        <label class="field">Category<select name="category" required>
          ${['Fuel','Electricity','Water Utilities','Maintenance','Supplies','Salaries','Other'].map(c => '<option ' + (e.category === c ? 'selected' : '') + '>' + c + '</option>').join('')}
        </select></label>
        <label class="field">Amount<input name="amount" type="number" step="0.01" min="0.01" required value="${e.amount || ''}"></label>
        <label class="field">Date<input name="expenseDate" type="date" required value="${e.expense_date || new Date().toISOString().slice(0, 10)}"></label>
        <label class="field full">Description<textarea name="description" maxlength="500">${UI.esc(e.description || '')}</textarea></label>
      </div>`,
      onConfirm: async (formEl) => {
        const payload = { name: formEl.name.value.trim(), category: formEl.category.value, amount: Number(formEl.amount.value), expenseDate: formEl.expenseDate.value, description: formEl.description.value.trim() || null };
        if (expense) await API.patch('/admin/expenses/' + expense.id, payload); else await API.post('/admin/expenses', payload);
        UI.toast(expense ? 'Expense updated.' : 'Expense recorded.', 'success'); load();
      }
    });
  }
  await load();
}
});
