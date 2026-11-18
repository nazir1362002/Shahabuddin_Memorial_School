import TabbedManager from '../../components/admin/TabbedManager.jsx';
import {
    achievementConfig,
    academicPerformanceConfig,
} from './configs.jsx';

export default function SchoolStatisticsManager() {
    return (
        <TabbedManager
            title="School Statistics"
            fr="School achievements and examination performance"
            tabs={[
                {
                    id: 'achievements',
                    label: 'Achievements',
                    config: achievementConfig,
                },
                {
                    id: 'performance',
                    label: 'Academic Performance',
                    config: academicPerformanceConfig,
                },
            ]}
        />
    );
}