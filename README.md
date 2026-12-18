# ShopLedger

## Live demo

[Open the ShopLedger demo](https://shopledger-hpzy.onrender.com)

ShopLedger is a lightweight retail and wholesale shop billing, inventory, and customer khata management app built with Node.js and Express. The repository includes synthetic Indian grocery demo data for the POS catalog, order history, and dashboard.

## Features

- Retail and wholesale order billing with coupon discounts and GST calculations
- Product inventory with reserved and sellable stock
- Customer khata balances and settlements
- Printable invoices, dashboard summaries, and GST reconciliation
- Owner and cashier sign-in with server-enforced permissions
- Optional MongoDB persistence with a JSON-file fallback

## Run locally

Use Node.js 20.19.0 or newer and install dependencies with `npm install`.
1. Copy `.env.example` to `.env` and change both demo passwords before using non-demo data. The local demo logins are `owner` / `ShopLedger-Demo-Owner-2026!` and `cashier` / `ShopLedger-Demo-Cashier-2026!`. `.env` is ignored by Git; never commit real credentials.
2. By default, ShopLedger reads and writes `data/db.json`. To use MongoDB, set `MONGODB_URI` (and optionally `MONGODB_DB` and `MONGODB_COLLECTION`) in `.env`. ShopLedger stores its application state, including products, customers, coupons, orders, khata settlements, audit entries, and purchase history, in one MongoDB document. On first connection, the JSON file seeds that document if it does not already exist. When `MONGODB_URI` is absent, JSON persistence remains active for local work and tests.
3. Optionally set `SHOP_UPI_ID` to the shop's UPI payee ID; invoices default to `shopledger@upi`. QR codes are generated locally, without sending the UPI ID or amount to a third-party QR service.
4. Start the app with `npm start`.

## Roles and deployment

The `owner` role can view business reports, edit selling prices, record stock purchases, cancel orders, record khata settlements, and export application data. A `cashier` can use the POS, view the product catalog, select customer accounts for billing, and open invoices. Customer balances, settlements, purchase history, and business reports are limited to owners. These permissions are checked by the API as well as reflected in the interface. The invoice page and API require a signed-in session.

Set private `OWNER_PASS`, `CASHIER_PASS`, and a long random `SESSION_SECRET` in the production environment. Production startup refuses to run if any are missing; the documented demo passwords are for local seeded demo data only. Serve production over HTTPS so the session cookie is secure. Environment variables can be supplied by the host or by a local `.env` file.

The seeded demo uses two active promo codes: `DAILY5` and `BULK100`.
## Setup & Installation
1. Clone the repository:
   ```bash
   git clone [https://github.com/rajnishpandeyrampur910-blip/ShopLedger.git](https://github.com/rajnishpandeyrampur910-blip/ShopLedger.git)
   cd ShopLedger
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables (`MONGODB_URI`, `OWNER_PASS`, `CASHIER_PASS`, `SESSION_SECRET`) in your `.env` file.

## Usage
Start the local development server:
```bash
npm start
```
Open `http://localhost:3000` in your browser to manage billing, inventory, and customer khata records, or use the live deployment on Render.
   
