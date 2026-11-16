import TabbedManager from '../../components/admin/TabbedManager.jsx';
import { newsConfig, eventConfig } from './configs.jsx';

// News and Events, each with draft / publish (FR-026, FR-035).
export default function NewsEventsManager() {
  return (
    <TabbedManager
      title="News & Events"
      fr="FR-026 · FR-035"
      tabs={[
        { id: 'news', label: 'News', config: newsConfig },
        { id: 'events', label: 'Events', config: eventConfig },
      ]}
    />
  );
}
