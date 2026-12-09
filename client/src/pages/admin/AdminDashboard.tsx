import type { User } from '../../api';
import DashShell from '../DashShell';
import Settings from '../Settings';
import Timetable from '../Timetable';
import { useHashTab } from '../useHashTab';
import AdminOverview from './AdminOverview';
import Monitoring from './Monitoring';
import Users from './Users';
import Classes from './Classes';
import AdminExams from '../erp/AdminExams';
import AdminFees from '../erp/AdminFees';
import { AdminGrievances } from '../erp/Grievances';
import Notices from '../erp/Notices';
import { AdminPlacement } from '../erp/Placement';
import './admin.css';

const TABS = [
  { id: 'overview', label: 'Overview', icon: '◆' },
  { id: 'monitoring', label: 'Monitoring', icon: '▲' },
  { id: 'users', label: 'Users', icon: '☺' },
  { id: 'classes', label: 'Classes', icon: '▦' },
  { id: 'timetable', label: 'Timetable', icon: '▤' },
  { id: 'fees', label: 'Fees', icon: '₹' },
  { id: 'exams', label: 'Exams', icon: '★' },
  { id: 'notices', label: 'Notices', icon: '✉' },
  { id: 'grievances', label: 'Grievances', icon: '!' },
  { id: 'placement', label: 'Placement', icon: '↗' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

export default function AdminDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const tab = useHashTab(TABS.map((t) => t.id));
  return (
    <DashShell user={user} onLogout={onLogout} tabs={TABS} active={tab}>
      {tab === 'overview' ? (
        <AdminOverview />
      ) : tab === 'monitoring' ? (
        <Monitoring />
      ) : tab === 'users' ? (
        <Users />
      ) : tab === 'classes' ? (
        <Classes />
      ) : tab === 'timetable' ? (
        <Timetable role="admin" />
      ) : tab === 'fees' ? (
        <AdminFees />
      ) : tab === 'exams' ? (
        <AdminExams />
      ) : tab === 'notices' ? (
        <Notices />
      ) : tab === 'grievances' ? (
        <AdminGrievances />
      ) : tab === 'placement' ? (
        <AdminPlacement />
      ) : (
        <Settings user={user} />
      )}
    </DashShell>
  );
}
