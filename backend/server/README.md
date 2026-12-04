# SMSC backend (server/)

Express 5 + TypeScript + Prisma on Neon PostgreSQL. Phases 0 and 1 of the Backend Development
Plan v1.1: project skeleton, database schema, seed from the mock JSON, super admin bootstrap,
`GET /api/health`.

## 1. Neon setup (once)

1. In the Neon console create three branches of one project: `dev`, `test` and (later) `production`.
2. For each branch copy the **direct** connection string (the host WITHOUT `-pooler`).
   Prisma migrations do not work through the pooler.
3. Make sure every string ends with `?sslmode=require&connect_timeout=15`.

## 2. Install and configure

```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `.env`:

- `DATABASE_URL` = Neon **dev** branch.
- `TEST_DATABASE_URL` = Neon **test** branch. The tests wipe it. They refuse to start if its
  endpoint host equals the one in `DATABASE_URL`.
- `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` (at least 10 characters).
- `SEED_DEMO_PASSWORD` (at least 10 characters) if you want the demo accounts from the mock data.
- `CLOUDINARY_URL` (optional for now; `/api/health` shows storage as `degraded` without it).

## 3. Create the database

```bash
npx prisma migrate dev --name init   # creates + applies the tables (also creates the citext extension)
npm run migrate:constraints          # adds the CHECK-constraint migration (once)
npm run migrate:deploy               # applies it
```

If `migrate dev` fails because it cannot create a shadow database on Neon, tell me the exact
error; there is a documented fallback (`prisma migrate diff` + `migrate deploy`).

## 4. Import the mock data and seed

```bash
npm run seed:import                  # copies ../src/mock/*.json -> prisma/seed/data (normalised to UTF-8)
npm run seed
```

- `seed:import` reads UTF-8 and UTF-16 files, so the four files that looked "binary" are fine.
- The seed is insert-if-missing: running it again never overwrites edited content.
- Demo accounts are created only when `NODE_ENV` is not `production`.
- With `SUPER_ADMIN_*` set, the seed also creates your real Super Admin
  (`npm run admin:bootstrap` does only that).

## 5. Run

```bash
npm run dev                          # http://localhost:8080
curl http://localhost:8080/api/health
```

Expected: `{"status":"ok", "checks":{"database":{"status":"up"...}, "storage":{...}}}`.
Without `CLOUDINARY_URL` the status is `degraded` (HTTP 200): that is expected until Cloudinary
is configured.

Frontend in development: copy `frontend-changes/vite.config.js` over the root `vite.config.js`
(adds the `/api` proxy), then `npm run dev` in the frontend root as usual.

## 6. Tests

```bash
npm test
```

Wipes the `test` branch, applies all migrations, then runs: health + error envelope, seed
(counts, idempotency, id remapping, hashed passwords), every database CHECK constraint, and
(Phase 2) login / refresh rotation / logout / forced password change / rate limiting, the admin
management endpoints, the module matrix (a Content Admin gets 403 on every module they lack),
the read-only audit log, and the dashboard summary. Phase 3 adds: public reads (published only, drafts
404, search, filters, paging), the publish rules (both languages to publish, one to save a draft), the
module 403 matrix on every content route, an audit row after every write, notice attachments and
categories, and the field rules of teachers, leadership, news and events. Phase 5 adds uploads (types, magic bytes, limits, module permissions), documents (kind split, rules, filters), gallery
(album-status join for images) and the stored-file cleanup, all against an in-memory storage driver. Phase 4 adds the module 403 matrix for
academics, statistics and pages, the Super-Admin-only site settings, public reads of sections, classes, subjects, pages by key,
achievements and performance, and every rule listed in the Phase 4 section below. Phase 6 adds the phone normalizer, both public forms (every field rule and its code, sanitising, the honeypot, the per-IP limit, the class check, status always NEW), and the Enquiries admin routes (module 403 matrix, filters, status changes, audit).

## Phase 2: authentication and admin management

After pulling Phase 2: run `npm install` again (new packages), and set `JWT_ACCESS_SECRET` and
`JWT_REFRESH_SECRET` in `.env` (required now; see `.env.example`). No migration is needed.

| Endpoint (all under `/api/admin`)                  | Who           | Notes                                                                                      |
| -------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| `POST /auth/login`                                 | public        | `{email,password}` -> `{accessToken, expiresIn, admin}` + httpOnly refresh cookie          |
| `POST /auth/refresh`                               | cookie        | rotates the refresh token; new `accessToken` + `admin`                                     |
| `POST /auth/logout`                                | cookie        | 204, revokes the session, clears the cookie                                                |
| `GET /auth/me`                                     | any signed-in | the profile (also works while a password change is pending)                                |
| `POST /auth/change-password`                       | any signed-in | `{currentPassword,newPassword}`; revokes all sessions, returns a fresh session             |
| `GET /summary`                                     | any signed-in | dashboard counts, only for the modules the caller holds; `recentActivity` for Super Admins |
| `GET/POST /admins`, `GET/PATCH/DELETE /admins/:id` | Super Admin   | `POST` takes a temporary `password`                                                        |
| `POST /admins/:id/reset-password`                  | Super Admin   | `{password}`; the person must change it at next login                                      |
| `GET /audit-logs`                                  | Super Admin   | read-only; `q`, `entityType`, `entityId`, `adminName`, `page`, `limit`; `X-Total-Count`    |

Behaviour worth knowing:

- Access token 30 minutes, refresh cookie 7 days (`smsc_rt`, httpOnly, SameSite=Strict, scoped to
  `/api/admin/auth`, `Secure` in production). Each refresh issues a new token; replaying an old
  one revokes the whole session.
- Login failures answer one generic `INVALID_CREDENTIALS` (wrong password, unknown or inactive
  account look identical). Limits count failures only: 5/min per IP, 10/hour per account (in
  memory, so per server instance).
- An account with a temporary password gets `403 PASSWORD_CHANGE_REQUIRED` everywhere except
  `/auth/me` and `/auth/change-password`.
- Deactivating or deleting an admin revokes their refresh tokens at once, but an access token
  already issued keeps working until it expires (at most 30 minutes). Module changes reach a
  signed-in admin at their next refresh for the same reason.
- No e-mail is sent (no SMTP). The Super Admin chooses the temporary password and tells the person
  directly; invite / set-password links are deferred until SMTP exists.
- Every write (and every login) adds an audit row. Deleting an admin keeps their audit rows with
  the name and a null admin id.

## Phase 3: core content

No new packages and no migration. Replace the project files and run `npm test`.

Public (no sign-in, published rows only; a draft id answers 404):

| Endpoint                                  | Query                                       | Notes                                                       |
| ----------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| `GET /api/notices`, `/api/notices/:id`    | `q`, `categoryId`, `limit`, `page`          | `q` searches title and body in both languages; newest first |
| `GET /api/notice-categories` (`/:id`)     |                                             | always public, in the order the notice filter shows         |
| `GET /api/news`, `/api/events` (+ `/:id`) | `q`, `limit`, `page`                        | newest first (events by `eventDate`)                        |
| `GET /api/teachers` (+ `/:id`)            | `type=teacher\|staff`, `q`, `limit`, `page` | headmaster, then teachers, then staff                       |
| `GET /api/leadership-members` (+ `/:id`)  | `q`, `limit`, `page`                        | by `hierarchyLevel`, then `displayOrder`                    |

Admin (`/api/admin/...`, needs the module): `notices` and `notice-categories` (module `notices`),
`news` and `events` (module `news`), `teachers` (`teachers`), `leadership-members` (`leadership`).
Each group has `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`, and (not categories)
`POST /:id/publish` and `POST /:id/unpublish`. The list takes `q`, `status`, `page`, `limit` (default 200, max 500);
`X-Total-Count` carries the full count.

Rules the server enforces:

- **Publish needs both languages** in every required bilingual field: `422` with
  `{field: "title.bn", code: "bothLanguages"}` per missing language. Saving a draft needs one language
  (`400`, `{field: "title.en", code: "required"}`). This also applies to create-with-`PUBLISHED`, to
  `PATCH {status:"PUBLISHED"}`, to `/publish`, and to edits of an already published item.
- `PATCH` with `status` (what the current frontend does) and the `/publish` / `/unpublish` routes behave the same.
- **Audit:** `CREATE`, `UPDATE`, `PUBLISH`, `UNPUBLISH`, `DELETE`, written in the same transaction as the change;
  creating or editing straight into `PUBLISHED` logs `PUBLISH` (like the mock). Repeating a status change writes nothing.
- Required fields: notice `title`, `categoryId`, `date`; news `title`, `date`; event `title`, `eventDate`; teacher
  `name`, `designation`; leadership `name`, `designation`, `message`, `photo`, `hierarchyLevel` (1-4), `displayOrder` (1-10,
  both returned as strings like the mock). Notice categories always need both languages (they have no draft state).
- Images are plain URLs (`https://...` or `/assets/...`; `javascript:`, `data:` and `//host` are refused). A notice
  `attachment` is `{name, url, size}`. The server keeps its own `publicId` (Phase 5 uses it to delete the Cloudinary file)
  and never accepts one from a client.
