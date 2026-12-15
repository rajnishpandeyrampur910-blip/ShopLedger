require('dotenv').config();

var express = require('express');
var bodyParser = require('body-parser');
var path = require('path');
var session = require('express-session');
var crypto = require('crypto');

var config = require('./config');
var store = require('./lib/store');
var auth = require('./lib/auth');
var orders = require('./lib/orders');
var invoice = require('./lib/invoice');

var productRoutes = require('./routes/products');
var orderRoutes = require('./routes/orders');
var customerRoutes = require('./routes/customers');
var reportRoutes = require('./routes/reports');
var authRoutes = require('./routes/auth');

var app = express();
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(bodyParser.json());
app.use(session({
  name: 'shopledger.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api', auth.requireAuth, productRoutes);
app.use('/api', auth.requireAuth, orderRoutes);
app.use('/api', auth.requireAuth, customerRoutes);
app.use('/api', auth.requireAuth, reportRoutes);

// Added Nov 2021 (Neha): Printable HTML invoice view for the accountant
app.get('/orders/:id/invoice', function (req, res) {
  if (!req.session || !req.session.role) return res.redirect('/');
  var db = store.read();
  var o = orders.get(db, req.params.id);
  if (!o) return res.status(404).send('Order not found');
  res.send(invoice.render(o));
});

// app.get('/api/orders/:id/pdf', function (req, res) { ... });  // never finished

if (require.main === module) {
  if (process.env.NODE_ENV === 'production' && (!process.env.OWNER_PASS || !process.env.CASHIER_PASS || !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 || process.env.SESSION_SECRET.indexOf('replace-') === 0)) {
    console.error('Production requires OWNER_PASS, CASHIER_PASS, and SESSION_SECRET environment variables.');
    process.exitCode = 1;
  } else {
  store.connect().then(function (result) {
    app.listen(config.port, function () {
      console.log('ShopLedger listening on http://localhost:' + config.port + ' (' + result.backend + ' store)');
    });
  }).catch(function (err) {
    console.error('ShopLedger could not initialize its configured data store:', err.message);
    process.exitCode = 1;
  });
  }
}

module.exports = app;
