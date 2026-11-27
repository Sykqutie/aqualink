App.boot({ role: 'owner', page: 'products', init: async () => {
  let products = [];
  async function load() { products = (await API.get('/catalog/inventory')).products || []; render(); }
  function render() {
    UI.setMain(`
      <div class="page-header"><div><h1>Products</h1><p>Manage the water products offered to customers.</p></div>
        <div class="header-actions"><button class="btn primary" id="add-product">＋ Add product</button></div></div>
      <div class="card">${UI.table([
        { key: 'name', label: 'Product', render: row => '<strong>' + UI.esc(row.name) + '</strong><div class="tiny muted">' + UI.esc(row.category) + '</div>' },
        { key: 'price', label: 'Price', render: row => UI.money(row.price) },
        { key: 'unit', label: 'Unit' },
        { key: 'stock_quantity', label: 'Stock', render: row => UI.number(row.stock_quantity) + ' ' + UI.esc(row.unit) },
        { key: 'availability', label: 'Available', render: row => row.is_available ? UI.badge('approved') : UI.badge('unpaid') },
        { key: 'state', label: 'State', render: row => row.is_archived ? UI.badge('cancelled') : '<span class="badge teal">Active</span>' },
        { key: 'actions', label: 'Actions', actions: true, render: row => '<button class="btn small" data-edit="' + row.id + '">Edit</button>' + (row.is_archived ? '' : '<button class="btn small danger" data-archive="' + row.id + '">Archive</button>') }
      ], products, { emptyTitle: 'No products', emptyMessage: 'Add your first water product.' })}</div>`);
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
      content: `<div class="form-grid">
        <label class="field">Name<input name="name" required minlength="2" value="${UI.esc(p.name || '')}"></label>
        <label class="field">Category<input name="category" required minlength="2" value="${UI.esc(p.category || '')}"></label>
        <label class="field full">Description<textarea name="description" maxlength="500">${UI.esc(p.description || '')}</textarea></label>
        <label class="field">Price<input name="price" type="number" step="0.01" min="0.01" required value="${p.price || ''}"></label>
        <label class="field">Unit<input name="unit" required maxlength="20" value="${UI.esc(p.unit || 'pcs')}"></label>
        <label class="field">Stock quantity<input name="stockQuantity" type="number" min="0" required value="${p.stock_quantity || 0}"></label>
        <label class="field">Low stock threshold<input name="lowStockThreshold" type="number" min="0" required value="${p.low_stock_threshold || 10}"></label>
        <label class="field checkbox-line full"><input name="isAvailable" type="checkbox" ${p.is_available === false ? '' : 'checked'}> Available for ordering</label>
      </div>`,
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
});