- Teacher `type` is derived from `position` (`staff` stays `staff`, everything else is `teacher`); either field is accepted on write.
- Deleting a notice category that notices still use answers `409` (`inUse`).

Not in this phase: deleting the stored Cloudinary file when a notice or its attachment is deleted or replaced
(the storage adapter gets `put`/`delete` in Phase 5, which also adds that cleanup).

## Phase 4: structure data

No new packages and no migration. Replace the project files and run `npm test`.

Public (no sign-in; published rows only where the item has a status):

| Endpoint                                    | Query                | Notes                                                                                                                       |
| ------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/academic-sections` (+ `/:id`)     | `q`, `limit`, `page` | published sections, A to Z by English name                                                                                  |
| `GET /api/classes` (+ `/:id`)               | `sectionId`          | no status, always public; ordered by `order`                                                                                |
| `GET /api/subjects` (+ `/:id`)              | `sectionId`          | no status, always public; A to Z                                                                                            |
| `GET /api/achievements`                     |                      | published, by `sortOrder`; `suffix` is `""` when empty                                                                      |
| `GET /api/academic-performance`             | `year`, `exam`       | published, oldest year first                                                                                                |
| `GET /api/pages` and `GET /api/pages/:slug` |                      | by key (`history`, `mission`, `vision`, `headteacher-message`, `admission-info`, `facilities`); draft or unknown key is 404 |
| `GET /api/site-settings`                    |                      | one object; safe defaults while nothing is saved                                                                            |

Admin (`/api/admin/...`): `academic-sections`, `classes`, `subjects` (module `academics`); `achievements`,
`academic-performance` (`statistics`); `pages` (`content`). Same CRUD + publish/unpublish shape as Phase 3
(classes and subjects have no status, so no publish routes). `site-settings` is `GET` and `PUT`, Super Admin only.

Rules the server enforces:

- Sections and pages follow the Phase 3 publish rule (both languages to publish, one to save a draft).
  Classes and subjects have no draft state, so their `name` always needs both languages (`422 bothLanguages`).
- A class or subject must point at an existing section (`400`, `sectionId` / `invalid`). Class `order` is 1 to 10
  (number or numeric string). Deleting a section removes its classes and subjects. Deleting a class that a result
  document uses answers `409 inUse`.
- A page key can exist once: `409`, `slug` / `duplicate` (also when a PATCH moves a page onto a used key).
- Achievement: `value` >= 0, `sortOrder` 1 to 999, `icon` one of `users`, `check-circle`, `graduation-cap`, `trophy`,
  `user-round`, `award`; `suffix` up to 8 characters, `<` and `>` removed.
- Academic performance: `exam` is `SSC` or `HSC`; one record per exam and year (`409`, `year` and `exam` / `duplicate`);
  `passedStudents` and `gpa5Students` cannot exceed `totalStudents` (`400`, `exceedsTotal`; the database CHECK says the same).
- Site settings: `PUT` merges onto what is stored (a partial body leaves the other fields alone, like the mock). The school
  name needs both languages (`422`, `schoolName.en` / `schoolName.bn` / `bothLanguages`); `phone` and `email` are required
  (`400 required`) and the email must be well formed (`400 email`, stored lower-case). `mapEmbedUrl` must be https,
  social links http(s), `logo` an `https://` or `/assets/...` URL; `""` clears a link or the map. Every save writes one
  `UPDATE` audit row (`SiteSettings`, id `1`).

