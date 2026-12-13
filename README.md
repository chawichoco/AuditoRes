GROUP MEMBERS:
(frontend)
Morgadez, Eunice A.
Salazar, Kimberlee Kate V.
(backend)
Rollorata, Elebeth
Yaun, Jasper Rey A.

# AuditoRes Complete Project

- `frontend/` — your supplied HTML/CSS/JavaScript frontend (preserved as supplied).
- `backend/` — NestJS + Prisma + MySQL REST API created from the Midterm Backend PDF.

Start with `backend/README.md` for database and server setup. Important: the frontend still uses localStorage demo data and is not yet connected to the API. See the backend README for the exact integration gap and API routes.


### Feedback feature
Users can submit one 1–5 star rating and a written comment for their own approved reservation after its scheduled end time. The user feedback form appears under eligible past reservations. The backend provides `POST /api/feedback`, `GET /api/feedback/mine`, and an administrator-only `GET /api/feedback`.


## Admin feedback management

The admin interface now includes a Feedback page with satisfaction summary cards, searchable feedback entries, rating filters and sorting. The demo frontend uses localStorage; the backend admin endpoint is `GET /api/feedback`.

## Account application approval (frontend demo)

The admin navigation now has one **Administration** item. Open it to review Account Applications; the same page provides links to Activity Logs and Manage Users. Newly registered users are saved with **Pending** status and cannot sign in until an administrator approves them. Rejected applications cannot sign in.

Demo administrator login:
- Account type: **Admin**
- Email: `admin@auditores.com`
- Password: `AuditoResAdmin2026!`

The existing demo admin login (`admin@auditores.test` / `Admin123!`) remains available. These credentials are for the localStorage demonstration frontend only. The account-approval workflow has not yet been connected to the NestJS/MySQL backend; production use requires server-side registration status, protected admin approval endpoints, and password hashing/authentication.


## Account registration and approval now use MySQL

The frontend registration and login forms call `http://localhost:3000/api`. Newly registered accounts are inserted into `users` with `account_status=PENDING` and `is_active=0`. An administrator logs in using the seeded database admin credentials, opens Administration → Account Applications, and approves/rejects records stored in MySQL. Approved accounts become `account_status=APPROVED` and `is_active=1`; only those accounts can log in.

After replacing the project files, run `npx prisma generate`, `npx prisma db push`, and `npm run prisma:seed` from the backend folder. Ensure the `.env` admin credentials are the ones you use on the website. The frontend is still partially demo-backed for reservations, calendar, activity logs, and reviews; those modules are not yet synchronized with MySQL.
