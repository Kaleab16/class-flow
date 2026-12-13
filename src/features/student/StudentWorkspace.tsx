import { BookOpen, LayoutDashboard, Megaphone, MessageSquarePlus, Sparkles, Users } from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import type { NavDestination } from '../../components/shell/AppShell.tsx';
import { StudentOverview } from './StudentOverview.tsx';
import { StudentAnnouncements } from './StudentAnnouncements.tsx';
import { StudentAskPermission } from './StudentAskPermission.tsx';
import { StudentDevelopment } from './StudentDevelopment.tsx';
import { StudentGroups } from './StudentGroups.tsx';
import { StudentAssistant } from './StudentAssistant.tsx';

export const STUDENT_DESTINATIONS: NavDestination[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone },
  { id: 'ask_permission', label: 'Ask Permission', shortLabel: 'Requests', icon: MessageSquarePlus },
  { id: 'my_groups', label: 'My Groups', shortLabel: 'Groups', icon: Users },
  { id: 'development', label: 'Student Development', shortLabel: 'Learn', icon: BookOpen },
  { id: 'ai_assistant', label: 'AI Assistant', shortLabel: 'Assistant', icon: Sparkles },
];

export function StudentWorkspace({
  user,
  activeTab,
  onNavigate,
}: {
  user: SessionUser;
  activeTab: string;
  onNavigate: (tab: string) => void;
}) {
  switch (activeTab) {
    case 'announcements':
      return <StudentAnnouncements />;
    case 'ask_permission':
      return <StudentAskPermission />;
    case 'development':
      return <StudentDevelopment />;
    case 'my_groups':
      return <StudentGroups user={user} />;
    case 'ai_assistant':
      return <StudentAssistant />;
    case 'overview':
    default:
      return <StudentOverview user={user} onNavigate={onNavigate} />;
  }
}
