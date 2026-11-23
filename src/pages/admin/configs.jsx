/**
 * Field and column definitions for each admin manager (consumed by CrudManager).
 * Entity names follow the SRS: Notice, Teacher, News, Event, GalleryAlbum,
 * GalleryImage, Document, Page, AcademicSection, Class, Subject.
 */
import { EXAMS } from '../public/Results.jsx';
import { RESOURCE_CATEGORIES } from '../public/Downloads.jsx';
import { GALLERY_CATEGORIES } from '../public/Gallery.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'webp'];
const label = (s) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');
const thumb = (src, alt) => (src ? <img src={typeof src === 'string' ? src : src.url} alt={alt} className="thumb" /> : '—');

/* ---------- Notice (FR-024, FR-035) ---------- */
export const noticeConfig = {
  id: 'notices',
  entity: 'notices',
  singular: 'Notice',
  plural: 'Notices',
  fr: 'FR-024 · FR-035',
  sortField: 'date',
  searchKeys: ['title'],
  defaults: () => ({ date: today(), attachment: null }),
  columns: [
    { key: 'title', header: 'Title', render: (r, { tr }) => tr(r.title) },
    { key: 'category', header: 'Category', render: (r, { tr, lookup }) => tr(lookup('noticeCategories', r.categoryId)?.name) || '—' },
    { key: 'date', header: 'Date', render: (r, { fmtDate }) => fmtDate(r.date) },
    { key: 'attachment', header: 'Attachment', render: (r) => r.attachment?.name || '—' },
  ],
  fields: [
    { name: 'title', label: 'Title', bilingual: true, required: true },
    { name: 'categoryId', label: 'Category', type: 'select', optionsFrom: 'noticeCategories', required: true },
    { name: 'date', label: 'Notice date', type: 'date', required: true },
    { name: 'body', label: 'Details', bilingual: true, type: 'textarea', rows: 5 },
    { name: 'attachment', label: 'Attachment (optional)', type: 'file', accept: ['pdf', 'jpg', 'jpeg', 'png'], maxMB: 5 },
  ],
};

/* ---------- Teacher (FR-025) ---------- */
// export const teacherConfig = {
//   id: 'teachers',
//   entity: 'teachers',
//   singular: 'Teacher',
//   plural: 'Teachers & Staff',
//   fr: 'FR-025',
//   searchKeys: ['name', 'designation'],
//   defaults: () => ({ type: 'teacher', photo: '/assets/placeholder.jpg' }),
//   columns: [
//     { key: 'photo', header: 'Photo', render: (r, { tr }) => thumb(r.photo, tr(r.name)) },
//     { key: 'name', header: 'Name', render: (r, { tr }) => tr(r.name) },
//     { key: 'designation', header: 'Designation', render: (r, { tr }) => tr(r.designation) },
//     { key: 'type', header: 'Type', render: (r) => label(r.type) },
//   ],
//   fields: [
//     { name: 'name', label: 'Name', bilingual: true, required: true },
//     { name: 'designation', label: 'Designation', bilingual: true, required: true },
//     { name: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'teacher', label: 'Teacher' }, { value: 'staff', label: 'Staff' }] },
//     { name: 'bio', label: 'Short bio', bilingual: true, type: 'textarea', rows: 3 },
//     { name: 'photo', label: 'Photo', type: 'file', accept: IMAGE_TYPES, maxMB: 2 },
//   ],
// };

