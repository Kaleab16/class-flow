import React, { useEffect, useState } from 'react';
import { Calendar, Send, Users } from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import { apiRequest } from '../../lib/api.ts';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface StudentGroupItem {
  id: string;
  name: string;
  rationale: string;
  coordinatorId: string | null;
  coordinatorName: string;
  assignmentTitle: string;
  assignmentInstructions: string;
  dueAt: string;
  courseCode: string;
  courseTitle: string;
  members: Array<{
    id: string;
    studentId: string;
    studentName: string;
    responsibility: string;
    status: 'assigned' | 'in_progress' | 'completed';
  }>;
  updates: Array<{
    id: string;
    authorName: string;
    body: string;
    createdAt: string;
  }>;
}

export function StudentGroups({ user }: { user: SessionUser }) {
  const { notify } = useToast();
  const [groups, setGroups] = useState<StudentGroupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ groups: StudentGroupItem[] }>('/api/student/groups');
      setGroups(res.groups);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your groups.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function updateMyStatus(groupId: string, status: 'assigned' | 'in_progress' | 'completed') {
    setBusyId(groupId);
    try {
      await apiRequest(`/api/student/groups/${groupId}/my-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('Your group responsibility status was saved.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function postUpdate(e: React.FormEvent, groupId: string) {
    e.preventDefault();
    const text = (updateDrafts[groupId] ?? '').trim();
    if (text.length < 3) return;
    setBusyId(groupId);
    try {
      await apiRequest(`/api/student/groups/${groupId}/updates`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setUpdateDrafts((prev) => ({ ...prev, [groupId]: '' }));
      notify('Group update posted.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to post update.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Groups"
        subtitle="Published assignment teams you belong to, with individual responsibilities, deadlines, and shared check-ins."
      />

      {groups.length === 0 ? (
        <EmptyState
          title="No published groups yet"
          description="You will see your assignment groups here once your teacher approves and publishes them."
        />
      ) : (
        <div className="space-y-6">
          {groups.map((grp) => {
            const completedCount = grp.members.filter((m) => m.status === 'completed').length;
            const myMember = grp.members.find((m) => m.studentId === user.id);

            return (
              <Card key={grp.id} className="space-y-5">
                <div className="flex flex-col gap-3 border-b border-[#E7E0D7] pb-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#66615B]">
                      <span className="font-mono font-semibold text-[#111111]">{grp.courseCode}</span>
                      <span>·</span>
                      <span>{grp.assignmentTitle}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="h-3.5 w-3.5" />
                        Due {new Date(grp.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#111111]">{grp.name}</h2>
                    <p className="mt-1 text-xs text-[#66615B]">
                      Coordinator: <strong className="text-[#111111]">{grp.coordinatorName}</strong> ·{' '}
                      <span className="font-mono tabular-nums">
                        {completedCount}/{grp.members.length} responsibilities complete
                      </span>
                    </p>
                  </div>

                  {myMember && (
                    <div className="w-full md:w-56">
                      <label
                        htmlFor={`status-${grp.id}`}
                        className="mb-1 block text-xs font-semibold text-[#111111]"
                      >
                        My Deliverable Status
                      </label>
                      <Select
                        id={`status-${grp.id}`}
                        disabled={busyId === grp.id}
                        value={myMember.status}
                        onChange={(e) =>
                          updateMyStatus(
                            grp.id,
                            e.target.value as 'assigned' | 'in_progress' | 'completed'
                          )
                        }
                      >
                        <option value="assigned">Assigned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E7E0D7] bg-[#FAF7F2]/70 p-4 text-sm leading-relaxed text-[#111111]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Assignment Brief
                  </p>
                  <p className="mt-1.5">{grp.assignmentInstructions}</p>
                </div>

                {/* Members & Responsibilities */}
                <div>
                  <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    <Users className="h-3.5 w-3.5" />
                    <span>Team Responsibilities</span>
                  </h3>
                  <div className="divide-y divide-[#E7E0D7] rounded-xl border border-[#E7E0D7]">
                    {grp.members.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar name={m.studentName} size="sm" />
                          <div>
                            <p className="text-sm font-semibold text-[#111111]">
                              {m.studentName}{' '}
                              {m.studentId === user.id && (
                                <span className="font-mono text-xs text-[#EA580C]">(You)</span>
                              )}
                            </p>
                            <p className="text-xs text-[#66615B]">{m.responsibility}</p>
                          </div>
                        </div>
                        <StatusLabel
                          tone={
                            m.status === 'completed'
                              ? 'success'
                              : m.status === 'in_progress'
                                ? 'accent'
                                : 'neutral'
                          }
                          label={m.status.replace('_', ' ')}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Group Updates */}
                <div className="space-y-3 border-t border-[#E7E0D7] pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Group Updates
                  </h3>
                  {grp.updates.length === 0 ? (
                    <p className="text-xs text-[#66615B]">No team check-ins yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {grp.updates.map((upd) => (
                        <div
                          key={upd.id}
                          className="rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between text-xs text-[#66615B]">
                            <span className="font-semibold text-[#111111]">{upd.authorName}</span>
                            <span className="font-mono">
                              {new Date(upd.createdAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-[#111111]">{upd.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => postUpdate(e, grp.id)}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <Input
                      aria-label={`Post update for ${grp.name}`}
                      value={updateDrafts[grp.id] ?? ''}
                      onChange={(e) =>
                        setUpdateDrafts((prev) => ({ ...prev, [grp.id]: e.target.value }))
                      }
                      placeholder="Share progress, blockers, or handoff timing..."
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={busyId === grp.id || (updateDrafts[grp.id] ?? '').trim().length < 3}
                    >
                      <Send className="h-4 w-4" />
                      <span>Post Update</span>
                    </Button>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
