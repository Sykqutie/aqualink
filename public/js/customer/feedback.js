App.boot({ role: 'customer', page: 'feedback', init: async () => {
  let orders = [];
  let rows = [];
  async function load() {
    orders = (await API.get('/orders/mine')).orders || [];
    rows = (await API.get('/feedback/mine')).feedback || [];
    const delivered = orders.filter(order => order.status === 'delivered');
    const params = new URLSearchParams(location.search);
    const preselect = params.get('order') || '';
    UI.setMain(`
      <div class="page-header"><div><h1>Ratings & feedback</h1><p>Rate completed deliveries, send complaints or share suggestions.</p></div></div>
      <div class="grid cols-2">
        <div class="card"><div class="card-head"><h2>Send feedback</h2></div>
          <form id="feedback-form" class="stack" novalidate>
            <label class="field">Completed order
              <select name="orderId" required><option value="">Select a delivered order</option>
                ${delivered.map(order => '<option value="' + order.id + '" ' + (order.id === preselect ? 'selected' : '') + '>' + UI.esc(order.order_number) + ' — ' + UI.date(order.created_at) + '</option>').join('')}
              </select></label>
            <label class="field">Type<select name="type" required><option value="feedback">Feedback</option><option value="complaint">Complaint</option><option value="suggestion">Suggestion</option></select></label>
            <label class="field">Rating<select name="rating" required><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
            <label class="field">Satisfaction<select name="satisfaction"><option value="very_satisfied">Very satisfied</option><option value="satisfied">Satisfied</option><option value="neutral">Neutral</option><option value="dissatisfied">Dissatisfied</option></select></label>
            <label class="field">Comments<textarea name="comment" required minlength="3" maxlength="1000"></textarea></label>
            <div class="field-error" id="feedback-error"></div>
            <button class="btn primary" type="submit">Submit feedback</button>
          </form>
        </div>
        <div class="card"><div class="card-head"><h2>Your submissions</h2></div>
          ${UI.table([
            { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at) },
            { key: 'type', label: 'Type', render: row => UI.esc(row.type) },
            { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
            { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 80)) },
            { key: 'status', label: 'Status', render: row => UI.badge(row.status) }
          ], rows, { emptyTitle: 'Nothing submitted yet', emptyMessage: 'Your feedback history will appear here.' })}
        </div>
      </div>`);
    document.getElementById('feedback-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!form.reportValidity()) return;
      const error = document.getElementById('feedback-error'); error.textContent = '';
      try {
        await API.post('/feedback', {
          orderId: form.orderId.value, type: form.type.value, rating: Number(form.rating.value),
          satisfaction: form.satisfaction.value, comment: form.comment.value.trim()
        });
        UI.toast('Thank you for your feedback!', 'success');
        load();
      } catch (err) { error.textContent = err.message; }
    });
  }
  await load();
}
});
