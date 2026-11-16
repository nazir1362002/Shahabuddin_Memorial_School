# Shahabuddin Memorial School: Frontend

Frontend only (public website + admin dashboard UI) built from SRS v1.0. It runs on mock JSON data
through API stubs. There is no backend, real authentication or database yet.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

Requires Node 18+. Fonts load from Google Fonts, so the first load needs internet.

Try the admin at `/admin/login` (a "Demo only" box fills in an account). Changes you make in the admin
(publish a draft, add a notice, change settings) show up on the public pages until you refresh the browser,
because the mock API keeps data in memory.

## Stack

| Choice | Used | Note |
|---|---|---|
| Framework | React 18 + Vite | SPA with React Router, clean URLs |
| Styling | Plain CSS with design tokens (`src/styles/tokens.css`) | No Tailwind or Bootstrap; all colours, fonts and sizes are CSS variables, so they are easy to change |
| Icons | Lucide (`lucide-react`) | |
| Language | Own small i18n (`src/i18n/en.json`, `bn.json`) | Toggle in header, saved in `localStorage` (FR-019) |
| Bangla text | Hind Siliguri + Noto Sans Bengali (body), Noto Serif Bengali (headings) | Unicode throughout (NFR-009) |

## Design tokens

Style follows the reference site (green and red school palette, serif headings, quick-link cards, notice
list with date blocks, four-column footer). Only the style was followed; no content, logo or images were
copied. The colour values are chosen for this project, not sampled from the reference, and the SRS lists
logo and brand colours as pending school confirmation (§12). Change them in `tokens.css`.

| Token | Value |
|---|---|
| Primary / dark | `#0f5c3a` / `#0a4229` |
| Secondary (call to action) | `#c2332b` |
| Accent | `#e3a72f` |
| Success / warning / danger | `#1e7a46` / `#9a6700` / `#b42318` |
| Text / muted | `#1b2a22` / `#55655c` |
| Background / tint / card | `#ffffff` / `#f3f7f4` / `#ffffff` |
| Heading font | Source Serif 4, then Noto Serif Bengali |
| Body font | Hind Siliguri, then Noto Sans Bengali |
| Radius | 6px (cards 10px) |
| Max content width / gutter | 1200px / 20px (16px on mobile) |

## Folder structure

```
├── docs/
│   └── ROUTES.md
├── public/
│   └── assets/
│       ├── logo.svg
│       ├── placeholder.jpg
│       └── sample.pdf
├── src/
│   ├── api/
│   │   ├── client.js
│   │   └── endpoints.js
│   ├── components/
│   │   ├── admin/
│   │   │   ├── AdminPageHeader.jsx
│   │   │   ├── BilingualField.jsx
│   │   │   ├── CrudManager.jsx
│   │   │   └── TabbedManager.jsx
│   │   ├── public/
│   │   │   ├── DocumentRow.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── HeroSlider.jsx
│   │   │   ├── LangToggle.jsx
│   │   │   ├── NewsCard.jsx
│   │   │   ├── NoticeRow.jsx
│   │   │   ├── Paragraphs.jsx
│   │   │   └── TeacherCard.jsx
│   │   └── ui/
│   │       ├── Badge.jsx
│   │       ├── Button.jsx
│   │       ├── Card.jsx
│   │       ├── FileInput.jsx
│   │       ├── FormField.jsx
│   │       ├── Modal.jsx
│   │       ├── PageBanner.jsx
│   │       ├── SectionTitle.jsx
│   │       ├── StateBlock.jsx
│   │       ├── Table.jsx
│   │       └── Tabs.jsx
│   ├── context/
│   │   ├── AuthContext.jsx
│   │   ├── SettingsContext.jsx
│   │   └── ToastContext.jsx
│   ├── hooks/
│   │   ├── useAsync.js
│   │   ├── useDocumentMeta.js
│   │   ├── useForm.js
│   │   └── usePage.js
│   ├── i18n/
│   │   ├── I18nContext.jsx
│   │   ├── bn.json
│   │   └── en.json
│   ├── layouts/
│   │   ├── AdminLayout.jsx
│   │   └── PublicLayout.jsx
│   ├── mock/
│   │   ├── academics.json
│   │   ├── admins.json
│   │   ├── auditLogs.json
│   │   ├── documents.json
│   │   ├── enquiries.json
│   │   ├── events.json
│   │   ├── gallery.json
│   │   ├── news.json
│   │   ├── noticeCategories.json
│   │   ├── notices.json
│   │   ├── pages.json
│   │   ├── siteSettings.json
│   │   └── teachers.json
│   ├── pages/
│   │   ├── admin/
│   │   │   ├── AcademicManager.jsx
│   │   │   ├── ActivityLogs.jsx
│   │   │   ├── AdminUsers.jsx
│   │   │   ├── BilingualContentManager.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── DownloadsManager.jsx
│   │   │   ├── EnquiriesManager.jsx
│   │   │   ├── GalleryManager.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── NewsEventsManager.jsx
│   │   │   ├── NoAccess.jsx
│   │   │   ├── NoticesManager.jsx
│   │   │   ├── ResultsManager.jsx
│   │   │   ├── SiteSettings.jsx
│   │   │   ├── TeachersManager.jsx
│   │   │   ├── configs.jsx
│   │   │   └── modules.js
│   │   └── public/
│   │       ├── About.jsx
│   │       ├── Academics.jsx
│   │       ├── Admission.jsx
│   │       ├── Contact.jsx
│   │       ├── Downloads.jsx
│   │       ├── Gallery.jsx
│   │       ├── GalleryAlbum.jsx
│   │       ├── HeadteacherMessage.jsx
│   │       ├── Home.jsx
│   │       ├── MissionVision.jsx
│   │       ├── NewsDetail.jsx
│   │       ├── NewsEvents.jsx
│   │       ├── NotFound.jsx
│   │       ├── NoticeDetail.jsx
│   │       ├── Notices.jsx
│   │       ├── Results.jsx
│   │       └── Teachers.jsx
│   ├── styles/
│   │   ├── admin.css
│   │   ├── base.css
│   │   ├── components.css
│   │   ├── public.css
│   │   └── tokens.css
│   ├── utils/
│   │   ├── format.js
│   │   └── validators.js
│   ├── App.jsx
│   └── main.jsx
├── .gitignore
├── index.html
├── package.json
└── vite.config.js
```

