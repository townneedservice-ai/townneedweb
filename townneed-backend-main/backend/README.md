# TownNeed Backend

Express backend for the TownNeed project.

## Run

```bash
npm install
npm run backend
```

The server listens on `http://localhost:4000` by default.

## Environment

- `PORT` - optional, defaults to `4000`
- `CORS_ORIGIN` - optional comma-separated list of allowed origins
- `JWT_SECRET` - optional secret used to sign booking session tokens
- `ADMIN_EMAIL` - optional admin login email, defaults to `admin@townneed.com`
- `ADMIN_PASSWORD` - optional admin login password, defaults to `admin1234`
- `ADMIN_NAME` - optional display name for the admin session

## API

- `GET /health`
- `GET /api/v1/meta`
- `GET /api/v1/vendors`
- `GET /api/v1/vendors/table`
- `POST /api/v1/admin/login`
- `GET /api/v1/bookings`

`GET /api/v1/bookings` returns `data`, `total`, and a `token` for the latest booking in the list when one exists.

- `GET /api/v1/bookings/:id`
- `POST /api/v1/bookings`

`POST /api/v1/bookings` now also upserts a customer account from the booking form, links the booking to that account, and returns:

- `data` - the created booking
- `user` - the created or updated customer account
- `token` - a signed JWT for the customer session
- `PATCH /api/v1/bookings/:id/assign`
- `PATCH /api/v1/bookings/:id/status`
- `GET /api/v1/admin/dashboard`
- `GET /api/v1/admin/dispatch-board`
- `GET /api/v1/admin/categories`
- `POST /api/v1/admin/categories`
- `PATCH /api/v1/admin/categories/:id`
- `DELETE /api/v1/admin/categories/:id`
- `GET /api/v1/admin/vendors`
- `GET /api/v1/admin/bookings`
