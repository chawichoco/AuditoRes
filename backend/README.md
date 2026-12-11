# AuditoRes Backend

NestJS REST API + Prisma ORM + MySQL for the single-auditorium reservation system described in the supplied Midterm Backend PDF.

## Stack note
The documentation specifies NestJS 10, Prisma 7 and MySQL 8. This starter uses **NestJS 10 + Prisma 7 + MySQL 8**, including Prisma 7's separate `prisma.config.ts` and MariaDB driver adapter for MySQL connectivity.

## Requirements
- Node.js 20 LTS or newer
- MySQL 8
- npm

## Setup (Windows PowerShell)
1. Extract this folder.
2. Open a terminal inside `AuditoRes_Backend`.
3. Install packages:
   ```powershell
   npm install
   ```
4. Create a MySQL database:
   ```sql
   CREATE DATABASE auditores CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
5. Copy `.env.example` to `.env` in the same `backend` folder as `prisma.config.ts` (not in the frontend or parent folder). In PowerShell run `Copy-Item .env.example .env`. Set `DATABASE_URL`, a long random `JWT_SECRET`, and the first admin credentials. Do not commit `.env`.
6. Generate Prisma client and synchronize the schema:
   ```powershell
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   ```
   `db push` also adds the `account_status` field for the account-approval workflow. Back up any existing database before schema changes. Then run `prisma/availability-constraint.sql` once in MySQL Workbench/phpMyAdmin if it has not already been applied.
7. Start the API:
   ```powershell
   npm run start:dev
   ```
8. Open Swagger at `http://localhost:3000/api/docs`.

Default seed values are only for local development. Change `ADMIN_PASSWORD` before seeding and never deploy the sample credentials.

## Frontend connection
The frontend now uses the REST API for account registration, login, and administrator account approvals. Registration creates a MySQL user with `account_status=PENDING`; only APPROVED accounts can log in. The admin Account Applications page retrieves users from `GET /api/users` and updates approval status through `PATCH /api/users/:id`. Other frontend modules (reservations, calendar, activity logs, and feedback UI) still contain localStorage demo behavior and require separate API integration. Serve the frontend through a local web server (for example VS Code Live Server) and set its origin in `CORS_ORIGIN`.

API base URL: `http://localhost:3000/api`
Send `Authorization: Bearer <access_token>` on protected routes and `Content-Type: application/json` on JSON requests.

## API endpoints

| Method | Endpoint | Access |
|---|---|---|
| POST | `/auth/register` | Public; always assigns `user` role |
| POST | `/auth/login` | Public |
| GET | `/auth/me` | Authenticated |
| GET | `/users` | Admin |
| GET | `/users/roles` | Admin |
| GET | `/users/:id` | Admin |
| PATCH | `/users/:id` | Admin; update role or account_status (`PENDING`, `APPROVED`, `REJECTED`) |
| POST | `/reservations` | Authenticated |
| GET | `/reservations/mine` | Authenticated; own only |
| GET | `/reservations?status=PENDING` | Admin |
| GET | `/reservations/:id` | Owner or admin |
| PATCH | `/reservations/:id` | Owner; pending only |
| PATCH | `/reservations/:id/approve` | Admin |
| PATCH | `/reservations/:id/reject` | Admin |
| PATCH | `/reservations/:id/cancel` | Owner or admin |
| GET | `/blocked-schedules` | Authenticated |
| POST | `/blocked-schedules` | Admin |
| PATCH | `/blocked-schedules/:id` | Admin |
| DELETE | `/blocked-schedules/:id` | Admin |
| GET | `/availability/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` | Authenticated |
| GET | `/availability/check?date=YYYY-MM-DD&start_time=HH:mm&end_time=HH:mm` | Authenticated |
| POST | `/feedback` | Authenticated; own ended reservation only; one per reservation |
| GET | `/feedback/mine` | Authenticated; own feedback |
| GET | `/feedback` | Admin; all feedback |

### Example requests

Register:
```json
{"first_name":"Ana","last_name":"Reyes","email":"ana@school.edu","password":"StrongPass123"}
```

