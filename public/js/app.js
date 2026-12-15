var allProducts = [];
var cartQuantities = {}; // productId -> qty
var activeCategory = 'all';
var customersList = [];
var showLowStockOnly = false;
var analyticsCharts = {};
var currentRole = null;

function get(url, cb) {
  var x = new XMLHttpRequest();
  x.open('GET', url);
  x.onload = function () {
    try {
      cb(JSON.parse(x.responseText), x.status);
    } catch (e) {
      cb(null, x.status);
    }
  };
  x.send();
}

function post(url, data, cb) {
  var x = new XMLHttpRequest();
  x.open('POST', url);
  x.setRequestHeader('Content-Type', 'application/json');
  x.onload = function () {
    var parsed = {};
    try {
      parsed = JSON.parse(x.responseText);
    } catch (e) {
      parsed = { error: x.responseText || 'Request failed' };
    }
    cb(x.status, parsed);
  };
  x.send(JSON.stringify(data));
}

function fmtMoney(n) {
  var val = Number(n || 0);
  return '₹' + val.toFixed(2);
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function loadDashboardSummary() {
  get('/api/reports/dashboard', function (data) {
    if (!data || !data.summary) return;
    var s = data.summary;

    document.getElementById('kpi-revenue').textContent = fmtMoney(s.grossRevenue);
    document.getElementById('kpi-tax').textContent =
      'GST Collected: ' + fmtMoney(s.totalTaxCollected) + ' · Discounts: ' + fmtMoney(s.totalDiscountGiven);

    document.getElementById('kpi-orders').textContent = s.totalOrders + ' Orders';
    document.getElementById('kpi-orders-sub').textContent =
      s.activeOrdersCount + ' active · ' + s.pendingCount + ' pending · ' + s.cancelledCount + ' cancelled';

    document.getElementById('kpi-khata').textContent = fmtMoney(s.totalKhataReceivable);

    var inv = s.inventory || {};
    document.getElementById('kpi-stock').textContent = (inv.totalSkus || 0) + ' SKUs';
    document.getElementById('kpi-stock-sub').textContent =
      (inv.outOfStockCount || 0) + ' out of stock · ' + (inv.lowStockCount || 0) + ' low stock';

    document.getElementById('badge-orders').textContent = s.totalOrders;

    var alertBtn = document.getElementById('recon-alert-btn');
    var alertText = document.getElementById('recon-alert-text');
    var badgeAudit = document.getElementById('badge-audit');

    if (s.reconciliationMismatchCount > 0) {
      alertBtn.className = 'alert-chip';
      alertText.textContent = s.reconciliationMismatchCount + ' Invoice GST Mismatches (Δ ' + fmtMoney(s.reconciliationTotalDelta) + ')';
      badgeAudit.className = 'tab-badge warn';
      badgeAudit.textContent = s.reconciliationMismatchCount;
    } else {
      alertBtn.className = 'alert-chip ok';
      alertText.textContent = 'Invoices & Ledger Balanced';
      badgeAudit.className = 'tab-badge ok';
      badgeAudit.textContent = 'OK';
    }
  });
}

function renderCatalogTable() {
  var search = (document.getElementById('pos-search').value || '').toLowerCase().trim();
  var html = '';

  for (var i = 0; i < allProducts.length; i++) {
    var p = allProducts[i];
    if (activeCategory !== 'all' && p.category !== activeCategory) continue;
    var catalogSellable = p.sellable != null ? p.sellable : p.stock;
    if (showLowStockOnly && catalogSellable > 5 && catalogSellable > p.reorderLevel) continue;
    if (search) {
      var match = p.name.toLowerCase().indexOf(search) !== -1 ||
        p.sku.toLowerCase().indexOf(search) !== -1 ||
        String(p.hsn).indexOf(search) !== -1;
      if (!match) continue;
    }

    var sellable = p.sellable != null ? p.sellable : p.stock;
    var stockBadge = '';
    if (sellable <= 0) {
      stockBadge = '<span class="stock-pill out">Out of Stock (0)</span>';
    } else if (sellable <= 2) {
      stockBadge = '<span class="stock-pill critical">' + sellable + ' Left (Low)</span>';
    } else if (sellable <= 5 || sellable <= p.reorderLevel) {
      stockBadge = '<span class="stock-pill low">' + sellable + ' Left · Reorder</span>';
    } else {
      stockBadge = '<span class="stock-pill in">' + sellable + ' Available</span>';
    }

    var reservedNote = p.reserved ? '<div class="prod-cat">Physical: ' + p.stock + ' · Reserved: ' + p.reserved + '</div>' : '';
    var curQty = cartQuantities[p.id] || 0;

    html += '<tr>' +
      '<td><div><span class="sku-code">' + escapeHtml(p.sku) + '</span><span class="prod-name">' + escapeHtml(p.name) + '</span></div>' +
      '<div class="prod-cat">' + escapeHtml(p.category) + ' · per ' + escapeHtml(p.unit || 'unit') + '</div></td>' +
      '<td><span class="hsn-badge">HSN ' + escapeHtml(p.hsn) + '</span><span class="gst-badge">' + p.gstPercent + '% GST</span></td>' +
      '<td class="r"><strong>' + fmtMoney(p.price) + '</strong>' +
      (currentRole === 'owner' ? ' <button type="button" class="btn btn-ghost btn-sm" onclick="editProductPrice(' + p.id + ')">Edit</button>' : '') + '</td>' +
      '<td class="r">' + stockBadge + reservedNote + '</td>' +
      '<td class="c">' +
      '<div class="qty-stepper">' +
      '<button type="button" class="qty-btn" onclick="stepQty(' + p.id + ', -1)">-</button>' +
      '<input type="number" min="0" value="' + curQty + '" id="qty-' + p.id + '" onchange="onQtyInput(' + p.id + ', this.value)">' +
      '<button type="button" class="qty-btn" onclick="stepQty(' + p.id + ', 1)">+</button>' +
      '</div>' +
      '</td>' +
      '</tr>';
  }

  if (!html) {
    html = '<tr><td colspan="5" class="c" style="padding:24px;color:#64748b">No products match the current filter.</td></tr>';
  }

  document.querySelector('#products tbody').innerHTML = html;
}

window.stepQty = function (productId, delta) {
  var current = parseInt(cartQuantities[productId] || 0, 10);
  var next = Math.max(0, current + delta);
  cartQuantities[productId] = next;
  var input = document.getElementById('qty-' + productId);
  if (input) input.value = next;
  updateCartPreview();
};

window.onQtyInput = function (productId, rawVal) {
  var val = parseInt(rawVal, 10);
  if (isNaN(val) || val < 0) val = 0;
  cartQuantities[productId] = val;
  updateCartPreview();
};

function getSelectedCartItems() {
  var items = [];
  for (var i = 0; i < allProducts.length; i++) {
    var p = allProducts[i];
    var q = parseInt(cartQuantities[p.id] || 0, 10);
    if (q > 0) {
      items.push({
        id: p.id,
        name: p.name,
        price: p.price,
        qty: q
      });
    }
  }
  return items;
}

function updateCartPreview() {
  var items = getSelectedCartItems();
  var countEl = document.getElementById('cart-count');
  var listEl = document.getElementById('cart-items-list');
  var feedbackEl = document.getElementById('coupon-feedback');
  var couponCode = document.getElementById('coupon').value;

  var totalUnits = 0;
  for (var i = 0; i < items.length; i++) {
    totalUnits += items[i].qty;
  }
  countEl.textContent = items.length + ' SKUs, ' + totalUnits + ' units';

  if (!items.length) {
    listEl.className = 'cart-items-empty';
    listEl.innerHTML = 'No items selected yet. Adjust quantities in the catalog table.';
    document.getElementById('preview-subtotal').textContent = '₹0.00';
    document.getElementById('preview-discount').textContent = '-₹0.00';
    document.getElementById('preview-tax').textContent = '₹0.00';
    document.getElementById('preview-total').textContent = '₹0.00';
    feedbackEl.textContent = '';
    return;
  }

  var miniHtml = '';
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    miniHtml += '<div class="cart-mini-item">' +
      '<span>' + it.name + ' &times; ' + it.qty + '</span>' +
      '<strong>' + fmtMoney(it.price * it.qty) + '</strong>' +
      '</div>';
  }
  listEl.className = '';
  listEl.innerHTML = miniHtml;

  post('/api/pricing/preview', { items: items, coupon: couponCode }, function (status, res) {
    if (!res || !res.totals) return;
    var t = res.totals;
    document.getElementById('preview-subtotal').textContent = fmtMoney(t.subtotal);
    document.getElementById('preview-discount').textContent = '-' + fmtMoney(t.discount);
    document.getElementById('preview-tax').textContent = fmtMoney(t.tax);
    document.getElementById('preview-total').textContent = fmtMoney(t.total);

    if (couponCode && res.couponStatus) {
      if (res.couponStatus.valid) {
        feedbackEl.className = 'field-hint ok';
        feedbackEl.textContent = 'Promo applied: saved ' + fmtMoney(t.discount);
      } else {
        feedbackEl.className = 'field-hint err';
        feedbackEl.textContent = res.couponStatus.error;
      }
    } else {
      feedbackEl.textContent = '';
    }
  });
}

