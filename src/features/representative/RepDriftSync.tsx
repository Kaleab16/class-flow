import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Plus, ShieldAlert, Users, X } from 'lucide-react';
import type { SessionUser } from '../../shared/types.ts';
import { apiRequest } from '../../lib/api.ts';
import {
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
  Textarea,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface DriftActivity {
  id: string;
  kind: 'routine_action' | 'decision_proposal' | 'emergency_action' | 'delegation';
  title: string;
  summary: string;
  requiresJointReview: boolean;
  status: string;
  actorId: string;
  actorName: string;
  approverName: string | null;
  approvedAt: string | null;
  emergencyReason: string | null;
  createdAt: string;
  canCurrentUserDecide: boolean;
  comments: Array<{
    id: string;
    authorName: string;
    body: string;
    createdAt: string;
  }>;
}

export function RepDriftSync({ user }: { user: SessionUser }) {
  const { notify } = useToast();
  const [coReps, setCoReps] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [activities, setActivities] = useState<DriftActivity[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'history'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form
  const [kind, setKind] = useState<'routine_action' | 'decision_proposal' | 'emergency_action'>('routine_action');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [emergencyReason, setEmergencyReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Comment drafts
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        coRepresentatives: Array<{ id: string; name: string; email: string }>;
        activities: DriftActivity[];
      }>('/api/rep/drift');
      setCoReps(res.coRepresentatives);
      setActivities(res.activities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load DRIFT Sync.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/rep/drift', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          title,
          summary,
          requiresJointReview: kind === 'decision_proposal',
          emergencyReason: kind === 'emergency_action' ? emergencyReason : null,
        }),
      });
      notify('DRIFT coordination record logged.', 'success');
      setTitle('');
      setSummary('');
      setEmergencyReason('');
      setShowCreate(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not log DRIFT record.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDecision(id: string, decision: 'approved' | 'rejected') {
    setBusyId(id);
    try {
      await apiRequest(`/api/rep/drift/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      notify(`Joint decision ${decision}.`, 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Decision failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function addComment(e: React.FormEvent, activityId: string) {
    e.preventDefault();
    const text = (commentDrafts[activityId] ?? '').trim();
    if (text.length < 2) return;
    setBusyId(activityId);
    try {
      await apiRequest(`/api/rep/drift/${activityId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      setCommentDrafts((prev) => ({ ...prev, [activityId]: '' }));
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post comment.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const visible = activities.filter((a) => {
    if (filter === 'pending') return a.status === 'pending_co_rep';
    if (filter === 'history') return a.requiresJointReview && a.status !== 'pending_co_rep';
    return true;
  });

  const pendingCount = activities.filter((a) => a.status === 'pending_co_rep').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="DRIFT Sync"
        subtitle="Two equal representatives act independently on routine tasks while synchronizing on major section decisions."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>Log Action or Proposal</span>
          </Button>
        }
      />

      {/* Co-Representative Equal Authority Strip */}
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Users className="h-5 w-5 shrink-0 text-[#EA580C]" />
          <div>
            <p className="text-sm font-semibold text-[#111111]">Co-Representative Pairing</p>
            <p className="text-xs text-[#66615B]">
              Equal authority · Dual approval required only for major section proposals (no self-approval).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {coReps.map((rep) => (
            <div key={rep.id} className="flex items-center gap-2 text-xs">
              <Avatar name={rep.name} size="sm" />
              <span className="font-medium text-[#111111]">
                {rep.name} {rep.id === user.id && <span className="font-mono text-[#EA580C]">(You)</span>}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <SegmentedTabs
        value={filter}
        onChange={setFilter}
        items={[
          { value: 'all', label: 'All Activity', count: activities.length },
          { value: 'pending', label: 'Joint Review Needed', count: pendingCount },
          { value: 'history', label: 'Decision History' },
        ]}
      />

      {visible.length === 0 ? (
        <EmptyState
          title="No DRIFT items in this view"
          description="Log routine coordination actions or submit a major proposal for co-representative review."
        />
      ) : (
        <div className="space-y-4">
          {visible.map((act) => (
            <Card key={act.id} className="space-y-4">
              <div className="flex flex-col gap-2 border-b border-[#E7E0D7] pb-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#66615B]">
                    <span className="font-semibold text-[#111111]">{act.actorName}</span>
                    <span>·</span>
                    <span>{act.kind.replace(/_/g, ' ')}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(act.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-semibold text-[#111111]">
                    {act.title}
                  </h2>
                </div>
                <StatusLabel
                  tone={
                    act.status === 'approved' || act.status === 'logged'
                      ? 'success'
                      : act.status === 'pending_co_rep'
                        ? 'accent'
                        : act.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                  }
                  label={act.status.replace(/_/g, ' ')}
                />
              </div>

              <p className="text-sm leading-relaxed text-[#111111]">{act.summary}</p>

              {act.emergencyReason && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Emergency Audit Reason:</strong> {act.emergencyReason}
                  </span>
                </div>
              )}

              {act.requiresJointReview && act.status === 'pending_co_rep' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] px-4 py-3">
                  {act.canCurrentUserDecide ? (
                    <>
                      <span className="text-xs font-medium text-[#111111]">
                        Awaiting your co-representative decision.
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyId === act.id}
                          onClick={() => handleDecision(act.id, 'rejected')}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Decline</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="accent"
                          disabled={busyId === act.id}
                          onClick={() => handleDecision(act.id, 'approved')}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve Jointly</span>
                        </Button>
                      </div>
                    </>
                  ) : (
                    <span className="text-xs text-[#66615B]">
                      Proposed by you — awaiting co-representative review (self-approval disabled).
                    </span>
                  )}
                </div>
              )}

              {act.approverName && (
                <p className="text-xs text-[#66615B]">
                  Reviewed by <strong className="text-[#111111]">{act.approverName}</strong> on{' '}
                  <span className="font-mono">
                    {act.approvedAt ? new Date(act.approvedAt).toLocaleDateString() : ''}
                  </span>
                </p>
              )}

              {/* Comments */}
              <div className="space-y-2.5 border-t border-[#E7E0D7] pt-3">
                {act.comments.map((cm) => (
                  <div key={cm.id} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#111111]">{cm.authorName}: </span>
                    <span className="text-[#66615B]">{cm.body}</span>
                  </div>
                ))}
                <form
                  onSubmit={(e) => addComment(e, act.id)}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <Input
                    aria-label="Add DRIFT discussion comment"
                    value={commentDrafts[act.id] ?? ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [act.id]: e.target.value }))
                    }
                    placeholder="Add coordination note..."
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === act.id || (commentDrafts[act.id] ?? '').trim().length < 2}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Comment</span>
                  </Button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Log DRIFT Record"
        subtitle="Routine actions log immediately; major proposals require your co-representative's review."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Record Type" htmlFor="drift-kind">
            <Select
              id="drift-kind"
              value={kind}
              onChange={(e) =>
                setKind(e.target.value as 'routine_action' | 'decision_proposal' | 'emergency_action')
              }
            >
              <option value="routine_action">Routine Action (Independent execution)</option>
              <option value="decision_proposal">Major Proposal (Requires co-rep joint review)</option>
              <option value="emergency_action">Emergency Action (Logged with audit reason)</option>
            </Select>
          </Field>

          <Field label="Title" htmlFor="drift-title">
            <Input
              id="drift-title"
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise summary of the action or decision"
            />
          </Field>

          <Field label="Context & Rationale" htmlFor="drift-summary">
            <Textarea
              id="drift-summary"
              required
              minLength={6}
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Explain what changed and what your co-rep should know..."
            />
          </Field>

          {kind === 'emergency_action' && (
            <Field label="Emergency Audit Justification" htmlFor="drift-emg">
              <Input
                id="drift-emg"
                required
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
                placeholder="Why immediate action bypassed normal lead time"
              />
            </Field>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={submitting}>
              {submitting ? 'Saving...' : 'Record in DRIFT'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
