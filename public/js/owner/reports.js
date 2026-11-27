App.boot({ role: 'owner', page: 'reports', init: async () => {
  const types = [
    ['sales', 'Daily / weekly / monthly sales'], ['orders', 'Order report'], ['deliveries', 'Delivery report'],
    ['inventory', 'Inventory report'], ['expenses', 'Expense report'], ['cod', 'COD collection report'],
    ['riders', 'Rider performance'], ['customers', 'Customer report'], ['profit', 'Profit summary']
  ];
  const requested = new URLSearchParams(location.search).get('type') || 'sales';
  let current = requested;
  UI.setMain(`
    <div class="page-header"><div><h1>Business reports</h1><p>Reports are generated directly from Supabase records.</p></div></div>
    <div class="card mb-2"><div class="row">
      <select id="report-type" style="max-width:260px">${types.map(([key, label]) => '<option value="' + key + '" ' + (key === current ? 'selected' : '') + '>' + label + '</option>').join('')}</select>
      <input id="date-from" type="date"><input id="date-to" type="date">
      <button class="btn primary" id="generate">Generate</button>
      <button class="btn" id="print">Print</button>
      <a class="btn" id="export" href="#">Export CSV</a>
    </div></div>
    <div id="report-output">${UI.loading()}</div>`);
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
      output.innerHTML = `<div class="card">
        <div class="card-head"><div><h2>${UI.esc(types.find(item => item[0] === current)[1])}</h2>
          <div class="small muted">Generated ${UI.date(new Date(), true)} · ${rows.length} record(s)</div></div></div>
        <div class="grid cols-4 mb-2">${Object.keys(summary).filter(key => typeof summary[key] !== 'object').slice(0, 4).map(key =>
          UI.statCard(key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), typeof summary[key] === 'number' && key.toLowerCase().includes('total') || key.toLowerCase().includes('revenue') || key.toLowerCase().includes('profit') || key.toLowerCase().includes('collected') || key.toLowerCase().includes('purchases') ? UI.money(summary[key]) : UI.number(summary[key]))
        ).join('')}</div>
        ${summary.byCategory ? '<div class="alert info mb-2">By category: ' + UI.esc(Object.entries(summary.byCategory).map(([key, value]) => key + ': ' + UI.money(value)).join(' · ')) + '</div>' : ''}
        ${UI.table(columns.map(key => ({ key, label: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), render: row => typeof row[key] === 'number' ? UI.number(row[key]) : UI.esc(row[key]) })), rows,
          { emptyTitle: 'No records for this period', emptyMessage: 'Adjust the date filters and generate again.' })}
      </div>`;
    } catch (error) { output.innerHTML = '<div class="alert danger">' + UI.esc(error.message) + '</div>'; }
  }
  await generate();
}
});
