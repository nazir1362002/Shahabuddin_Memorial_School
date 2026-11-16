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
const count = (rows, status) => rows.filter((r) => r.status === status).length;

export default function Dashboard() {
  const { admin, can } = useAuth();
  const state = useAsync(async () => {
    const [notices, news, events, teachers, enquiries, contact, logs] = await Promise.all([
      api.list('notices'), api.list('news'), api.list('events'), api.list('teachers'),
      api.list('admissionEnquiries'), api.list('contactMessages'), api.list('auditLogs'),
    ]);
    return { notices, news: [...news, ...events], teachers, enquiries, contact, logs: logs.slice(0, 5) };
  }, []);

  return (
    <div>
      <AdminPageHeader title={`Welcome, ${admin.name}`} description="A summary of the website content and incoming enquiries." />
      <AsyncView state={state}>
        {(d) => {
          // Each card links to its module; modules the admin cannot use are not linked.
          const cards = [
            { key: 'notices', label: 'Notices', icon: Bell, total: d.notices.length, to: '/admin/notices', detail: `${count(d.notices, 'PUBLISHED')} published · ${count(d.notices, 'DRAFT')} draft` },
            { key: 'news', label: 'News & events', icon: Newspaper, total: d.news.length, to: '/admin/news', detail: `${count(d.news, 'PUBLISHED')} published · ${count(d.news, 'DRAFT')} draft` },
            { key: 'teachers', label: 'Teachers & staff', icon: Users, total: d.teachers.length, to: '/admin/teachers', detail: `${count(d.teachers, 'PUBLISHED')} published · ${count(d.teachers, 'DRAFT')} draft` },
            { key: 'enquiries', label: 'Enquiries', icon: Inbox, total: d.enquiries.length + d.contact.length, to: '/admin/admission-enquiries', detail: `${[...d.enquiries, ...d.contact].filter((e) => e.status === 'NEW').length} new` },
          ];
          return (
            <>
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

              {admin.role === 'SUPER_ADMIN' && (
                <section className="dash-section">
                  <h2 className="dash-section__title">Recent activity</h2>
                  <Table
                    caption="Recent activity"
                    rows={d.logs}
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
