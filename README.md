# ShopLedger

## Live demo

[Open the ShopLedger demo](https://shopledger-hpzy.onrender.com)

ShopLedger is a lightweight retail and wholesale shop billing, inventory, and customer khata management app built with Node.js and Express. The repository includes synthetic Indian grocery demo data for the POS catalog, order history, and dashboard.

## Features

- Retail and wholesale order billing with coupon discounts and GST calculations
- Product inventory with reserved and sellable stock
- Customer khata balances and settlements
- Printable invoices, dashboard summaries, and GST reconciliation

## Run locally

1. Install dependencies with `npm install`.
2. Set a private `ADMIN_KEY` environment variable for the server process. `.env.example` shows its name; `.env` is ignored by Git. Do not commit real credentials.
3. Start the app with `npm start`.

The admin export endpoint returns `403` when `ADMIN_KEY` is missing. The seeded demo uses two active promo codes: `DAILY5` and `BULK100`.
