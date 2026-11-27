# DeskFlow CRM & Customer Support System

A full-stack CRM and customer support ticketing portfolio project built with React, Node.js, Express and a persistent SQLite database. The interface uses a distinct navy, cobalt-blue and cyan colour system.

## Visual identity

- Brand palette: deep navy, cobalt blue, cyan and pale blue-grey.
- DeskFlow monogram: **D** across the sign-in screen, loading screen and workspace navigation.

## Portfolio overview and GitHub description

See [`docs/PORTFOLIO_COPY.md`](docs/PORTFOLIO_COPY.md) for a concise, copy-ready project overview and a GitHub description under 1,000 characters.

## Included features

### Authentication and roles
- Admin, support agent and customer demo accounts
- Password hashing with bcrypt
- JWT-based sign-in
- Role-aware API permissions
- Customer accounts only see their own tickets

### Support ticket management
- Create and view tickets
- Search by ticket number, subject or customer
- Filter by status and priority
- Ticket categories and priorities
- Assign tickets to support agents (admin)
- Update ticket status and priority
- Add conversation comments
- Ticket activity history / audit trail

### CRM
- Customer directory
- Add and edit customer records
- Customer status
- Customer ticket counts
- Safe delete rule: a customer with linked ticket history cannot be deleted

### Team and reports
- Admin can create support-agent and customer accounts
- Dashboard metrics
- Ticket distribution by status and category
- Active agent workload report

## Technology stack

- React 19
- Vite
- HTML5 and CSS3
- Node.js 20+
- Express 4
- sql.js (SQLite database stored locally as `data/deskflow-crm.sqlite`)
- bcryptjs
- JSON Web Tokens
- Helmet

## Windows quick start

1. Install **Node.js LTS 20 or newer** from https://nodejs.org/ if it is not already installed.
2. Extract the ZIP file into a normal folder (not inside the ZIP preview).
3. Double-click `START.bat`.
4. On first launch, the script installs the required npm packages and builds the frontend. An internet connection is needed for this one-time package installation.
5. The browser opens at `http://localhost:5050`.
6. Keep the command window open while using the application. Close the server with `CTRL+C` in that window.

Subsequent starts use the installed packages and rebuild the app before starting.

## Demo sign-in accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@deskflow.demo` | `Admin123!` |
| Support agent | `agent@deskflow.demo` | `Agent123!` |
| Customer | `customer@deskflow.demo` | `Customer123!` |

The customer demo account is linked to a customer record and can create tickets and see only its own requests.

## Developer commands

Open a terminal in the project folder:

```bash
npm install
npm run check
npm run dev
```

- Vite frontend: `http://localhost:5173`
- Express API: `http://localhost:5050`
- API health check: `http://localhost:5050/api/health`

To build and run the production-style local version:

```bash
npm run build
npm start
```

## Database

The application creates `data/deskflow-crm.sqlite` automatically on first start and seeds demo users, customers, tickets, comments and activity records. The SQLite database is persistent on the local computer. Do not delete this file if you want to keep your demo data.

To reset to the original sample data:
1. Stop the application.
2. Delete `data/deskflow-crm.sqlite`.
3. Run `START.bat` again.

## GitHub upload

1. Create a new empty GitHub repository.
2. Extract this project folder.
3. Do not upload `node_modules`, `client/dist`, `.env` or the local database.
4. Upload the remaining source files and folders.
5. Add screenshots of the application to the README after you run it.

The `.gitignore` file already excludes dependencies, build output, environment files and local database files.

## Important limitations and production checklist

This is a complete local portfolio/demo application, but it is not ready to handle real customer data on a public production server without further work.

Before production use:
- Set a strong private `JWT_SECRET` environment variable.
- Add HTTPS and secure cookie/session strategy.
- Add password reset, email verification and account recovery.
- Add stronger rate limiting and audit/retention policies.
- Review privacy, data protection and access-control requirements.
- Back up the SQLite database or move to a managed database.
- Add automated unit and integration tests.
- Add email notifications using an authorised email provider.
- Deploy the frontend and API to a secure hosting service.

No Google Maps, GPS, geolocation or automatic address lookup is used. This project is a CRM/helpdesk and does not need customer location tracking.

## Folder structure

```text
deskflow-crm-support-system/
├── client/
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── api.js
│       ├── main.jsx
│       └── styles.css
├── server/
│   ├── db.js
│   ├── index.js
│   └── security.js
├── data/
├── docs/
├── .env.example
├── .gitignore
├── package.json
├── START.bat
├── STOP.bat
└── README.md
```