function loadProducts() {
  get('/api/products', function (data) {
    if (!data) return;
    allProducts = data;
    renderCatalogTable();
    renderInventoryAuditTable();
    populatePurchaseProducts();
  });
}

function loadCustomersDropdown() {
  get('/api/customers', function (data) {
    if (!data || !data.customers) return;
    customersList = data.customers;

    var posSelect = document.getElementById('customer-select');
    var settleSelect = document.getElementById('settle-customer');

    var posOpts = '<option value="">-- Walk-in / Custom Name --</option>';
    var settleOpts = '';

    for (var i = 0; i < customersList.length; i++) {
      var c = customersList[i];
      posOpts += '<option value="' + c.id + '">' + c.name + ' (' + c.type + (currentRole === 'owner' ? ' · Due: ' + fmtMoney(c.balance) : '') + ')</option>';
      settleOpts += '<option value="' + c.id + '">' + c.name + ' (Due: ' + fmtMoney(c.balance) + ')</option>';
    }

    posSelect.innerHTML = posOpts;
    settleSelect.innerHTML = settleOpts;

    renderKhataTable(data.customers, data.settlements || []);
  });
}

function loadOrders() {
  var search = document.getElementById('orders-search').value || '';
  var status = document.getElementById('orders-status').value || 'all';
  var from = document.getElementById('orders-from').value || '';
  var to = document.getElementById('orders-to').value || '';

  var qs = '?status=' + encodeURIComponent(status) +
    '&search=' + encodeURIComponent(search) +
    '&from=' + encodeURIComponent(from) +
    '&to=' + encodeURIComponent(to);

  get('/api/orders' + qs, function (data) {
    if (!data) return;
    var html = '';
    for (var i = 0; i < data.length; i++) {
      var o = data[i];
      var itemSummary = (o.items || []).map(function (it) {
        return it.name + ' (' + it.qty + ')';
      }).join(', ');

      var st = o.status || 'completed';
      var cancelBtn = st !== 'cancelled' && currentRole === 'owner'
        ? ' <button type="button" class="btn btn-danger-outline" onclick="cancelOrder(' + o.id + ')">Cancel</button>'
        : '';

      html += '<tr>' +
        '<td><strong>#' + o.id + '</strong></td>' +
        '<td>' + o.date + '</td>' +
        '<td><strong>' + (o.customer || 'Walk-in') + '</strong></td>' +
        '<td style="max-width:260px;font-size:12px;color:#475569">' + itemSummary + '</td>' +
        '<td><span class="sku-code">' + (o.paymentMode || 'cash').toUpperCase() + '</span></td>' +
        '<td>' + (o.coupon ? '<span class="gst-badge">' + o.coupon + '</span>' : '<span style="color:#94a3b8">-</span>') + '</td>' +
        '<td class="r">' + fmtMoney(o.subtotal) + '</td>' +
        '<td class="r" style="color:#15803d">' + (o.discount ? '-' + fmtMoney(o.discount) : '₹0.00') + '</td>' +
        '<td class="r">' + fmtMoney(o.tax) + '</td>' +
        '<td class="r"><strong>' + fmtMoney(o.total) + '</strong></td>' +
        '<td><span class="status-pill ' + st + '">' + st + '</span></td>' +
        '<td class="r" style="white-space:nowrap">' +
        '<a class="btn-link" href="/orders/' + o.id + '/invoice" target="_blank">Invoice &nearr;</a>' +
        cancelBtn +
        '</td>' +
        '</tr>';
    }

    if (!html) {
      html = '<tr><td colspan="12" class="c" style="padding:24px;color:#64748b">No orders match the selected criteria.</td></tr>';
    }

    document.querySelector('#orders tbody').innerHTML = html;
  });
}

