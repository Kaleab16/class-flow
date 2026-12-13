import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type { SessionUser } from './shared/types.ts';
import { apiRequest, authSignOut } from './lib/api.ts';
import { AppShell, type NotificationItem } from './components/shell/AppShell.tsx';
import { AuthScreen } from './components/auth/AuthScreen.tsx';
import { LoadingSkeleton, ToastProvider } from './components/ui/Primitives.tsx';
import {
  REP_DESTINATIONS,
  STUDENT_DESTINATIONS,
  TEACHER_DESTINATIONS,
} from './components/shell/destinations.ts';

// Lazy-load workspace bundles for faster initial load and smaller code chunks
const StudentWorkspace = lazy(() =>
  import('./features/student/StudentWorkspace.tsx').then((m) => ({ default: m.StudentWorkspace }))
);
const RepresentativeWorkspace = lazy(() =>
  import('./features/representative/RepWorkspace.tsx').then((m) => ({
    default: m.RepresentativeWorkspace,
  }))
);
const TeacherWorkspace = lazy(() =>
  import('./features/teacher/TeacherWorkspace.tsx').then((m) => ({ default: m.TeacherWorkspace }))
);

interface MePayload {
  user: SessionUser;
  offerings: Array<{ id: string; courseCode: string; courseTitle: string }>;
  notifications: NotificationItem[];
}

function ClassFlowRoot() {
  const [me, setMe] = useState<MePayload | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('');

  const loadSession = useCallback(async () => {
    try {
      const data = await apiRequest<MePayload>('/api/me');
      setMe(data);
      setActiveTab((prev) => {
        if (prev) return prev;
        if (data.user.role === 'teacher') return 'courses';
        if (data.user.role === 'representative') return 'drift_sync';
        return 'overview';
      });
    } catch {
      setMe(null);
      setActiveTab('');
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  async function handleSignOut() {
    await authSignOut();
    setMe(null);
    setActiveTab('');
  }

  if (booting) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!me) {
    return <AuthScreen onAuthenticated={loadSession} />;
  }

  const role = me.user.role;
  const destinations =
    role === 'teacher'
      ? TEACHER_DESTINATIONS
      : role === 'representative'
        ? REP_DESTINATIONS
        : STUDENT_DESTINATIONS;

  const workspaceLabel =
    role === 'teacher'
      ? 'Teacher Workspace'
      : role === 'representative'
        ? 'Representative HQ'
        : 'Student Workspace';

  const currentTab = destinations.some((d) => d.id === activeTab)
    ? activeTab
    : destinations[0].id;

  return (
    <AppShell
      user={me.user}
      workspaceLabel={workspaceLabel}
      destinations={destinations}
      activeTab={currentTab}
      onTabChange={setActiveTab}
      notifications={me.notifications}
      onNotificationsChanged={loadSession}
      onUserUpdated={loadSession}
      onSignOut={handleSignOut}
    >
      <Suspense fallback={<LoadingSkeleton rows={4} />}>
        {role === 'teacher' ? (
          <TeacherWorkspace activeTab={currentTab} onNavigate={setActiveTab} />
        ) : role === 'representative' ? (
          <RepresentativeWorkspace
            user={me.user}
            offerings={me.offerings}
            activeTab={currentTab}
          />
        ) : (
          <StudentWorkspace
            user={me.user}
            activeTab={currentTab}
            onNavigate={setActiveTab}
          />
        )}
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ClassFlowRoot />
    </ToastProvider>
  );
}
