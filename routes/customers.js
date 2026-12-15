var express = require('express');
var store = require('../lib/store');
var ledger = require('../lib/ledger');
var auth = require('../lib/auth');

var router = express.Router();

router.get('/customers', function (req, res) {
  var db = store.read();
  var customerRows = ledger.listCustomers(db);
  var settlementRows = (db.settlements || []).slice(0, 25);
  if (req.session.role !== 'owner') {
    customerRows = customerRows.map(function (c) {
      return { id: c.id, name: c.name, type: c.type, phone: c.phone, gstin: c.gstin };
    });
    settlementRows = [];
  }
  res.json({
    customers: customerRows,
    settlements: settlementRows
  });
});

router.post('/customers/:id/settle', auth.requireOwner, function (req, res) {
  var db = store.read();
  var body = req.body || {};

  // Pass amount directly from request payload
  var result = ledger.recordSettlement(
    db,
    req.params.id,
    body.amount,
    body.mode || 'upi',
    body.note || ''
  );

  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }

  store.appendAudit(
    db,
    'KHATA_SETTLEMENT',
    result.customer.name + ' settled ₹' + body.amount + ' via ' + (body.mode || 'upi').toUpperCase()
  );
  store.write(db).then(function () {
    res.status(201).json(result);
  }).catch(function (err) {
    console.error('Could not persist khata settlement:', err.message);
    res.status(500).json({ error: 'Could not save settlement' });
  });
});

module.exports = router;
