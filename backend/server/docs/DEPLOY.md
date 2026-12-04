# Going live: deployment runbook

One Node service on **Render** serves the website and `/api` from a single address. The database is
**Neon**, files are on **Cloudinary**. There is no Docker and no server to look after.

```
visitor / admin  ->  https://your-school.example  ->  Render (Express: website + /api)
                                                        |-> Neon PostgreSQL (data)
                                                        '-> Cloudinary (photos, PDFs)
```

Plan to do this twice: first as **staging** (a second Render service and a Neon `staging` branch) for the
school to test, then as **production**. The steps are the same; only the values change.

---

## 0. What you need

| Account    | Used for                    | Notes                                                                |
| ---------- | --------------------------- | -------------------------------------------------------------------- |
| GitHub     | the code, CI, weekly backup | Keep the repository **private** (backups contain phone numbers).     |
| Neon       | PostgreSQL 16               | One branch per environment: `production`, `staging`, `dev`, `test`.  |
| Cloudinary | all images and PDFs         | Enable PDF delivery once (step 2).                                   |
| Render     | runs the site               | Use the Singapore region. Paid "Starter" for the live site (step 7). |

---

## 1. Neon (database)

1. Create (or reuse) the project. Make a branch called `production` (and `staging` when you set that up).
2. For each branch copy the **direct** connection string: the host must **not** contain `-pooler`.
   Make it end with `?sslmode=require&connect_timeout=15`.
3. Never point staging or tests at the production branch. The test suite **wipes** its database.

## 2. Cloudinary (files)

1. Copy the **API environment variable** value (`cloudinary://API_KEY:API_SECRET@CLOUD_NAME`) from the dashboard.
2. **Settings -> Security -> "PDF and ZIP files delivery": enable it.** Without this every PDF download fails.
   This is the most common mistake.

## 3. Secrets

Generate two different random secrets (run twice):

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Keep them in a password manager. Changing them later signs every admin out (that is the only effect).

## 4. Prepare the production database (once, from your computer)

Everything here runs against the **production** Neon branch, with `NODE_ENV=production` so that no demo
accounts are created. Do it from `server/`. Values given on the command line override `.env`.

**macOS / Linux (bash)**

```bash
export NODE_ENV=production
export DATABASE_URL="postgresql://...production direct URL...?sslmode=require&connect_timeout=15"
export JWT_ACCESS_SECRET="...first secret..."
export JWT_REFRESH_SECRET="...second secret..."
export CLOUDINARY_URL="cloudinary://..."
export SUPER_ADMIN_NAME="Your Name"
export SUPER_ADMIN_EMAIL="you@school.example"
export SUPER_ADMIN_PASSWORD="a-temporary-password-of-10+-chars"   # you must change it at first sign-in

npm ci
npm run migrate:deploy     # creates the tables and the CHECK constraints
npm run seed               # lookups only (notice categories, ...). Add SEED_CONTENT=true for the sample content
npm run admin:bootstrap    # creates the first Super Admin
npm run preflight          # must end with "Ready to launch."
```

**Windows (PowerShell)**: same commands, with `$env:NAME = "value"` instead of `export NAME="value"`.

Do **not** keep these variables in `.env` afterwards: close the terminal, or `Remove-Item Env:DATABASE_URL`
(PowerShell) / `unset DATABASE_URL` (bash), so a later `npm run dev` cannot touch production.

`npm run preflight` changes nothing. It checks the configuration, the database, the migrations, the constraints,
that a Super Admin exists, that no demo accounts exist, and that Cloudinary works.

## 5. Render (the web service)

