var crypto = require('crypto');
var express = require('express');
var config = require('../config');

var router = express.Router();

function matches(value, expected) {
  var supplied = Buffer.from(String(value || ''));
  var target = Buffer.from(String(expected || ''));
  if (supplied.length !== target.length) return false;
  return crypto.timingSafeEqual(supplied, target);
}

router.get('/session', function (req, res) {
  res.json({ authenticated: !!(req.session && req.session.role), role: req.session && req.session.role || null });
});

router.post('/login', function (req, res, next) {
  var body = req.body || {};
  var role = String(body.role || '').toLowerCase();
  var expected = role === 'owner' ? config.ownerPassword : (role === 'cashier' ? config.cashierPassword : '');
  if (!expected || !matches(body.password, expected)) return res.status(401).json({ error: 'Role or password is incorrect' });
  req.session.regenerate(function (err) {
    if (err) return next(err);
    req.session.role = role;
    req.session.save(function (saveErr) {
      if (saveErr) return next(saveErr);
      res.json({ authenticated: true, role: role });
    });
  });
});

router.post('/logout', function (req, res, next) {
  if (!req.session) return res.json({ ok: true });
  req.session.destroy(function (err) {
    if (err) return next(err);
    res.clearCookie('shopledger.sid');
    res.json({ ok: true });
  });
});

module.exports = router;
