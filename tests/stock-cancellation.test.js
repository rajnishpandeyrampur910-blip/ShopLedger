'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function product(stock, reserved = 0) {
  return { id: 1, name: 'Rice', stock, reserved };
}

function database(stock, reserved = 0) {
  return {
    nextOrderId: 10,
    products: [product(stock, reserved)],
    orders: [],
    customers: [],
  };
}

test('characterization: stock check rejects quantity equal to sellable stock', () => {
  assert.deepEqual(inventory.check([product(5, 1)], [{ id: 1, qty: 4 }]), {
    ok: false,
    msg: 'Rice is out of stock (4 sellable available)',
  });
});

test('characterization: reserve deducts physical stock by item id', () => {
  const products = [product(5, 1)];
  inventory.reserve(products, [{ id: 1, qty: 2 }]);
  assert.deepEqual(products[0], { id: 1, name: 'Rice', stock: 3, reserved: 1 });
});

test('characterization: repeated cancellation is rejected without another inventory operation', () => {
  const db = database(3, 0);
  db.orders.push({ id: 9, status: 'cancelled', items: [{ id: 1, qty: 2 }] });
  const result = orders.cancel(db, 9, 'again');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Order #9 is already cancelled');
  assert.equal(db.products[0].stock, 3);
});

test('regression: cancelling a committed order restores its product stock', () => {
  const db = database(8, 0);
  const item = { id: 1, qty: 2 };
  inventory.reserve(db.products, [item]);
  const order = orders.add(db, { items: [item], total: 100, paymentMode: 'cash' });

  const result = orders.cancel(db, order.id, 'stock regression');

  assert.equal(result.ok, true);
  assert.equal(db.products[0].stock, 8);
  assert.equal(db.products[0].reserved, 0);
});
