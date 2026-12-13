import {
  Activity,
  Award,
  BookOpen,
  CheckSquare,
  ClipboardList,
  FolderOpen,
  GitBranch,
  Inbox,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageSquareHeart,
  MessageSquarePlus,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
  Vote,
} from 'lucide-react';
import type { NavDestination } from './AppShell.tsx';

export const STUDENT_DESTINATIONS: NavDestination[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone },
  { id: 'ask_permission', label: 'Ask Permission', shortLabel: 'Requests', icon: MessageSquarePlus },
  { id: 'my_groups', label: 'My Groups', shortLabel: 'Groups', icon: Users },
  { id: 'development', label: 'Student Development', shortLabel: 'Learn', icon: BookOpen },
  { id: 'ai_assistant', label: 'AI Assistant', shortLabel: 'Assistant', icon: Sparkles },
];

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

export const TEACHER_DESTINATIONS: NavDestination[] = [
  { id: 'courses', label: 'My Courses', shortLabel: 'Courses', icon: BookOpen },
  { id: 'sections', label: 'Sections', shortLabel: 'Sections', icon: Layers },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone },
  { id: 'library', label: 'Academic Library', shortLabel: 'Library', icon: FolderOpen },
  { id: 'assignments', label: 'Assignments', shortLabel: 'Assign', icon: ClipboardList },
  { id: 'group_formation', label: 'Group Formation', shortLabel: 'Groups', icon: Users },
  { id: 'flow_coordinator', label: 'Flow Coordinator', shortLabel: 'Flow', icon: GitBranch },
  { id: 'delegated_tasks', label: 'Delegated Tasks', shortLabel: 'Delegate', icon: Share2 },
  { id: 'feedback', label: 'Student Feedback', shortLabel: 'Feedback', icon: MessageSquareHeart },
];
