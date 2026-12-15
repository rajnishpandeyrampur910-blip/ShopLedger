var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var tax = require('../lib/tax');
var coupons = require('../lib/coupons');
var auth = require('../lib/auth');

var router = express.Router();

router.get('/products', function (req, res) {
  var db = store.read();
  var category = req.query.category;
  var search = (req.query.search || '').toLowerCase().trim();

  var list = (db.products || []).map(function (p) {
    return {
      id: p.id,
      sku: p.sku || ('SKU-' + p.id),
      name: p.name,
      category: p.category || 'General',
      unit: p.unit || 'unit',
      hsn: p.hsn || '',
      gstPercent: tax.getSlabPercent(p),
      price: p.price,
      stock: p.stock,
      reserved: p.reserved || 0,
      sellable: inventory.getSellableStock(p),
      reorderLevel: p.reorderLevel || 10
    };
  });

  if (category && category !== 'all') {
    list = list.filter(function (p) {
      return p.category.toLowerCase() === category.toLowerCase();
    });
  }

  if (search) {
    list = list.filter(function (p) {
      return p.name.toLowerCase().indexOf(search) !== -1 ||
        p.sku.toLowerCase().indexOf(search) !== -1 ||
        p.hsn.indexOf(search) !== -1;
    });
  }

  res.json(list);
});

router.get('/coupons', function (req, res) {
  res.json(coupons.listActive());
});

router.get('/purchases', auth.requireOwner, function (req, res) {
  var db = store.read();
  res.json((db.purchases || []).slice().reverse());
});

router.post('/products/:id/price', auth.requireOwner, function (req, res) {
  var db = store.read();
  var product = inventory.find(db.products, req.params.id);
  var price = Number(req.body && req.body.price);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (!isFinite(price) || price < 0 || price > 1000000000) return res.status(400).json({ error: 'Enter a valid non-negative price' });
  var previous = product.price;
  product.price = Math.round((price + 1e-9) * 100) / 100;
  store.appendAudit(db, 'PRODUCT_PRICE_UPDATED', product.sku + ' price ₹' + previous + ' → ₹' + product.price);
  store.write(db).then(function () { res.json({ product: product }); }).catch(function (err) {
    console.error('Could not persist product price:', err.message);
    res.status(500).json({ error: 'Could not save product price' });
  });
});

router.post('/products/purchases', auth.requireOwner, function (req, res) {
  var db = store.read();
  var body = req.body || {};
  var supplier = String(body.supplier || '').trim();
  var quantity = Number(body.quantity);
  var costPrice = Number(body.costPrice);
  if (!supplier || supplier.length > 120) return res.status(400).json({ error: 'Enter a supplier name (up to 120 characters)' });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000000) return res.status(400).json({ error: 'Purchase quantity must be a positive whole number' });
  if (!isFinite(costPrice) || costPrice < 0) return res.status(400).json({ error: 'Enter a valid non-negative cost price' });

  var product = null;
  var isNew = String(body.productId || '') === 'new';
  if (isNew) {
    var sku = String(body.sku || '').trim();
    var name = String(body.name || '').trim();
    var category = String(body.category || '').trim();
    var unit = String(body.unit || 'unit').trim();
    var hsn = String(body.hsn || '').trim();
    var gstPercent = Number(body.gstPercent);
    var price = Number(body.price);
    var reorderLevel = Number(body.reorderLevel || 5);
    if (!sku || sku.length > 40 || !name || name.length > 120) return res.status(400).json({ error: 'Enter a SKU and product name' });
    if (db.products.some(function (p) { return String(p.sku).toLowerCase() === sku.toLowerCase(); })) return res.status(409).json({ error: 'That SKU already exists' });
    if (!category || category.length > 80 || !unit || unit.length > 20 || !hsn || hsn.length > 20) return res.status(400).json({ error: 'Complete the category, unit, and HSN fields' });
    if (!isFinite(gstPercent) || gstPercent < 0 || gstPercent > 100 || !isFinite(price) || price < 0 || !Number.isInteger(reorderLevel) || reorderLevel < 0) {
      return res.status(400).json({ error: 'Enter valid GST, selling price, and reorder level values' });
    }
    var id = db.products.reduce(function (max, p) { return Math.max(max, Number(p.id) || 0); }, 0) + 1;
    product = { id: id, sku: sku, name: name, category: category, unit: unit, hsn: hsn, gstRate: gstPercent / 100, price: price, stock: 0, reserved: 0, reorderLevel: reorderLevel };
    db.products.push(product);
  } else {
    product = inventory.find(db.products, body.productId);
    if (!product) return res.status(404).json({ error: 'Select an existing product' });
  }

  product.stock = Number(product.stock || 0) + quantity;
  var purchase = {
    id: db.nextPurchaseId++,
    date: new Date().toISOString(),
    supplier: supplier,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    quantity: quantity,
    costPrice: costPrice,
    totalCost: Math.round((quantity * costPrice + 1e-9) * 100) / 100
  };
  db.purchases.push(purchase);
  store.appendAudit(db, 'STOCK_INWARD', supplier + ' · ' + quantity + ' × ' + product.sku + ' · ₹' + purchase.totalCost.toFixed(2));
  store.write(db).then(function () {
    res.status(201).json({ purchase: purchase, product: product });
  }).catch(function (err) {
    console.error('Could not persist stock inward:', err.message);
    res.status(500).json({ error: 'Could not save stock inward' });
  });
});

module.exports = router;
