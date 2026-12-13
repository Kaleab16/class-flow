import React, { useEffect, useState } from 'react';
import { Lock, Paperclip, Plus, Send } from 'lucide-react';
import type { RequestCategory } from '../../shared/types.ts';
import { apiRequest, downloadPrivateFile, uploadPrivateFile } from '../../lib/api.ts';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatusLabel,
  Textarea,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface StudentRequestItem {
  id: string;
  category: RequestCategory;
  subject: string;
  description: string;
  status: string;
  handlerName: string | null;
  attachmentFileId: string | null;
  createdAt: string;
  updatedAt: string;
  comments: Array<{
    id: string;
    body: string;
    createdAt: string;
    authorName: string;
    authorRole: string;
  }>;
  history: Array<{
    id: string;
    action: string;
    fromStatus: string | null;
    toStatus: string | null;
    note: string | null;
    createdAt: string;
    actorName: string;
  }>;
}

const CATEGORY_LABELS: Record<RequestCategory, string> = {
  academic_concern: 'Academic concern',
  attendance_related: 'Attendance-related request',
  personal_consideration: 'Personal consideration',
  group_assignment_issue: 'Group assignment issue',
  class_activity_request: 'Class activity request',
  other: 'Other',
};

export function StudentAskPermission() {
  const { notify } = useToast();
  const [requests, setRequests] = useState<StudentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Form state
  const [category, setCategory] = useState<RequestCategory>('attendance_related');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState<{ id: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ requests: StudentRequestItem[] }>('/api/student/requests');
      setRequests(res.requests);
      if (res.requests.length > 0 && !selectedId) {
        setSelectedId(res.requests[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your private requests.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadPrivateFile(file, { visibility: 'private_request' });
      setAttachment({ id: uploaded.id, name: uploaded.originalName });
      notify(`Attached ${uploaded.originalName}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await apiRequest<{ id: string }>('/api/student/requests', {
        method: 'POST',
        body: JSON.stringify({
          category,
          subject,
          description,
          attachmentFileId: attachment?.id ?? null,
        }),
      });
      notify('Private request submitted to your section coordinators.', 'success');
      setSubject('');
      setDescription('');
      setAttachment(null);
      setShowCreate(false);
      await load();
      setSelectedId(created.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not submit request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReplySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setReplying(true);
    try {
      await apiRequest(`/api/student/requests/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyText.trim(), isInternal: false }),
      });
      setReplyText('');
      notify('Follow-up sent.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send reply.', 'error');
    } finally {
      setReplying(false);
    }
  }

  const active = requests.find((r) => r.id === selectedId) ?? null;

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ask Permission"
        subtitle="Confidential one-to-one requests visible only to you and authorized coordinators."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>New Private Request</span>
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-[#E7E0D7] bg-[#F2EEE7]/70 px-4 py-2.5 text-xs text-[#66615B]">
        <Lock className="h-4 w-4 shrink-0 text-[#EA580C]" />
        <span>
          Your requests and supporting files are strictly private. Other students cannot view them.
        </span>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          title="No requests submitted yet"
          description="Submit an attendance, academic, group, or personal consideration request here."
          action={
            <Button variant="accent" onClick={() => setShowCreate(true)}>
              Submit First Request
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Request List */}
          <div className="space-y-2.5 lg:col-span-5">
            {requests.map((r) => {
              const isSelected = r.id === active?.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`flex w-full flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#111111] bg-white'
                      : 'border-[#E7E0D7] bg-white/80 hover:border-[#111111]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2 text-xs text-[#66615B]">
                    <span>{CATEGORY_LABELS[r.category] ?? r.category}</span>
                    <StatusLabel tone="accent" label={r.status.replace(/_/g, ' ')} />
                  </div>
                  <p className="text-sm font-semibold text-[#111111]">{r.subject}</p>
                  <p className="font-mono text-[11px] text-[#66615B]">
                    {r.handlerName ? `Handled by ${r.handlerName}` : 'Awaiting assignment'} ·{' '}
                    {new Date(r.updatedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Request Detail */}
          <div className="lg:col-span-7">
            {active && (
              <Card className="space-y-5">
                <div className="border-b border-[#E7E0D7] pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
                    <span>{CATEGORY_LABELS[active.category]}</span>
                    <StatusLabel tone="accent" label={active.status.replace(/_/g, ' ')} />
                  </div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#111111]">
                    {active.subject}
                  </h2>
                  <p className="mt-1 text-xs text-[#66615B]">
                    {active.handlerName ? `Accountable handler: ${active.handlerName}` : 'Pending assignment'}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-[#111111]">
                    {active.description}
                  </p>
                  {active.attachmentFileId && (
                    <div className="mt-3">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          downloadPrivateFile(active.attachmentFileId!, 'supporting-file').catch((err) =>
                            notify(err.message, 'error')
                          )
                        }
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        <span>Open Supporting Document</span>
                      </Button>
                    </div>
                  )}
                </div>

                {/* Authorized Responses */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Conversation
                  </h3>
                  {active.comments.length === 0 ? (
                    <p className="text-xs text-[#66615B]">No responses yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {active.comments.map((cm) => (
                        <div
                          key={cm.id}
                          className="rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] px-4 py-3"
                        >
                          <div className="flex items-center justify-between text-xs text-[#66615B]">
                            <span className="font-semibold text-[#111111]">
                              {cm.authorName} ({cm.authorRole})
                            </span>
                            <span className="font-mono">
                              {new Date(cm.createdAt).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-[#111111]">{cm.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleReplySubmit} className="flex flex-col gap-2 pt-2 sm:flex-row">
                    <Input
                      aria-label="Add follow-up detail"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Add context or reply..."
                    />
                    <Button type="submit" variant="primary" disabled={replying || !replyText.trim()}>
                      <Send className="h-4 w-4" />
                      <span>{replying ? 'Sending...' : 'Send'}</span>
                    </Button>
                  </form>
                </div>

                {/* Status History */}
                <div className="border-t border-[#E7E0D7] pt-4">
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Status History
                  </h3>
                  <div className="space-y-2">
                    {active.history.map((h) => (
                      <div key={h.id} className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-[#111111]">
                          <strong>{h.actorName}</strong> · {h.note || h.action}
                        </span>
                        <span className="font-mono text-[#66615B]">
                          {new Date(h.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* New Private Request Modal */}
      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Submit Private Request"
        subtitle="Only visible to you and authorized coordinators"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Field label="Category" htmlFor="req-cat">
            <Select
              id="req-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as RequestCategory)}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Subject" htmlFor="req-subj">
            <Input
              id="req-subj"
              required
              minLength={4}
              maxLength={140}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Concise summary of your request"
            />
          </Field>

          <Field
            label="Details"
            htmlFor="req-desc"
            hint="Include course, date, and what support or accommodation you are asking for."
          >
            <Textarea
              id="req-desc"
              required
              minLength={12}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the situation clearly..."
            />
          </Field>

          <Field
            label="Supporting File (Optional)"
            htmlFor="req-file"
            hint="PDF, PNG, JPG, TXT, DOCX up to 5 MB."
          >
            <input
              id="req-file"
              type="file"
              accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.docx"
              onChange={handleFileSelect}
              className="block w-full text-xs text-[#66615B] file:mr-3 file:rounded-lg file:border file:border-[#E7E0D7] file:bg-[#F2EEE7] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#111111]"
            />
            {uploading && <p className="text-xs text-[#EA580C]">Uploading private file...</p>}
            {attachment && (
              <p className="text-xs font-medium text-emerald-800">Attached: {attachment.name}</p>
            )}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={submitting || uploading}>
              {submitting ? 'Submitting...' : 'Submit Private Request'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
