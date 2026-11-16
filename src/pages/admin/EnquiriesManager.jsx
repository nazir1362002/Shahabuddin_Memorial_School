import { useState } from 'react';
import { Eye } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import AdminPageHeader from '../../components/admin/AdminPageHeader.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Table from '../../components/ui/Table.jsx';
import Modal from '../../components/ui/Modal.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import { StatusBadge } from '../../components/ui/Badge.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Admission enquiries (FR-029) and contact messages, with a New / Reviewed / Closed status.
const STATUSES = ['NEW', 'REVIEWED', 'CLOSED'];
const STATUS_OPTIONS = [{ value: 'NEW', label: 'New' }, { value: 'REVIEWED', label: 'Reviewed' }, { value: 'CLOSED', label: 'Closed' }];

function EnquiryList({ entity }) {
  const { tr } = useI18n();
  const toast = useToast();
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(null);
  const isAdmission = entity === 'admissionEnquiries';

  const state = useAsync(async () => {
    const [rows, classes] = await Promise.all([api.list(entity), api.list('classes')]);
    return { rows: rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), classes };
  }, [entity]);

  const when = (iso) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

  const changeStatus = async (row, status) => {
    try {
      await api.update(entity, row.id, { status });
      toast(`Marked as ${status.toLowerCase()}`);
      state.reload();
    } catch {
      toast('Could not update status.', 'danger');
    }
  };

  return (
    <>
      <div className="admin-toolbar">
        <FormField label="Status" name="status" type="select" value={filter} onChange={(e) => setFilter(e.target.value)} options={STATUS_OPTIONS} placeholder="All" />
      </div>
      <AsyncView state={state} isEmpty={(d) => d.rows.length === 0} emptyTitle="No enquiries yet" emptyText="New submissions from the website will appear here.">
        {({ rows, classes }) => {
          const className = (id) => tr(classes.find((c) => c.id === id)?.name) || '—';
          const shown = rows.filter((r) => !filter || r.status === filter);
          if (shown.length === 0) return <p className="muted" role="status">No enquiries with this status.</p>;
          const columns = isAdmission
            ? [
                { key: 'name', header: 'Student', render: (r) => <><strong>{r.name}</strong><br /><span className="muted">Guardian: {r.guardianName}</span></> },
                { key: 'class', header: 'Class applied', render: (r) => className(r.classApplied) },
                { key: 'contact', header: 'Contact', render: (r) => <>{r.phone}<br /><span className="muted">{r.email || '—'}</span></> },
              ]
            : [
                { key: 'name', header: 'From', render: (r) => <><strong>{r.name}</strong><br /><span className="muted">{r.email}</span></> },
                { key: 'subject', header: 'Subject' },
              ];
          return (
            <Table
              caption={isAdmission ? 'Admission enquiries' : 'Contact messages'}
              rows={shown}
              columns={[
                ...columns,
                { key: 'createdAt', header: 'Received', render: (r) => when(r.createdAt) },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <div className="status-cell">
                      <StatusBadge status={r.status} />
                      <select className="inline-select" aria-label={`Change status for ${r.name}`} value={r.status} onChange={(e) => changeStatus(r, e.target.value)}>
                        {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
                      </select>
                    </div>
                  ),
                },
                {
                  key: 'view',
                  header: 'View',
                  className: 'col-actions',
                  render: (r) => (
                    <button type="button" className="icon-btn" aria-label={`View message from ${r.name}`} onClick={() => setOpen(r)}>
                      <Eye size={16} aria-hidden="true" />
                    </button>
                  ),
                },
              ]}
            />
          );
        }}
      </AsyncView>

      <Modal open={!!open} onClose={() => setOpen(null)} title={isAdmission ? 'Admission enquiry' : 'Contact message'} footer={<Button variant="ghost" onClick={() => setOpen(null)}>Close</Button>}>
        {open && (
          <dl className="detail-list">
            <div><dt>Name</dt><dd>{open.name}</dd></div>
            {isAdmission && <div><dt>Guardian</dt><dd>{open.guardianName}</dd></div>}
            <div><dt>Phone</dt><dd>{open.phone || '—'}</dd></div>
            <div><dt>Email</dt><dd>{open.email || '—'}</dd></div>
            {isAdmission ? <div><dt>Class applied</dt><dd>{tr(state.data?.classes.find((c) => c.id === open.classApplied)?.name) || '—'}</dd></div> : <div><dt>Subject</dt><dd>{open.subject}</dd></div>}
            <div><dt>Message</dt><dd>{open.message || '—'}</dd></div>
            <div><dt>Received</dt><dd>{when(open.createdAt)}</dd></div>
          </dl>
        )}
      </Modal>
    </>
  );
}

export default function EnquiriesManager() {
  const [tab, setTab] = useState('admissionEnquiries');
  return (
    <div>
      <AdminPageHeader title="Enquiries" fr="FR-029" description="Review admission enquiries and contact messages sent from the website." />
      <Tabs
        variant="line"
        label="Enquiry type"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'admissionEnquiries', label: 'Admission enquiries' },
          { id: 'contactMessages', label: 'Contact messages' },
        ]}
      />
      <EnquiryList key={tab} entity={tab} />
    </div>
  );
}
