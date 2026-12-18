# School Accounting & Administration System — Demo

**Live demo:** https://school-accounting-demo.vercel.app

Arabic (RTL) finance and administration system built for a group of four schools and used daily in production. This repository is a **demo build**: it opens without a login and runs entirely in the browser on fictional sample data. No real school data, accounts or Firebase project are included.

## Features

- Daily fee collection with printed receipts, student accounts and debts
- Expenses, buses, contractors, uniform sales and photo packages
- HR: attendance, leave, penalties and rewards
- Event tickets with QR codes
- Financial reports and analytics with Excel / PDF export
- Admin view across all schools, role-based pages per user type
- Installable as a PWA

## How the demo works

The production system uses Firebase Authentication and Cloud Firestore. In this build `mock-firebase.js` replaces the Firebase SDK with an in-browser store seeded with fictional students and transactions, and signs you in as a demo admin. Data is kept in `localStorage`; the **"إعادة ضبط"** badge resets it.

## Run locally

Any static file server works:

```bash
npx serve .
```

Then open `http://localhost:3000`.

## Tech

HTML, CSS, JavaScript · Firebase Auth / Cloud Firestore (production) · Vercel serverless functions and Web Push (production) · PWA

---

Built by **Kareem Mousa** — [portfolio](https://kareem-portfolio-liart.vercel.app)
