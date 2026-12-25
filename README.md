# Invoice Generator for Anjali German Language Classes

Standalone installable web application to create professional fee invoices for students without Python, Flask, an APK, or an internet connection after installation.

## Features

- Sequential invoice numbers starting from `A-00001`
- Browser database history using IndexedDB, with localStorage fallback
- Professional printable HTML invoice layout
- Supports `Student` invoices (single student row) and `Company` invoices (multiple student rows)
- Supports company name capture for company invoices
- Tracks class mode, payment method, class start date, student name(s), per-student fees, and fees status
- Calculates the invoice total automatically in numbers and in words
- Records full and partial fee payments with payment history and live balance
- Highlights unpaid and partially paid invoices for follow-up
- Student-wise and company-wise monthly/yearly analytics
- Searchable Supabase storage for company names and student names
- Printable collection reports and individual invoices

## Mobile-ready folder

```text
Invoice\
├── index.html
├── manifest.webmanifest
├── sw.js
├── assets\
│   ├── css\styles.css
│   ├── icons\invoice-icon.svg
│   └── js\
│       ├── app.js
│       └── invoice-seed.js
└── archive\
```

Upload the root `index.html`, `manifest.webmanifest`, `sw.js`, and the `assets` folder to any HTTPS static host. Then open the site in a mobile browser and use **Add to Home screen** / **Install app**. No backend or APK is required.

## Run directly without hosting

1. Open `index.html` directly in a current version of Chrome, Edge, or Firefox.
2. Create invoices, reopen them from Invoice History, and use **Print / save PDF**.

Accounts and invoices are stored in Supabase. Existing private invoice data is archived locally and is intentionally excluded from the public deployment.

## Optional local web use

The HTML files can also be hosted by any static web server. No server-side invoice routes are required.

## Notes

- Browser site data is local to the browser, profile, and file location. Clearing browser data removes standalone invoices.
- PWA installation and offline service-worker behavior require HTTPS or localhost. A directly opened `file://` page works, but browsers do not allow it to install as a PWA.
- Keep the folder structure intact because `index.html` uses files in `assets`.
- The public PWA starts with an empty invoice history and requires a Supabase account.
- Accounts use email + password and are approved by `anjalisethiya@gmail.com`.
- New registrations remain pending until the administrator approves or rejects them.
- The administrator can approve, reject, or permanently delete non-admin users from the Users screen. The admin account is protected from deletion.
- Forgotten-password recovery verifies email, 10-digit mobile number, and date of birth, then sends a secure Supabase email reset link.
- Approved accounts and invoices are synchronized through Supabase; GitHub Pages stores only the frontend code.
- Older Flask files, private invoice data, the virtual environment, database, launchers, and installer files are preserved locally under `archive`, which is excluded from Git.