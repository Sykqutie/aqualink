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
    UI.setMain(`
      <div class="page-header"><div><h1>Feedback & complaints</h1><p>Customer ratings, suggestions and complaint resolution.</p></div></div>
      <div class="grid cols-3 mb-2">
        ${UI.statCard('Total submissions', rows.length, 'All feedback')}
        ${UI.statCard('Complaints', rows.filter(row => row.type === 'complaint').length, 'Submitted by customers', 'warning')}
        ${UI.statCard('Average rating', (rows.reduce((sum, row) => sum + Number(row.rating), 0) / (rows.length || 1)).toFixed(1) + ' / 5', 'Customer satisfaction', 'teal')}
      </div>
      <div class="card mb-2"><div class="row">
        <select id="type-filter" style="max-width:200px"><option value="">All types</option><option value="feedback">Feedback</option><option value="complaint">Complaint</option><option value="suggestion">Suggestion</option></select>
        <select id="status-filter" style="max-width:200px"><option value="">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select>
      </div></div>
      <div class="card">${UI.table([
        { key: 'created_at', label: 'Date', render: row => UI.date(row.created_at, true) },
        { key: 'customer', label: 'Customer', render: row => UI.esc(row.customer && row.customer.full_name || '—') },
        { key: 'order', label: 'Order', render: row => UI.esc(row.order && row.order.order_number || '—') },
        { key: 'type', label: 'Type', render: row => UI.esc(row.type) },
        { key: 'rating', label: 'Rating', render: row => '★'.repeat(row.rating) },
        { key: 'comment', label: 'Comment', render: row => UI.esc(row.comment.slice(0, 120)) },
        { key: 'status', label: 'Status', render: row => UI.badge(row.status) },
        { key: 'actions', label: 'Actions', actions: true, render: row => row.type === 'complaint' && row.status !== 'resolved' ? '<button class="btn small primary" data-resolve="' + row.id + '">Resolve</button>' : '<button class="btn small" data-view="' + row.id + '">View</button>' }
      ], rows, { emptyTitle: 'No feedback yet', emptyMessage: 'Customer ratings and complaints will appear here.' })}</div>`);
    ['type-filter', 'status-filter'].forEach(id => document.getElementById(id).addEventListener('change', load));
    document.querySelectorAll('[data-resolve]').forEach(button => button.addEventListener('click', () => {
      UI.modal({ title: 'Resolve complaint', confirmLabel: 'Save resolution',
        content: `<div class="stack"><label class="field">Response or resolution note<textarea name="response" required minlength="3"></textarea></label>
          <div class="tiny muted">The customer will receive a notification when the complaint is resolved.</div></div>`,
        onConfirm: async (form) => { await API.post('/feedback/' + button.dataset.resolve + '/resolve', { response: form.response.value.trim() }); UI.toast('Complaint resolved.', 'success'); load(); }
      });
    }));
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
      const row = rows.find(item => item.id === button.dataset.view);
      UI.modal({ title: 'Feedback detail', showConfirm: false, cancelLabel: 'Close',
        content: `<div class="stack"><div class="row">${UI.badge(row.type)} ${UI.badge(row.status)} <strong>${'★'.repeat(row.rating)}</strong></div>
          <p>${UI.esc(row.comment)}</p>
          ${row.resolution ? '<div class="alert success">Resolution: ' + UI.esc(row.resolution.response) + ' · ' + UI.date(row.resolution.resolved_at, true) + '</div>' : ''}
        </div>` });
    }));
  }
  await load();
}
});
