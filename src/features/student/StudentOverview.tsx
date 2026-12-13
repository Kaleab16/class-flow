import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  Megaphone,
  MessageSquarePlus,
  Users,
  Vote,
} from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import { apiRequest, downloadPrivateFile } from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface OverviewData {
  announcements: Array<{
    id: string;
    title: string;
    category: string;
    authorityType: string;
    publishedAt: string;
    authorName: string;
    isRead: boolean;
    isAcknowledged: boolean;
  }>;
  upcomingAssignments: Array<{
    id: string;
    title: string;
    format: string;
    dueAt: string;
    courseCode: string;
  }>;
  pendingRequests: Array<{
    id: string;
    subject: string;
    category: string;
    status: string;
    updatedAt: string;
  }>;
  groupResponsibilities: Array<{
    memberId: string;
    groupId: string;
    groupName: string;
    responsibility: string;
    memberStatus: string;
    assignmentTitle: string;
    dueAt: string;
  }>;
  unreadAnnouncementCount: number;
}

interface LibraryItem {
  id: string;
  title: string;
  description: string;
  category: string;
  version: string;
  fileId: string;
  fileName: string;
  courseCode: string;
}

interface PollItem {
  id: string;
  kind: string;
  title: string;
  description: string;
  options: Array<{ label: string; count: number }>;
  totalVotes: number;
  myOptionIndex: number | null;
  isAnonymous: boolean;
  status: string;
}