Testing by hand: see [`docs/BRUNO.md`](docs/BRUNO.md) and the collection in `bruno/SMSC-API`.

## Phase 5: files, documents and gallery

**One new package:** run `npm install` (adds `multer` and its types). No migration.

**Cloudinary, once (plan 4.4):** set `CLOUDINARY_URL` in `.env`, and in the Cloudinary console enable
_Settings > Security > "PDF and ZIP files delivery"_ (otherwise every PDF download fails). Check
`GET /api/health`: `checks.storage.status` should be `up`. For offline work only, `STORAGE_DRIVER=local`
writes to `STORAGE_LOCAL_DIR` and serves the files from `/uploads`.

### Uploads

`POST /api/admin/uploads`, `multipart/form-data` with a `context` field and a `file` field; answers `201`
`{ "name", "url", "size" }` (no `publicId`). Put `url` into the entity field (teacher `photo`, album `cover`,
image `src`, settings `logo`) or the whole object into a file field (notice `attachment`, document `file`).

| context         | takes                | limit | stored in        | modules allowed (Super Admin: all) |
| --------------- | -------------------- | ----- | ---------------- | ---------------------------------- |
| `photo`         | jpg, jpeg, png, webp | 2 MB  | `smsc/people`    | `teachers`, `leadership`           |
| `cover`         | jpg, jpeg, png, webp | 2 MB  | `smsc/covers`    | `gallery`, `news`                  |
| `gallery-image` | jpg, jpeg, png, webp | 3 MB  | `smsc/gallery`   | `gallery`                          |
| `logo`          | png, jpg, webp, svg  | 1 MB  | `smsc/branding`  | Super Admin only                   |
| `attachment`    | pdf, jpg, jpeg, png  | 5 MB  | `smsc/notices`   | `notices`                          |
| `document-pdf`  | pdf                  | 10 MB | `smsc/documents` | `results`, `downloads`             |