1. Put `deploy/render.yaml` at the **root of the repository** (next to the website's `package.json` and `server/`).
   Put `deploy/github-workflows/*.yml` in `.github/workflows/`.
2. Render -> **New -> Blueprint** -> choose the repository. Render reads `render.yaml`.
3. Fill the four secret values when asked: `DATABASE_URL`, `CLOUDINARY_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`.
4. Wait for the first deploy. The build makes the website into `dist/`, builds the API, and each start runs
   `prisma migrate deploy` before the API starts.
5. Open `https://<service>.onrender.com/api/health`. You want `"status": "ok"` with database `up` and storage `up`.
   (`degraded` means storage is not working: check `CLOUDINARY_URL`.)
6. Open the site. Open `/admin/login`, sign in with the Super Admin from step 4. The first thing you see is
   **Change password**.

If the service refuses to start, read the first log lines: it says exactly which setting is wrong
(for example a missing `CLOUDINARY_URL`, or the `-pooler` host in `DATABASE_URL`).

If you do not use the blueprint, create a **Web Service** by hand with the same build and start commands
and the same environment variables as in `render.yaml`.

## 6. After the first sign-in

1. **Site Settings**: school name (both languages), phone, e-mail, address, office hours, map link, logo.
2. **Admin Users**: create a **second Super Admin** (so nobody is locked out) and the Content Admins with only
   the modules they need. Give each a temporary password (10+ characters); they must change it at first sign-in.
3. Add the real content (notices, teachers, ...). Everything starts as a draft; publishing needs both languages.
4. Custom domain: Render -> Settings -> Custom Domains, then add the DNS record Render shows. HTTPS is automatic.

## 7. Keep it awake and watch it

- Render's **free** plan sleeps after a quiet period and the first visit then waits about a minute. For a live school
  site use a paid plan. Neon also suspends an idle database; the API wakes it at start-up and on the first request.
- Add an uptime monitor (UptimeRobot, Better Stack) on `https://your-domain/api/health`. It returns **503** only when
  the database is down, and `degraded` (200) when only file storage has a problem.
- Logs: Render -> Logs. Every line is JSON with a `req.id`; an error response shows the same id in the
  `X-Request-Id` header, so a reported problem can be found quickly. Passwords, tokens and cookies are never logged.

## 8. Updating the site

- `git push` to the main branch -> CI runs -> Render deploys. Migrations run before the new version starts.
- All schema changes in this project are **additive**, so the previous version keeps working if a deploy has to
  be rolled back: Render -> Events -> **Rollback** to the previous deploy.
- Change code locally against the `dev` Neon branch, never against production.

## 9. Backups and restore

Two layers:

1. **Neon point-in-time restore** (console -> Branches -> Restore). How far back you can go depends on your Neon plan:
   look at the "Restore window" in the console and pick a plan that fits what the school needs.
2. **Weekly `pg_dump`** kept off Render: `.github/workflows/backup.yml` (needs the secret `PRODUCTION_DATABASE_URL`)
   saves a dump for 30 days. You can also run one by hand any time:

   ```bash
   DATABASE_URL="postgresql://...production direct URL..." bash scripts/backup.sh ./backups
   ```

   (needs `pg_dump` 16 or newer on your computer). Copy important dumps somewhere you control as well.

**Restore drill (do it once before launch, then twice a year).** A backup you never restored is not a backup.

1. In Neon create a throw-away branch `restore-test`.
2. `pg_restore --clean --if-exists --no-owner --dbname "<restore-test URL>" backups/smsc-XXXX.dump`
3. Run `npm run preflight` with `DATABASE_URL` set to the restore-test URL. It should say "Ready to launch." and the
   counts of notices, teachers, ... should match production.
4. Delete the branch.

To recover production for real: restore into a **new** branch first, check it, then change `DATABASE_URL` on Render
to the new branch (or use Neon's restore on the production branch).

## 10. Security checklist before launch

- [ ] `npm run preflight` ends with "Ready to launch."
- [ ] The Cloudinary PDF delivery setting is on, and a test PDF opens from the public Notices page.
- [ ] No demo accounts (`*@sms.edu.bd`); at least two Super Admins; everyone changed their temporary password.
- [ ] GitHub repository is private; `.env` is not committed.
- [ ] The restore drill worked.
- [ ] Open `/api/health` on the real domain over HTTPS.
- [ ] Sign in as a Content Admin with one module: other modules are not in the menu, and calling them returns 403.

## 11. Staging and the school's acceptance test

Create a second Render service (same blueprint, different name) and a `staging` Neon branch, run step 4 for it
(add `SEED_CONTENT=true` so there is content to look at), and let the school try the list below. Each line is one
item of the acceptance list in the plan (section 3.2).

1. An admin signs in with a real password.
2. A Content Admin who only has **Notices** can create a notice with a PDF, edit it, publish it, unpublish it and
   delete it, and gets "no access" for every other part.
3. An inactive account cannot sign in.
4. Published notices, news, events, albums, documents and pages appear on the public site. A draft's address shows
   the "page not found" screen.
5. Submit the admission enquiry and the contact message on the public site. Both appear in **Enquiries** as NEW.
6. **Activity Logs** (Super Admin) lists every change with who, what and when.
7. Change the phone number in **Site Settings**: the header, footer and Contact page show it.

The same seven points are checked automatically by `tests/acceptance.test.ts` on every `npm test`.

## 12. Optional: a separate address for the API

Not recommended (it needs CORS and changes the cookie rules). If it is ever needed, set `CORS_ORIGIN` to a
comma-separated list of the website origins (`https://school.example`) and set `VITE_API_BASE_URL` in the
website build. The refresh cookie is `SameSite=Strict`, so the two addresses must share the same registrable
domain (for example `www.school.example` and `api.school.example`), and the cookie settings need review.

## Troubleshooting

| Symptom                                         | Likely cause and fix                                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Service exits at start with a list of problems  | Fix each line it prints (missing `CLOUDINARY_URL`, placeholder secret, `-pooler` host, no `sslmode`).                       |
| `/api/health` says `degraded`                   | Storage is not reachable: check `CLOUDINARY_URL`.                                                                           |
| A PDF opens a "blocked" or 401 page             | Enable "PDF and ZIP files delivery" in Cloudinary (step 2).                                                                 |
| Upload fails with "The upload failed"           | Look in the logs for `STORAGE_ERROR`: wrong Cloudinary key, or the file is over the limit for its type.                     |
| The map on the Contact page is blank            | The link in Site Settings must be Google Maps **Embed** (`https://www.google.com/maps/embed?...`).                          |
| First page after a quiet period is slow         | Free Render plan or Neon waking up. Use a paid plan; the monitor in step 7 keeps both warm.                                 |
| Everybody is signed out after a deploy          | The JWT secrets changed. Keep the same two values in Render.                                                                |
| `429 RATE_LIMITED` on the forms                 | 20 submissions per hour per visitor address (`RATE_LIMIT_FORMS_PER_HOUR`). A whole school behind one address may need more. |
| Sign-in says "Too many attempts"                | 5 failed tries per minute per address, 10 per hour per account. Wait, then try again.                                       |
| Admin screens show "Could not reach the server" | The service is restarting or asleep; refresh in a minute.                                                                   |
