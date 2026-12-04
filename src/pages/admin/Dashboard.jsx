import { Link } from 'react-router-dom';
import { Bell, Newspaper, Users, Inbox } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useAuth } from '../../context/AuthContext.jsx';
import AdminPageHeader from '../../components/admin/AdminPageHeader.jsx';
import Card from '../../components/ui/Card.jsx';
import Table from '../../components/ui/Table.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Dashboard home: counts for notices, news, teachers and enquiries (FR-021).
// Phase 7: one call to GET /api/admin/summary. The server only includes the modules this admin may
// use (a Content Admin never triggers a 403 here) and sends recent activity to Super Admins only.
const publishedDraft = (c) => `${c.published} published · ${c.draft} draft`;

export default function Dashboard() {
  const { admin, can } = useAuth();
  const state = useAsync(() => api.getSummary(), []);

  return (
    <div>
      <AdminPageHeader title={`Welcome, ${admin.name}`} description="A summary of the website content and incoming enquiries." />
      <AsyncView state={state}>
        {(d) => {
          // Each card links to its module. A module missing from the summary is not shown.
          const cards = [
            d.notices && { key: 'notices', label: 'Notices', icon: Bell, total: d.notices.total, to: '/admin/notices', detail: publishedDraft(d.notices) },
            d.news && { key: 'news', label: 'News & events', icon: Newspaper, total: d.news.total, to: '/admin/news', detail: publishedDraft(d.news) },
            d.teachers && { key: 'teachers', label: 'Teachers & staff', icon: Users, total: d.teachers.total, to: '/admin/teachers', detail: publishedDraft(d.teachers) },
            d.enquiries && { key: 'enquiries', label: 'Enquiries', icon: Inbox, total: d.enquiries.total, to: '/admin/admission-enquiries', detail: `${d.enquiries.new} new` },
          ].filter(Boolean);
          return (
            <>
              {cards.length === 0 && <p className="muted" role="status">No modules are assigned to your account yet. Ask a Super Admin to give you access.</p>}
              <ul className="stat-cards">
                {cards.map(({ key, label, icon: Icon, total, to, detail }) => (
                  <li key={key}>
                    <Card className="stat-card">
                      <Icon size={22} aria-hidden="true" />
                      <p className="stat-card__value">{total}</p>
                      <p className="stat-card__label">{can(key) ? <Link to={to}>{label}</Link> : label}</p>
                      <p className="muted">{detail}</p>
                    </Card>
                  </li>
                ))}
              </ul>

              {admin.role === 'SUPER_ADMIN' && d.recentActivity && (
                <section className="dash-section">
                  <h2 className="dash-section__title">Recent activity</h2>
                  <Table
                    caption="Recent activity"
                    rows={d.recentActivity}
                    columns={[
                      { key: 'action', header: 'Action', render: (l) => <Badge>{l.action}</Badge> },
                      { key: 'entityType', header: 'Entity' },
                      { key: 'admin', header: 'Admin' },
                      { key: 'timestamp', header: 'When', render: (l) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(l.timestamp)) },
                    ]}
                  />
                  <p><Link to="/admin/activity-logs">View all activity</Link></p>
                </section>
              )}
            </>
          );
        }}
      </AsyncView>
    </div>
  );
}
