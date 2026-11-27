App.boot({ role: 'customer', page: 'index', init: async () => {
  let products = [];
  const cart = new Map();
  try {
    const payload = await API.get('/catalog/products');
    products = (payload.products || []).filter(product => product.is_available && !product.is_archived);
  } catch (error) {
    UI.setMain('<div class="alert danger">Unable to load products: ' + UI.esc(error.message) + '</div>');
    return;
  }

  function render() {
    const cards = products.map(product => `
      <div class="card product-card">
        <div class="product-art">💧</div>
        <div class="name">${UI.esc(product.name)}</div>
        <div class="desc">${UI.esc(product.description || product.category)}</div>
        <div class="spread"><span class="price">${UI.money(product.price)}</span><span class="tiny muted">${UI.esc(product.unit)}</span></div>
        <button class="btn primary block" data-add="${product.id}">Add to cart</button>
      </div>`).join('');
    const items = Array.from(cart.entries()).map(([id, quantity]) => {
      const product = products.find(item => item.id === id);
      if (!product) return '';
      return `<div class="cart-line">
        <div><strong>${UI.esc(product.name)}</strong><div class="tiny muted">${UI.money(product.price)} / ${UI.esc(product.unit)}</div></div>
        <div class="qty-control"><button data-minus="${id}">−</button><span>${quantity}</span><button data-plus="${id}">+</button></div>
        <strong>${UI.money(product.price * quantity)}</strong>
        <button class="btn small danger" data-remove="${id}">Remove</button>
      </div>`;
    }).join('');
    const total = Array.from(cart.entries()).reduce((sum, [id, quantity]) => {
      const product = products.find(item => item.id === id);
      return sum + (product ? Number(product.price) * quantity : 0);
    }, 0);
    UI.setMain(`
      <section class="hero">
        <div><h1>Fresh water, delivered on your schedule.</h1>
          <p>Choose from our available water products, add them to your cart and choose rush or scheduled delivery at checkout. Payment is collected on delivery (COD).</p></div>
        <div class="hero-art">💧</div>
      </section>
      <div class="page-header"><div><h1>Available products</h1><p>Prices shown are per unit. Stock is updated in real time from the station inventory.</p></div></div>
      <div class="grid cols-3 mb-2">${cards || UI.empty('No products available', 'Please check back soon.')}</div>
      <div class="card" id="cart-card">
        <div class="card-head"><h2>Your cart</h2><span class="badge primary">${cart.size} item(s)</span></div>
        ${items || UI.empty('Your cart is empty', 'Add a product above to get started.', '🛒')}
        <div class="spread mt-2"><div><span class="muted">Total payable (COD)</span><div style="font-size:24px;font-weight:800">${UI.money(total)}</div></div>
          <button class="btn primary" id="checkout" ${cart.size ? '' : 'disabled'}>Confirm order</button></div>
      </div>`);

    document.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.add; cart.set(id, (cart.get(id) || 0) + 1); render();
    }));
    document.querySelectorAll('[data-plus]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.plus; cart.set(id, (cart.get(id) || 0) + 1); render();
    }));
    document.querySelectorAll('[data-minus]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.minus; const next = (cart.get(id) || 0) - 1;
      if (next <= 0) cart.delete(id); else cart.set(id, next); render();
    }));
    document.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => {
      cart.delete(button.dataset.remove); render();
    }));
    const checkout = document.getElementById('checkout');
    if (checkout) checkout.addEventListener('click', () => checkoutModal(total));
  }

  function checkoutModal(total) {
    const today = new Date().toISOString().slice(0, 10);
    UI.modal({
      title: 'Confirm your order',
      confirmLabel: 'Place order',
      content: `
        <div class="stack">
          <div class="alert info">Payment method: <strong>Cash on Delivery (COD)</strong>. Total payable: <strong>${UI.money(total)}</strong></div>
          <label class="field">Delivery type
            <select name="deliveryType" id="delivery-type" required>
              <option value="rush">Rush order — priority delivery</option>
              <option value="scheduled">Scheduled order — choose date & time</option>
            </select>
          </label>
          <div class="form-grid hidden" id="schedule-fields">
            <label class="field">Delivery date<input type="date" name="scheduledDate" min="${today}"></label>
            <label class="field">Delivery time<input type="time" name="scheduledTime"></label>
          </div>
          <label class="field">Special instructions<textarea name="instructions" maxlength="500" placeholder="Landmark, gate code, preferred contact time..."></textarea></label>
        </div>`,
      onConfirm: async (form) => {
        const deliveryType = form.deliveryType.value;
        const scheduledDate = form.scheduledDate ? form.scheduledDate.value : '';
        const scheduledTime = form.scheduledTime ? form.scheduledTime.value : '';
        if (deliveryType === 'scheduled' && (!scheduledDate || !scheduledTime)) throw new Error('Choose a date and time for scheduled delivery.');
        const items = Array.from(cart.entries()).map(([productId, quantity]) => ({ productId, quantity }));
        const result = await API.post('/orders', {
          customerId: App.user.id, deliveryType, items,
          instructions: form.instructions.value.trim() || null,
          scheduledDate: scheduledDate || null, scheduledTime: scheduledTime || null
        });
        UI.toast('Order placed: ' + result.order.orderNumber, 'success');
        cart.clear();
        window.location.replace('/customer/tracking.html?ref=' + encodeURIComponent(result.order.orderNumber));
      }
    });
    const select = document.getElementById('delivery-type');
    const fields = document.getElementById('schedule-fields');
    if (select && fields) {
      select.addEventListener('change', () => {
        fields.classList.toggle('hidden', select.value !== 'scheduled');
        const dateInput = fields.querySelector('input[type=date]');
        const timeInput = fields.querySelector('input[type=time]');
        if (select.value === 'scheduled') { dateInput.required = true; timeInput.required = true; }
        else { dateInput.required = false; timeInput.required = false; }
      });
    }
  }

  render();
} });
