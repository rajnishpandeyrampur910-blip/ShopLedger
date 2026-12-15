exports.requireAuth = function (req, res, next) {
  if (req.session && (req.session.role === 'owner' || req.session.role === 'cashier')) return next();
  res.status(401).json({ error: 'Please sign in to continue' });
};

exports.requireOwner = function (req, res, next) {
  if (req.session && req.session.role === 'owner') return next();
  res.status(403).json({ error: 'Owner access is required for this action' });
};
