# ShopLedger
## Live Demo
- **Live Website:** [https://shopledger-hpzy.onrender.com](https://shopledger-hpzy.onrender.com)
-
A lightweight retail and wholesale shop billing, inventory tracking, and customer credit (*khata*) management web application built with Node.js and Express.

## Features
- **Order & Billing Management:** Create retail/wholesale orders, apply coupons, and calculate subtotals, discounts, and GST automatically.
- **Inventory Tracking:** Monitor available and reserved stock in real time.
- **Customer Khata (Ledger):** Track customer credit balances, payments, and settlements.
- **Printable Invoices & Reports:** Generate printable HTML invoices and view dashboard sales/GST reconciliation summaries.

## Project Structure
- `server.js` — Express server entry point and static file server
- `public/` — Frontend UI (`index.html`, CSS, and client-side JS)
- `routes/` — API routes for products, orders, customers, coupons, and reports
- `lib/` — Core business logic (`inventory.js`, `pricing.js`, `orders.js`, `ledger.js`, `reports.js`, `invoice.js`, `store.js`)
- `data/` — JSON data store (`db.json`)
- `docs/` — Architecture diagram (`architecture.svg`)
- `AGENTS.md` — Repository contributor guidelines

## Local Setup & Run
1. Install dependencies:
   ```bash
   npm install