- The server checks the extension, the MIME type **and the file's first bytes** (a renamed file is refused), rejects an SVG
  with script, handlers or `foreignObject`, and gives every file a unique readable name. PDFs go to Cloudinary as `raw`
  files (bytes untouched), images as `image`.
- Errors: `400` `file`/`required` (no file or an empty one), `context`/`required|invalid`; `415` `file`/`invalidType`;
  `413` `file`/`tooLarge`; `403` when the admin has none of the context's modules; `502 STORAGE_ERROR` if Cloudinary fails.
- Every upload writes an `UPLOAD` audit row (entity type `File`).

### Cleanup of stored files

When a row is deleted, or a photo / cover / image / attachment / PDF / logo is replaced or cleared, the old file is
removed from Cloudinary **after** the database change commits. A file is kept while any other row still uses its URL
(a shared file survives until the last user lets go), and only files in our own Cloudinary cloud under `smsc/` are ever
deleted: bundled `/assets/...` files and other sites' URLs are never touched. A storage hiccup is logged as a warning and
never fails the request. Deleting an album removes its cover and every image file.

### Documents

Public: `GET /api/documents` (+ `/:id`), published only, newest date first. Filters: `kind` (`result`|`resource`), `year`,
`exam` (`half-yearly`|`annual`|`model-test`), `classId`, `category` (`syllabus`|`routine`|`calendar`|`form`|`other`), `q`.
A result has `year` (a string), `exam`, `classId`; a download has `category`; both have `title`, `file`, `date`, `status`.

