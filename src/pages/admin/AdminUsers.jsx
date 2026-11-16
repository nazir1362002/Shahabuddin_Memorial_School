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
const ASSIGNABLE = ADMIN_MODULES.filter((m) => !m.always && !m.superOnly);
const blank = { name: '', email: '', role: 'CONTENT_ADMIN', modules: [], active: true };

export default function AdminUsers() {
  const toast = useToast();
  const state = useAsync(() => api.list('admins'), []);
  const [editor, setEditor] = useState(null); // { item|null, draft }
  const [errors, setErrors] = useState({});

  const open = (item) => {
    setErrors({});
    setEditor({ item, draft: item ? { ...item } : { ...blank } });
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
    setErrors(next);
    if (Object.keys(next).length) return;
    const payload = { ...draft, modules: draft.role === 'SUPER_ADMIN' ? ['*'] : draft.modules };
    try {
      if (item) await api.update('admins', item.id, payload);
      else await api.create('admins', payload);
      toast('Saved');
      setEditor(null);
      state.reload();
    } catch {
      toast('Could not save.', 'danger');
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
            {!editor.item && <p className="muted">Password setup is handled by the backend later (invite or reset link).</p>}
          </form>
        )}
      </Modal>
    </div>
  );
}
