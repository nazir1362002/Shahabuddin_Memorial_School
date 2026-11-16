import { useState } from 'react';
import Tabs from '../ui/Tabs.jsx';
import AdminPageHeader from './AdminPageHeader.jsx';
import CrudManager from './CrudManager.jsx';

// One screen that groups several related CrudManagers (e.g. News | Events).
// tabs = [{ id, label, config }]
export default function TabbedManager({ title, fr, tabs }) {
  const [active, setActive] = useState(tabs[0].id);
  const current = tabs.find((t) => t.id === active);
  return (
    <div>
      <AdminPageHeader title={title} fr={fr} />
      <Tabs variant="line" label={title} active={active} onChange={setActive} tabs={tabs.map(({ id, label }) => ({ id, label }))} />
      {/* key remounts the manager so each tab loads its own data */}
      <CrudManager key={current.config.id} config={current.config} hideHeader />
    </div>
  );
}