window.cancelOrder = function (orderId) {
  var msgEl = document.getElementById('orders-action-msg');
  post('/api/orders/' + orderId + '/cancel', { reason: 'Cancelled from Order Register' }, function (status, res) {
    if (status === 200) {
      msgEl.className = 'ok';
      msgEl.textContent = 'Order #' + orderId + ' has been marked as cancelled and inventory release was triggered.';
      loadOrders();
      loadProducts();
      loadCustomersDropdown();
      loadDashboardSummary();
    } else {
      msgEl.className = 'err';
      msgEl.textContent = (res && res.error) ? res.error : 'Failed to cancel order';
    }
  });
};

function renderKhataTable(customers, settlements) {
  var html = '';
  for (var i = 0; i < customers.length; i++) {
    var c = customers[i];
    var balColor = c.balance > 0 ? '#b91c1c' : '#15803d';
    html += '<tr>' +
      '<td><strong>' + c.name + '</strong><div class="prod-cat">' + c.phone + '</div></td>' +
      '<td><span class="sku-code">' + c.type + '</span>' +
      (c.gstin ? '<div class="prod-cat">' + c.gstin + '</div>' : '') + '</td>' +
      '<td class="r">' + fmtMoney(c.creditLimit) + '</td>' +
      '<td class="r">' + fmtMoney(c.openingBalance) + '</td>' +
      '<td class="r">' + fmtMoney(c.totalBilled) + '</td>' +
      '<td class="r">' + String(c.totalSettled) + '</td>' +
      '<td class="r"><strong style="color:' + balColor + '">' + fmtMoney(c.balance) + '</strong></td>' +
      '<td class="r">' + (currentRole === 'owner' ? '<button type="button" class="btn btn-ghost btn-sm" onclick="prefillSettlement(' + c.id + ')">Settle</button>' : '—') + '</td>' +
      '</tr>';
  }
  document.querySelector('#customers-table tbody').innerHTML = html;

  var feedHtml = '';
  for (var j = 0; j < settlements.length; j++) {
    var s = settlements[j];
    feedHtml += '<div class="settlement-card">' +
      '<div class="settlement-card-top"><span>' + s.customerName + '</span><span style="color:#15803d">+' + fmtMoney(s.amount) + '</span></div>' +
      '<div class="settlement-card-sub">' + s.date + ' · ' + String(s.mode).toUpperCase() + ' · ' + (s.note || '') + '</div>' +
      '</div>';
  }
  document.getElementById('settlements-list').innerHTML = feedHtml || '<div class="prod-cat">No settlements logged yet.</div>';
}

