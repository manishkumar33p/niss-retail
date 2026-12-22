# NISS Retail – Billing, Accounting, GST & Inventory (SaaS)

BUSY jaisa poora business software: GST billing, POS, purchase, stock, party ledger, cash/bank, GST reports, P&L, balance sheet, multi-client super admin aur backups.

Isme **React (Vite) + Firebase** use hua hai. Iske alawa koi extra UI library nahi hai.

---

## Modules

| Section | Kya milta hai |
|---|---|
| Dashboard | Aaj/mahine ki sale, purchase, expense, lena-dena, cash/bank, stock value, 6 mahine ka chart, low stock, top items |
| Sales | **POS billing** (barcode, thermal print, F8/F9), Sales Invoice, Quotation, Sales Order, Delivery Challan, Sales Return (Credit Note). Quotation/Order/Challan → Invoice convert |
| Purchase | Purchase Bill, Purchase Order, Purchase Return (Debit Note) |
| Accounts | Receipt (Payment In), Payment (Out), Expenses (head-wise, GST ITC), Contra (Cash ↔ Bank), Cash/Bank book |
| Masters | Parties (GSTIN, state, opening balance, ledger, WhatsApp reminder), Items (HSN, GST, barcode, MRP, min stock, CSV import/export) |
| Inventory | Stock summary, low/out of stock, item ledger, stock adjustment |
| Reports | Day Book, Sales/Purchase Register, Item-wise profit, Outstanding (aging), Party Ledger, Cash/Bank Book, Expense, **Profit & Loss**, **Balance Sheet** – sab Excel/CSV + Print |
| GST | GSTR-1 (B2B, B2C Large, B2C Small, Credit Notes, HSN summary), GSTR-3B summary, ITC register – CSV export |
| Print | A4 GST Tax Invoice / Bill of Supply, Thermal 80mm, Payment receipt, PDF (Save as PDF), WhatsApp share |
| Settings | Company details, logo, bank/UPI, terms, voucher prefix, tax-inclusive default |
| Staff | Owner apne staff bana sakta hai aur permission de sakta hai (plan ke hisaab se user limit) |
| Backup | JSON download/restore, Google Drive (client email ke saath share), auto 2 ghante, server par Cloud Storage backup |
| Super Admin | Clients banana (ID/password), plan, expiry, renew, band/chalu, usage, sab clients ka backup |

Keyboard shortcuts: **F2** Sale · **F3** POS · **F4** Purchase · **F5** Receipt · **F6** Payment · POS me **F8** Save, **F9** Print.

---

## 1. Firebase console setup (project: retail-e714f) – sirf ek baar

Firebase config code me pehle se daal di gayi hai (`src/config/brand.js`), isliye `.env` ki zaroorat nahi hai.

1. **Authentication → Get started → Sign-in method → Email/Password → Enable → Save**
2. **Authentication → Users → Add user**:
   - Email: `manishkumar33p@gmail.com` (super admin)
   - Password: koi strong password
   > Ye step deploy se **pehle** karein, taaki ye email koi aur register na kar sake.
3. **Firestore Database → Create database** → location `asia-south1 (Mumbai)` → *Production mode*.
4. Firestore → **Rules** tab me `firestore.rules` file ka poora content paste karke **Publish** karein.
5. (Server wala 2-ghante ka backup chahiye to) **Storage → Get started**, phir `storage.rules` paste karein.

## 2. Live karna (GitHub → Vercel)

```bash
git init && git add . && git commit -m "NISS Retail"
git remote add origin https://github.com/<aapka-username>/niss-retail.git
git push -u origin main
```
1. Vercel → **Add New Project** → is repo ko import karein. Framework *Vite* apne aap select ho jayega. Environment variables ki zaroorat nahi hai → **Deploy**.
2. Vercel → Settings → **Domains** → `retail.nisstechnology.com` add karein.
3. GoDaddy DNS me record add karein: **CNAME** · Name `retail` · Value `cname.vercel-dns.com`.
4. Firebase → Authentication → **Settings → Authorized domains** me `retail.nisstechnology.com` aur aapka `xxxx.vercel.app` domain add karein.
5. `https://retail.nisstechnology.com` kholein → super admin se login karein → **Naya Client** banayein.

Local par chalana ho to: `npm install` aur phir `npm run dev`.