/* ---------- Teacher & Staff (FR-025) ---------- */
export const teacherConfig = {
  id: 'teachers',
  entity: 'teachers',
  singular: 'Teacher / Staff',
  plural: 'Teachers & Staff',
  fr: 'FR-025',
  searchKeys: ['name', 'designation'],
  defaults: () => ({
    type: 'teacher',
    position: 'teacher',
    photo: '/assets/placeholder.jpg',
  }),
  columns: [
    {
      key: 'photo',
      header: 'Photo',
      render: (r, { tr }) => thumb(r.photo, tr(r.name)),
    },
    {
      key: 'name',
      header: 'Name',
      render: (r, { tr }) => tr(r.name),
    },
    {
      key: 'designation',
      header: 'Designation',
      render: (r, { tr }) => tr(r.designation),
    },
    {
      key: 'position',
      header: 'Position',
      render: (r) => label(r.position || r.type),
    },
  ],
  fields: [
    { name: 'name', label: 'Name', bilingual: true, required: true },
    { name: 'designation', label: 'Designation', bilingual: true, required: true },
    {
      name: 'position',
      label: 'Position',
      type: 'select',
      required: true,
      options: [
        { value: 'headmaster', label: 'Headmaster' },
        { value: 'teacher', label: 'Teacher' },
        { value: 'staff', label: 'Staff' },
      ],
    },
    { name: 'bio', label: 'Short bio', bilingual: true, type: 'textarea', rows: 3 },
    { name: 'photo', label: 'Photo', type: 'file', accept: IMAGE_TYPES, maxMB: 2 },
  ],
};

/* ---------- Leadership Member (FR-025) ---------- */

export const leadershipConfig = {
  id: 'leadershipMembers',
  entity: 'leadershipMembers',
  singular: 'Leadership Member',
  plural: 'Leadership Management',
  fr: 'Leadership',
  searchKeys: ['name', 'designation'],
  sortField: 'displayOrder',

  defaults: () => ({
    name: { en: '', bn: '' },
    designation: { en: '', bn: '' },
    message: { en: '', bn: '' },
    photo: '/assets/placeholder.jpg',
    hierarchyLevel: '1',
    displayOrder: '1',
  }),

  columns: [
    {
      key: 'photo',
      header: 'Photo',
      render: (r, { tr }) => thumb(r.photo, tr(r.name)),
    },
    {
      key: 'name',
      header: 'Name',
      render: (r, { tr }) => tr(r.name),
    },
    {
      key: 'designation',
      header: 'Designation',
      render: (r, { tr }) => tr(r.designation),
    },
    {
      key: 'hierarchyLevel',
      header: 'Hierarchy Level',
      render: (r) => `Level ${r.hierarchyLevel}`,
    },
    {
      key: 'displayOrder',
      header: 'Display Order',
    },
  ],

  fields: [
    {
      name: 'name',
      label: 'Member Name',
      bilingual: true,
      required: true,
    },
    {
      name: 'designation',
      label: 'Designation',
      bilingual: true,
      required: true,
    },
    {
      name: 'photo',
      label: 'Member Photo',
      type: 'file',
      accept: ['jpg', 'jpeg', 'png', 'webp'],
      maxMB: 2,
      required: true,
    },
    {
      name: 'message',
      label: 'Full Message',
      bilingual: true,
      type: 'textarea',
      rows: 8,
      required: true,
    },
    {
      name: 'hierarchyLevel',
      label: 'Hierarchy Level',
      type: 'select',
      required: true,
      options: [
        { value: '1', label: 'Level 1 - Chairman' },
        { value: '2', label: 'Level 2 - Board Members' },
        { value: '3', label: 'Level 3 - Headmaster' },
        { value: '4', label: 'Level 4 - Assistant Headmaster' },
      ],
    },
    {
      name: 'displayOrder',
      label: 'Display Order',
      type: 'select',
      required: true,
      options: Array.from({ length: 10 }, (_, i) => ({
        value: String(i + 1),
        label: String(i + 1),
      })),
    },
  ],
};


/* ---------- News and Event (FR-026, FR-035) ---------- */
export const newsConfig = {
  id: 'news',
  entity: 'news',
  singular: 'News item',
  plural: 'News',
  sortField: 'date',
  searchKeys: ['title'],
  defaults: () => ({ date: today(), image: '/assets/placeholder.jpg' }),
  columns: [
    { key: 'title', header: 'Headline', render: (r, { tr }) => tr(r.title) },
    { key: 'date', header: 'Date', render: (r, { fmtDate }) => fmtDate(r.date) },
  ],
  fields: [
    { name: 'title', label: 'Headline', bilingual: true, required: true },
    { name: 'summary', label: 'Summary', bilingual: true, type: 'textarea', rows: 2 },
    { name: 'body', label: 'Article', bilingual: true, type: 'textarea', rows: 5 },
    { name: 'date', label: 'Publish date', type: 'date', required: true },
    { name: 'image', label: 'Cover image', type: 'file', accept: IMAGE_TYPES, maxMB: 2 },
  ],
};

