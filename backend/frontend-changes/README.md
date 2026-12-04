# Frontend changes

## Phase 0-1 (optional, for local development)

1. Replace the root `vite.config.js` with the one in this folder (it adds a dev proxy that forwards
   `/api` to the Express server on port 8080).
2. Append these lines to the root `.gitignore`:

```
server/node_modules
server/dist
server/.env
server/.env.*
!server/.env.example
server/uploads
```

## Phase 2 (needed so the Admin Users page matches the backend)

The backend sends no e-mails yet, so the Super Admin picks a temporary password.

1. Replace `src/pages/admin/AdminUsers.jsx` with the file in `src/pages/admin/`. It adds a required
   "Temporary password" field when creating an admin, and a "Reset password" block when editing.
2. Apply the two small edits to the mock `src/api/client.js` described in
   `src/api/client.admin-users.patch.md`.

Nothing else changes: the app still runs on mock data. Swapping `src/api/client.js` for real
`fetch` calls, the real login flow (access token in memory, silent refresh through the httpOnly
cookie, one in-flight refresh at a time, redirect on `PASSWORD_CHANGE_REQUIRED`) and a "change
password" screen are Phase 7 work; the endpoints they need exist now (see `server/README.md`).

## Phase 3 (nothing to change now)

The pages still run on mock data. Notes for the Phase 7 swap of `src/api/client.js`:

- Entity names map to paths: `leadershipMembers` -> `leadership-members`, `noticeCategories` -> `notice-categories`.
- The admin list calls `GET /api/admin/<path>` (drafts included); public pages call `GET /api/<path>` (published only).
- `api.update(entity, id, { status })` can stay a `PATCH` (or call `/publish` and `/unpublish`).
- A `422` with `details[].code === "bothLanguages"` on `title.bn` / `name.en` ... maps onto the same keys
  `CrudManager` already uses for its own errors (`errors["title.bn"]`), so the existing messages show up unchanged.
- A `400` with code `required` on `title.en` means no text in either language (draft save).

## Phase 4 (one small change, optional until Phase 7)

The pages still run on mock data. Notes for the Phase 7 swap of `src/api/client.js`:

- Entity paths: `sections` -> `academic-sections`, `classes`, `subjects`, `achievements`, `academicPerformance` -> `academic-performance`,
  `pages` (admin) -> `/api/admin/pages`. The public page reader `usePage(slug)` calls `GET /api/pages/:slug`; a draft or
  missing page answers `404`, which the pages already treat as "empty".
- `api.getSettings()` -> `GET /api/site-settings`; `api.updateSettings(data)` -> `PUT /api/admin/site-settings`. `PUT` merges,
  so the whole object the form already sends is fine.
- **Footer:** the API always returns `officeHours` as `{ en, bn }` (empty strings when unset), so a truthy check always passes.
  In `src/components/public/Footer.jsx` change

  ```jsx
  {settings.officeHours && <li><Clock .../> <span>{tr(settings.officeHours)}</span></li>}
  ```

  to

  ```jsx
  {tr(settings.officeHours) && <li><Clock .../> <span>{tr(settings.officeHours)}</span></li>}
  ```

  `mapEmbedUrl` comes back as `""` when unset; the contact page's existing `settings.mapEmbedUrl ?` check already handles that.

- Error keys: `422` / `bothLanguages` on `schoolName.en` and `schoolName.bn` map onto the single `schoolName` error the form shows;
  `400` / `required` on `phone` and `email`, and `400` / `email`, map onto the existing field errors.