Admin: `/api/admin/documents` (list, get, create, patch, delete, publish, unpublish). A result needs the `results` module, a
download needs `downloads`; an admin with only one of them sees only that kind in the list and gets `403` on the other.

- A result needs `year`, `exam`, `classId` (an existing class); a download needs `category` (`400 required`). `kind`, `date` and
  `file` are always required (a draft too: the database column is not null), and `kind` can never change.
- Title: one language for a draft, both to publish (`422 bothLanguages`). `year` may be a number or `"2026"`.

### Gallery

Public: `GET /api/gallery/albums` (`category`, `limit`), `GET /api/gallery/albums/:id` (the album **with its `images`**; a draft is
`404`), `GET /api/gallery/images` (images of published albums only; one image of a draft album is `404`).

Admin (module `gallery`): `/api/admin/gallery/albums` (CRUD + publish/unpublish; `category` is `sports|academic|cultural|campus`)
and `/api/admin/gallery/images` (CRUD, no status; `albumId` must exist, `src` is required, the caption is optional). The admin
list shows images of draft albums too (filter with `albumId`). Deleting an album deletes its images.

Testing by hand: the Bruno collection has new folders `20 Uploads`, `21 Documents` and `22 Gallery` (see `docs/BRUNO.md`).

## Phase 6: public forms and enquiries

### Public forms (no sign-in)

`POST /api/admission-enquiries` and `POST /api/contact-messages`. Both answer `201 { "ok": true }` and nothing else, and there is
no public read. The client cannot choose `status`, `id` or `createdAt` (unknown keys are ignored); every submission is saved as `NEW`.
A public submission has no acting admin, so it writes no audit row.

| Form      | Field          | Rule (error code)                                             |
| --------- | -------------- | ------------------------------------------------------------- |
| admission | `name`         | required, 2 to 100 (`required`, `minLen`, `maxLen`)           |
| admission | `guardianName` | required, 2 to 100                                            |
| admission | `phone`        | required, Bangladesh mobile (`required`, `phone`)             |
| admission | `email`        | optional, valid address (`email`), stored lower case          |
| admission | `classApplied` | required; the id of an existing class (`required`, `invalid`) |
| admission | `message`      | optional, up to 1000 (`maxLen`)                               |
| contact   | `name`         | required, 2 to 100                                            |
| contact   | `email`        | required, valid address (`required`, `email`)                 |
| contact   | `phone`        | optional, Bangladesh mobile (`phone`)                         |
| contact   | `subject`      | required, 3 to 150 (`required`, `minLen`, `maxLen`)           |
| contact   | `message`      | required, 10 to 1000 (`required`, `minLen`, `maxLen`)         |

- **Phone:** typed any way (`+880 1712-345678`, `8801712345678`, `01712 345 678`, Bangla digits), it is normalised to the local form
  `01712345678` first and then checked against `^01[3-9]\d{8}$`. The normalised number is what is stored.
- **Sanitising:** `<` and `>` and control characters (a NUL byte would break PostgreSQL) are removed and the text is trimmed.
  Names, subject and email lose line breaks; the message keeps them.
- **Spam:** at most `RATE_LIMIT_FORMS_PER_HOUR` (default 20) submissions per IP per hour, one budget shared by both forms, and every
  attempt counts, valid or not (`429 RATE_LIMITED`). Behind Render or Railway the real client IP is used (`trust proxy`).
  A hidden `website` field is the honeypot: if it contains anything the answer is the same `201 { "ok": true }`, but nothing is saved.
- Errors use the usual envelope; the `details[].code` values are exactly the frontend's validator codes.