export function StudentOverview({
  user,
  onNavigate,
}: {
  user: SessionUser;
  onNavigate: (tab: string) => void;
}) {
  const { notify } = useToast();
  const [data, setData] = useState<OverviewData | null>(null);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [ov, lib, pl] = await Promise.all([
        apiRequest<OverviewData>('/api/student/overview'),
        apiRequest<{ resources: LibraryItem[] }>('/api/student/library'),
        apiRequest<{ polls: PollItem[] }>('/api/student/polls'),
      ]);
      setData(ov);
      setLibrary(lib.resources);
      setPolls(pl.polls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load student overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function castVote(pollId: string, optionIndex: number) {
    try {
      await apiRequest(`/api/student/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIndex }),
      });
      notify('Vote recorded.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to submit vote.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !data) return <ErrorState message={error || 'Missing overview data'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        subtitle={`${user.institutionName ?? 'University'} · ${user.sectionName ?? 'Section'} · Focus on what needs your attention today.`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => onNavigate('announcements')}>
              <Megaphone className="h-4 w-4" />
              <span>Announcements ({data.unreadAnnouncementCount} unread)</span>
            </Button>
            <Button variant="accent" size="sm" onClick={() => onNavigate('ask_permission')}>
              <MessageSquarePlus className="h-4 w-4" />
              <span>Ask Permission</span>
            </Button>
          </>
        }
      />

      {/* Quick Action Strip for Mobile & Desktop */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('announcements')}
          className="flex min-h-[76px] items-center justify-between rounded-2xl border border-[#E7E0D7] bg-white p-4 text-left transition-colors hover:border-[#111111]"
        >
          <div>
            <p className="text-xs font-medium text-[#66615B]">Unread Notices</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
              {data.unreadAnnouncementCount}
            </p>
          </div>
          <Megaphone className="h-5 w-5 text-[#EA580C]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('my_groups')}
          className="flex min-h-[76px] items-center justify-between rounded-2xl border border-[#E7E0D7] bg-white p-4 text-left transition-colors hover:border-[#111111]"
        >
          <div>
            <p className="text-xs font-medium text-[#66615B]">Group Responsibilities</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
              {data.groupResponsibilities.length}
            </p>
          </div>
          <Users className="h-5 w-5 text-[#111111]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ask_permission')}
          className="flex min-h-[76px] items-center justify-between rounded-2xl border border-[#E7E0D7] bg-white p-4 text-left transition-colors hover:border-[#111111]"
        >
          <div>
            <p className="text-xs font-medium text-[#66615B]">Private Requests</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
              {data.pendingRequests.length}
            </p>
          </div>
          <MessageSquarePlus className="h-5 w-5 text-[#111111]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('development')}
          className="flex min-h-[76px] items-center justify-between rounded-2xl border border-[#E7E0D7] bg-white p-4 text-left transition-colors hover:border-[#111111]"
        >
          <div>
            <p className="text-xs font-medium text-[#66615B]">Learning Track</p>
            <p className="mt-1 font-display text-sm font-semibold text-[#111111]">
              11 Skill Modules
            </p>
          </div>
          <BookOpen className="h-5 w-5 text-[#EA580C]" />
        </button>
      </div>

      {/* Main 2-Column Desktop Grid / 1-Column Mobile Stack */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Primary Column */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Recent Announcements
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
              >
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {data.announcements.length === 0 ? (
              <EmptyState
                title="No announcements yet"
                description="Official teacher and representative notices for your section will appear here."
              />
            ) : (
              <div className="divide-y divide-[#E7E0D7]">
                {data.announcements.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigate('announcements')}
                    className="flex w-full flex-col items-start gap-1 py-3.5 text-left hover:bg-[#FAF7F2]/60"
                  >
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
                      <span>
                        {a.authorityType === 'official_teacher'
                          ? 'Official Teacher'
                          : 'Authorized Representative'}{' '}
                        · {a.authorName} · {a.category}
                      </span>
                      <StatusLabel
                        tone={a.isAcknowledged ? 'success' : a.isRead ? 'neutral' : 'accent'}
                        label={a.isAcknowledged ? 'Acknowledged' : a.isRead ? 'Read' : 'Action / Unread'}
                      />
                    </div>
                    <p className="text-sm font-semibold text-[#111111]">{a.title}</p>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                My Group Responsibilities
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('my_groups')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
              >
                <span>Open groups</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {data.groupResponsibilities.length === 0 ? (
              <EmptyState
                title="No active group assignments"
                description="Published course project groups you belong to will show your individual deliverables here."
              />
            ) : (
              <div className="divide-y divide-[#E7E0D7]">
                {data.groupResponsibilities.map((g) => (
                  <div key={g.memberId} className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
                      <span>
                        {g.groupName} · {g.assignmentTitle}
                      </span>
                      <span className="font-mono tabular-nums">
                        Due {new Date(g.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-[#111111]">{g.responsibility}</p>
                      <StatusLabel
                        tone={
                          g.memberStatus === 'completed'
                            ? 'success'
                            : g.memberStatus === 'in_progress'
                              ? 'accent'
                              : 'neutral'
                        }
                        label={g.memberStatus.replace('_', ' ')}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Section Polls & Pulse */}
          {polls.length > 0 && (
            <Card>
              <div className="mb-4 flex items-center gap-2">
                <Vote className="h-4 w-4 text-[#EA580C]" />
                <h2 className="font-display text-base font-semibold text-[#111111]">
                  Open Section Polls & Availability
                </h2>
              </div>
              <div className="space-y-5">
                {polls.map((poll) => (
                  <div key={poll.id} className="space-y-2.5 border-t border-[#E7E0D7] pt-4 first:border-t-0 first:pt-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#111111]">{poll.title}</p>
                      <span className="font-mono text-xs text-[#66615B] tabular-nums">
                        {poll.totalVotes} votes · {poll.isAnonymous ? 'Anonymous' : 'Recorded'}
                      </span>
                    </div>
                    {poll.description && (
                      <p className="text-xs leading-relaxed text-[#66615B]">{poll.description}</p>
                    )}
                    <div className="space-y-2">
                      {poll.options.map((opt, idx) => {
                        const selected = poll.myOptionIndex === idx;
                        const pct = poll.totalVotes > 0 ? Math.round((opt.count / poll.totalVotes) * 100) : 0;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            disabled={poll.myOptionIndex !== null || poll.status !== 'open'}
                            onClick={() => castVote(poll.id, idx)}
                            className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-xs transition-colors ${
                              selected
                                ? 'border-[#EA580C] bg-[#EA580C]/8 font-semibold text-[#111111]'
                                : 'border-[#E7E0D7] bg-[#FAF7F2]/60 text-[#111111] hover:border-[#111111] disabled:hover:border-[#E7E0D7]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                              <span>{opt.label}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[#66615B]">
                              {opt.count} ({pct}%)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Contextual Secondary Column */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <div className="mb-4 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#EA580C]" />
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Upcoming Assignment Deadlines
              </h2>
            </div>
            {data.upcomingAssignments.length === 0 ? (
              <p className="text-sm text-[#66615B]">No upcoming deadlines scheduled.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D7]">
                {data.upcomingAssignments.map((asg) => (
                  <div key={asg.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#66615B]">
                      <span className="font-mono font-medium text-[#111111]">{asg.courseCode}</span>
                      <span className="font-mono tabular-nums">
                        {new Date(asg.dueAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#111111]">{asg.title}</p>
                    <p className="mt-0.5 text-xs text-[#66615B]">Format: {asg.format}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Recent Private Requests
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ask_permission')}
                className="text-xs font-semibold text-[#EA580C] hover:underline"
              >
                New request
              </button>
            </div>
            {data.pendingRequests.length === 0 ? (
              <p className="text-sm text-[#66615B]">
                No private requests submitted. Use Ask Permission for confidential inquiries.
              </p>
            ) : (
              <div className="divide-y divide-[#E7E0D7]">
                {data.pendingRequests.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => onNavigate('ask_permission')}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#FAF7F2]/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#111111]">{req.subject}</p>
                      <p className="text-xs text-[#66615B]">{req.category.replace(/_/g, ' ')}</p>
                    </div>
                    <StatusLabel tone="accent" label={req.status.replace(/_/g, ' ')} />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#EA580C]" />
              <h2 className="font-display text-base font-semibold text-[#111111]">
                Approved Course Resources
              </h2>
            </div>
            {library.length === 0 ? (
              <p className="text-sm text-[#66615B]">No approved library files yet.</p>
            ) : (
              <div className="divide-y divide-[#E7E0D7]">
                {library.map((res) => (
                  <div key={res.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#111111]">{res.title}</p>
                      <p className="text-xs text-[#66615B]">
                        {res.courseCode} · {res.category} · v{res.version}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        downloadPrivateFile(res.fileId, res.fileName).catch((err) =>
                          notify(err.message, 'error')
                        )
                      }
                    >
                      Open
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
