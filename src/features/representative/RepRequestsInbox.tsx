import React, { useEffect, useState } from 'react';
import { EyeOff, Send } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface InboxRequest {
  id: string;
  studentName: string;
  assignedToId: string | null;
  assignedToName: string | null;
  category: string;
  subject: string;
  description: string;
  status: string;
  updatedAt: string;
  comments: Array<{
    id: string;
    isInternal: boolean;
    body: string;
    createdAt: string;
    authorName: string;
    authorRole: string;
  }>;
  history: Array<{
    id: string;
    action: string;
    toStatus: string | null;
    note: string | null;
    createdAt: string;
    actorName: string;
  }>;
}

export function RepRequestsInbox() {
  const { notify } = useToast();
  const [requests, setRequests] = useState<InboxRequest[]>([]);
  const [reps, setReps] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'open' | 'all' | 'escalated'>('open');
  const [commentMode, setCommentMode] = useState<'public' | 'internal'>('public');
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        assignableReps: Array<{ id: string; name: string }>;
        requests: InboxRequest[];
      }>('/api/rep/requests');
      setRequests(res.requests);
      setReps(res.assignableReps);
      if (res.requests.length > 0 && !selectedId) {
        setSelectedId(res.requests[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student request inbox.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function updateRequest(id: string, patch: { status: string; assignedToId?: string | null }) {
    setBusy(true);
    try {
      await apiRequest(`/api/rep/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('Request updated.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setBusy(true);
    try {
      await apiRequest(`/api/rep/requests/${selectedId}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: replyText.trim(),
          isInternal: commentMode === 'internal',
        }),
      });
      setReplyText('');
      notify(
        commentMode === 'internal'
          ? 'Internal coordination note saved (hidden from student).'
          : 'Response sent to student.',
        'success'
      );
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add note.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const filtered = requests.filter((r) => {
    if (filter === 'open') return !['resolved', 'closed'].includes(r.status);
    if (filter === 'escalated') return r.status === 'escalated';
    return true;
  });

  const active = filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Requests"
        subtitle="Triage confidential section requests, assign an accountable representative, record internal notes, and escalate when needed."
      />

      <SegmentedTabs
        value={filter}
        onChange={setFilter}
        items={[
          {
            value: 'open',
            label: 'Open Queue',
            count: requests.filter((r) => !['resolved', 'closed'].includes(r.status)).length,
          },
          {
            value: 'escalated',
            label: 'Escalated',
            count: requests.filter((r) => r.status === 'escalated').length,
          },
          { value: 'all', label: 'All', count: requests.length },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState
          title="No requests in this queue"
          description="Private requests submitted by students in your section will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-5">
            {filtered.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`flex w-full flex-col gap-1 rounded-2xl border p-4 text-left transition-colors ${
                  active?.id === r.id
                    ? 'border-[#111111] bg-white'
                    : 'border-[#E7E0D7] bg-white/80 hover:border-[#111111]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2 text-xs text-[#66615B]">
                  <span className="font-semibold text-[#111111]">{r.studentName}</span>
                  <StatusLabel tone="accent" label={r.status.replace(/_/g, ' ')} />
                </div>
                <p className="text-sm font-semibold text-[#111111]">{r.subject}</p>
                <p className="text-xs text-[#66615B]">
                  {r.category.replace(/_/g, ' ')} ·{' '}
                  {r.assignedToName ? `Owner: ${r.assignedToName}` : 'Unassigned'}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {active && (
              <Card className="space-y-5">
                <div className="border-b border-[#E7E0D7] pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
                    <span>
                      From <strong className="text-[#111111]">{active.studentName}</strong> ·{' '}
                      {active.category.replace(/_/g, ' ')}
                    </span>
                    <StatusLabel tone="accent" label={active.status.replace(/_/g, ' ')} />
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#111111]">
                    {active.subject}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-line text-[#111111]">
                    {active.description}
                  </p>
                </div>

                {/* Owner & Status Controls */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Accountable Owner" htmlFor="inbox-owner">
                    <Select
                      id="inbox-owner"
                      disabled={busy}
                      value={active.assignedToId ?? ''}
                      onChange={(e) =>
                        updateRequest(active.id, {
                          status: active.status === 'submitted' ? 'assigned' : active.status,
                          assignedToId: e.target.value || null,
                        })
                      }
                    >
                      <option value="">Unassigned</option>
                      {reps.map((rep) => (
                        <option key={rep.id} value={rep.id}>
                          {rep.name}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <Field label="Request Status" htmlFor="inbox-status">
                    <Select
                      id="inbox-status"
                      disabled={busy}
                      value={active.status}
                      onChange={(e) =>
                        updateRequest(active.id, {
                          status: e.target.value,
                          assignedToId: active.assignedToId,
                        })
                      }
                    >
                      <option value="submitted">Submitted</option>
                      <option value="under_review">Under review</option>
                      <option value="assigned">Assigned</option>
                      <option value="waiting_for_information">Waiting for information</option>
                      <option value="resolved">Resolved</option>
                      <option value="escalated">Escalated to teacher</option>
                      <option value="closed">Closed</option>
                    </Select>
                  </Field>
                </div>

                {/* Thread (Public vs Internal Notes) */}
                <div className="space-y-3 border-t border-[#E7E0D7] pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Responses & Internal Notes
                  </h3>
                  <div className="space-y-2.5">
                    {active.comments.map((cm) => (
                      <div
                        key={cm.id}
                        className={`rounded-xl border px-4 py-3 ${
                          cm.isInternal
                            ? 'border-amber-300 bg-amber-50/70'
                            : 'border-[#E7E0D7] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#111111]">
                            {cm.authorName}
                            {cm.isInternal && (
                              <span className="ml-2 inline-flex items-center gap-1 font-mono text-[11px] text-amber-900">
                                <EyeOff className="h-3 w-3" />
                                Internal only
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[#66615B]">
                            {new Date(cm.createdAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#111111]">{cm.body}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={submitComment} className="space-y-2.5 pt-2">
                    <SegmentedTabs
                      value={commentMode}
                      onChange={setCommentMode}
                      items={[
                        { value: 'public', label: 'Reply to Student' },
                        { value: 'internal', label: 'Internal Note (Reps Only)' },
                      ]}
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        aria-label="Write response or internal note"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={
                          commentMode === 'internal'
                            ? 'Internal note (never visible to student)...'
                            : 'Write response to student...'
                        }
                      />
                      <Button type="submit" variant="primary" disabled={busy || !replyText.trim()}>
                        <Send className="h-4 w-4" />
                        <span>{commentMode === 'internal' ? 'Save Note' : 'Send Reply'}</span>
                      </Button>
                    </div>
                  </form>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