export const eventConfig = {
  id: 'events',
  entity: 'events',
  singular: 'Event',
  plural: 'Events',
  sortField: 'eventDate',
  searchKeys: ['title'],
  defaults: () => ({ eventDate: today(), image: '/assets/placeholder.jpg' }),
  columns: [
    { key: 'title', header: 'Event', render: (r, { tr }) => tr(r.title) },
    { key: 'eventDate', header: 'Event date', render: (r, { fmtDate }) => fmtDate(r.eventDate) },
    { key: 'location', header: 'Location', render: (r, { tr }) => tr(r.location) || '—' },
  ],
  fields: [
    { name: 'title', label: 'Event name', bilingual: true, required: true },
    { name: 'summary', label: 'Summary', bilingual: true, type: 'textarea', rows: 2 },
    { name: 'body', label: 'Details', bilingual: true, type: 'textarea', rows: 5 },
    { name: 'eventDate', label: 'Event date', type: 'date', required: true },
    { name: 'location', label: 'Location', bilingual: true },
    { name: 'image', label: 'Cover image', type: 'file', accept: IMAGE_TYPES, maxMB: 2 },
  ],
};
/*Academic Performance and Achievements (FR-029) */
export const achievementConfig = {
  id: 'achievements',
  entity: 'achievements',
  singular: 'Achievement',
  plural: 'School Achievements',
  fr: 'School Statistics',
  searchKeys: ['title'],
  columns: [
    {
      key: 'title',
      header: 'Title',
      render: (r, { tr }) => tr(r.title),
    },
    { key: 'value', header: 'Value' },
    { key: 'suffix', header: 'Suffix' },
    { key: 'sortOrder', header: 'Display Order' },
  ],
  fields: [
    { name: 'title', label: 'Title', bilingual: true, required: true },
    { name: 'value', label: 'Value', type: 'number', required: true },
    { name: 'suffix', label: 'Suffix', hint: 'Examples: + or %' },
    {
      name: 'icon',
      label: 'Icon',
      type: 'select',
      required: true,
      options: [
        { value: 'users', label: 'Users' },
        { value: 'check-circle', label: 'Check Circle' },
        { value: 'graduation-cap', label: 'Graduation Cap' },
        { value: 'trophy', label: 'Trophy' },
        { value: 'user-round', label: 'User' },
        { value: 'award', label: 'Award' },
      ],
    },
    { name: 'sortOrder', label: 'Display Order', type: 'number', required: true },
  ],
};

export const academicPerformanceConfig = {
  id: 'academicPerformance',
  entity: 'academicPerformance',
  singular: 'Academic Performance Record',
  plural: 'Academic Performance',
  fr: 'School Statistics',
  searchKeys: ['year', 'exam'],
  columns: [
    { key: 'year', header: 'Year' },
    { key: 'exam', header: 'Examination' },
    { key: 'totalStudents', header: 'Total Students' },
    { key: 'passedStudents', header: 'Passed Students' },
    { key: 'gpa5Students', header: 'GPA-5 Students' },
  ],
  fields: [
    { name: 'year', label: 'Year', type: 'number', required: true },
    {
      name: 'exam',
      label: 'Examination',
      type: 'select',
      required: true,
      options: [
        { value: 'SSC', label: 'SSC' },
        { value: 'HSC', label: 'HSC' },
      ],
    },
    { name: 'totalStudents', label: 'Total Students', type: 'number', required: true },
    { name: 'passedStudents', label: 'Passed Students', type: 'number', required: true },
    { name: 'gpa5Students', label: 'GPA-5 Students', type: 'number', required: true },
  ],
};

