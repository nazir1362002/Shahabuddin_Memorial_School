
import TabbedManager from '../../components/admin/TabbedManager.jsx';
import { leadershipConfig } from './configs.jsx';

export default function LeadershipManager() {
    return (
        <TabbedManager
            title="Leadership Management"
            fr="Leadership"
            tabs={[
                {
                    id: 'leadership',
                    label: 'Leadership Members',
                    config: leadershipConfig,
                },
            ]}
        />
    );
}
