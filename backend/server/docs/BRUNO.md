# Testing the SMSC API with Bruno

Bruno is a free, open-source API client (like Postman, but the requests are plain files in a folder).
Download it from https://www.usebruno.com, install the desktop app, and use the steps below.

The ready-made collection is in `bruno/SMSC-API/` (about 200 requests, one folder per module).

## 1. Start the API

```bash
cd server
npm run dev            # http://localhost:8080
```

You need a sign-in account first. Either run `npm run seed` (creates the Super Admin from `SUPER_ADMIN_*` in
`.env`, plus the mock content) or `npm run admin:bootstrap` (only the Super Admin).

## 2. Open the collection

1. Bruno -> **Open Collection** -> choose the folder `bruno/SMSC-API`.
2. Top right, open the environment menu -> **Configure** -> choose **Local**.
3. Set `email` and `password` to your Super Admin (the values from `.env`) and **Save**.
4. Select **Local** as the active environment.

`baseUrl` is `http://localhost:8080`. For the deployed site, use the **Production** environment and change `baseUrl`.

## 3. Sign in once

Run `01 Auth / 1 Login`. Expected: `200` with `admin` and `accessToken`.

- A small script stores the token in the environment variable `accessToken`; every admin request sends it as
  `Authorization: Bearer {{accessToken}}` automatically.
- The refresh token is an httpOnly cookie. Bruno keeps it in its cookie jar (Cookies button, bottom bar), so
  `3 Refresh` works without anything else to set up.
- The access token lives 30 minutes. When you get `401` with `TOKEN_EXPIRED`, run `3 Refresh` (or `1 Login`) again.
- If the first login of a new account answers with `mustChangePassword: true`, run `4 Change password`
  (edit its body first) and put the new password into the environment.

## 4. Run the requests

Each module folder is a small story, in order: create (stores the new id in a variable such as `noticeId`),
list, get, update, publish, read it on the public API, unpublish, check the public API now answers `404`, delete.

- Click one request and press **Send** (Ctrl+Enter), or
- right-click a folder -> **Run** to run the whole folder in the Runner. The `assert` lines turn red or green.

Run the folders in numeric order the first time. Folders clean up after themselves (they delete what they create),
except `19 Site settings` (it overwrites the settings) and `16 Pages` (it edits the `history` page and republishes it).

Useful requests that are expected to fail, because they test a rule (their names say `expect 4xx`):

| Request                                            | Expected | What it proves                                    |
| -------------------------------------------------- | -------- | ------------------------------------------------- |
| `01 Auth / Login with a wrong password`            | 401      | generic `INVALID_CREDENTIALS`                     |
| `10 Notices / Publish with only English`           | 422      | `bothLanguages` on `title.bn`                     |
| `10 Notices / Get notice (public) after unpublish` | 404      | a draft never leaks to the public site            |
| `15 Academics / Class with an unknown section`     | 400      | `sectionId` / `invalid`                           |
| `16 Pages / Create a second history page`          | 409      | a page key is used once (`slug` / `duplicate`)    |
| `23 Admission enquiries / Submit with errors`      | 400      | `minLen`, `required`, `phone`, `email`, `invalid` |
| `23 Admission enquiries / Invalid status`          | 400      | only NEW, REVIEWED, CLOSED are accepted           |
| `18 Academic performance / Passed more than total` | 400      | `passedStudents` / `exceedsTotal`                 |
| `19 Site settings / Missing Bangla school name`    | 422      | `schoolName.bn` / `bothLanguages`                 |

