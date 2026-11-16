import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import AdminPageHeader from '../../components/admin/AdminPageHeader.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Table from '../../components/ui/Table.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Read-only audit trail: action, entityType, entityId, admin, timestamp (FR-034).
const ACTION_TONE = { CREATE: 'info', UPDATE: 'neutral', PUBLISH: 'success', UNPUBLISH: 'warning', DELETE: 'danger', UPLOAD: 'info', LOGIN: 'neutral' };

export default function ActivityLogs() {
  const [entityType, setEntityType] = useState('');
  const [query, setQuery] = useState('');
  const state = useAsync(() => api.list('auditLogs'), []);

  return (
    <div>
      <AdminPageHeader title="Activity Logs" fr="FR-034" description="A read-only record of important changes made in the dashboard." />
      <AsyncView state={state} isEmpty={(d) => d.length === 0} emptyTitle="No activity recorded yet">
        {(logs) => {
          const types = [...new Set(logs.map((l) => l.entityType))].sort();
          const shown = logs
            .filter((l) => (!entityType || l.entityType === entityType) && (!query || l.admin.toLowerCase().includes(query.toLowerCase()) || l.entityId.toLowerCase().includes(query.toLowerCase())))
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          return (
            <>
              <div className="admin-toolbar">
                <FormField label="Search admin or ID" name="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
                <FormField label="Entity type" name="type" type="select" value={entityType} onChange={(e) => setEntityType(e.target.value)} options={types.map((t) => ({ value: t, label: t }))} placeholder="All" />
              </div>
              {shown.length === 0 ? (
                <p className="muted" role="status">No log entries match.</p>
              ) : (
                <Table
                  caption="Activity logs"
                  rows={shown}
                  columns={[
                    { key: 'timestamp', header: 'When', render: (l) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(l.timestamp)) },
                    { key: 'action', header: 'Action', render: (l) => <Badge tone={ACTION_TONE[l.action] || 'neutral'}>{l.action}</Badge> },
                    { key: 'entityType', header: 'Entity type' },
                    { key: 'entityId', header: 'Entity ID' },
                    { key: 'admin', header: 'Admin' },
                  ]}
                />
              )}
            </>
          );
        }}
      </AsyncView>
    </div>
  );
}
