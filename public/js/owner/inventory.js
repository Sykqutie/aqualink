App.boot({ role: 'owner', page: 'inventory', init: async () => {
  async function load() {
    const products = (await API.get('/catalog/inventory')).products || [];
    const movements = (await API.get('/catalog/inventory/movements')).movements || [];
    const low = products.filter(item => !item.is_archived && item.stock_quantity <= item.low_stock_threshold);
    const out = products.filter(item => !item.is_archived && item.stock_quantity <= 0);
    const value = products.filter(item => !item.is_archived).reduce((sum, item) => sum + Number(item.stock_quantity) * Number(item.price), 0);
    UI.setMain(`
      <div class="page-header"><div><h1>Inventory</h1><p>Stock levels, restocking and movement history.</p></div>
        <div class="header-actions"><a class="btn" href="/owner/reports.html?type=inventory">Inventory report</a></div></div>
      <div class="grid cols-4 mb-2">
        ${UI.statCard('Products', products.length, 'Catalog items')}
        ${UI.statCard('Low stock', low.length, 'At or below threshold', 'warning')}
        ${UI.statCard('Out of stock', out.length, 'Needs restocking', 'danger')}
        ${UI.statCard('Inventory value', UI.money(value), 'Based on current prices', 'teal')}
      </div>
      ${out.length ? '<div class="alert danger mb-2">Out of stock: ' + UI.esc(out.map(item => item.name).join(', ')) + '</div>' : ''}
      ${low.length && !out.length ? '<div class="alert warning mb-2">Low stock: ' + UI.esc(low.map(item => item.name).join(', ')) + '</div>' : ''}
      <div class="card mb-2"><div class="card-head"><h2>Current stock</h2></div>
        ${UI.table([
          { key: 'name', label: 'Product', render: row => '<strong>' + UI.esc(row.name) + '</strong><div class="tiny muted">' + UI.esc(row.category) + '</div>' },
          { key: 'stock_quantity', label: 'Quantity', render: row => row.stock_quantity + ' ' + UI.esc(row.unit) },
          { key: 'low_stock_threshold', label: 'Threshold' },
          { key: 'state', label: 'State', render: row => row.stock_quantity <= 0 ? UI.badge('unpaid') : (row.stock_quantity <= row.low_stock_threshold ? UI.badge('pending') : UI.badge('approved')) },
          { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small primary" data-restock="' + row.id + '">Restock</button>' }
        ], products.filter(item => !item.is_archived), { emptyTitle: 'No inventory items' })}
      </div>
      <div class="card"><div class="card-head"><h2>Inventory movements</h2></div>
        ${UI.table([
          { key: 'created_at', label: 'When', render: row => UI.date(row.created_at, true) },
          { key: 'product', label: 'Product', render: row => UI.esc(row.product && row.product.name) },
          { key: 'movement_type', label: 'Type', render: row => UI.esc(row.movement_type.replace(/_/g, ' ')) },
          { key: 'change_quantity', label: 'Change', render: row => (row.change_quantity > 0 ? '+' : '') + row.change_quantity },
          { key: 'note', label: 'Note' }
        ], movements, { emptyTitle: 'No stock movements', emptyMessage: 'Restocks and approved orders are recorded here.' })}
      </div>`);
    document.querySelectorAll('[data-restock]').forEach(button => button.addEventListener('click', () => {
      const product = products.find(item => item.id === button.dataset.restock);
      UI.modal({ title: 'Restock ' + product.name, confirmLabel: 'Add stock',
        content: `<div class="stack"><div class="alert info">Current stock: <strong>${product.stock_quantity} ${UI.esc(product.unit)}</strong></div>
          <label class="field">Quantity to add<input name="quantity" type="number" min="1" required></label>
          <label class="field">Note<input name="note" maxlength="200" placeholder="Delivery from supplier"></label></div>`,
        onConfirm: async (form) => { await API.post('/catalog/products/' + product.id + '/restock', { quantity: Number(form.quantity.value), note: form.note.value || null }); UI.toast('Stock updated.', 'success'); load(); }
      });
    }));
  }
  await load();
}
});
