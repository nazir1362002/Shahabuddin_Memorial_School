import { useState } from 'react';
import { Plus, Pencil, Trash2, Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import { api, fieldErrorsOf } from '../../api/client.js';
import { UPLOAD_CONTEXTS } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { matchesText } from '../../utils/format.js';
import { sanitize } from '../../utils/validators.js';
import AdminPageHeader from './AdminPageHeader.jsx';
import BilingualField from './BilingualField.jsx';
import Table from '../ui/Table.jsx';
import Modal from '../ui/Modal.jsx';
import FormField from '../ui/FormField.jsx';
import FileInput from '../ui/FileInput.jsx';
import Button from '../ui/Button.jsx';
import { StatusBadge } from '../ui/Badge.jsx';
import { AsyncView } from '../ui/StateBlock.jsx';

/**
 * Generic list + create/edit manager used by most admin modules.
 *
 * config = {
 *   id, entity, singular, plural, fr,
 *   hasStatus (default true)  → DRAFT / PUBLISHED workflow (FR-035)
 *   filter(row), sortField, searchKeys[],
 *   defaults() → initial values for a new item,
 *   columns: [{ key, header, render?(row, ctx) }],
 *   fields:  [{ name, label, type, bilingual, required, options, optionsFrom, accept, maxMB, rows, hint }]
 * }
 * Publishing requires both Bangla and English for every required bilingual field (SRS §4.3).
 *
 * Phase 7: the server repeats every rule. Its field errors (400 / 422 with details[].field + code)
 * are shown next to the same fields as the local checks (see serverErrors below), and file fields
 * upload through FileInput using UPLOAD_CONTEXTS[`${entity}.${field}`].
 */

// 'title.bn' stays as it is (BilingualField reads title.en / title.bn); 'file.url' -> 'file'.
function serverErrors(err) {
  const out = {};
  Object.entries(fieldErrorsOf(err)).forEach(([key, code]) => {
    const [name, sub] = key.split('.');
    out[sub === 'en' || sub === 'bn' ? key : name] = code;
  });
  return out;
}

// One short sentence for an error that is not tied to a field.
function describe(err, fallback) {
  if (err?.status === 0) return 'Could not reach the server. Check your connection.';
  if (err?.status === 403) return 'Your account does not have access to this.';
  if (err?.status === 404) return 'This item no longer exists.';
  if (err?.status === 409) return 'This item is still used elsewhere, so it cannot be removed.';
  if (err?.status === 429) return 'Too many requests. Please wait a moment.';
  return fallback;
}
export default function CrudManager({ config, hideHeader = false }) {
  const { id, entity, singular, plural, fr, hasStatus = true, filter, sortField, searchKeys = [], columns, fields } = config;
  const { tr, fmtDate } = useI18n();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editor, setEditor] = useState(null); // { item|null, draft }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const lookupEntities = [...new Set(fields.filter((f) => f.optionsFrom).map((f) => f.optionsFrom))];

  const state = useAsync(async () => {
    const [rows, ...lists] = await Promise.all([api.list(entity), ...lookupEntities.map((e) => api.list(e))]);
    return {
      rows: filter ? rows.filter(filter) : rows,
      lookups: Object.fromEntries(lookupEntities.map((e, i) => [e, lists[i]])),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /* ---------- helpers ---------- */

  const ctxFor = (lookups) => ({ tr, fmtDate, lookup: (e, itemId) => lookups[e]?.find((x) => x.id === itemId) });

  const optionsFor = (field, lookups) => {
    if (field.options) return field.options;
    return (lookups[field.optionsFrom] || []).map((x) => ({ value: x.id, label: tr(x.name || x.title) }));
  };

  const blankDraft = () => {
    const base = Object.fromEntries(fields.map((f) => [f.name, f.bilingual ? { en: '', bn: '' } : f.type === 'file' ? null : '']));
    return { ...base, ...(config.defaults ? config.defaults() : {}), ...(hasStatus ? { status: 'DRAFT' } : {}) };
  };

  const openCreate = () => {
    setErrors({});
    setEditor({ item: null, draft: blankDraft() });
  };
  const openEdit = (row) => {
    setErrors({});
    setEditor({ item: row, draft: { ...row } });
  };
  const closeEditor = () => setEditor(null);

  const setValue = (name, value) => {
    setEditor((e) => ({ ...e, draft: { ...e.draft, [name]: value } }));
    setErrors((errs) => {
      const next = { ...errs };
      delete next[name];
      delete next[`${name}.en`];
      delete next[`${name}.bn`];
      return next;
    });
  };

  // Which required bilingual fields lack a language? (used before publishing)
  const missingLanguage = (draft) =>
    fields.some((f) => f.bilingual && f.required && (!draft[f.name]?.en?.trim() || !draft[f.name]?.bn?.trim()));

  const validate = (draft, publish) => {
    const next = {};
    fields.forEach((f) => {
      const v = draft[f.name];
      if (!f.required) return;
      if (f.bilingual) {
        const en = v?.en?.trim();
        const bn = v?.bn?.trim();
        if (publish) {
          if (!en) next[`${f.name}.en`] = 'bothLanguages';
          if (!bn) next[`${f.name}.bn`] = 'bothLanguages';
        } else if (!en && !bn) {
          next[`${f.name}.en`] = 'required';
        }
      } else if (v === '' || v == null || (f.type === 'file' && !(typeof v === 'string' ? v : v.url))) {
        next[f.name] = 'required';
      }
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  /* ---------- actions ---------- */

  const save = async (status) => {
    const { item, draft } = editor;
    const publish = status === 'PUBLISHED';
    if (!validate(draft, publish)) return;

    // Strip angle brackets from every text value before sending (NFR-006).
    const clean = Object.fromEntries(
      Object.entries(draft).map(([k, v]) => {
        if (typeof v === 'string') return [k, sanitize(v)];
        if (v && typeof v === 'object' && 'en' in v) return [k, { en: sanitize(v.en), bn: sanitize(v.bn) }];
        return [k, v];
      })
    );
    const payload = hasStatus ? { ...clean, status } : clean;

    setSaving(true);
    try {
      if (item) await api.update(entity, item.id, payload);
      else await api.create(entity, payload);
      toast(hasStatus ? (publish ? 'Published' : 'Saved as draft') : 'Saved');
      closeEditor();
      state.reload();
    } catch (err) {
      const fields = serverErrors(err);
      if (Object.keys(fields).length) {
        setErrors(fields); // the same inline messages as the local checks
        toast(err.status === 422 ? 'Add both Bangla and English before publishing.' : 'Please fix the highlighted fields.', 'danger');
      } else {
        toast(describe(err, 'Could not save. Please try again.'), 'danger');
        if (err?.status === 404) state.reload();
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (row) => {
    const publish = row.status !== 'PUBLISHED';
    if (publish && missingLanguage(row)) {
      toast('Add both Bangla and English before publishing.', 'danger');
      openEdit(row);
      return;
    }
    try {
      await api.update(entity, row.id, { status: publish ? 'PUBLISHED' : 'DRAFT' });
      toast(publish ? 'Published' : 'Unpublished');
      state.reload();
    } catch (err) {
      if (err?.status === 422) {
        toast('Add both Bangla and English before publishing.', 'danger');
        openEdit(row);
        setErrors(serverErrors(err)); // after openEdit, which clears the errors
        return;
      }
      toast(describe(err, 'Could not change status.'), 'danger');
    }
  };

  const confirmDelete = async () => {
    try {
      await api.remove(entity, toDelete.id);
      toast('Deleted');
      setToDelete(null);
      state.reload();
    } catch (err) {
      toast(describe(err, 'Could not delete.'), 'danger');
      if (err?.status === 404) {
        setToDelete(null);
        state.reload();
      }
    }
  };

  /* ---------- rendering ---------- */

  const renderField = (f, lookups) => {
    const draft = editor.draft;
    if (f.bilingual)
      return (
        <BilingualField
          key={f.name}
          label={f.label}
          name={f.name}
          type={f.type === 'textarea' ? 'textarea' : 'text'}
          rows={f.rows}
          required={f.required}
          value={draft[f.name]}
          onChange={(v) => setValue(f.name, v)}
          errors={{ en: errors[`${f.name}.en`], bn: errors[`${f.name}.bn`] }}
        />
      );
    if (f.type === 'file') {
      // Image fields store just the URL (public pages use it as <img src>);
      // documents keep { name, url, size } so the file name and size can be shown.
      const imageOnly = f.accept.every((a) => ['jpg', 'jpeg', 'png', 'webp'].includes(a));
      return (
        <FileInput
          key={f.name}
          label={f.label}
          accept={f.accept}
          maxMB={f.maxMB}
          context={UPLOAD_CONTEXTS[`${entity}.${f.name}`]}
          required={f.required}
          value={draft[f.name]}
          onChange={(v) => setValue(f.name, imageOnly ? v.url : v)}
          error={errors[f.name]}
        />
      );
    }
    const isSelect = f.type === 'select';
    return (
      <FormField
        key={f.name}
        label={f.label}
        name={f.name}
        type={f.type || 'text'}
        rows={f.rows}
        required={f.required}
        hint={f.hint}
        options={isSelect ? optionsFor(f, lookups) : undefined}
        placeholder={isSelect ? 'Select…' : undefined}
        value={draft[f.name]}
        onChange={(e) => setValue(f.name, e.target.value)}
        error={errors[f.name]}
      />
    );
  };

  const buildColumns = (lookups) => {
    const ctx = ctxFor(lookups);
    const cols = columns.map((c) => ({ ...c, render: c.render ? (row) => c.render(row, ctx) : undefined }));
    if (hasStatus) cols.push({ key: '_status', header: 'Status', render: (row) => <StatusBadge status={row.status} /> });
    cols.push({
      key: '_actions',
      header: 'Actions',
      className: 'col-actions',
      render: (row) => (
        <div className="row-actions">
          <button type="button" className="icon-btn" onClick={() => openEdit(row)} aria-label={`Edit ${singular}`} title="Edit">
            <Pencil size={16} aria-hidden="true" />
          </button>
          {hasStatus && (
            <button type="button" className="icon-btn" onClick={() => toggleStatus(row)} aria-label={row.status === 'PUBLISHED' ? `Unpublish ${singular}` : `Publish ${singular}`} title={row.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}>
              {row.status === 'PUBLISHED' ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          )}
          <button type="button" className="icon-btn icon-btn--danger" onClick={() => setToDelete(row)} aria-label={`Delete ${singular}`} title="Delete">
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      ),
    });
    return cols;
  };

  const editing = editor?.item;
  const isPublishedItem = editing?.status === 'PUBLISHED';

  return (
    <div>
      {!hideHeader && <AdminPageHeader title={plural} fr={fr} />}


      <div className="admin-toolbar">
        <div className="admin-toolbar__search">
          <FormField
            label="Search"
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${plural.toLowerCase()}…`}
          />
        </div>

        <Button
          icon={SlidersHorizontal}
          variant="outline"
          onClick={() => setFiltersOpen((prev) => !prev)}
        >
          Filters
        </Button>

        <Button
          icon={Plus}
          onClick={openCreate}
          className="admin-toolbar__new"
        >
          New {singular}
        </Button>
      </div>

      {filtersOpen && (
        <div className="admin-filter-panel">
          {hasStatus && (
            <FormField
              label="Status"
              name="status"
              type="select"
              value={statusFilter === 'all' ? '' : statusFilter}
              onChange={(e) => setStatusFilter(e.target.value || 'all')}
              options={[
                { value: 'DRAFT', label: 'Draft' },
                { value: 'PUBLISHED', label: 'Published' },
              ]}
              placeholder="All statuses"
            />
          )}

          <Button
            variant="ghost"
            onClick={() => {
              setStatusFilter('all');
              setQuery('');
            }}
          >
            Clear Filters
          </Button>
        </div>
      )}

      <AsyncView
        state={state}
        isEmpty={(d) => d.rows.length === 0}
        emptyTitle={`No ${plural.toLowerCase()} yet`}
        emptyText={`Create the first ${singular.toLowerCase()} to get started.`}
        emptyAction={<Button icon={Plus} onClick={openCreate}>New {singular}</Button>}
      >
        {({ rows, lookups }) => {
          let shown = rows.filter((r) => (statusFilter === 'all' || r.status === statusFilter) && matchesText(query, ...searchKeys.map((k) => r[k])));
          if (sortField) shown = [...shown].sort((a, b) => new Date(b[sortField]) - new Date(a[sortField]));
          return shown.length === 0 ? (
            <p className="muted" role="status">No matches for the current filters.</p>
          ) : (
            <Table caption={plural} rows={shown} columns={buildColumns(lookups)} />
          );
        }}
      </AsyncView>

      {/* Create / edit */}
      <Modal
        open={!!editor}
        onClose={closeEditor}
        size="lg"
        title={editing ? `Edit ${singular}` : `New ${singular}`}
        footer={
          <>
            <Button variant="ghost" onClick={closeEditor}>Cancel</Button>
            {hasStatus ? (
              <>
                <Button variant="outline" disabled={saving} onClick={() => save('DRAFT')}>
                  {isPublishedItem ? 'Unpublish & save as draft' : 'Save as draft'}
                </Button>
                <Button disabled={saving} onClick={() => save('PUBLISHED')}>
                  {isPublishedItem ? 'Save changes' : 'Publish'}
                </Button>
              </>
            ) : (
              <Button disabled={saving} onClick={() => save()}>Save</Button>
            )}
          </>
        }
      >
        {editor && state.data && (
          <form onSubmit={(e) => e.preventDefault()} noValidate>
            {hasStatus && (
              <p className="editor-status">
                Current status: <StatusBadge status={editor.draft.status || 'DRAFT'} />
                {editor.draft.status !== 'PUBLISHED' && <span className="muted"> · Publishing needs Bangla and English text.</span>}
              </p>
            )}
            {fields.map((f) => renderField(f, state.data.lookups))}
          </form>
        )}
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        size="sm"
        title={`Delete ${singular}?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="danger" onClick={confirmDelete}>Delete</Button>
          </>
        }
      >
        <p>This permanently removes the {singular.toLowerCase()} from the website. This cannot be undone.</p>
      </Modal>
    </div>
  );
}
