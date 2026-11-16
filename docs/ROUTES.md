# Routes mapped to SRS requirements

Source: SRS v1.0 (§4.1 FR-001–FR-019, §4.2 FR-020–FR-035, §4.3 content rules).
Router: `src/App.jsx` (React Router, clean URLs per NFR-011).

## Public website (published content only)

| Route | Page file | SRS IDs |
|---|---|---|
| `/` | `pages/public/Home.jsx` | FR-001, FR-007 (latest notices), FR-010 (news and events strip), FR-018 (location) |
| `/about` | `About.jsx` | FR-002 |
| `/about/mission-vision` | `MissionVision.jsx` | FR-003 |
| `/about/headteacher-message` | `HeadteacherMessage.jsx` | FR-004 |
| `/academics`, `/academics/:sectionId` | `Academics.jsx` | FR-005 (primary and secondary sections, classes, subjects) |
| `/teachers` | `Teachers.jsx` | FR-006 |
| `/notices` | `Notices.jsx` | FR-007, FR-008 (search + category filter), FR-009 (attachment download) |
| `/notices/:id` | `NoticeDetail.jsx` | FR-007, FR-009 |
| `/news` | `NewsEvents.jsx` | FR-010 |
| `/news/:kind/:id` (`kind` = `news` or `event`) | `NewsDetail.jsx` | FR-010 |
| `/gallery` | `Gallery.jsx` | FR-011 (albums by category) |
| `/gallery/:albumId` | `GalleryAlbum.jsx` | FR-011 |
| `/admission` | `Admission.jsx` | FR-012 (information), FR-013 (enquiry form) |
| `/results` | `Results.jsx` | FR-014, FR-015 (year, examination, class filters; PDF download) |
| `/downloads` | `Downloads.jsx` | FR-016 |
| `/contact` | `Contact.jsx` | FR-017 (form), FR-018 (address, phone, map) |
| Language toggle in the header | `components/public/LangToggle.jsx`, `i18n/` | FR-019 (choice persisted in `localStorage`) |
| `*` | `NotFound.jsx` | NFR-008 (also shown for draft or missing detail ids) |

## Admin dashboard (`/admin/*`)

| Route | Page file | Module key | SRS IDs | Who |
|---|---|---|---|---|
| `/admin/login` | `Login.jsx` | n/a | FR-020, §9 (no public registration) | anyone |
| `/admin` | `Dashboard.jsx` | always | FR-021 | all admins |
| `/admin/notices` | `NoticesManager.jsx` | `notices` | FR-024, FR-035 | assigned |
| `/admin/teachers` | `TeachersManager.jsx` | `teachers` | FR-025 | assigned |
| `/admin/news` | `NewsEventsManager.jsx` (News, Events tabs) | `news` | FR-026, FR-035 | assigned |
| `/admin/gallery` | `GalleryManager.jsx` (Albums, Images tabs) | `gallery` | FR-027 | assigned |
| `/admin/academics` | `AcademicManager.jsx` (Sections, Classes, Subjects) | `academics` | FR-028 | assigned |
| `/admin/bilingual-content` | `BilingualContentManager.jsx` | `content` | FR-032 | assigned |
| `/admin/admission-enquiries` | `EnquiriesManager.jsx` (Admission, Contact tabs) | `enquiries` | FR-029 (New / Reviewed / Closed), FR-013, FR-017 | assigned |
| `/admin/results` | `ResultsManager.jsx` | `results` | FR-030 | assigned |
| `/admin/downloads` | `DownloadsManager.jsx` | `downloads` | FR-031 | assigned |
| `/admin/users` | `AdminUsers.jsx` | Super Admin only | FR-022, FR-023 | Super Admin |
| `/admin/settings` | `SiteSettings.jsx` | Super Admin only | FR-033 | Super Admin |
| `/admin/activity-logs` | `ActivityLogs.jsx` | Super Admin only | FR-034 (read-only) | Super Admin |

Draft, publish and unpublish (FR-035, §4.3) are built into `components/admin/CrudManager.jsx`, so every manager with a status gets them.

## Role behaviour in the UI

- Super Admin: sees and can open every module.
- Content Admin: modules not in their `modules` list appear locked in the sidebar and show a "no access" screen if opened by URL. Users, Settings and Activity Logs are hidden completely.
- This is presentation only. Real enforcement must happen in the backend API (NFR-005).

## Demo accounts (mock login accepts any non-empty password)

| Email | Role | Modules |
|---|---|---|
| `super@sms.edu.bd` | Super Admin | all |
| `content.a@sms.edu.bd` | Content Admin | notices, news, gallery, downloads, results, enquiries |
| `content.b@sms.edu.bd` | Content Admin | news, gallery, teachers |
| `office@sms.edu.bd` | Content Admin | inactive, sign-in is refused |
