import React, { useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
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
  Select,
  StatusLabel,
  Textarea,
  useToast,
} from '../../components/ui/Primitives.tsx';
import type { TeacherOffering } from './TeacherCourses.tsx';

interface DelegatedTask {
  id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  dueAt: string | null;
  assignedToName: string | null;
  assignedGroupName: string | null;
}

export function TeacherDelegatedTasks({ offerings }: { offerings: TeacherOffering[] }) {
  const { notify } = useToast();
  const [tasks, setTasks] = useState<DelegatedTask[]>([]);
  const [targets, setTargets] = useState<{
    users: Array<{ id: string; name: string; role: string }>;
    groups: Array<{ id: string; name: string }>;
  }>({ users: [], groups: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [offeringId, setOfferingId] = useState(offerings[0]?.offeringId ?? '');
  const [targetType, setTargetType] = useState<'user' | 'group'>('user');
  const [assignedToId, setAssignedToId] = useState('');
  const [assignedGroupId, setAssignedGroupId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [dueAt, setDueAt] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        tasks: DelegatedTask[];
        targets: {
          users: Array<{ id: string; name: string; role: string }>;
          groups: Array<{ id: string; name: string }>;
        };
      }>('/api/teacher/delegated-tasks');
      setTasks(res.tasks);
      setTargets(res.targets);
      if (res.targets.users[0] && !assignedToId) setAssignedToId(res.targets.users[0].id);
      if (res.targets.groups[0] && !assignedGroupId) setAssignedGroupId(res.targets.groups[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load delegated tasks.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/teacher/delegated-tasks', {
        method: 'POST',
        body: JSON.stringify({
          offeringId,
          title,
          description,
          priority,
          taskType: 'delegated',
          assignedToId: targetType === 'user' ? assignedToId || null : null,
          assignedGroupId: targetType === 'group' ? assignedGroupId || null : null,
          dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        }),
      });
      notify('Operational task delegated.', 'success');
      setTitle('');
      setDescription('');
      setDueAt('');
      setShowCreate(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delegation failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delegated Tasks"
        subtitle="Delegate operational coordination tasks to class representatives, students, or published groups."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>Delegate Operational Task</span>
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-[#E7E0D7] bg-[#F2EEE7]/70 px-4 py-2.5 text-xs text-[#66615B]">
        <Shield className="h-4 w-4 shrink-0 text-[#EA580C]" />
        <span>
          Delegation assigns operational follow-up only and never transfers grading or academic authority.
        </span>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          title="No delegated tasks yet"
          description="Delegate lab setup checks, walkthrough sign-up coordination, or room prep tasks."
        />
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => (
            <Card key={t.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-display text-base font-semibold text-[#111111]">{t.title}</p>
                <p className="mt-0.5 text-xs text-[#66615B]">
                  Owner: <strong className="text-[#111111]">{t.assignedToName || t.assignedGroupName || 'Unassigned'}</strong> ·{' '}
                  Priority: {t.priority}
                  {t.dueAt && ` · Due ${new Date(t.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                </p>
                {t.description && <p className="mt-1 text-xs text-[#66615B]">{t.description}</p>}
              </div>
              <StatusLabel
                tone={t.status === 'done' ? 'success' : t.status === 'in_progress' ? 'accent' : 'neutral'}
                label={t.status.replace('_', ' ')}
              />
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Delegate Operational Task"
        subtitle="Assign to a representative, student, or project group."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Course Offering" htmlFor="del-off">
            <Select id="del-off" value={offeringId} onChange={(e) => setOfferingId(e.target.value)}>
              {offerings.map((o) => (
                <option key={o.offeringId} value={o.offeringId}>
                  {o.courseCode} · {o.sectionCode}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Delegate To" htmlFor="del-type">
              <Select
                id="del-type"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as 'user' | 'group')}
              >
                <option value="user">Representative / Student</option>
                <option value="group">Published Project Group</option>
              </Select>
            </Field>

            {targetType === 'user' ? (
              <Field label="Recipient" htmlFor="del-user">
                <Select
                  id="del-user"
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                >
                  {targets.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Project Group" htmlFor="del-grp">
                <Select
                  id="del-grp"
                  value={assignedGroupId}
                  onChange={(e) => setAssignedGroupId(e.target.value)}
                >
                  {targets.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          <Field label="Task Title" htmlFor="del-title">
            <Input
              id="del-title"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Priority" htmlFor="del-pri">
              <Select
                id="del-pri"
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
            <Field label="Due Date" htmlFor="del-due">
              <Input
                id="del-due"
                type="date"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Instructions" htmlFor="del-desc">
            <Textarea
              id="del-desc"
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
              {busy ? 'Delegating...' : 'Delegate Task'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