window.prefillSettlement = function (customerId) {
  document.getElementById('settle-customer').value = String(customerId);
  document.getElementById('settle-amount').focus();
};

function renderInventoryAuditTable() {
  var html = '';
  for (var i = 0; i < allProducts.length; i++) {
    var p = allProducts[i];
    var sellable = p.sellable != null ? p.sellable : p.stock;
    if (showLowStockOnly && sellable > 5 && sellable > p.reorderLevel) continue;
    var health = '<span class="stock-pill in">Healthy</span>';
    if (sellable === 0) {
      health = '<span class="stock-pill out">Depleted</span>';
    } else if (sellable <= 2) {
      health = '<span class="stock-pill critical">Critical (1-2 Left)</span>';
    } else if (sellable <= 5) {
      health = '<span class="stock-pill low">Low Stock · Reorder</span>';
    } else if (sellable <= p.reorderLevel) {
      health = '<span class="stock-pill low">Below Reorder (' + p.reorderLevel + ')</span>';
    }

    html += '<tr>' +
      '<td><span class="sku-code">' + escapeHtml(p.sku) + '</span></td>' +
      '<td><strong>' + escapeHtml(p.name) + '</strong></td>' +
      '<td>' + escapeHtml(p.category) + '</td>' +
      '<td><span class="hsn-badge">' + escapeHtml(p.hsn) + '</span></td>' +
      '<td class="r">' + p.gstPercent + '%</td>' +
      '<td class="r">' + fmtMoney(p.price) + '</td>' +
      '<td class="r">' + p.stock + '</td>' +
      '<td class="r">' + (p.reserved || 0) + '</td>' +
      '<td class="r"><strong>' + sellable + '</strong></td>' +
      '<td>' + health + '</td>' +
      '</tr>';
  }
  document.querySelector('#inventory-audit-table tbody').innerHTML = html;
}

