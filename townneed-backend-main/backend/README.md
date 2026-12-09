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

## Transport Booking v1

### Environment

Set these in the backend environment for staging. Keep secret values server-side.

| Variable | Purpose |
| --- | --- |
| `TRANSPORT_SESSION_SECRET` | Separate random secret of at least 32 characters used to sign fare quotes |
| `OPENROUTESERVICE_API_KEY` | Hosted OpenRouteService key for search, reverse geocoding, and road routing |
| `TRANSPORT_QUOTE_TTL_SECONDS` | Optional fare quote lifetime. Defaults to 300 seconds |
| `TRANSPORT_MAP_DAILY_BUDGET` | Combined rolling 24-hour upstream map budget. Defaults to 800 and accepts values from 1 to 800 |
| `OPENROUTESERVICE_BASE_URL` | Optional backend provider host. Defaults to `https://api.heigit.org` |
| `OPENROUTESERVICE_GEOCODING_BASE_URL` | Optional geocoding base. HeiGIT default is `https://api.heigit.org/pelias/v1` |
| `OPENROUTESERVICE_DIRECTIONS_BASE_URL` | Optional directions base. HeiGIT default is `https://api.heigit.org/openrouteservice` |
| `TRANSPORT_MAP_REQUESTS_PER_MINUTE` | Optional customer request limit for location/route/fare endpoints. Defaults to 30 |
| `TRANSPORT_MAP_UPSTREAM_REQUESTS_PER_MINUTE` | Optional upstream provider request limit. Defaults to 12 |
| `TRANSPORT_MAP_CACHE_ENTRIES` and `TRANSPORT_MAP_CACHE_TTL_SECONDS` | Optional duplicate-request cache size and lifetime. Defaults to 200 entries and 300 seconds |
| `OPENROUTESERVICE_ROUTING_PROFILE` | Optional driving profile. Defaults to `driving-car` |
| `NEXT_PUBLIC_TRANSPORT_TILE_URL` and `NEXT_PUBLIC_TRANSPORT_TILE_ATTRIBUTION` | Optional frontend build variables for a different OSM-compatible tile provider |

### Database and rollout

The additive transport migration targets the active PascalCase Prisma schema.
The two earlier migration files describe a legacy snake_case schema. Compare
staging against its actual baseline before choosing how to apply the SQL. This
migration was verified by creating the previous active schema in disposable
PostgreSQL, inserting an existing category, applying the transport SQL, and
checking that the original category and conventional booking flow still work.

The draft driver-profile migration was revised before rollout. If an environment
has the earlier draft tables, inventory and back up its data first. Use a separate
forward migration to transfer vehicle links and verification data onto the
existing vendors. Do not apply this replacement SQL over the earlier draft.

For a first rollout, back up staging, apply the reviewed additive SQL to the
verified baseline, and configure the application environment. Confirm HTTPS,
provider quotas and terms, real Agar routes and pin coverage, and the full booking
flow in staging. Keep city and vehicle enable switches off during setup. Enable
Agar after rates, area boundary, and eligible vendors have been verified.

For rollback, disable transport service areas to stop new bookings and resolve
active trips with the admin team. Retain transport tables and booking history.
Plan backend startup against the preserved schema before rolling back the
application image, since the backend container currently runs `prisma db push`
on startup.

### Admin and customer operations

1. In Admin Settings, select or add the service city. In Transport Management,
   set the existing transport parent category to Transport. Link enabled vehicle
   types to the existing subcategories.
2. Save the Agar GeoJSON Polygon as one closed exterior ring in longitude,
   latitude order. Set city vehicle availability and fares in minor units.
3. Edit contact, WhatsApp, city, and availability in the existing Vendors module.
   In Transport Management, select the same vendor, add its vehicle, and review
   applicable driver licence and vehicle documentation before marking each as
   verified. Configure actual capacity on the registered vehicle.
4. Customers select pickup and drop locations, see available vehicles and fares,
   enter only their name and phone when not already signed in, and confirm a cash
   booking directly. The driver calls the customer to confirm the booking and
   pickup location.
5. The customer can see the request immediately in My Transport Bookings.
   In Transport Bookings, assign an eligible vendor and vehicle, review the
   WhatsApp text, and open WhatsApp for manual sending. After a WhatsApp reply
   or phone call, record acceptance. Use the same detail screen to record
   pickup, completion, cash collection, decline, reassignment, or cancellation.
6. The customer can see the trip in My Bookings under Transport bookings.
   Driver details are shown after the admin confirms the assignment.

### Transport API groups

| API group | Endpoints |
| --- | --- |
| Public location and previews | `GET /api/v1/transport/cities`, `GET /service-area`, `GET /locations/autocomplete`, `GET /locations/search`, `GET /locations/reverse`, `POST /validate-area`, `POST /route`, `POST /vehicle-estimates`, `POST /fare-estimate` under the transport prefix |
| Customer | Transport booking uses the existing TownNeed customer session. `POST /bookings`, `GET /bookings`, `GET /bookings/:id`, and `POST /bookings/:id/cancel` under the transport prefix require the normal customer auth token; no transport OTP or secondary verification is used. |
| Admin configuration | Under `/api/v1/admin/transport`, use `GET /configuration`, `PUT /categories/:id/booking-type`, `PUT /vehicle-types/:subcategoryId`, `PUT /service-areas/:cityKey`, and the city vehicle and fare routes. Existing vendor IDs are used by `GET /vendors`, `PUT /vendors/:id/verification`, `POST /vendors/:id/vehicles`, and `PATCH /vehicles/:id/verification` |
| Admin dispatch | Under `/api/v1/admin/transport`, use `GET /dashboard`, `GET /bookings`, `GET /bookings/:id`, `GET /bookings/:id/candidates`, and `POST /bookings/:id/actions`. Actions carry the current booking version and assignment ID when applicable. Driver confirmation is recorded manually after the WhatsApp/phone call. |

Anonymous fare quotes are signed and stored only when an authenticated customer books.
Send the quote ID and its signed quote token to the booking endpoint.

Public location, route, vehicle and fare endpoints share a 30-request-per-minute
limit per client address. Upstream requests also have a per-address limit of
12 per minute, a shared rolling limit of 35 per minute, and a combined rolling
24-hour budget. Cache hits and simultaneous identical requests reuse upstream
work. Counts are per backend process and reset on restart. Behind a reverse
proxy without trusted proxy configuration, clients share its per-address limits.
Use a dedicated ORS key for this single-backend budget.

A fare quote is single-use for booking creation. Retrying the same quote returns
the same booking. WhatsApp Click-to-Chat is a browser link and has no booking
mutation endpoint.

### Repeatable local QA

Use a disposable loopback PostgreSQL database named `townneed_transport_test`
or `townneed_transport_v1` with the active schema applied. Generate the backend
Prisma Client for that schema. Install frontend dependencies and run
`npm run test:transport` from `townneed-main` with
`TOWNNEED_TRANSPORT_TEST_DATABASE_URL` targeting that disposable database.
The test launches Chrome through Playwright. It starts a local route provider
fixture and exercises the actual Express API, PostgreSQL, and Next.js screens
without contacting ORS or sending any WhatsApp messages. Test rows remain in the
disposable database. Set `TOWNNEED_TRANSPORT_SCREENSHOTS_DIR` to save sample
desktop and mobile screens rendered with test booking data.