/* ---------- GalleryAlbum and GalleryImage (FR-027) ---------- */
export const albumConfig = {
  id: 'galleryAlbums',
  entity: 'galleryAlbums',
  singular: 'Album',
  plural: 'Albums',
  searchKeys: ['title'],
  defaults: () => ({ category: 'campus', cover: '/assets/placeholder.jpg' }),
  columns: [
    { key: 'cover', header: 'Cover', render: (r, { tr }) => thumb(r.cover, tr(r.title)) },
    { key: 'title', header: 'Album', render: (r, { tr }) => tr(r.title) },
    { key: 'category', header: 'Category', render: (r) => label(r.category) },
  ],
  fields: [
    { name: 'title', label: 'Album title', bilingual: true, required: true },
    { name: 'category', label: 'Category', type: 'select', required: true, options: GALLERY_CATEGORIES.map((c) => ({ value: c, label: label(c) })) },
    { name: 'cover', label: 'Cover image', type: 'file', accept: IMAGE_TYPES, maxMB: 2 },
  ],
};

export const imageConfig = {
  id: 'galleryImages',
  entity: 'galleryImages',
  singular: 'Image',
  plural: 'Images',
  hasStatus: false, // images follow the status of their album
  searchKeys: ['caption'],
  columns: [
    { key: 'src', header: 'Image', render: (r, { tr }) => thumb(r.src, tr(r.caption)) },
    { key: 'caption', header: 'Caption', render: (r, { tr }) => tr(r.caption) },
    { key: 'album', header: 'Album', render: (r, { tr, lookup }) => tr(lookup('galleryAlbums', r.albumId)?.title) || '—' },
  ],
  fields: [
    { name: 'albumId', label: 'Album', type: 'select', optionsFrom: 'galleryAlbums', required: true },
    { name: 'caption', label: 'Caption', bilingual: true },
    { name: 'src', label: 'Image file', type: 'file', accept: IMAGE_TYPES, maxMB: 3, required: true },
  ],
};

/* ---------- AcademicSection, Class, Subject (FR-028) ---------- */
export const sectionConfig = {
  id: 'academicSections',
  entity: 'academicSections',
  singular: 'Section',
  plural: 'Sections',
  searchKeys: ['name'],
  columns: [
    { key: 'name', header: 'Section', render: (r, { tr }) => tr(r.name) },
    { key: 'description', header: 'Description', render: (r, { tr }) => tr(r.description) },
  ],
  fields: [
    { name: 'name', label: 'Section name', bilingual: true, required: true },
    { name: 'description', label: 'Description', bilingual: true, type: 'textarea', rows: 3 },
  ],
};

export const classConfig = {
  id: 'classes',
  entity: 'classes',
  singular: 'Class',
  plural: 'Classes',
  hasStatus: false,
  searchKeys: ['name'],
  columns: [
    { key: 'order', header: 'Order' },
    { key: 'name', header: 'Class', render: (r, { tr }) => tr(r.name) },
    { key: 'section', header: 'Section', render: (r, { tr, lookup }) => tr(lookup('academicSections', r.sectionId)?.name) || '—' },
  ],
  fields: [
    { name: 'name', label: 'Class name', bilingual: true, required: true },
    { name: 'sectionId', label: 'Section', type: 'select', optionsFrom: 'academicSections', required: true },
    { name: 'order', label: 'Order (1–10)', type: 'number', required: true },
  ],
};

export const subjectConfig = {
  id: 'subjects',
  entity: 'subjects',
  singular: 'Subject',
  plural: 'Subjects',
  hasStatus: false,
  searchKeys: ['name'],
  columns: [
    { key: 'name', header: 'Subject', render: (r, { tr }) => tr(r.name) },
    { key: 'section', header: 'Section', render: (r, { tr, lookup }) => tr(lookup('academicSections', r.sectionId)?.name) || '—' },
  ],
  fields: [
    { name: 'name', label: 'Subject name', bilingual: true, required: true },
    { name: 'sectionId', label: 'Section', type: 'select', optionsFrom: 'academicSections', required: true },
  ],
};