function populatePurchaseProducts() {
  var select = document.getElementById('purchase-product');
  if (!select) return;
  var selected = select.value;
  var options = '<option value="">Select a product</option>';
  allProducts.forEach(function (p) { options += '<option value="' + p.id + '">' + escapeHtml(p.sku) + ' · ' + escapeHtml(p.name) + '</option>'; });
  options += '<option value="new">+ Add a new SKU</option>';
  select.innerHTML = options;
  if (selected === 'new' || allProducts.some(function (p) { return String(p.id) === selected; })) select.value = selected;
}

function loadPurchaseHistory() {
  get('/api/purchases', function (rows) {
    if (!rows) return;
    var html = '';
    rows.slice(0, 50).forEach(function (p) {
      var date = new Date(p.date);
      html += '<tr><td>' + escapeHtml(isNaN(date.getTime()) ? p.date : date.toLocaleString()) + '</td><td>' + escapeHtml(p.supplier) + '</td>' +
        '<td><span class="sku-code">' + escapeHtml(p.sku) + '</span></td><td>' + escapeHtml(p.productName) + '</td><td class="r">' + p.quantity + '</td>' +
        '<td class="r">' + fmtMoney(p.costPrice) + '</td><td class="r"><strong>' + fmtMoney(p.totalCost) + '</strong></td></tr>';
    });
    document.querySelector('#purchases-table tbody').innerHTML = html || '<tr><td colspan="7" class="c">No stock inward entries yet.</td></tr>';
  });
}

function drawAnalytics() {
  get('/api/reports/analytics', function (data) {
    if (!data || typeof Chart === 'undefined') return;
    Object.keys(analyticsCharts).forEach(function (key) { analyticsCharts[key].destroy(); });
    analyticsCharts.sales = new Chart(document.getElementById('sales-chart'), {
      data: { labels: data.sales.map(function (r) { return r.date; }), datasets: [
        { type: 'bar', label: 'Revenue (₹)', data: data.sales.map(function (r) { return r.revenue; }), backgroundColor: 'rgba(37,99,235,.22)', borderColor: '#2563eb', borderWidth: 1, yAxisID: 'y' },
        { type: 'line', label: 'Orders', data: data.sales.map(function (r) { return r.orders; }), borderColor: '#16a34a', backgroundColor: '#16a34a', tension: .25, yAxisID: 'y1' }
      ] }, options: { responsive: true, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: 'Revenue (₹)' } }, y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, title: { display: true, text: 'Orders' } } } }
    });
    analyticsCharts.products = new Chart(document.getElementById('products-chart'), {
      type: 'bar', data: { labels: data.topProducts.map(function (r) { return r.name; }), datasets: [{ label: 'Units sold', data: data.topProducts.map(function (r) { return r.qty; }), backgroundColor: '#7c3aed' }] },
      options: { indexAxis: 'y', responsive: true, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } }
    });
    analyticsCharts.gst = new Chart(document.getElementById('gst-chart'), {
      type: 'doughnut', data: { labels: data.gstSlabs.map(function (r) { return r.rate + '% GST'; }), datasets: [{ data: data.gstSlabs.map(function (r) { return r.tax; }), backgroundColor: ['#0ea5e9', '#8b5cf6', '#f59e0b', '#ef4444'] }] },
      options: { responsive: true, plugins: { tooltip: { callbacks: { label: function (ctx) { var row = data.gstSlabs[ctx.dataIndex]; return ctx.label + ': tax ' + fmtMoney(row.tax) + ' · taxable ' + fmtMoney(row.taxable); } } } } }
    });
  });
}

window.editProductPrice = function (productId) {
  if (currentRole !== 'owner') return;
  var product = allProducts.filter(function (p) { return p.id == productId; })[0];
  if (!product) return;
  var raw = window.prompt('New selling price for ' + product.name, product.price);
  if (raw === null) return;
  var price = Number(raw);
  if (!isFinite(price) || price < 0) return window.alert('Enter a valid non-negative price.');
  post('/api/products/' + product.id + '/price', { price: price }, function (status, result) {
    if (status === 200) { loadProducts(); loadDashboardSummary(); }
    else window.alert(result.error || 'Could not update price.');
  });
};

