# AgriShield SaaS — Pesticide & Agrochemical Shop Management Platform

A responsive **MERN stack** SaaS application built for Indian pesticide & agrochemical shops across all sizes (**Small Retail**, **Medium/Big**, and **Wholesale/Chain**).

## Key Features Built
- **Products & FEFO Inventory**: Brand, technical name, formulation, pack size, company, HSN code, GST rate, MRP, dealer price, barcode/QR scanner, unit conversion (carton ↔ bottle/packet), batch/mfg/expiry tracking with **FEFO** (First-Expiry-First-Out) auto-pick, low-stock / expiry / damaged / dead-stock alerts, and automatic blocking of banned/recalled/expired stock.
- **Purchases & GST Bill OCR**: Supplier records, POs, goods receipt, supplier payments, and **Upload GST Bill (Image or PDF)** powered by `tesseract.js` + `pdf-parse` (plus optional free Gemini API structuring).
- **Fast GST Billing & Print**: Thermal (80mm) & A4 GST invoice printing, WhatsApp invoice share link, Cash/UPI/Card/Credit (udhaar), returns, discounts with unusual-discount fraud flagging, **offline billing queue** with sync, and home delivery scheduling.
- **Global Search (`Ctrl+K`)**: Instant search across products, batches, GST bills, farmers, suppliers, and licences.
- **Farmers & Udhaar Ledger**: Village, crops, land area, credit limit bar, harvest repayment dates, loyalty points, ledger view, payment collection, and WhatsApp due reminders.
- **Compliance & Registers**: Licence tracking & renewal alerts, mandatory Stock & Sales Registers, banned/recalled blocking, and full Audit Log.
- **Accounts & Reports**: P&L summary, GST output vs input, daily cash closing, expenses, **Excel CSV** & **Tally XML** exports.
- **Realtime AI Chatbot (`Socket.IO`)**: Hindi, Hinglish, and English with browser **voice input** (`Web Speech API`). Answers live queries (`"Aaj ki sale?"`, `"Which stock expires this month?"`, `"Confidor price?"`, `"Suresh ka balance?"`) and requires **confirmation cards** before any PO creation, price update, or ledger entry.
- **Free-Tier AI & Automation**:
  - Smart Reordering (Kharif/Rabi seasonal multiplier + sales velocity + supplier lead time)
  - Weather-Based Spray Alerts (**Open-Meteo Free API** — no API key needed)
  - Crop Disease Detection (**strictly from approved CIB&RC label data**, never AI-invented, with expert approval queue)
  - Daily WhatsApp Owner Summary & Automated Reminders Queue
- **Multi-Branch & Shop Tiers**: Stock transfers between branches, home delivery status tracking, and instant switching between **Small Retail**, **Medium/Big**, and **Wholesale/Chain** modes in Settings.

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Recharts, Lucide Icons, `html5-qrcode`, `socket.io-client`
- **Backend**: Node.js, Express, MongoDB (`mongoose`) with automatic **persistent local JSON store fallback** (`server/data/store.json`) if MongoDB isn't running locally, Socket.IO, JWT + bcrypt RBAC
- **AI / Free APIs**: `tesseract.js` OCR, `pdf-parse`, Open-Meteo Weather API, Web Speech API, optional free-tier **Gemini API** & **Groq API**, Official **WhatsApp Business Cloud API** (+ `wa.me` deep links without keys)

## Quick Start
1. Copy `server/.env.example` to `server/.env` (optional — works out-of-the-box with zero config!).
2. Start backend:
   ```bash
   npm run dev:server
   ```
3. Start frontend (in another terminal):
   ```bash
   npm run dev:client
   ```
4. Open `http://localhost:5173`.

## Demo Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| Owner | `owner@agrishield.in` | `admin123` |
| Manager | `manager@agrishield.in` | `staff123` |
| Cashier | `cashier@agrishield.in` | `staff123` |
| Storekeeper | `store@agrishield.in` | `staff123` |