- Performance form: `exceedsTotal` on `passedStudents` / `gpa5Students` and a `409 duplicate` on `year` and `exam` are new server errors
  (the form's own checks stay as they are); show them as the field error.

## Phase 5 (for the Phase 7 swap)

- **Uploads:** `FileInput` must call `POST /api/admin/uploads` (multipart: `context`, `file`) and use the answer
  `{ name, url, size }` instead of `URL.createObjectURL`. Context per field: teacher / leadership `photo` -> `photo`;
  news / event cover and album `cover` -> `cover`; gallery image `src` -> `gallery-image`; settings `logo` -> `logo`;
  notice `attachment` -> `attachment`; result and download `file` -> `document-pdf`. Image fields keep a plain URL string
  (`onChange(v.url)`, as the settings logo already does); `attachment` and `file` keep the whole `{ name, url, size }`.
  The server repeats the type and size checks: `415` `invalidType`, `413` `tooLarge`, `403` (no module) map onto the control's own messages.
- **Documents:** the admin list for one module is `GET /api/admin/documents?kind=result` (or `resource`); the Results and
  Downloads managers can pass `kind` instead of filtering in the browser. `year` is returned as a string. A `409 inUse`
  is not used here, but deleting a class that a result uses answers `409` `id`/`inUse`.
- **Gallery:** `api.publicGalleryImages()` -> `GET /api/gallery/images`; an album page can use `GET /api/gallery/albums/:id`,
  which already contains `images`. Entity paths: `galleryAlbums` -> `gallery/albums`, `galleryImages` -> `gallery/images`,
  `documents` -> `documents`.
- Nothing to change in the pages for now.

## Phase 6 (for the Phase 7 swap)

- `api.submitAdmissionEnquiry(data)` -> `POST /api/admission-enquiries`; `api.submitContactMessage(data)` -> `POST /api/contact-messages`.
  Both answer `{ ok: true }` (status 201), so `await` works as it does now. The pages already send exactly the fields the
  server expects. In the admission form `classApplied` is the class **id** from `GET /api/classes` (the select already uses `c.id`).
- The server repeats the validators and uses the same codes (`required`, `minLen`, `maxLen`, `email`, `phone`). Both forms
  currently show one generic error on failure, which keeps working. Optional improvement: add `setErrors` to what `useForm` returns
  (`return { values, errors, set, setErrors, bind, validate, reset };`), and in the `catch` of each form read the server answer:
  for `400`, `setErrors(Object.fromEntries(details.map((d) => [d.field, d.code])))`; for `429` keep the generic error.
- A `+880` phone is accepted and stored as the local 11 digits. The form's own check stays as it is.
- Optional honeypot (recommended), same two edits in `Admission.jsx` and `Contact.jsx`:
  add `website: ''` to the `EMPTY` object, and put this input inside the `<form>`:

  ```jsx
  <input
    type="text"
    name="website"
    tabIndex={-1}
    autoComplete="off"
    aria-hidden="true"
    style={{ position: "absolute", left: "-9999px" }}
    value={form.values.website}
    onChange={(e) => form.set("website", e.target.value)}
  />
  ```

  Real visitors never see it. A bot that fills it gets a normal success answer and nothing is stored. `form.reset()` already clears it.

- **Enquiries screen:** `api.list('admissionEnquiries')` -> `GET /api/admin/admission-enquiries`, `api.list('contactMessages')` ->
  `GET /api/admin/contact-messages`; the status buttons call `api.update(entity, id, { status })` -> `PATCH /api/admin/<entity>/:id`
  with `{ status }`, which the server accepts as is. The screen filters by status in the browser; `?status=` is available too. Rows have
  empty strings (never `null`) for a missing email, phone or message, as the screen expects.
# Phase 7: connect the website to the real API

Copy every file under `src/` into the website's `src/` (same paths, replacing the old file), and
`vite.config.js` into the project root. Nothing else in the website changes.

| File                                            | What changed                                                                                                                                                                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/api/client.js`                             | **Real client.** Same function names as the mock (`list`, `get`, `create`, `update`, `remove`, forms, settings, gallery, `login`). New: `upload`, `getSummary`, `resetAdminPassword`, `me`, `refresh`, `changePassword`, `logout`. |
| `src/api/http.js` (new)                         | fetch wrapper: JSON, multipart, error envelope -> `ApiError`, bearer token, **one** silent refresh on `TOKEN_EXPIRED` shared by parallel requests.                                                                                 |
| `src/api/endpoints.js`                          | Entity -> REST path table, the upload context of every file field, and the lookups that are always public (`classes`, `subjects`, `noticeCategories`).                                                                             |
| `src/context/AuthContext.jsx`                   | Real session: login through the API, profile kept in `sessionStorage`, checked with `/auth/me` at start, ended when the refresh fails.                                                                                             |
| `src/pages/admin/Login.jsx`                     | Demo accounts box removed; messages for wrong credentials, too many attempts and no connection; goes to Change password when the account has a temporary password.                                                                 |
| `src/pages/admin/ChangePassword.jsx` (new)      | The screen shown after the first sign-in with a temporary password (also reachable at `/admin/change-password`).                                                                                                                   |
| `src/App.jsx`                                   | One new route: `admin/change-password`.                                                                                                                                                                                            |
| `src/layouts/AdminLayout.jsx`                   | Redirects to Change password while the temporary password is active; sign out waits for the server call.                                                                                                                           |
| `src/pages/admin/Dashboard.jsx`                 | One call to `GET /api/admin/summary`. A limited admin sees only their modules (no 403 from listing everything).                                                                                                                    |
| `src/components/ui/FileInput.jsx`               | Uploads the chosen file at once (`POST /api/admin/uploads`) and returns `{ name, url, size }`. New prop `context`.                                                                                                                 |
| `src/components/admin/CrudManager.jsx`          | Passes the upload `context`; shows server field errors (`400`/`422`) inline; clearer messages for 403, 404, 409 and a lost connection.                                                                                             |
| `src/pages/admin/SiteSettings.jsx`              | Logo upload context; server field errors on the form.                                                                                                                                                                              |
| `src/pages/admin/AdminUsers.jsx`                | Same file as the Phase 2 version (create with temporary password, reset password); included so the folder is complete.                                                                                                             |
| `src/hooks/useForm.js`                          | Also returns `setErrors`, so a form can show errors that came from the server.                                                                                                                                                     |
| `src/pages/public/Admission.jsx`, `Contact.jsx` | Hidden honeypot field `website`; server field errors shown under the fields.                                                                                                                                                       |
| `vite.config.js`                                | Dev proxy: `/api` -> `http://localhost:8080`.                                                                                                                                                                                      |

## Run it locally

Two terminals:

```bash
# 1) API (needs server/.env, see server/README.md)
cd server && npm run dev            # http://localhost:8080

# 2) website
npm run dev                         # http://localhost:5173  (calls to /api are forwarded to 8080)
```

Sign in at `/admin/login` with the Super Admin you created (`npm run admin:bootstrap`) or with a seeded demo account
(development only: they exist only if `SEED_DEMO_PASSWORD` is set in `.env` before `npm run seed`). The first sign-in of a bootstrapped or reset account shows
**Change password**.

For a production-like run: `npm run build` in the website folder, then `cd server && npm run build && npm start`. The
API serves `dist/` itself on port 8080 (one address for the site and `/api`).

## Things that behave differently from the mock

- **Changes are permanent.** The mock reset on every reload; the database does not.
- **Lists load up to 500 rows per call** and the screens still filter and search in the browser, as before.
- **Classes, subjects and notice categories** are read from the public endpoints everywhere (they have no draft state),
  so an admin without the Academics module can still pick a class in a form. Writing them still needs the module.
- **Status buttons** send `PATCH { status }`. Publishing with a missing language answers `422`; the screen opens the form
  with the missing field marked.
- **Delete** answers `409` when something still uses the item (for example a notice category that still has notices, or a class
  used by a result document). The screen explains it.
- **Passwords:** a Super Admin creates accounts with a temporary password; the person must replace it at first sign-in.
  Minimum length is 10 characters (the server enforces it).
- **Signing out** revokes the refresh cookie on the server. Closing the tab ends the session on this device.
- Keep `src/mock/` for now: `npm run seed:import` in `server/` copies its JSON into the database seed. The new client
  no longer imports it, so it can be deleted after the data is imported.

## Check it works (about 10 minutes)

1. Public site: Home, Notices (search, category), a notice with a PDF, News, Events, Gallery, Results filters, Downloads,
   Contact map. Everything shows the seeded content.
2. Admission and Contact forms: submit one of each. Try a wrong phone number: the error appears under the field.
3. Admin sign-in; wrong password shows the generic message.
4. Notices: create a draft with a PDF, check the public site does not show it, publish it, check it does, unpublish, delete.
5. Create a Content Admin with only Notices and sign in as that person: only Notices (and the dashboard) are in the menu.
6. Dashboard: counts match; as the Content Admin only the notice count shows.
7. Enquiries: the two submissions from step 2 are there as NEW; change one to REVIEWED, reload, it stays.
8. Site Settings (Super Admin): change the phone, check the footer. Upload a logo.
9. Leave an admin screen open for over 30 minutes, then click something: it keeps working (silent refresh).