function applyRole(role) {
  currentRole = role;
  document.getElementById('auth-screen').style.display = 'none';
  var roleChip = document.getElementById('current-role');
  roleChip.textContent = role === 'owner' ? 'Owner' : 'Cashier';
  roleChip.style.display = '';
  document.getElementById('logout-btn').style.display = '';
  var ownerControls = document.querySelectorAll('.owner-only');
  for (var i = 0; i < ownerControls.length; i++) ownerControls[i].style.display = role === 'owner' ? '' : 'none';
  document.getElementById('khata-settlement-panel').style.display = role === 'owner' ? '' : 'none';
  loadProducts();
  loadCustomersDropdown();
  if (role === 'owner') {
    loadDashboardSummary();
    loadGstReconciliation();
  }
}

function loadGstReconciliation() {
  get('/api/reports/gst-reconciliation', function (data) {
    if (!data || !data.rows) return;
    var pill = document.getElementById('recon-summary-pill');
    if (data.mismatchCount > 0) {
      pill.className = 'status-pill cancelled';
      pill.textContent = data.mismatchCount + ' of ' + data.totalChecked + ' Orders Mismatched (Δ ' + fmtMoney(data.totalDelta) + ')';
    } else {
      pill.className = 'status-pill completed';
      pill.textContent = 'All ' + data.totalChecked + ' Active Invoices Balanced';
    }

    var html = '';
    for (var i = 0; i < data.rows.length; i++) {
      var r = data.rows[i];
      var badge = r.matched
        ? '<span class="status-pill completed">Matched</span>'
        : '<span class="status-pill cancelled">Mismatch</span>';

      var deltaStr = (r.delta > 0 ? '+' : '') + fmtMoney(r.delta);
      var deltaStyle = r.matched ? 'color:#15803d' : 'color:#b91c1c;font-weight:700';

      html += '<tr>' +
        '<td><a class="btn-link" href="/orders/' + r.orderId + '/invoice" target="_blank">#' + r.orderId + ' &nearr;</a></td>' +
        '<td>' + r.date + '</td>' +
        '<td>' + r.customer + '</td>' +
        '<td>' + (r.coupon ? '<span class="gst-badge">' + r.coupon + '</span>' : '-') + '</td>' +
        '<td class="r">' + fmtMoney(r.ledgerSubtotal) + '</td>' +
        '<td class="r">-' + fmtMoney(r.ledgerDiscount) + '</td>' +
        '<td class="r">' + fmtMoney(r.ledgerTax) + '</td>' +
        '<td class="r"><strong>' + fmtMoney(r.ledgerTotal) + '</strong></td>' +
        '<td class="r">-' + fmtMoney(r.invoiceDiscount) + '</td>' +
        '<td class="r">' + fmtMoney(r.invoiceTax) + '</td>' +
        '<td class="r"><strong>' + fmtMoney(r.invoiceTotal) + '</strong></td>' +
        '<td class="r" style="' + deltaStyle + '">' + deltaStr + '</td>' +
        '<td>' + badge + '</td>' +
        '</tr>';
    }
    document.querySelector('#recon-table tbody').innerHTML = html;
  });
}

function showTab(which) {
  if (currentRole !== 'owner' && (which === 'khata' || which === 'audit' || which === 'analytics')) which = 'new';
  var tabs = ['new', 'orders', 'khata', 'audit', 'analytics'];
  for (var i = 0; i < tabs.length; i++) {
    var t = tabs[i];
    document.getElementById('view-' + t).style.display = (t === which) ? '' : 'none';
    document.getElementById('tab-' + t).className = (t === which) ? 'tab-link active' : 'tab-link';
  }
  if (which === 'orders') loadOrders();
  if (which === 'khata') loadCustomersDropdown();
  if (which === 'audit') {
    loadGstReconciliation();
    renderInventoryAuditTable();
    if (currentRole === 'owner') loadPurchaseHistory();
  }
  if (which === 'analytics') drawAnalytics();
}

