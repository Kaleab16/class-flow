import {
  Activity,
  Award,
  CheckSquare,
  GitBranch,
  Inbox,
  Megaphone,
  RefreshCw,
  Vote,
} from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import type { NavDestination } from '../../components/shell/AppShell.tsx';
import { RepDriftSync } from './RepDriftSync.tsx';
import { RepRequestsInbox } from './RepRequestsInbox.tsx';
import { RepAnnouncements } from './RepAnnouncements.tsx';
import { RepPollsTools } from './RepPollsTools.tsx';
import { RepSharedTasks } from './RepSharedTasks.tsx';
import { FlowCoordinatorPanel } from './RepFlowCoordinator.tsx';
import { RepContributionActivity } from './RepContributionActivity.tsx';
import { LearningWorkspaceView } from '../student/StudentDevelopment.tsx';

export const REP_DESTINATIONS: NavDestination[] = [
  { id: 'drift_sync', label: 'DRIFT Sync', shortLabel: 'DRIFT', icon: RefreshCw },
  { id: 'student_requests', label: 'Student Requests', shortLabel: 'Inbox', icon: Inbox },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone },
  { id: 'shared_tasks', label: 'Shared Tasks', shortLabel: 'Tasks', icon: CheckSquare },
  { id: 'polls_tools', label: 'Polls & Tools', shortLabel: 'Polls', icon: Vote },
  { id: 'flow_coordinator', label: 'Flow Coordinator', shortLabel: 'Flow', icon: GitBranch },
  { id: 'contributions', label: 'Contribution Activity', shortLabel: 'Activity', icon: Activity },
  { id: 'leadership', label: 'Leadership Development', shortLabel: 'Lead', icon: Award },
];

export function RepresentativeWorkspace({
  user,
  offerings,
  activeTab,
}: {
  user: SessionUser;
  offerings: Array<{ id: string; courseCode: string; courseTitle: string }>;
  activeTab: string;
}) {
  switch (activeTab) {
    case 'student_requests':
      return <RepRequestsInbox />;
    case 'announcements':
      return <RepAnnouncements offerings={offerings} />;
    case 'polls_tools':
      return <RepPollsTools />;
    case 'shared_tasks':
      return <RepSharedTasks />;
    case 'flow_coordinator':
      return <FlowCoordinatorPanel endpoint="/api/rep/flow" allowRepApply />;
    case 'contributions':
      return <RepContributionActivity />;
    case 'leadership':
      return (
        <LearningWorkspaceView
          endpoint="/api/rep/leadership"
          title="Leadership Development"
          subtitle="Practical representative coordination scenarios, triage ethics, and dual-rep stewardship."
        />
      );
    case 'drift_sync':
    default:
      return <RepDriftSync user={user} />;
  }
}
