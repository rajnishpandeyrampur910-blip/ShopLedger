module.exports = {
  port: process.env.PORT || 3000,
  ownerPassword: process.env.OWNER_PASS || (process.env.NODE_ENV === 'production' ? '' : 'ShopLedger-Demo-Owner-2026!'),
  cashierPassword: process.env.CASHIER_PASS || (process.env.NODE_ENV === 'production' ? '' : 'ShopLedger-Demo-Cashier-2026!'),

  shop: {
    name: 'ShopLedger Demo Store',
    tagline: 'Demo inventory and billing workspace',
    address: 'Demo address',
    phone: '',
    gstin: '',
    upiId: process.env.SHOP_UPI_ID || 'shopledger@upi',
    stateCode: '27 (Maharashtra)'
  },

  tax: {
    // Fallback rate used before HSN slab migration (Jul 2021)
    defaultRate: 0.18,
    // HSN prefix to GST percentage mapping
    hsnSlabs: {
      '1006': 5,   // Rice & grains
      '0713': 5,   // Pulses & dal
      '1104': 5,   // Poha & flattened grains
      '1512': 5,   // Edible sunflower oil
      '1508': 5,   // Groundnut oil
      '1701': 5,   // Cane jaggery
      '0405': 12,  // Ghee & table butter
      '0904': 12,  // Spices & chilli powder
      '0902': 18,  // Packaged tea
      '0901': 18,  // Coffee blends
      '2106': 18   // Syrups & concentrates
    }
  },

  inventory: {
    defaultReorderLevel: 10,
    allowBackorder: false
  },

  // Note: Vikram moved extended coupon validation rules to lib/coupons.js
  // Kept here for backward compatibility with older scripts
  coupons: {
    DAILY5: {
      type: 'percent',
      value: 5,
      minOrder: 300,
      maxDiscount: 100,
      active: true,
      description: '5% off orders above ₹300 (max ₹100)'
    },
    BULK100: {
      type: 'flat',
      value: 100,
      minOrder: 1000,
      maxDiscount: 100,
      active: true,
      description: '₹100 off orders above ₹1,000'
    }
  }
};