/* ---------- Document: result documents (FR-030) ---------- */
const YEARS = ['2024', '2025', '2026', '2027'].map((y) => ({ value: y, label: y }));

export const resultConfig = {
  id: 'results',
  entity: 'documents',
  singular: 'Result document',
  plural: 'Result Documents',
  fr: 'FR-030',
  filter: (d) => d.kind === 'result',
  sortField: 'date',
  searchKeys: ['title'],
  defaults: () => ({ kind: 'result', date: today(), year: String(new Date().getFullYear()), file: null }),
  columns: [
    { key: 'title', header: 'Title', render: (r, { tr }) => tr(r.title) },
    { key: 'year', header: 'Year' },
    { key: 'exam', header: 'Examination', render: (r) => label(r.exam || '') },
    { key: 'class', header: 'Class', render: (r, { tr, lookup }) => tr(lookup('classes', r.classId)?.name) || '—' },
    { key: 'file', header: 'File', render: (r) => r.file?.name || '—' },
  ],
  fields: [
    { name: 'title', label: 'Title', bilingual: true, required: true },
    { name: 'year', label: 'Academic year', type: 'select', required: true, options: YEARS },
    { name: 'exam', label: 'Examination', type: 'select', required: true, options: EXAMS.map((e) => ({ value: e, label: label(e) })) },
    { name: 'classId', label: 'Class', type: 'select', optionsFrom: 'classes', required: true },
    { name: 'file', label: 'Result PDF', type: 'file', accept: ['pdf'], maxMB: 10, required: true },
  ],
};

/* ---------- Document: downloadable resources (FR-031) ---------- */
export const resourceConfig = {
  id: 'resources',
  entity: 'documents',
  singular: 'Download',
  plural: 'Downloads',
  fr: 'FR-031',
  filter: (d) => d.kind === 'resource',
  sortField: 'date',
  searchKeys: ['title'],
  defaults: () => ({ kind: 'resource', date: today(), category: 'syllabus', file: null }),
  columns: [
    { key: 'title', header: 'Title', render: (r, { tr }) => tr(r.title) },
    { key: 'category', header: 'Category', render: (r) => label(r.category || '') },
    { key: 'file', header: 'File', render: (r) => r.file?.name || '—' },
  ],
  fields: [
    { name: 'title', label: 'Title', bilingual: true, required: true },
    { name: 'category', label: 'Category', type: 'select', required: true, options: RESOURCE_CATEGORIES.map((c) => ({ value: c, label: label(c) })) },
    { name: 'file', label: 'PDF file', type: 'file', accept: ['pdf'], maxMB: 10, required: true },
  ],
};

/* ---------- Page: bilingual content (FR-032) ---------- */
export const pageConfig = {
  id: 'pages',
  entity: 'pages',
  singular: 'Page',
  plural: 'Bilingual Content',
  fr: 'FR-032',
  searchKeys: ['title', 'slug'],
  columns: [
    { key: 'title', header: 'Title', render: (r, { tr }) => tr(r.title) },
    { key: 'slug', header: 'Page key' },
    {
      key: 'languages',
      header: 'Languages',
      render: (r) => `${r.body?.en ? 'EN' : '—'} · ${r.body?.bn ? 'বাংলা' : '—'}`,
    },
  ],
  fields: [
    {
      name: 'slug',
      label: 'Page key',
      type: 'select',
      required: true,
      hint: 'Decides where the text appears on the website.',
      options: [
        { value: 'history', label: 'About / history' },
        { value: 'mission', label: 'Mission' },
        { value: 'vision', label: 'Vision' },
        { value: 'headteacher-message', label: "Headteacher's message" },
        { value: 'admission-info', label: 'Admission information' },
        { value: 'facilities', label: 'Facilities (not linked yet)' },
      ],
    },
    { name: 'title', label: 'Title', bilingual: true, required: true },
    { name: 'body', label: 'Content', bilingual: true, type: 'textarea', rows: 8, required: true },
    { name: 'author', label: 'Author line (optional)', bilingual: true },
  ],
};
