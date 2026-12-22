# Tutorjones Blog CMS

A separate Next.js App Router application for the Tutorjones study journal and its private editorial desk. It stores content in PostgreSQL through Prisma. The existing `index.html` site reads published article previews from this application through its public API.

## Requirements

- Node.js 20.9 or newer and npm
- Docker Desktop with Compose, or an existing PostgreSQL server
- Windows PowerShell

## First-time setup (PowerShell)

Run these commands from `C:\Users\Admin\Desktop\Tutorjones\blog-cms`:

```powershell
Copy-Item .env.example .env
npm install

# Generate random local-only values; no default database or session secrets are provided.
$dbBytes = New-Object byte[] 24
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($dbBytes)
$dbPassword = ([BitConverter]::ToString($dbBytes)).Replace('-', '').ToLowerInvariant()
$sessionBytes = New-Object byte[] 48
$rng.GetBytes($sessionBytes)
$sessionSecret = [Convert]::ToBase64String($sessionBytes)
$envText = Get-Content .env -Raw
$envText = $envText -replace '(?m)^POSTGRES_PASSWORD=.*$', "POSTGRES_PASSWORD=$dbPassword"
$envText = $envText -replace '(?m)^DATABASE_URL=.*$', "DATABASE_URL=postgresql://tutorjones:$dbPassword@localhost:5433/tutorjones_blog?schema=public"
$envText = $envText -replace '(?m)^DATABASE_URL_UNPOOLED=.*$', "DATABASE_URL_UNPOOLED=postgresql://tutorjones:$dbPassword@localhost:5433/tutorjones_blog?schema=public"
$envText = $envText -replace '(?m)^ADMIN_SESSION_SECRET=.*$', "ADMIN_SESSION_SECRET=$sessionSecret"
Set-Content -Path .env -Value $envText -NoNewline -Encoding ASCII
```

Set a private administrator email in `.env`, then create a password hash. The helper asks for a password and confirmation; use at least 12 characters:

```powershell
npm run hash-password
```

Copy the printed bcrypt hash into `ADMIN_PASSWORD_HASH` in `.env`, escaping each `$` as `\$` (for example, the hash should begin `\$2b\$12\$...`). Next.js expands `$` in environment values unless escaped. Do not commit or share `.env`. `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `DATABASE_URL`, and `DATABASE_URL_UNPOOLED` must be set before use.

## Start PostgreSQL

```powershell
docker compose up -d db
docker compose ps
```

The database uses a named Docker volume and the random password in `.env`. To stop it without deleting data, run `docker compose down`. To intentionally remove the local database and its data, run `docker compose down -v`.

For an existing PostgreSQL server, set both `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in `.env` to its URL and skip Docker Compose. With Neon, use the pooled URL for `DATABASE_URL` and its direct/unpooled URL for `DATABASE_URL_UNPOOLED`. URL-encode any special characters in the database username or password.

## Migrate, seed, and run

```powershell
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Open [http://localhost:3000/](http://localhost:3000/) for the main website, [http://localhost:3000/blog](http://localhost:3000/blog) for the journal, or [http://localhost:3000/admin/login](http://localhost:3000/admin/login) for the editorial sign-in. These routes share one server and can be tested through one forwarded port. Seed content is attributed to the Tutorjones editorial team; seed dates are left unset because no original publication dates were supplied. Seeding is repeatable and does not overwrite posts that already exist.

The dashboard supports creating, editing, publishing, unpublishing, and deleting posts. Draft posts are available only in the authenticated dashboard and are excluded from public listing, search, article pages, and metadata. Article bodies accept Markdown; embedded raw HTML is not rendered. The editor toolbar inserts Markdown at the current selection and previews using the same raw-HTML-disabled renderer. Uploaded JPEG, PNG, GIF, and WebP files (up to 5 MiB) are stored as PostgreSQL byte data and inserted into the article as `/api/media/{id}` image links.

The admin dashboard's **Bookings & site tools** link opens the legacy `admin.html` dashboard at `/admin.html`; its **Editorial Desk** link opens the local CMS at `http://localhost:3000/admin` for development. Run `npm run dev` in `blog-cms` before using that link. The link exchanges the signed-in Firebase admin's token for a CMS session, so no second sign-in is needed. Firebase accounts must be listed in `ADMIN_EMAIL` or the comma-separated `ADMIN_EMAILS` setting and have the `admin: true` custom claim. Signing out of either dashboard clears both sessions.

