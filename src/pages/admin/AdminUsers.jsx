import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useToast } from '../../context/ToastContext.jsx';
import { required, email as emailRule } from '../../utils/validators.js';
import AdminPageHeader from '../../components/admin/AdminPageHeader.jsx';
import Table from '../../components/ui/Table.jsx';
import Modal from '../../components/ui/Modal.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import { ADMIN_MODULES } from './modules.js';

// Admin users and roles (FR-022, FR-023). Super Admin only.
// Two roles: SUPER_ADMIN (everything) and CONTENT_ADMIN (assigned modules only).
//
// Phase 2 change: no e-mail is sent (no SMTP), so the Super Admin chooses a TEMPORARY password
// for a new account and can set a new one later ("Reset password"). The person must change it
// at their first sign-in. The temporary password is never shown again and never stored in the UI.
const ASSIGNABLE = ADMIN_MODULES.filter((m) => !m.always && !m.superOnly);
const MIN_PASSWORD = 10; // same minimum the backend enforces
const blank = { name: '', email: '', role: 'CONTENT_ADMIN', modules: [], active: true };

// Messages for the codes the backend can return for this form. FormField shows a string as-is
// when there is no "validation.<code>" translation, so these read correctly in the dialog.
const MESSAGES = {
  passwordTooShort: `Use at least ${MIN_PASSWORD} characters.`,
  duplicate: 'An admin with this email already exists.',
  invalidModule: 'One of the selected modules is not valid.',
};
const explain = (code) => MESSAGES[code] || code;

// Backend field errors ({ error: { details: [{ field, code }] } }) -> { field: message }.
function fromServer(err) {
  const details = err?.details || err?.body?.error?.details;
  if (!Array.isArray(details)) return null;
  const out = {};
  details.forEach((d) => {
    out[d.field] = explain(d.code);
  });
  return out;
}

export default function AdminUsers() {
  const toast = useToast();
  const state = useAsync(() => api.list('admins'), []);
  const [editor, setEditor] = useState(null); // { item|null, draft }
  const [errors, setErrors] = useState({});
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState('');

  const open = (item) => {
    setErrors({});
    setResetPassword('');
    setResetError('');
    setEditor({ item, draft: item ? { ...item } : { ...blank, password: '' } });
  };
  const set = (name, value) => setEditor((e) => ({ ...e, draft: { ...e.draft, [name]: value } }));
  const toggleModule = (key) =>
    set('modules', editor.draft.modules.includes(key) ? editor.draft.modules.filter((k) => k !== key) : [...editor.draft.modules, key]);

  const save = async () => {
    const { draft, item } = editor;
    const next = {};
    if (required(draft.name)) next.name = 'required';
    const emailError = required(draft.email) || emailRule(draft.email);
    if (emailError) next.email = emailError;
    if (!item) {
      if (required(draft.password)) next.password = 'required';
      else if (draft.password.length < MIN_PASSWORD) next.password = explain('passwordTooShort');
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    const payload = { ...draft, modules: draft.role === 'SUPER_ADMIN' ? ['*'] : draft.modules };
    if (item) delete payload.password; // passwords change only through "Reset password"
    try {
      if (item) await api.update('admins', item.id, payload);
      else await api.create('admins', payload);
      toast('Saved');
      setEditor(null);
      state.reload();
    } catch (err) {
      const fieldErrors = fromServer(err);
      if (fieldErrors) setErrors(fieldErrors);
      toast('Could not save.', 'danger');
    }
  };

  const doReset = async () => {
    if (resetPassword.length < MIN_PASSWORD) {
      setResetError(explain('passwordTooShort'));
      return;
    }
    setResetError('');
    try {
      await api.resetAdminPassword(editor.item.id, resetPassword);
      setResetPassword('');
      toast('Password reset. Tell the person their temporary password; they must change it at next sign-in.');
    } catch (err) {
      setResetError(fromServer(err)?.password || 'Could not reset the password.');
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Admin Users & Roles"
        fr="FR-022 · FR-023"
        description="Accounts are created here only; there is no public sign-up."
        action={<Button icon={Plus} onClick={() => open(null)}>New admin</Button>}
      />
      <AsyncView state={state} isEmpty={(d) => d.length === 0} emptyTitle="No admin accounts">
        {(rows) => (
          <Table
            caption="Admin users"
            rows={rows}
            columns={[
              { key: 'name', header: 'Name', render: (r) => <><strong>{r.name}</strong><br /><span className="muted">{r.email}</span></> },
              { key: 'role', header: 'Role', render: (r) => <Badge tone={r.role === 'SUPER_ADMIN' ? 'danger' : 'info'}>{r.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Content Admin'}</Badge> },
              {
                key: 'modules',
                header: 'Modules',
                render: (r) => (r.role === 'SUPER_ADMIN' ? 'All modules' : r.modules.map((k) => ADMIN_MODULES.find((m) => m.key === k)?.label || k).join(', ') || 'None assigned'),
              },
              { key: 'active', header: 'Account', render: (r) => <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge> },
              {
                key: 'actions',
                header: 'Actions',
                className: 'col-actions',
                render: (r) => (
                  <button type="button" className="icon-btn" aria-label={`Edit ${r.name}`} onClick={() => open(r)}>
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                ),
              },
            ]}
          />
        )}
      </AsyncView>

      <Modal
        open={!!editor}
        onClose={() => setEditor(null)}
        title={editor?.item ? 'Edit admin' : 'New admin'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditor(null)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </>
        }
      >
        {editor && (
          <form onSubmit={(e) => e.preventDefault()} noValidate>
            <FormField label="Full name" required value={editor.draft.name} onChange={(e) => set('name', e.target.value)} error={errors.name} />
            <FormField label="Email" type="email" required value={editor.draft.email} onChange={(e) => set('email', e.target.value)} error={errors.email} />
            <FormField
              label="Role"
              type="select"
              value={editor.draft.role}
              onChange={(e) => set('role', e.target.value)}
              options={[{ value: 'CONTENT_ADMIN', label: 'Content Admin' }, { value: 'SUPER_ADMIN', label: 'Super Admin' }]}
            />
            {editor.draft.role === 'CONTENT_ADMIN' ? (
              <fieldset className="module-picker">
                <legend>Assigned modules</legend>
                {ASSIGNABLE.map((m) => (
                  <label key={m.key} className="check">
                    <input type="checkbox" checked={editor.draft.modules.includes(m.key)} onChange={() => toggleModule(m.key)} /> {m.label}
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="muted">Super Admins can use every module, including settings, logs and users.</p>
            )}
            <label className="check">
              <input type="checkbox" checked={editor.draft.active} onChange={(e) => set('active', e.target.checked)} /> Account is active
            </label>

            {!editor.item && (
              <FormField
                label="Temporary password"
                type="password"
                required
                autoComplete="new-password"
                value={editor.draft.password}
                onChange={(e) => set('password', e.target.value)}
                error={errors.password}
                hint={`At least ${MIN_PASSWORD} characters. Tell the person directly; they must change it at their first sign-in.`}
              />
            )}

            {editor.item && (
              <fieldset className="module-picker">
                <legend>Reset password</legend>
                <FormField
                  label="New temporary password"
                  type="password"
                  autoComplete="new-password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  error={resetError}
                  hint="Signs this person out everywhere and forces a password change at next sign-in."
                />
                <Button variant="ghost" onClick={doReset}>Reset password</Button>
              </fieldset>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