### Server auto-backup (optional, Blaze plan)
```bash
npm install -g firebase-tools
firebase login
cd functions && npm install && cd ..
firebase deploy --only functions,storage,firestore:rules
```

## 3. Google Drive auto-backup (har 2 ghante, server par)

Cloud Function `backupAllTenants` har 2 ghante har client ka data **Google Drive** aur **Firebase Storage** dono me save karta hai. Software band ho tab bhi chalta hai.
- Drive me `NISS Retail Backups/<Client naam (id)>/` folder banta hai, jo client ke **Backup Email** ke saath share hota hai.
- 30 din se purane backup apne aap delete ho jaate hain.

**A. Google Cloud console** (https://console.cloud.google.com, project **retail**, wahi Gmail jisme backup chahiye)
1. *APIs & Services → Library* → **Google Drive API** → Enable.
2. *APIs & Services → OAuth consent screen* (ya "Google Auth Platform") → External → App name `NISS Retail Backup`, support email → Save. Phir **Audience → Publish app** ("In production"). Ye zaroori hai, warna token 7 din me expire ho jayega.
3. *Credentials → Create credentials → OAuth client ID* → **Web application** → *Authorized redirect URIs* me `https://developers.google.com/oauthplayground` → Create → **Client ID** aur **Client Secret** copy karein.

**B. Refresh Token** (https://developers.google.com/oauthplayground)
1. Upar right ⚙️ → ✅ *Use your own OAuth credentials* → Client ID + Secret paste karein.
2. Left side "Input your own scopes" me `https://www.googleapis.com/auth/drive.file` → **Authorize APIs** → wahi Gmail chunein. "Google hasn't verified this app" aaye to *Advanced → Go to NISS Retail Backup* → Continue.
3. **Exchange authorization code for tokens** → **Refresh token** copy karein.

**C. App me daalein:** Super Admin login → **Backups** → Client ID, Client Secret, Refresh Token → **Save** → **Abhi sabka Backup**. Drive me folder ban jayega.

**D. Deploy** (Storage pehle enable karein: Firebase console → Storage → Get started)
```bash
cd functions && npm install && cd ..
firebase deploy --only functions,firestore:rules,storage
```

## 4. Naya client kaise banayein (bechne ka flow)
1. Super admin email se login karein.
2. **Naya Client** par click karein → business name, owner, login email, password, plan, expiry aur backup email bharein.
3. Client ko uska email/password dein. Wo login karke Company Settings bharega aur billing shuru karega.
4. Renew: calendar icon (+1 saal). Payment na aaye to ✕ se account band kar sakte hain.

Plans (`src/config/brand.js`): Basic = 1 user, Standard = 3 users, Enterprise = 10 users. Inhe badla ja sakta hai.

## 5. Naam / rang badalna
- Naam, tagline: `src/config/brand.js`
- Rang: `src/styles.css` me sabse upar `--primary`, `--accent`

## Folder structure
```
src/
  config/brand.js        naam, env, plans, permissions
  lib/
    backend/             firebase.js (Firestore + Auth) · index.js
    books.js             accounting engine: ledger, stock, P&L, GST summary
    gst.js               GST calculation, states, HSN
    format.js            ₹ format, amount in words, dates, CSV
    seed.js              naye business ki default settings
    router.js            hash router
  context/               AuthContext (login, roles) · DataContext (tenant data)
  components/            Layout, ui kit, Icons, Party/Item forms, Ledger
  pages/                 Dashboard, POS, InvoiceForm, VoucherList, Parties, Items,
                         Inventory, Accounts, Reports, GSTReports, PrintVoucher,
                         Settings, Staff, Backup, SuperAdmin, AdminBackup
functions/index.js       har 2 ghante Google Drive + Storage backup, backupNow
firestore.rules          multi-tenant security
```

## Notes
- **E-invoice (IRN) / E-way bill portal se direct generate** karne ke liye GSP/ASP API subscription chahiye. Abhi invoice me e-way bill no., vehicle aur transporter likhne ki jagah hai.
- GST reports aapke books ke hisaab se bante hain. Filing se pehle CA se verify karein.
- Staff permissions app ke andar (UI) me lagti hain. Firestore rules har business ka data alag rakhti hain aur band (disabled) business ka data block karti hain.