Login:
```json
{"email":"ana@school.edu","password":"StrongPass123"}
```

Create reservation:
```json
{"event_name":"CCIS Orientation","reason":"Orientation for incoming students","reservation_date":"2027-01-20","start_time":"13:00","end_time":"16:00"}
```

Approve:
```http
PATCH /api/reservations/1/approve
Authorization: Bearer <admin-token>
```

Reject:
```json
{"rejection_reason":"The requested schedule is unavailable."}
```

## Important business rules
- One auditorium only; dates use `YYYY-MM-DD`, times use `HH:mm` or `HH:mm:ss`. API reservation states are `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, and `COMPLETED`; availability states are `RESERVED` and `BLOCKED`.
- Timezone/date interpretation is intended to be Philippine time (Asia/Manila). Date-only values are stored as MySQL `DATE` and formatted as date-only strings.
- Reservations cannot cross midnight; end must be later than start; past dates are rejected.
- Back-to-back bookings are allowed. Overlap uses `startA < endB && endA > startB`.
- Pending requests do not occupy availability. The overlap is checked when the admin approves.
- Only approved reservations and blocked schedules create `availability` rows.
- Approval and blocking run conflict checks and writes in a serializable transaction. A conflicting slot returns HTTP 409.
- Cancelling an approved reservation removes its availability row but retains the reservation record with `CANCELLED` status.
- Passwords are bcrypt hashes; passwords are never returned by API endpoints.
- Registration cannot assign an admin role. The first admin is created from environment variables by the seed script.
- `reviewed_by` is a real optional FK to `users.user_id` (the PDF identifies this as an outstanding schema correction).

## Corrections made to the source document/design
1. `reviewed_by` is implemented as an actual optional foreign key to `users`, with `ON DELETE SET NULL`, instead of the plain-number field noted in the progress report.
2. The data dictionary's `cancellation`/`cancellation_reason` naming inconsistency is normalized to `cancellation_reason`.
3. `rejection_reason` is used consistently in the API and schema; the sample response in the PDF used a different name.
4. Availability is created only for approved reservations and blocked schedules, not pending reservations, matching the stated fairness rule.
5. Availability rows have unique parent references. After the first Prisma migration, run `prisma/availability-constraint.sql` against the database to enforce exactly one parent (reservation XOR block) and match its status.
6. The frontend ZIP includes localStorage demo accounts and extra UI-only policies (Staff/Instructor/Organization, warning/ban and a short cancellation window). These are not in the PDF's defined backend scope, so this backend does not silently treat them as authoritative database rules. The frontend must be adapted to use the documented `admin`/`user` roles and REST API. The frontend currently expects camelCase keys such as `eventName`, `userId`, `date`, and title-case statuses such as `Pending`; the API uses snake_case keys and uppercase enum values. Add a mapping layer when refactoring `app.js` to async `fetch()` calls.

## Error codes
- 400 invalid input/business rule
- 401 missing/invalid token or credentials
- 403 role/ownership violation
- 404 missing record
- 409 duplicate email or scheduling conflict
- 500 unexpected server error

## Notes
This is a development backend scaffold, not a deployed service. Configure real secrets, HTTPS, production database backups, rate limiting and automated tests before public deployment.


## User feedback

Users can submit one feedback entry for each of their own approved auditorium reservations after the booking end time. Feedback includes a 1–5 rating and a written comment (3–2,000 characters).

- `POST /api/feedback` — submit feedback (`reservation_id`, `rating`, `comment`)
- `GET /api/feedback/mine` — list the signed-in user's feedback
- `GET /api/feedback` — administrator-only list of all feedback

If you already created the original database tables, run `prisma/add-feedback.sql` once in MySQL Workbench/phpMyAdmin, then run `npx prisma generate`. For a fresh database, the regular `npx prisma migrate dev --name init` command will create the feedback table from the updated schema. The current frontend is still a localStorage demo; its new feedback form saves to that demo state. The REST endpoints are ready for a later API integration.
