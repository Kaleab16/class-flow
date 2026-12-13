import React, { useState } from 'react';
import {
  Bell,
  ChevronRight,
  GraduationCap,
  LogOut,
  Menu,
  MoreHorizontal,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import { apiRequest } from '../../lib/api.ts';
import { Avatar, Button, Dialog, Field, Input, Textarea, useToast } from '../ui/Primitives.tsx';
import { OfflineBanner, PWAInstallButton } from '../pwa/PWAControls.tsx';

export interface NavDestination {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  linkTab: string | null;
  isRead: boolean;
  createdAt: string;
}

export function AppShell({
  user,
  workspaceLabel,
  destinations,
  activeTab,
  onTabChange,
  notifications,
  onNotificationsChanged,
  onUserUpdated,
  onSignOut,
  children,
}: {
  user: SessionUser;
  workspaceLabel: string;
  destinations: NavDestination[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  notifications: NotificationItem[];
  onNotificationsChanged: () => void;
  onUserUpdated: () => Promise<void>;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  const { notify } = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [availability, setAvailability] = useState(user.availabilityHours ?? '');
  const [bio, setBio] = useState(user.bio ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const currentDest = destinations.find((d) => d.id === activeTab) ?? destinations[0];

  // Primary 4 destinations for mobile bottom bar; remaining destinations live in "More" sheet & drawer
  const mobilePrimary = destinations.slice(0, 4);
  const hasMobileOverflow = destinations.length > 4;

  async function markAllNotificationsRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      onNotificationsChanged();
    } catch {
      // Ignore quietly
    }
  }

  async function handleNotificationClick(n: NotificationItem) {
    try {
      if (!n.isRead) {
        await apiRequest(`/api/notifications/${n.id}/read`, { method: 'POST' });
        onNotificationsChanged();
      }
      if (n.linkTab && destinations.some((d) => d.id === n.linkTab)) {
        onTabChange(n.linkTab);
      }
      setNotifOpen(false);
    } catch {
      setNotifOpen(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({ availabilityHours: availability, bio }),
      });
      await onUserUpdated();
      notify('Profile and availability updated.', 'success');
      setProfileOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#111111]">
      <OfflineBanner />

      <div className="flex min-h-screen">
        {/* Desktop Persistent Sidebar (>= 1024px) */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E7E0D7] lg:bg-white">
          <div className="flex h-16 items-center gap-2.5 border-b border-[#E7E0D7] px-5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111111] text-[#FAF7F2]">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
              CLASSFLOW
            </span>
          </div>

          <div className="border-b border-[#E7E0D7] px-5 py-3.5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#EA580C]">
              {workspaceLabel}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-[#111111]">
              {user.institutionName || 'University Workspace'}
            </p>
            <p className="truncate text-xs text-[#66615B]">
              {user.sectionName || user.role}
            </p>
          </div>

          <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {destinations.map((dest) => {
              const Icon = dest.icon;
              const active = dest.id === activeTab;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => onTabChange(dest.id)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#111111] text-[#FAF7F2]'
                      : 'text-[#66615B] hover:bg-[#F2EEE7] hover:text-[#111111]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#EA580C]' : ''}`} />
                    <span className="truncate">{dest.label}</span>
                  </span>
                  {dest.badge !== undefined && dest.badge > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-[#FAF7F2]/80' : 'text-[#EA580C]'
                      }`}
                    >
                      {dest.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-[#E7E0D7] p-3">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onSignOut}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#66615B] hover:bg-[#F2EEE7] hover:text-[#111111]"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header: Compact Mobile (<1024px) & Contextual Breadcrumb Bar (>=1024px) */}
          <header className="sticky top-0 z-30 border-b border-[#E7E0D7] bg-[#FAF7F2]/95 backdrop-blur-sm pt-safe">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 md:h-16 md:px-6 lg:px-8">
              {/* Left: Mobile Drawer Toggle + Title / Desktop Breadcrumb */}
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E7E0D7] bg-white text-[#111111] lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[#66615B] lg:text-sm">
                    <span className="hidden font-medium text-[#111111] sm:inline">{workspaceLabel}</span>
                    <ChevronRight className="hidden h-3.5 w-3.5 sm:inline" />
                    <span className="truncate font-display font-semibold text-[#111111]">
                      {currentDest?.label}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Notifications & Profile */}
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                  className="relative flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E0D7] bg-white px-2.5 text-[#111111] hover:bg-[#F2EEE7]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#EA580C]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAvailability(user.availabilityHours ?? '');
                    setBio(user.bio ?? '');
                    setProfileOpen(true);
                  }}
                  aria-label="Open profile and availability"
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E7E0D7] bg-white py-1 pr-3 pl-1.5 hover:bg-[#F2EEE7]"
                >
                  <Avatar name={user.name} size="sm" />
                  <span className="hidden max-w-[140px] truncate text-xs font-semibold text-[#111111] sm:inline">
                    {user.name}
                  </span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 md:px-6 lg:px-8 lg:pb-10">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile & Tablet Bottom Navigation Bar (< 1024px) */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E7E0D7] bg-white/95 backdrop-blur-sm pb-safe lg:hidden"
      >
        <div
          className={`mx-auto grid h-16 max-w-lg items-center ${
            hasMobileOverflow ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {mobilePrimary.map((dest) => {
            const Icon = dest.icon;
            const active = dest.id === activeTab;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => onTabChange(dest.id)}
                className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-[#EA580C]' : 'text-[#66615B]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate text-[10px] font-semibold tracking-tight">
                  {dest.shortLabel}
                </span>
              </button>
            );
          })}
          {hasMobileOverflow && (
            <button
              type="button"
              onClick={() => setMoreSheetOpen(true)}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 px-1 ${
                !mobilePrimary.some((d) => d.id === activeTab) ? 'text-[#EA580C]' : 'text-[#66615B]'
              }`}
            >
              <MoreHorizontal className="h-5 w-5" />
              <span className="text-[10px] font-semibold tracking-tight">More</span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile/Tablet Left Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#111111]/40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-72 max-w-[85vw] flex-col bg-white border-r border-[#E7E0D7]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-[#E7E0D7] px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#111111] text-[#FAF7F2]">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <span className="font-display text-sm font-bold">CLASSFLOW</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#66615B] hover:bg-[#F2EEE7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#E7E0D7] px-4 py-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#EA580C]">
                {workspaceLabel}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-[#111111]">{user.institutionName}</p>
              <p className="text-xs text-[#66615B]">{user.sectionName}</p>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto p-3">
              {destinations.map((dest) => {
                const Icon = dest.icon;
                const active = dest.id === activeTab;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => {
                      onTabChange(dest.id);
                      setDrawerOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium ${
                      active ? 'bg-[#111111] text-[#FAF7F2]' : 'text-[#66615B] hover:bg-[#F2EEE7]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{dest.label}</span>
                    </span>
                    {dest.badge !== undefined && dest.badge > 0 && (
                      <span className="font-mono text-xs tabular-nums">{dest.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 border-t border-[#E7E0D7] p-3 pb-safe">
              <PWAInstallButton compact />
              <Button variant="secondary" fullWidth onClick={onSignOut}>
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile "More" Sheet for Workspaces with >4 Destinations */}
      <Dialog
        open={moreSheetOpen}
        onClose={() => setMoreSheetOpen(false)}
        title="Workspace Destinations"
        subtitle={workspaceLabel}
      >
        <div className="grid grid-cols-1 gap-2">
          {destinations.map((dest) => {
            const Icon = dest.icon;
            const active = dest.id === activeTab;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => {
                  onTabChange(dest.id);
                  setMoreSheetOpen(false);
                }}
                className={`flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm font-medium ${
                  active
                    ? 'border-[#111111] bg-[#111111] text-[#FAF7F2]'
                    : 'border-[#E7E0D7] bg-white text-[#111111] hover:bg-[#FAF7F2]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-[#EA580C]' : 'text-[#66615B]'}`} />
                  <span>{dest.label}</span>
                </span>
                {dest.badge !== undefined && dest.badge > 0 && (
                  <span className="font-mono text-xs tabular-nums">{dest.badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </Dialog>

      {/* Notifications Dialog */}
      <Dialog
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        subtitle={`${unreadCount} unread`}
        footer={
          unreadCount > 0 ? (
            <Button variant="secondary" size="sm" onClick={markAllNotificationsRead}>
              Mark all read
            </Button>
          ) : undefined
        }
      >
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#66615B]">You are all caught up.</p>
        ) : (
          <div className="divide-y divide-[#E7E0D7]">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => handleNotificationClick(n)}
                className="flex w-full flex-col items-start gap-1 py-3 text-left hover:bg-[#FAF7F2]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${n.isRead ? 'text-[#66615B]' : 'text-[#111111]'}`}>
                    {n.title}
                  </span>
                  <span className="font-mono text-[11px] text-[#66615B]">
                    {n.isRead ? 'Read' : 'New'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#66615B]">{n.body}</p>
              </button>
            ))}
          </div>
        )}
      </Dialog>

      {/* Profile & Availability Dialog */}
      <Dialog
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title={user.name}
        subtitle={`${user.email} · ${user.role}`}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] p-3.5 text-xs text-[#66615B]">
            <div className="flex items-center gap-2 font-semibold text-[#111111]">
              <UserIcon className="h-3.5 w-3.5 text-[#EA580C]" />
              <span>Academic Placement</span>
            </div>
            <p className="mt-1">{user.institutionName}</p>
            <p>{user.programName ? `${user.programName} · ${user.academicYearLabel}` : user.sectionName}</p>
            {user.studentCode && <p className="mt-1 font-mono">ID: {user.studentCode}</p>}
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <Field
              label="Weekly Study & Coordination Availability"
              htmlFor="profile-availability"
              hint="Used by Flow Coordinator when scheduling or balancing group work."
            >
              <Input
                id="profile-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="e.g. Mon/Wed 14:00–18:00"
              />
            </Field>
            <Field label="Short Bio" htmlFor="profile-bio">
              <Textarea
                id="profile-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Focus areas or role notes"
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={onSignOut}>
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </Button>
              <Button type="submit" variant="primary" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </Dialog>
    </div>
  );
}