## How the pieces fit

- **Entities** use the SRS names: Notice, NoticeCategory, Teacher, News, Event, GalleryAlbum, GalleryImage,
  Document, Page, AcademicSection, Class, Subject, AdmissionEnquiry, ContactMessage, AuditLog, SiteSettings.
  Every content item has `status: "DRAFT" | "PUBLISHED"` and the mock JSON includes both.
- **Public pages only get published content.** They call `api.list(entity, { publicOnly: true })`, which
  filters out drafts. Draft detail URLs show the 404 page. The backend must enforce this itself.
- **Bilingual fields** are `{ "en": "...", "bn": "..." }` objects, read with `tr(value)`. Publishing in the
  admin requires both languages for every required bilingual field.
- **API stubs:** `src/api/client.js` is the only file that touches mock data. Replace each function body
  with a `fetch` to the REST API (paths are listed in `src/api/endpoints.js`) and the pages stay unchanged.
- **Auth stub:** `src/context/AuthContext.jsx` fakes sign-in and keeps the admin in `sessionStorage`. Role
  and module hiding is UI only; the backend must enforce authorization (NFR-005).
- **Admin screens** are mostly configuration: `pages/admin/configs.jsx` defines columns and form fields, and
  `components/admin/CrudManager.jsx` provides list, search, status filter, create/edit modal,
  draft/publish/unpublish, delete confirmation and audit log writes.
- **Forms** use `useForm` + `utils/validators.js` (required, email, Bangladesh mobile number, length) and
  strip `<` and `>` from text before sending (NFR-006). The backend must validate and sanitize again.
- **Uploads** are validated for type and size in the browser (`FileInput`) and previewed locally; nothing is
  uploaded. Real validation and storage (Cloudinary or similar) belong to the backend (NFR-014).
- **Every list** has loading, empty and error states (`components/ui/StateBlock.jsx`).
- **SEO:** each page sets its title and description (`useDocumentMeta`). A client-rendered app only
  exposes this to crawlers that run JavaScript; consider pre-rendering or Next.js later if search ranking matters.

See `docs/ROUTES.md` for every route mapped to SRS IDs and the demo accounts.

## Placeholder content to replace

All text, names, phone, email and address are placeholders. `public/assets/` holds a placeholder photo,
logo and sample PDF. The SRS lists address, logo, brand colours, subjects, teacher data, history,
headteacher's message and admission procedure as pending school confirmation.

## Not built (out of scope per SRS §3.2)

Student, parent and teacher portals, individual result lookup, online fees and full online admission.