// Event bindings
document.getElementById('tab-new').onclick = function () { showTab('new'); return false; };
document.getElementById('tab-orders').onclick = function () { showTab('orders'); return false; };
document.getElementById('tab-khata').onclick = function () { showTab('khata'); return false; };
document.getElementById('tab-audit').onclick = function () { showTab('audit'); return false; };
document.getElementById('tab-analytics').onclick = function () { showTab('analytics'); return false; };
document.getElementById('recon-alert-btn').onclick = function () { showTab('audit'); };

function setLowStockFilter() {
  showLowStockOnly = !showLowStockOnly;
  var label = showLowStockOnly ? 'Show All Products' : 'Low Stock / Reorder List';
  document.getElementById('pos-low-stock-filter').textContent = label;
  document.getElementById('audit-low-stock-filter').textContent = label;
  renderCatalogTable();
  renderInventoryAuditTable();
}
document.getElementById('pos-low-stock-filter').onclick = setLowStockFilter;
document.getElementById('audit-low-stock-filter').onclick = setLowStockFilter;
document.getElementById('refresh-analytics').onclick = drawAnalytics;
document.getElementById('export-data').onclick = function () { window.open('/api/admin/export', '_blank'); };

function closePurchaseModal() { document.getElementById('purchase-modal').style.display = 'none'; }
document.getElementById('open-purchase-modal').onclick = function () {
  populatePurchaseProducts();
  document.getElementById('purchase-message').className = '';
  document.getElementById('purchase-message').textContent = '';
  document.getElementById('purchase-modal').style.display = 'flex';
};
document.getElementById('close-purchase-modal').onclick = closePurchaseModal;
document.getElementById('cancel-purchase').onclick = closePurchaseModal;
document.getElementById('purchase-product').onchange = function () {
  document.getElementById('new-product-fields').style.display = this.value === 'new' ? '' : 'none';
};
document.getElementById('purchase-form').onsubmit = function (event) {
  event.preventDefault();
  var isNew = document.getElementById('purchase-product').value === 'new';
  var payload = {
    productId: document.getElementById('purchase-product').value,
    supplier: document.getElementById('purchase-supplier').value,
    quantity: document.getElementById('purchase-quantity').value,
    costPrice: document.getElementById('purchase-cost').value
  };
  if (isNew) {
    payload.sku = document.getElementById('purchase-sku').value;
    payload.name = document.getElementById('purchase-name').value;
    payload.category = document.getElementById('purchase-category').value;
    payload.unit = document.getElementById('purchase-unit').value;
    payload.hsn = document.getElementById('purchase-hsn').value;
    payload.gstPercent = document.getElementById('purchase-gst').value;
    payload.price = document.getElementById('purchase-selling-price').value;
    payload.reorderLevel = document.getElementById('purchase-reorder').value;
  }
  post('/api/products/purchases', payload, function (status, result) {
    var message = document.getElementById('purchase-message');
    if (status === 201) {
      message.className = 'ok';
      message.textContent = 'Stock inward saved. ' + result.product.name + ' now has ' + (result.product.stock - (result.product.reserved || 0)) + ' sellable units.';
      document.getElementById('purchase-form').reset();
      document.getElementById('new-product-fields').style.display = 'none';
      window.setTimeout(closePurchaseModal, 900);
      loadProducts(); loadDashboardSummary();
      if (currentRole === 'owner') loadPurchaseHistory();
    } else {
      message.className = 'err';
      message.textContent = result.error || 'Could not save stock inward.';
    }
  });
};

document.getElementById('login-form').onsubmit = function (event) {
  event.preventDefault();
  var err = document.getElementById('login-error');
  err.style.display = 'none';
  post('/api/auth/login', {
    role: document.getElementById('login-role').value,
    password: document.getElementById('login-password').value
  }, function (status, result) {
    if (status === 200 && result.authenticated) {
      document.getElementById('login-password').value = '';
      applyRole(result.role);
    } else {
      err.textContent = result.error || 'Sign in failed';
      err.style.display = '';
    }
  });
};
document.getElementById('logout-btn').onclick = function () {
  post('/api/auth/logout', {}, function () { window.location.reload(); });
};

document.getElementById('pos-search').oninput = function () {
  renderCatalogTable();
};

