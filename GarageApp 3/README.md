# GarageLog: car service records for small repair shops in Georgia

Prototype web app built from interviews with mechanics and shop managers.

- New job: car photo, VIN (scanned from a photo of the windshield or door sticker), plate,
  owner, damage/warning checklist, before and after photos of parts, parts replaced,
  work done, mechanic, date and time received/completed, price and payments
  (cash / card / bank transfer) with balance due.
- Find any car by VIN (or its last 6 characters) or plate and see its full history:
  each visit, which mechanic, what problems were reported, what was done, before/after photos.
- VIN lookup: make, model and year via the free NHTSA vPIC service.
- Work hours: clock in/out, days worked this week/month, days not worked, monthly calendar.
- Expenses: parts, taxi, phone, food, tools, by mechanic and month.
- Georgian / English interface.
- Accounts: a shop owner registers the shop; a manager picks their shop and the owner approves them;
  an independent mechanic gets a workspace of their own. Mechanics who work in a shop are added
  by the shop and log in with a PIN.

React + Vite. VIN text recognition runs in the browser with Tesseract.js (files in public/tesseract).
Data is stored in the browser (localStorage) for this prototype.

## Run locally
npm install
npm run dev

## Deploy
Import this repository on vercel.com. It detects Vite automatically
(build command `npm run build`, output folder `dist`).
