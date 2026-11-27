'use strict';

/**
 * Generates the thin HTML shells for every role page from a single manifest.
 * Shared layout, styling and API logic live in public/css and public/js/shared,
 * so generated files contain only page-specific wiring.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const customer = require('./page-defs/customer');
const rider = require('./page-defs/rider');
const ownerA = require('./page-defs/owner-a');
const ownerB = require('./page-defs/owner-b');
const auth = require('./page-defs/auth');

const rolePages = {
  customer: { defs: customer, css: 'customer.css', pages: {
    index: 'Order Water', dashboard: 'Customer Dashboard', orders: 'My Orders',
    tracking: 'Delivery Tracking', reservations: 'Reservations', feedback: 'Ratings & Feedback', profile: 'My Profile'
  } },
  rider: { defs: rider, css: 'rider.css', pages: {
    dashboard: 'Rider Dashboard', deliveries: 'Assigned Deliveries', history: 'Delivery History', profile: 'Rider Profile'
  } },
  owner: { defs: { ...ownerA, ...ownerB }, css: 'owner.css', pages: {
    dashboard: 'Owner Dashboard', orders: 'Order Management', deliveries: 'Delivery Management',
    products: 'Products', inventory: 'Inventory', sales: 'Sales', customers: 'Customers',
    riders: 'Riders', expenses: 'Expenses', reports: 'Business Reports', feedback: 'Feedback', settings: 'Settings'
  } }
};

function html({ title, roleCss, body, script }) {
  const cssLinks = [
    '<link rel="stylesheet" href="/css/global.css">',
    roleCss ? `<link rel="stylesheet" href="/css/${roleCss}">` : ''
  ].filter(Boolean).join('\n  ');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="AquaLink water refilling station management system">
  <title>${title} | AquaLink</title>
  <link rel="icon" href="/assets/logo/aqualink-logo.svg" type="image/svg+xml">
  ${cssLinks}
</head>
<body>
  ${body}
  <script src="/js/shared/api.js"></script>
  <script src="/js/shared/ui.js"></script>
  <script src="/js/shared/app.js"></script>
  <script src="${script}"></script>
</body>
</html>
`;
}

function write(relative, content) {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  console.log(`generated ${relative}`);
}

Object.entries(rolePages).forEach(([role, config]) => {
  Object.entries(config.pages).forEach(([page, title]) => {
    const script = config.defs[page];
    if (typeof script !== 'string') throw new Error(`Missing page definition: ${role}/${page}`);
    write(`public/${role}/${page}.html`, html({
      title, roleCss: config.css, body: '<div id="app"></div>', script: `/js/${role}/${page}.js`
    }));
    let content = script.trim();
    if (!content.endsWith('});')) content += '\n});';
    write(`public/js/${role}/${page}.js`, content + '\n');
  });
});

Object.entries(auth.pages).forEach(([key, definition]) => {
  const [role, page] = key.split('/');
  write(`public/${role}/${page}.html`, html({
    title: definition.title, roleCss: null,
    body: definition.body, script: `/js/${role}/${page}.js`
  }));
  write(`public/js/${role}/${page}.js`, definition.script.trim() + '\n');
});