var catButtons = document.querySelectorAll('#pos-categories .cat-pill');
for (var cIdx = 0; cIdx < catButtons.length; cIdx++) {
  catButtons[cIdx].onclick = function () {
    activeCategory = this.getAttribute('data-cat');
    for (var j = 0; j < catButtons.length; j++) {
      catButtons[j].className = 'cat-pill';
    }
    this.className = 'cat-pill active';
    renderCatalogTable();
  };
}

var promoChips = document.querySelectorAll('#promo-chips .promo-chip');
for (var pIdx = 0; pIdx < promoChips.length; pIdx++) {
  promoChips[pIdx].onclick = function () {
    document.getElementById('coupon').value = this.getAttribute('data-code');
    updateCartPreview();
  };
}

document.getElementById('coupon').oninput = function () {
  updateCartPreview();
};

document.getElementById('customer-select').onchange = function () {
  var val = this.value;
  var walkinGroup = document.getElementById('walkin-name-group');
  if (val) {
    walkinGroup.style.display = 'none';
  } else {
    walkinGroup.style.display = '';
  }
};

document.getElementById('clear-cart').onclick = function () {
  cartQuantities = {};
  document.getElementById('coupon').value = '';
  document.getElementById('customer').value = '';
  document.getElementById('customer-select').value = '';
  document.getElementById('walkin-name-group').style.display = '';
  document.getElementById('msg').className = '';
  document.getElementById('msg').innerHTML = '';
  renderCatalogTable();
  updateCartPreview();
};

document.getElementById('place').onclick = function () {
  var items = getSelectedCartItems();
  var msg = document.getElementById('msg');
  if (!items.length) {
    msg.className = 'err';
    msg.innerHTML = 'Pick at least one item from the catalog';
    return;
  }

  var selectedCustId = document.getElementById('customer-select').value;
  var payload = {
    items: items,
    customerId: selectedCustId ? Number(selectedCustId) : null,
    customer: document.getElementById('customer').value,
    paymentMode: document.getElementById('payment-mode').value,
    status: document.getElementById('order-status').value,
    coupon: document.getElementById('coupon').value
  };

  post('/api/orders', payload, function (status, res) {
    if (status === 201) {
      cartQuantities = {};
      msg.className = 'ok';
      msg.innerHTML = '<strong>Order #' + res.id + ' placed!</strong> Ledger Total: ' + fmtMoney(res.total) +
        ' &middot; <a href="/orders/' + res.id + '/invoice" target="_blank">Open GST Invoice &nearr;</a>';
      loadProducts();
      updateCartPreview();
      loadDashboardSummary();
      loadCustomersDropdown();
    } else {
      msg.className = 'err';
      msg.innerHTML = (res && res.error) ? res.error : 'Order failed';
    }
  });
};

document.getElementById('btn-filter-orders').onclick = function () {
  loadOrders();
};

document.getElementById('btn-reset-orders').onclick = function () {
  document.getElementById('orders-search').value = '';
  document.getElementById('orders-status').value = 'all';
  document.getElementById('orders-from').value = '';
  document.getElementById('orders-to').value = '';
  loadOrders();
};

document.getElementById('btn-record-settlement').onclick = function () {
  var custId = document.getElementById('settle-customer').value;
  var amount = document.getElementById('settle-amount').value; // string from input
  var mode = document.getElementById('settle-mode').value;
  var note = document.getElementById('settle-note').value;
  var khataMsg = document.getElementById('khata-msg');

  post('/api/customers/' + custId + '/settle', {
    amount: amount,
    mode: mode,
    note: note
  }, function (status, res) {
    if (status === 201) {
      khataMsg.className = 'ok';
      khataMsg.textContent = 'Recorded settlement for ' + res.customer.name + '. Updated balance: ' + fmtMoney(res.customer.balance);
      document.getElementById('settle-amount').value = '';
      document.getElementById('settle-note').value = '';
      loadCustomersDropdown();
      loadDashboardSummary();
    } else {
      khataMsg.className = 'err';
      khataMsg.textContent = (res && res.error) ? res.error : 'Failed to record settlement';
    }
  });
};

// Load private dashboard data only after a role session has been established.
get('/api/auth/session', function (session) {
  if (session && session.authenticated) {
    applyRole(session.role);
  } else {
    document.getElementById('auth-screen').style.display = 'flex';
  }
});
