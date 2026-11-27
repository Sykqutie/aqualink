/* Shared rendering, feedback and layout helpers. */
const UI = (() => {
  const NAV = {
    customer: [
      { key: 'dashboard', label: 'Dashboard', icon: '⌂', href: '/customer/dashboard.html' },
      { key: 'index', label: 'Order Water', icon: '＋', href: '/customer/index.html' },
      { key: 'orders', label: 'My Orders', icon: '▤', href: '/customer/orders.html' },
      { key: 'tracking', label: 'Tracking', icon: '◎', href: '/customer/tracking.html' },
      { key: 'reservations', label: 'Reservations', icon: '▦', href: '/customer/reservations.html' },
      { key: 'feedback', label: 'Feedback', icon: '★', href: '/customer/feedback.html' },
      { key: 'profile', label: 'Profile', icon: '☺', href: '/customer/profile.html' }
    ],
    rider: [
      { key: 'dashboard', label: 'Dashboard', icon: '⌂', href: '/rider/dashboard.html' },
      { key: 'deliveries', label: 'Deliveries', icon: '▤', href: '/rider/deliveries.html' },
      { key: 'history', label: 'History', icon: '◷', href: '/rider/history.html' },
      { key: 'profile', label: 'Profile', icon: '☺', href: '/rider/profile.html' }
    ],
    owner: [
      { group: 'Overview' },
      { key: 'dashboard', label: 'Dashboard', icon: '◈', href: '/owner/dashboard.html' },
      { key: 'reports', label: 'Reports', icon: '▧', href: '/owner/reports.html' },
      { group: 'Operations' },
      { key: 'orders', label: 'Orders', icon: '▤', href: '/owner/orders.html' },
      { key: 'deliveries', label: 'Deliveries', icon: '◎', href: '/owner/deliveries.html' },
      { key: 'sales', label: 'Sales', icon: '＄', href: '/owner/sales.html' },
      { group: 'Catalog' },
      { key: 'products', label: 'Products', icon: '◉', href: '/owner/products.html' },
      { key: 'inventory', label: 'Inventory', icon: '▥', href: '/owner/inventory.html' },
      { group: 'People' },
      { key: 'customers', label: 'Customers', icon: '♙', href: '/owner/customers.html' },
      { key: 'riders', label: 'Riders', icon: '🚲', href: '/owner/riders.html' },
      { key: 'feedback', label: 'Feedback', icon: '★', href: '/owner/feedback.html' },
      { group: 'Finance & system' },
      { key: 'expenses', label: 'Expenses', icon: '－', href: '/owner/expenses.html' },
      { key: 'settings', label: 'Settings', icon: '⚙', href: '/owner/settings.html' }
    ]
  };

  function esc(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function money(value) {
    return `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function number(value) {
    return Number(value || 0).toLocaleString('en-PH');
  }

  function date(value, withTime = false) {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleDateString('en-PH', {
      year: 'numeric', month: 'short', day: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
    });
  }

  const STATUS_STYLES = {
    order_received: 'primary', preparing: 'warning', assigned: 'primary',
    out_for_delivery: 'teal', delivered: 'success', rejected: 'danger', cancelled: 'danger',
    pending: 'warning', approved: 'success', rescheduled: 'primary',
    unpaid: 'danger', paid: 'success', open: 'warning', resolved: 'success', closed: 'primary'
  };
  const STATUS_LABELS = {
    order_received: 'Order Received', preparing: 'Preparing', assigned: 'Assigned to Rider',
    out_for_delivery: 'Out for Delivery', delivered: 'Delivered', rejected: 'Rejected',
    cancelled: 'Cancelled', pending: 'Pending', approved: 'Approved', rescheduled: 'Rescheduled',
    unpaid: 'Unpaid', paid: 'Paid', open: 'Open', resolved: 'Resolved', closed: 'Closed'
  };

  function badge(status) {
    const key = String(status || '').replace(/\s+/g, '_').toLowerCase();
    const style = STATUS_STYLES[key] || 'primary';
    const label = STATUS_LABELS[key] || String(status || '—').replace(/_/g, ' ');
    return `<span class="badge ${style}">${esc(label)}</span>`;
  }

  function toast(message, type = 'info') {
    let stack = document.querySelector('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    const item = document.createElement('div');
    item.className = `toast ${type}`;
    item.textContent = message;
    stack.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  }

  function modal({ title, content, confirmLabel = 'Save', cancelLabel = 'Cancel', large = false, showConfirm = true, danger = false, onConfirm }) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <form class="modal ${large ? 'large' : ''}" novalidate>
          <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close>&times;</button></div>
          <div class="modal-body">${content}</div>
          <div class="modal-foot">
            <button type="button" class="btn" data-close>${esc(cancelLabel)}</button>
            ${showConfirm ? `<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(confirmLabel)}</button>` : ''}
          </div>
        </form>`;
      document.body.appendChild(backdrop);
      const form = backdrop.querySelector('form');
      const close = (value) => { backdrop.remove(); document.body.style.overflow = ''; resolve(value); };
      document.body.style.overflow = 'hidden';
      backdrop.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => close(false)));
      backdrop.addEventListener('click', (event) => { if (event.target === backdrop) close(false); });
      const escapeHandler = (event) => {
        if (event.key === 'Escape') { close(false); document.removeEventListener('keydown', escapeHandler); }
      };
      document.addEventListener('keydown', escapeHandler);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        const button = form.querySelector('[type="submit"]');
        if (button) button.disabled = true;
        try {
          if (onConfirm) await onConfirm(form, backdrop);
          close(true);
        } catch (error) {
          toast(error.message || 'Could not complete the action.', 'error');
        } finally {
          if (button) button.disabled = false;
        }
      });
      const first = form.querySelector('input:not([type=hidden]), select, textarea');
      if (first) first.focus();
    });
  }

  function confirm(message, title = 'Please confirm') {
    return modal({
      title,
      content: `<p class="mb-1">${esc(message)}</p>`,
      confirmLabel: 'Confirm', danger: true,
      onConfirm: async () => true
    });
  }

  function loading() {
    return '<div class="loader" aria-label="Loading"></div>';
  }

  function empty(title = 'Nothing here yet', message = 'Records will appear here once available.', icon = '◌') {
    return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(message)}</p></div>`;
  }

  function table(columns, rows, options = {}) {
    if (!rows || !rows.length) return empty(options.emptyTitle, options.emptyMessage, options.emptyIcon);
    const head = columns.map((column) => `<th>${esc(column.label)}</th>`).join('');
    const body = rows.map((row) => `<tr>${columns.map((column) => {
      const value = column.render ? column.render(row) : esc(row[column.key]);
      return `<td${column.actions ? ' class="actions"' : ''}>${value === undefined || value === null ? '—' : value}</td>`;
    }).join('')}</tr>`).join('');
    return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function statCard(label, value, hint = '', style = '') {
    return `<div class="stat-card ${style}"><span class="label">${esc(label)}</span><span class="value">${value}</span><span class="hint">${esc(hint)}</span></div>`;
  }

  function chart(rows, { valueKey = 'total', labelKey = 'label', color = '' } = {}) {
    if (!rows || !rows.length) return empty('No chart data');
    const max = Math.max(...rows.map((row) => Number(row[valueKey] || 0)), 1);
    return `<div class="chart">${rows.map((row) => {
      const height = Math.max(3, Math.round((Number(row[valueKey] || 0) / max) * 100));
      return `<div class="bar-col">
        <span class="bar-value">${row[valueKey] >= 1000 ? `${(row[valueKey] / 1000).toFixed(1)}k` : Math.round(row[valueKey])}</span>
        <div class="bar ${color}" style="height:${height}%"></div>
        <span class="bar-label">${esc(row[labelKey])}</span>
      </div>`;
    }).join('')}</div>`;
  }

  function initials(name) {
    return String(name || '?').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  function navHtml(role, page, user) {
    const items = NAV[role] || [];
    if (role === 'owner') {
      return `<aside class="sidebar" id="sidebar">
        <a class="brand" href="/owner/dashboard.html"><span class="mark">💧</span><span>AquaLink</span></a>
        ${items.map((item) => item.group
          ? `<div class="sidebar-group">${esc(item.group)}</div>`
          : `<a href="${item.href}" class="${item.key === page ? 'active' : ''}"><span class="nav-icon">${item.icon}</span>${esc(item.label)}</a>`).join('')}
      </aside><div class="owner-overlay" id="owner-overlay"></div>`;
    }
    const prefix = `/${role}/`;
    const links = items.filter((item) => !item.group);
    const top = `<header class="${role}-topbar">
      <a class="brand" href="${prefix}${role === 'customer' ? 'dashboard.html' : 'dashboard.html'}"><span class="mark">💧</span><span>AquaLink</span></a>
      <nav class="${role}-nav">${links.slice(0, role === 'customer' ? 5 : 3).map((item) =>
        `<a href="${item.href}" class="${item.key === page ? 'active' : ''}">${esc(item.label)}</a>`).join('')}</nav>
      <div class="user-chip"><span class="avatar">${esc(initials(user && user.fullName))}</span><span>${esc(user && user.fullName || 'Account')}</span>
        <button class="btn small ghost" id="logout-button" title="Log out">Exit</button></div>
    </header>`;
    const bottom = `<nav class="${role === 'customer' ? 'bottom-nav' : 'rider-bottom-nav'}">
      ${links.map((item) => `<a href="${item.href}" class="${item.key === page ? 'active' : ''}"><span>${item.icon}</span><span>${esc(item.label)}</span></a>`).join('')}
    </nav>`;
    return top + bottom;
  }

  async function showNotifications() {
    let payload;
    try { payload = await API.get('/notifications'); }
    catch (error) { return toast(error.message, 'error'); }
    const rows = payload.notifications || [];
    const content = `<div class="stack">
      <div class="spread"><strong>${payload.unread || 0} unread</strong>
        ${payload.unread ? '<button type="button" class="btn small" id="read-all">Mark all read</button>' : ''}</div>
      ${rows.length ? rows.map((item) => `<div class="card" style="padding:12px;border-color:${item.is_read ? 'var(--border)' : '#7dd3fc'}">
        <div class="spread"><strong>${esc(item.title)}</strong><span class="tiny muted">${date(item.created_at, true)}</span></div>
        <p class="small muted mb-1">${esc(item.message)}</p>
        ${item.is_read ? '<span class="tiny muted">Read</span>' : `<button type="button" class="btn small" data-read="${esc(item.id)}">Mark read</button>`}
      </div>`).join('') : empty('No notifications', 'Important updates will appear here.')}
    </div>`;
    await modal({ title: 'Notifications', content, confirmLabel: 'Done', cancelLabel: 'Close', onConfirm: async () => true });
  }

  function bindNotifications() {
    const button = document.getElementById('notification-button');
    if (button) button.addEventListener('click', showNotifications);
    const readAll = document.getElementById('read-all-notifications');
    if (readAll) readAll.addEventListener('click', async () => {
      try { await API.patch('/notifications/read-all'); toast('All notifications marked as read.', 'success'); }
      catch (error) { toast(error.message, 'error'); }
    });
    const overlay = document.getElementById('owner-overlay');
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebar-toggle');
    if (toggle && sidebar && overlay) {
      toggle.addEventListener('click', () => { sidebar.classList.add('open'); overlay.classList.add('visible'); });
      overlay.addEventListener('click', () => { sidebar.classList.remove('open'); overlay.classList.remove('visible'); });
    }
  }

  async function refreshNotificationCount() {
    const countEl = document.getElementById('notification-count');
    if (!countEl) return;
    try {
      const payload = await API.get('/notifications');
      countEl.textContent = payload.unread || 0;
      countEl.style.display = payload.unread ? 'grid' : 'none';
    } catch (_) { /* stay silent during polling */ }
  }

  function shell({ role, page, user }) {
    const root = document.getElementById('app');
    const isOwner = role === 'owner';
    root.innerHTML = `
      <div class="${isOwner ? 'owner-shell' : ''}">
        ${navHtml(role, page, user)}
        <div class="${isOwner ? 'owner-main' : ''}">
          ${isOwner ? `<div class="owner-topbar">
            <div class="row"><button class="btn small sidebar-toggle" id="sidebar-toggle">☰</button><span class="crumb">Owner / ${esc(page)}</span></div>
            <div class="top-actions">
              <button class="notification-button" id="notification-button" title="Notifications">🔔<span class="notification-count" id="notification-count" style="display:none">0</span></button>
              <span class="avatar">${esc(initials(user && user.fullName))}</span>
              <button class="btn small" id="logout-button">Log out</button>
            </div>
          </div>` : ''}
          <main class="page" id="main">${loading()}</main>
        </div>
      </div>`;
    const logout = document.getElementById('logout-button');
    if (logout) logout.addEventListener('click', App.logout);
    bindNotifications();
    refreshNotificationCount();
    setInterval(refreshNotificationCount, 30000);
  }

  function setMain(html) {
    const main = document.getElementById('main');
    if (main) main.innerHTML = html;
  }

  return {
    esc, money, number, date, badge, toast, modal, confirm, loading, empty,
    table, statCard, chart, initials, shell, setMain, showNotifications
  };
})();