A failing response always has the same shape; look at the **Response** tab:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "...",
    "details": [{ "field": "title.bn", "code": "bothLanguages" }]
  }
}
```

### Uploads, documents and gallery (folders 20 to 22)

These need Cloudinary configured (`CLOUDINARY_URL`, see the README), because they store real files.

- The upload requests use Bruno's **Multipart Form** body: a text field `context` and a file field `file`
  (the small sample files are in `bruno/SMSC-API/samples/`; click the file row to pick your own).
- After a successful upload a script keeps the answer in variables (`pdfUrl`, `pdfName`, `pdfSize`, `coverUrl`, `imageUrl`...),
  and the next requests put them into the JSON body. Run each folder from the top.
- `21 Documents` picks the first class from `/api/classes`, so seed the database first.
- Delete requests also remove the file from Cloudinary; look at the Cloudinary Media Library (folder `smsc/`) to see files
  appear and disappear.

### Enquiries and the public forms (folders 23 and 24)

- Run `15 Academics / Create class` first (it stores `classId`), because an admission enquiry must name an existing class.
  If you already ran its delete request, run `GET /api/classes` and put any class id into the `classId` variable.
- The submit requests have **no sign-in**. Then run the list request (it needs the `enquiries` module): the new row is there with
  status `NEW`, and the script stores its id for the next requests (`Mark as REVIEWED`, `Mark as CLOSED`).
- `Bot submission (honeypot)` answers success but nothing is saved: list again and the count did not grow.
- To see the rate limit, send a form request more than 20 times within an hour; the 21st answers `429 RATE_LIMITED`.
  (Lower `RATE_LIMIT_FORMS_PER_HOUR` in `.env` to try it quickly, then restart `npm run dev`.)
- These folders leave their rows in the database on purpose (enquiries cannot be deleted through the API). Remove test rows in
  the Neon SQL editor: `DELETE FROM admission_enquiries; DELETE FROM contact_messages;`

## 5. Check module permissions (403)

This proves a Content Admin cannot touch modules they were not given.

1. Run `02 Admin users / Create Content Admin` (creates `editor@example.com`, modules `notices` and `news`,
   temporary password `Temp-Password-1`). **Do not run the rest of that folder yet.**
2. Duplicate the **Local** environment (Configure -> Clone), name it **Editor**, and set
   `email = editor@example.com`, `password = Temp-Password-1`.
3. Select **Editor**, run `1 Login` (the response says `mustChangePassword: true`), then `4 Change password`
   (set the new password in the environment afterwards) and `1 Login` again.
4. Now try:
   - `10 Notices / List notices (admin)` -> `200` (module `notices`)
   - `13 Teachers / List teacher (admin)` -> `403 FORBIDDEN` (not assigned)
   - `19 Site settings / Get settings (admin)` -> `403` (Super Admin only)
   - `03 Dashboard and logs / Audit logs` -> `403` (Super Admin only)
   - `03 Dashboard and logs / Summary` -> `200`, with counts only for `notices` and `news`
   - `20 Uploads / Upload a photo` -> `403` (the photo context needs `teachers` or `leadership`)
   - `23 Admission enquiries / List enquiries (admin)` -> `403` (module `enquiries`); the submit requests still work (public)
5. Switch back to **Local**, log in as the Super Admin and run the rest of `02 Admin users` to clean up.

The cookie jar holds one refresh cookie per host, so after switching users, always run `1 Login` first.

## 6. Look at the audit trail

After any write, run `03 Dashboard and logs / Audit logs`. Every create, update, publish, unpublish and delete is there with the
admin name, action, entity type and id. Filter with `entityType=Notice`, `entityId=...`, `adminName=...` or `q=...`.

## 7. Add your own requests

Right-click a folder -> **New Request**. To reuse the token, set **Auth -> Bearer Token** and type `{{accessToken}}`.
To save an id from a response, add this under **Script -> Post Response**:

```js
bru.setVar('myId', res.body.id);
```

Then use `{{myId}}` in the next URL. Collection files are text, so you can commit the `bruno/` folder to git;
keep real passwords out of committed environment files (use Bruno's "secret" variable option for `password`).

## Troubleshooting

| Symptom                              | Cause and fix                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `ECONNREFUSED`                       | The API is not running (`npm run dev`) or `baseUrl` is wrong.                          |
| `401 INVALID_CREDENTIALS` on login   | Wrong `email` / `password` in the active environment.                                  |
| `401 TOKEN_EXPIRED`                  | Run `3 Refresh` or `1 Login`.                                                          |
| `401 INVALID_SESSION` on refresh     | No cookie (log in first) or the cookie was already used. Log in again.                 |
| `403 PASSWORD_CHANGE_REQUIRED`       | The account has a temporary password. Run `4 Change password`.                         |
| `429 RATE_LIMITED` on login          | Too many failed attempts (5 per minute per IP). Wait a minute.                         |
| `{{noticeId}}` is not replaced       | You ran a later request before the "Create" one. Run the folder from the top.          |
| `502 STORAGE_ERROR` on upload        | Cloudinary is not configured or the credentials are wrong; check `GET /api/health`.    |
| `404` on a request that should exist | The id variable is from an earlier, already deleted item. Run Create again.            |
| Pages folder: `pageId` is undefined  | The `history` page does not exist yet. Run `npm run seed` (it imports the mock pages). |
