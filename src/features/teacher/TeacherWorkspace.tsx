import { useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  FolderOpen,
  GitBranch,
  Layers,
  Megaphone,
  MessageSquareHeart,
  Share2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import type { NavDestination } from '../../components/shell/AppShell.tsx';
import { LoadingSkeleton, Select } from '../../components/ui/Primitives.tsx';
import { TeacherCourses, type TeacherOffering } from './TeacherCourses.tsx';
import { TeacherSections } from './TeacherSections.tsx';
import { TeacherAnnouncements } from './TeacherAnnouncements.tsx';
import { TeacherLibrary } from './TeacherLibrary.tsx';
import { TeacherAssignments } from './TeacherAssignments.tsx';
import { TeacherGroupFormation } from './TeacherGroupFormation.tsx';
import { TeacherDelegatedTasks } from './TeacherDelegatedTasks.tsx';
import { TeacherFeedback } from './TeacherFeedback.tsx';
import { FlowCoordinatorPanel } from '../representative/RepFlowCoordinator.tsx';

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

export function TeacherWorkspace({
  activeTab,
  onNavigate,
}: {
  activeTab: string;
  onNavigate: (tab: string) => void;
}) {
  const [offerings, setOfferings] = useState<TeacherOffering[]>([]);
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiRequest<{ offerings: TeacherOffering[] }>('/api/teacher/courses')
      .then((res) => {
        setOfferings(res.offerings);
        if (res.offerings[0]) {
          setSelectedOfferingId(res.offerings[0].offeringId);
          setSelectedSectionId(res.offerings[0].sectionId);
        }
      })
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return <LoadingSkeleton rows={3} />;

  const uniqueSections = Array.from(
    new Map(offerings.map((o) => [o.sectionId, { id: o.sectionId, label: `${o.sectionCode} · ${o.sectionName}` }])).values()
  );

  switch (activeTab) {
    case 'sections':
      return (
        <TeacherSections
          offerings={offerings}
          selectedSectionId={selectedSectionId}
          onSelectSection={setSelectedSectionId}
        />
      );
    case 'announcements':
      return <TeacherAnnouncements offerings={offerings} />;
    case 'library':
      return <TeacherLibrary offerings={offerings} />;
    case 'assignments':
      return (
        <TeacherAssignments
          offerings={offerings}
          onFormGroups={(offId, asgId) => {
            setSelectedOfferingId(offId);
            setSelectedAssignmentId(asgId);
            onNavigate('group_formation');
          }}
        />
      );
    case 'group_formation':
      return (
        <TeacherGroupFormation
          offerings={offerings}
          initialOfferingId={selectedOfferingId}
          initialAssignmentId={selectedAssignmentId}
        />
      );
    case 'flow_coordinator': {
      const flowSec = selectedSectionId || uniqueSections[0]?.id || '';
      return (
        <div className="space-y-4">
          {uniqueSections.length > 1 && (
            <div className="flex items-center justify-end gap-2">
              <label htmlFor="tch-flow-sec" className="text-xs font-semibold text-[#66615B]">
                Section:
              </label>
              <Select
                id="tch-flow-sec"
                value={flowSec}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                className="w-56"
              >
                {uniqueSections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {flowSec && <FlowCoordinatorPanel endpoint={`/api/teacher/flow?sectionId=${encodeURIComponent(flowSec)}`} />}
        </div>
      );
    }
    case 'delegated_tasks':
      return <TeacherDelegatedTasks offerings={offerings} />;
    case 'feedback':
      return <TeacherFeedback />;
    case 'courses':
    default:
      return (
        <TeacherCourses
          selectedOfferingId={selectedOfferingId}
          onSelectOffering={(offId, secId) => {
            setSelectedOfferingId(offId);
            setSelectedSectionId(secId);
          }}
          onNavigate={onNavigate}
        />
      );
  }
}
