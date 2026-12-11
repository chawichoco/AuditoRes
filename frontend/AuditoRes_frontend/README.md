# AuditoRes demo

Static, frontend-only reservation prototype. Open `login.html` in a browser; state is shared by all pages and persisted in localStorage (`auditores.mock-state.v1`).

## Demo accounts

- Admin: `admin@auditores.test` / `Admin123!`
- Active user: `alex@gmail.com` / `User123!`
- Warned user: `jamie@gmail.com` / `User123!`
- Banned user: `morgan@gmail.com` / `User123!`

The demo state can be reset by removing the `auditores.mock-state.v1` key from localStorage.

## Reservation views

My reservations (user) and Reservations (admin) each show two sections on one page: **Current reservations** (pending requests and approved reservations dated today or later) and **Past reservations** (completed, rejected, cancelled, and past-dated). The search and filters apply to both sections. `user-history.html` and `admin-history.html` remain only as redirects to `#past-reservations`.

## Admin dashboard chart

"Reservations per month" counts every stored reservation by the month it was submitted (`submittedAt`) for the current year, January to December. The values are computed from `D.state.reservations` on every page load. To count by event date instead, change `r.submittedAt || ...` to `r.date` in the dashboard branch of `adminPage()` in `app.js`.

## Logo

`CCISLOGO.png` is the original artwork with a transparent background. It is used in the navigation bar and on the login page, with a soft white glow behind it so it stays visible on the orange bar and the login photo.

## Navigation

The user and admin navigation markup is in each authenticated page's HTML. `app.js` fills in the signed-in user's name and highlights the current page; mobile menu behavior is handled there.

## Shared configuration

`data.js` contains `CONFIG`: reservation hours (`OPENING_HOUR`, `CLOSING_HOUR`), `MIN_DURATION_HOURS`, `CANCEL_WINDOW_MINUTES`, `BAN_LENGTH_MONTHS`, and validation lengths. The last-minute cancellation warning is also defined there.

## Visual theme and dark mode

`style.css` holds the whole light-orange theme as CSS variables at the top of the file. Dark mode redefines those variables under `:root[data-theme="dark"]`. `theme.js` adds the sun/moon button to the navbar (a floating button on the sign-in, register and reset pages) and remembers the choice in localStorage under `auditores.theme`, separate from the app data. No logic in `app.js` or `data.js` was changed.


## Admin feedback management

Administrators can open **Feedback** from the admin navigation to review submitted auditorium feedback. The page displays total responses, average rating and positive (4–5 star) ratings, with search, rating filters and sorting. In this static prototype, feedback is stored in localStorage with the other demo data. The NestJS backend also exposes `GET /api/feedback` for authenticated administrators; connect the frontend to that endpoint to use database-backed feedback.