### Enquiries admin (module `enquiries`)

`/api/admin/admission-enquiries` and `/api/admin/contact-messages`:

- `GET /` newest first, as a plain array with `X-Total-Count`. Filters: `status` (`NEW|REVIEWED|CLOSED`), `q` (searches the text
  fields), `page`, `limit`; the admission list also takes `classApplied`.
- `GET /:id`.
- `PATCH /:id` with `{ "status": "NEW" | "REVIEWED" | "CLOSED" }`, which is the **only** thing that can change (a message can never be
  edited). Any status can move to any other. It writes an `UPDATE` audit row (`AdmissionEnquiry` or `ContactMessage`) in the same
  transaction.
- There is no `POST` and no `DELETE`. A missing email, phone or message is an empty string in the answer, never `null`.
- `classApplied` is a plain reference (as in the plan's schema), so an enquiry stays readable if its class is deleted later.

Testing by hand: Bruno folders `23 Admission enquiries` and `24 Contact messages` (see `docs/BRUNO.md`).

## Phase 7: integration, hardening and going live

**Frontend (see `frontend-changes/phase7/README.md`)**: the mock `client.js` is replaced by the real one, with the
same function names. Silent token refresh, the change-password screen, uploads from every file field, the Dashboard on
`GET /api/admin/summary`, and server field errors shown next to the right fields.

**Server**

- `npm run start:migrate` runs `prisma migrate deploy` and then the API (used by Render).
- `npm run preflight` is the go-live check (configuration, database, migrations, constraints, a Super Admin, no demo
  accounts, storage). It changes nothing and exits 1 when something must be fixed.
- In production the server **refuses to start** with a half-finished configuration: no `CLOUDINARY_URL`, placeholder JWT
  secrets, the Neon `-pooler` host, no `sslmode`, a bad `CORS_ORIGIN`. Scripts (seed, bootstrap) do not apply this, so they run from a laptop.
- `/api/admin/*` answers are sent with `Cache-Control: no-store`. Hashed build files under `/assets` are cached for a year.
- Optional `CORS_ORIGIN` (comma separated) for a split deployment. Unset = single origin = no CORS headers.
- At start the API wakes the Neon database in the background (5 tries), and logs unhandled promise rejections instead of crashing.
- `scripts/backup.sh` makes a `pg_dump` (custom format) and checks it can be read; `deploy/github-workflows/backup.yml` runs it weekly.
- `deploy/render.yaml` (Render blueprint) and `deploy/github-workflows/ci.yml` (build, typecheck, lint, tests).

**Tests added**: `tests/hardening.test.ts` (headers, no-store, CORS list, SPA serving and caching, production checks) and
`tests/acceptance.test.ts` (the seven acceptance points of plan section 3.2 end to end through HTTP, with a real
password, the temporary-password flow, refresh rotation and reuse detection).

Everything about deploying is in [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Commands

| Command                      | What it does                                    |
| ---------------------------- | ----------------------------------------------- |
| `npm run dev`                | API with auto-reload                            |
| `npm run build` / `start`    | Compile to `dist/` and run it                   |
| `npm run typecheck` / `lint` | TypeScript and ESLint checks                    |
| `npm run seed:import`        | Copy mock JSON into `prisma/seed/data`          |
| `npm run seed`               | Insert lookups, mock content, demo admins       |
| `npm run admin:bootstrap`    | Create the Super Admin from `SUPER_ADMIN_*`     |
| `npm run migrate:deploy`     | Apply pending migrations (what production uses) |
| `npm run start:migrate`      | Migrate, then start the API (Render start command) |
| `npm run preflight`          | Go-live check of configuration and database     |

## Notes

- Ids: the mock ids (`n-001`, `class-10`) become deterministic UUIDs (UUIDv5), so references
  keep resolving and the seed stays idempotent.
- The seed data in `prisma/seed/data` is committed; CI needs it.
- Commit `package-lock.json` after the first `npm install` (CI uses `npm ci`).
