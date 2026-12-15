var fs = require('fs');
var path = require('path');
var config = require('../config');

var DB_FILE = path.join(__dirname, '..', 'data', 'db.json');
var mongoCollection = null;
var mongoClient = null;
var cachedDb = null;
var writeQueue = Promise.resolve();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
  if (!db.purchases) db.purchases = [];
  if (!db.coupons) db.coupons = clone(config.coupons || {});
  if (!db.nextOrderId) db.nextOrderId = 1001;
  if (!db.nextSettlementId) db.nextSettlementId = 501;
  if (!db.nextPurchaseId) db.nextPurchaseId = 1;
  return db;
}

exports.read = function () {
  if (cachedDb) return ensureStructure(cachedDb);
  var raw = fs.readFileSync(DB_FILE, 'utf8');
  var parsed = JSON.parse(raw);
  cachedDb = ensureStructure(parsed);
  return cachedDb;
};

exports.write = function (db) {
  ensureStructure(db);
  cachedDb = db;
  if (!mongoCollection) {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return Promise.resolve();
  }
  var snapshot = clone(db);
  writeQueue = writeQueue.catch(function () {}).then(function () {
    return mongoCollection.replaceOne({ _id: 'shopledger' }, { _id: 'shopledger', state: snapshot }, { upsert: true });
  });
  return writeQueue;
};

exports.connect = async function () {
  if (!process.env.MONGODB_URI) {
    exports.read();
    return { backend: 'json' };
  }
  var MongoClient = require('mongodb').MongoClient;
  mongoClient = new MongoClient(process.env.MONGODB_URI);
  await mongoClient.connect();
  var uriDbName = '';
  try { uriDbName = decodeURIComponent(new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '')); } catch (err) {}
  var database = mongoClient.db(process.env.MONGODB_DB || uriDbName || 'shopledger');
  mongoCollection = database.collection(process.env.MONGODB_COLLECTION || 'shopledger_state');
  var record = await mongoCollection.findOne({ _id: 'shopledger' });
  if (record && record.state) {
    cachedDb = ensureStructure(record.state);
  } else {
    cachedDb = exports.read();
    await mongoCollection.replaceOne({ _id: 'shopledger' }, { _id: 'shopledger', state: clone(cachedDb) }, { upsert: true });
  }
  return { backend: 'mongodb' };
};

exports.close = async function () {
  if (mongoClient) await mongoClient.close();
};

exports.appendAudit = function (db, action, details) {
  if (!db.auditLog) db.auditLog = [];
  db.auditLog.unshift({
    ts: new Date().toISOString(),
    action: action,
    details: details || ''
  });
  if (db.auditLog.length > 100) {
    db.auditLog = db.auditLog.slice(0, 100);
  }
};
