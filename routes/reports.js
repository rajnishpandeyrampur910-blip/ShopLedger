var express = require('express');
var config = require('../config');
var store = require('../lib/store');
var reports = require('../lib/reports');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var auth = require('../lib/auth');

var router = express.Router();

router.get('/reports/dashboard', auth.requireOwner, function (req, res) {
  var db = store.read();
  res.json({
    shop: config.shop,
    summary: reports.getDashboardSummary(db),
    recentAudit: (db.auditLog || []).slice(0, 12)
  });
});

router.get('/reports/gst-reconciliation', auth.requireOwner, function (req, res) {
  var db = store.read();
  res.json(reports.getGstReconciliation(db));
});

router.get('/reports/analytics', auth.requireOwner, function (req, res) {
  var db = store.read();
  var activeOrders = orders.list(db, { status: 'all' }).filter(function (order) {
    return order.status !== 'cancelled';
  });
  var salesByDate = {};
  var productTotals = {};
  var gstTotals = {};
  activeOrders.forEach(function (order) {
    var date = String(order.date || '').slice(0, 10) || 'Unknown';
    if (!salesByDate[date]) salesByDate[date] = { date: date, revenue: 0, orders: 0 };
    salesByDate[date].revenue = pricing.round2(salesByDate[date].revenue + Number(order.total || 0));
    salesByDate[date].orders += 1;
    var lines = (order.items || []).map(function (item) {
      var product = null;
      for (var i = 0; i < db.products.length; i++) if (db.products[i].id == item.id) { product = db.products[i]; break; }
      return Object.assign({}, item, { hsn: item.hsn || (product && product.hsn) });
    });
    var totals = pricing.computeTotals(lines, order.coupon || '');
    totals.lines.forEach(function (line, index) {
      var item = lines[index];
      var key = String(item.id || item.sku || item.name);
      if (!productTotals[key]) productTotals[key] = { id: item.id, name: item.name, sku: item.sku || '', qty: 0, revenue: 0 };
      productTotals[key].qty += Number(item.qty || 0);
      productTotals[key].revenue = pricing.round2(productTotals[key].revenue + line.net);
      var slab = String(line.gstPercent);
      if (!gstTotals[slab]) gstTotals[slab] = { rate: Number(slab), taxable: 0, tax: 0 };
      gstTotals[slab].taxable = pricing.round2(gstTotals[slab].taxable + line.taxable);
      gstTotals[slab].tax = pricing.round2(gstTotals[slab].tax + line.tax);
    });
  });
  res.json({
    sales: Object.keys(salesByDate).sort().map(function (date) { return salesByDate[date]; }),
    topProducts: Object.keys(productTotals).map(function (key) { return productTotals[key]; }).sort(function (a, b) { return b.qty - a.qty; }).slice(0, 10),
    gstSlabs: Object.keys(gstTotals).map(function (key) { return gstTotals[key]; }).sort(function (a, b) { return a.rate - b.rate; })
  });
});

// Cart live preview calculation for the POS drawer
router.post('/pricing/preview', function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var rawItems = body.items || [];
  var resolved = [];

  for (var i = 0; i < rawItems.length; i++) {
    var p = null;
    for (var j = 0; j < db.products.length; j++) {
      if (db.products[j].id == rawItems[i].id) {
        p = db.products[j];
        break;
      }
    }
    if (p && rawItems[i].qty > 0) {
      resolved.push({
        id: p.id,
        name: p.name,
        hsn: p.hsn,
        gstRate: typeof p.gstRate === 'number' ? p.gstRate * 100 : undefined,
        price: p.price,
        qty: Number(rawItems[i].qty)
      });
    }
  }

  var sub = pricing.subtotal(resolved);
  var code = coupons.normalizeCode(body.coupon);
  var couponStatus = coupons.validate(code, sub);
  var totals = pricing.computeTotals(resolved, couponStatus.valid ? code : '');

  res.json({
    totals: totals,
    couponStatus: couponStatus
  });
});

router.get('/admin/export', auth.requireOwner, function (req, res) {
  res.json(store.read());
});

module.exports = router;
