import React, { useEffect, useState } from 'react';
import { AlertTriangle, MessageSquare, Plus } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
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
  SegmentedTabs,
  Select,
  StatusLabel,
  Textarea,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface TaskRecord {
  id: string;
  taskType: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'review' | 'done';
  assignedToId: string | null;
  assignedToName: string | null;
  createdByName: string;
  dueAt: string | null;
  isOverdue: boolean;
  comments: Array<{ id: string; authorName: string; body: string; createdAt: string }>;
  history: Array<{ id: string; actorName: string; action: string; createdAt: string }>;
}

export function RepSharedTasks() {
  const { notify } = useToast();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [filter, setFilter] = useState<'active' | 'done' | 'all'>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [detailTask, setDetailTask] = useState<TaskRecord | null>(null);

  // Quick create form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [assignedToId, setAssignedToId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [commentText, setCommentText] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        tasks: TaskRecord[];
        members: Array<{ id: string; name: string; role: string }>;
      }>('/api/rep/tasks');
      setTasks(res.tasks);
      setMembers(res.members);
      if (detailTask) {
        setDetailTask(res.tasks.find((t) => t.id === detailTask.id) ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shared tasks.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createTask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/rep/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          priority,
          assignedToId: assignedToId || null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        }),
      });
      notify('Task created.', 'success');
      setTitle('');
      setDescription('');
      setDueAt('');
      setShowCreate(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(taskId: string, status: TaskRecord['status']) {
    try {
      await apiRequest(`/api/rep/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      notify('Task status updated.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!detailTask || commentText.trim().length < 2) return;
    setBusy(true);
    try {
      await apiRequest(`/api/rep/tasks/${detailTask.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentText.trim() }),
      });
      setCommentText('');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Comment failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const visible = tasks.filter((t) => {
    if (filter === 'active') return t.status !== 'done';
    if (filter === 'done') return t.status === 'done';
    return true;
  });

  const overdueCount = tasks.filter((t) => t.isOverdue).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shared Tasks"
        subtitle="Coordinate section logistics and teacher-delegated tasks with clear owners, priorities, and overdue tracking."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>Quick Add Task</span>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'active', label: 'Active', count: tasks.filter((t) => t.status !== 'done').length },
            { value: 'done', label: 'Completed', count: tasks.filter((t) => t.status === 'done').length },
            { value: 'all', label: 'All', count: tasks.length },
          ]}
        />
        {overdueCount > 0 && (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-red-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            {overdueCount} overdue
          </span>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="No tasks in this list"
          description="Create a shared coordination task with one tap."
          action={
            <Button variant="accent" onClick={() => setShowCreate(true)}>
              Add First Task
            </Button>
          }
        />
      ) : (
        <>
          {/* Mobile Compact Cards */}
          <div className="space-y-3 lg:hidden">
            {visible.map((t) => (
              <Card key={t.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTask(t)}
                    className="text-left font-display text-sm font-semibold text-[#111111] hover:underline"
                  >
                    {t.title}
                  </button>
                  <StatusLabel
                    tone={t.isOverdue ? 'danger' : t.priority === 'urgent' ? 'accent' : 'neutral'}
                    label={t.isOverdue ? 'Overdue' : t.priority}
                  />
                </div>
                <p className="text-xs text-[#66615B]">
                  {t.assignedToName ? `Owner: ${t.assignedToName}` : 'Unassigned'} ·{' '}
                  {t.taskType === 'delegated' ? 'Teacher delegated' : 'Rep shared'}
                  {t.dueAt && ` · Due ${new Date(t.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                </p>
                <div className="flex items-center gap-2">
                  <Select
                    aria-label={`Status for ${t.title}`}
                    value={t.status}
                    onChange={(e) => updateStatus(t.id, e.target.value as TaskRecord['status'])}
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="review">Review</option>
                    <option value="done">Done</option>
                  </Select>
                  <Button size="sm" variant="secondary" onClick={() => setDetailTask(t)}>
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span className="font-mono">{t.comments.length}</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop Structured Table */}
          <Card padding="p-0" className="hidden overflow-hidden lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7E0D7] bg-[#FAF7F2] text-xs font-semibold text-[#66615B]">
                  <tr>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E0D7]">
                  {visible.map((t) => (
                    <tr key={t.id} className="hover:bg-[#FAF7F2]/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#111111]">{t.title}</p>
                        <p className="text-xs text-[#66615B]">
                          {t.taskType === 'delegated' ? 'Delegated by Teacher' : 'Representative Task'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#111111]">
                        {t.assignedToName || <span className="text-[#EA580C]">Unassigned</span>}
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel
                          tone={t.priority === 'urgent' || t.priority === 'high' ? 'accent' : 'neutral'}
                          label={t.priority}
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {t.dueAt ? (
                          <span className={t.isOverdue ? 'font-semibold text-red-700' : 'text-[#66615B]'}>
                            {new Date(t.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                            {t.isOverdue ? ' (Overdue)' : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          aria-label={`Status for ${t.title}`}
                          value={t.status}
                          onChange={(e) => updateStatus(t.id, e.target.value as TaskRecord['status'])}
                          className="w-36 text-xs"
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="review">Review</option>
                          <option value="done">Done</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="secondary" onClick={() => setDetailTask(t)}>
                          Open ({t.comments.length})
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Quick Create Dialog */}
      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Shared Task"
        subtitle="Quickly log and assign section coordination work."
      >
        <form onSubmit={createTask} className="space-y-4">
          <Field label="Task Title" htmlFor="tsk-title">
            <Input
              id="tsk-title"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Confirm Friday review room projector"
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Priority" htmlFor="tsk-pri">
              <Select
                id="tsk-pri"
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
            <Field label="Assign Owner" htmlFor="tsk-owner">
              <Select
                id="tsk-owner"
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
              >
                <option value="">Leave unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Due Date (Optional)" htmlFor="tsk-due">
            <Input
              id="tsk-due"
              type="date"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </Field>

          <Field label="Notes (Optional)" htmlFor="tsk-desc">
            <Textarea
              id="tsk-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Creating...' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Task Detail & History Dialog */}
      <Dialog
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask?.title ?? ''}
        subtitle={
          detailTask
            ? `${detailTask.assignedToName ? `Owner: ${detailTask.assignedToName}` : 'Unassigned'} · Created by ${detailTask.createdByName}`
            : ''
        }
      >
        {detailTask && (
          <div className="space-y-4">
            {detailTask.description && (
              <p className="text-sm leading-relaxed text-[#111111]">{detailTask.description}</p>
            )}
            <div className="space-y-2 border-t border-[#E7E0D7] pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                Comments
              </p>
              {detailTask.comments.map((cm) => (
                <div key={cm.id} className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs">
                  <strong className="text-[#111111]">{cm.authorName}: </strong>
                  <span className="text-[#66615B]">{cm.body}</span>
                </div>
              ))}
              <form onSubmit={addComment} className="flex gap-2">
                <Input
                  aria-label="Add task comment"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add comment..."
                />
                <Button type="submit" size="sm" variant="primary" disabled={busy || !commentText.trim()}>
                  Post
                </Button>
              </form>
            </div>

            {detailTask.history.length > 0 && (
              <div className="space-y-1.5 border-t border-[#E7E0D7] pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                  Activity History
                </p>
                {detailTask.history.map((h) => (
                  <p key={h.id} className="text-xs text-[#66615B]">
                    <strong className="text-[#111111]">{h.actorName}</strong> · {h.action}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