Live chat sessions and messages are stored in PostgreSQL through `/api/chat`; chat message storage and polling do not use Firebase. Student access uses a random per-conversation token whose hash is stored in the database, and admin inbox/reply routes require the signed CMS session cookie. Apply the `20261222000000_add_chat` migration before deploying this version. Existing chat records in Firebase are not migrated automatically.

Booking submissions and the legacy admin bookings table are stored in PostgreSQL through `/api/bookings`, independently of Firebase. Apply the `20261222000001_add_bookings` migration before deploying this version. Existing Firebase bookings are not migrated automatically.

To grant the Firebase claim, use a service-account key for Firebase project `tutorjones` with Firebase Authentication Admin permissions. Keep the key outside source control. From the repository root in PowerShell, set its path and pass the user's email or Firebase UID:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = (Resolve-Path ".\path\to\service-account.json").Path
node .\grant-admin.cjs support@tutorjones.com
# Or target a user directly by Firebase UID:
node .\grant-admin.cjs c4utyPQ0BiYqozRSJ8GCroIvk1j2
```

Replace the example path and email with your own. If a service-account key has ever been committed or shared, revoke it and create a replacement before using this command. Sign in again after granting the claim so Firebase issues a refreshed token.

The checked-in `20261107000000_add_media` migration adds the `Media` table. Apply it with `npx prisma migrate deploy` before using image uploads. Existing installations must run migrations before restarting the app; PostgreSQL stores the image bytes in the database, so include this table in backup and retention planning.

## Production deployment

Deploy this as a server-rendered Next.js app; a static-only host cannot run the CMS, API routes, or admin actions. Provision a production PostgreSQL database with your hosting provider, then configure the pooled connection URI as `DATABASE_URL` and the direct/unpooled URI as `DATABASE_URL_UNPOOLED`. Do not use the local Docker URL: `localhost` in a hosted app refers to the app container, not your development computer or database. Use the hostname and SSL options supplied by your database provider, and URL-encode special characters in the username or password.

Set these variables in the hosting provider's secret/environment-variable settings, not in source control or a committed `.env` file:

- `DATABASE_URL` — the pooled production database connection URI used by the app.
- `DATABASE_URL_UNPOOLED` — the direct production database connection URI used for Prisma migrations.
- `ADMIN_EMAIL` — primary CMS sign-in email.
- `ADMIN_EMAILS` — optional comma-separated additional Firebase admin emails allowed to exchange a verified Firebase token for a CMS session.
- `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET` — production CMS credentials. Generate a new session secret and password hash; do not reuse development values.
- `FIREBASE_SERVICE_ACCOUNT_JSON` — server-only service-account JSON used for Firebase token-revocation checks during single sign-on. Alternatively, configure Application Default Credentials with `GOOGLE_APPLICATION_CREDENTIALS`. Local development can verify signed Firebase ID tokens without these credentials; those CMS sessions expire with the Firebase ID token.

Before deploying, make sure the configured Firebase project has email/password sign-in enabled, the admin account uses the configured email and password with the `admin: true` custom claim, and the production domain is authorized in Firebase Authentication. The Firebase client configuration is in `lib/firebase-auth-client.ts`.

Run the database migration command as a deployment/release step with production `DATABASE_URL` and `DATABASE_URL_UNPOOLED` available, then build and start the app using the host's Next.js deployment workflow:

```powershell
npm run db:deploy
npm run build
npm run start
```

Do not run `npm run db:migrate` or `prisma db push` against production; use the checked-in migrations via `npm run db:deploy`. Run `npm run db:seed` only if you want the starter posts in the production journal. Enable automated database backups and verify that the deployed site and `/admin/login` are reachable over HTTPS.

## Legacy site integration

The main website at `index.html` is served from `/` by this app. Its blog preview requests `GET /api/public/posts` from the same origin when a visitor opens Blogs. The endpoint returns at most 50 published posts, ordered newest first, with only `title`, `slug`, `excerpt`, and `category`. It is read-only and allows unauthenticated cross-origin GET requests for the public preview; it does not return post bodies, drafts, or admin data. Preview cards link to each canonical `/blog/{slug}` article.

The CMS base URL is derived from the page's origin in `index.html`, so local and deployed links use the same host. The CMS must be reachable over HTTPS in production; the public endpoint sends wildcard CORS headers because its published preview data is intentionally public.

## Checks and useful commands

```powershell
npm test
npm run lint
npm run typecheck
npm run build
npm run db:studio
```

`npm run db:migrate` runs `prisma migrate dev` for local schema development; the setup instructions use `prisma migrate deploy` to apply the checked-in migration. Do not use `prisma db push` as a replacement for migrations.

## Security notes

- No registration or hard-coded/default credentials are included.
- The admin uses an eight-hour HMAC-signed, HttpOnly, SameSite=Lax cookie; it is Secure in production and scoped to `/`.
- Admin sign-in checks both the server-configured bcrypt password and the Firebase Authentication account's `admin: true` custom claim. The legacy dashboard can exchange a verified Firebase admin token for the same signed CMS session; the handoff checks the custom claim and configured `ADMIN_EMAIL`. In local development without Firebase Admin credentials, the CMS verifies the signed token and limits its session to the token's expiry; production also checks token revocation and requires Firebase Admin credentials. The Firebase web configuration is public client configuration; never put Firebase service-account credentials in client code.
- Admin pages and each write action verify the signature, expiration, and configured email on the server. Next.js Server Actions enforce their request-origin checks.
- Image upload is a same-origin authenticated POST, capped at 5 MiB per file, and validates both the raster MIME allowlist and file signature. Public media reads serve only stored raster bytes with explicit content length and `nosniff`; no upload CORS is enabled.
- Login attempts for the configured account are counted in PostgreSQL and temporarily locked after eight consecutive failures.
- Configure HTTPS at the hosting/reverse-proxy layer before production use. Generate separate production secrets and do not reuse development credentials.

## Troubleshooting

- **Docker cannot start:** Start Docker Desktop, then retry `docker compose up -d db`.
- **Docker port 5433 is occupied:** Change the left-hand port in `docker-compose.yml` and the port in both database URLs. The container itself continues to listen on port 5432.
- **Prisma cannot connect:** Check `docker compose ps`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `POSTGRES_PASSWORD` in `.env`; then retry `npx prisma migrate deploy`.
- **Editorial sign-in returns 403, "This Firebase account is not authorized for the editorial desk":** The Firebase account must have the `admin: true` custom claim, and its email must exactly match `ADMIN_EMAIL` or an entry in `ADMIN_EMAILS` on the deployed app. The sign-in form checks the claim before submitting, so if this error comes from `/api/admin/session`, check the production email allowlist first. Update the variables in the hosting provider's production environment settings and redeploy or restart the app for them to take effect.
- **Login is unavailable:** Confirm `ADMIN_EMAIL`, the bcrypt `ADMIN_PASSWORD_HASH`, and an `ADMIN_SESSION_SECRET` of at least 32 characters. To clear a development lockout, remove its `LoginThrottle` row in Prisma Studio or wait 15 minutes.
- **Empty journal:** Run `npm run db:seed` after the migration, or publish a post from the editorial desk.

## Project layout

- `app/blog` — published-only journal and article pages
- `app/api/public/posts` — cross-origin, published-only preview feed for the legacy site
- `app/api/chat` — PostgreSQL-backed student and admin chat API
- `app/admin` — authenticated editorial desk and CRUD screens
- `app/actions` — server-only login, logout, and post mutations
- `app/api/media` — authenticated PostgreSQL-backed image uploads and public raster reads
- `prisma/schema.prisma` and `prisma/migrations` — PostgreSQL data model and migration
- `prisma/seed.ts` — five Tutorjones editorial starter posts
