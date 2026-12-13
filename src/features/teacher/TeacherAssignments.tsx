import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Users } from 'lucide-react';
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

export interface TeacherAssignmentItem {
  id: string;
  offeringId: string;
  title: string;
  instructions: string;
  requirements: string;
  format: 'individual' | 'group';
  dueAt: string;
  status: string;
  courseCode: string;
  courseTitle: string;
  sectionId: string;
  sectionCode: string;
}

export function TeacherAssignments({
  offerings,
  onFormGroups,
}: {
  offerings: TeacherOffering[];
  onFormGroups: (offeringId: string, assignmentId: string) => void;
}) {
  const { notify } = useToast();
  const [items, setItems] = useState<TeacherAssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [offeringId, setOfferingId] = useState(offerings[0]?.offeringId ?? '');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [requirements, setRequirements] = useState('');
  const [format, setFormat] = useState<'group' | 'individual'>('group');
  const [dueAt, setDueAt] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ assignments: TeacherAssignmentItem[] }>('/api/teacher/assignments');
      setItems(res.assignments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assignments.');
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
      await apiRequest('/api/teacher/assignments', {
        method: 'POST',
        body: JSON.stringify({
          offeringId,
          title,
          instructions,
          requirements,
          format,
          dueAt: new Date(dueAt).toISOString(),
        }),
      });
      notify('Assignment created.', 'success');
      setTitle('');
      setInstructions('');
      setRequirements('');
      setDueAt('');
      setShowCreate(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create assignment.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignments"
        subtitle="Create individual or group assignments across your offerings and launch group formation directly."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>Create Assignment</span>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title="No assignments yet"
          description="Create an assignment for one of your course offerings."
        />
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <Card key={a.id} className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#66615B]">
                    <span className="font-mono font-semibold text-[#111111]">
                      {a.courseCode} · {a.sectionCode}
                    </span>
                    <span>·</span>
                    <span>Format: {a.format}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      Due {new Date(a.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#111111]">{a.title}</h2>
                </div>
                <StatusLabel tone="success" label={a.status} />
              </div>

              <p className="text-sm leading-relaxed text-[#111111]">{a.instructions}</p>
              {a.requirements && (
                <p className="text-xs text-[#66615B]">
                  <strong>Deliverable requirements:</strong> {a.requirements}
                </p>
              )}

              {a.format === 'group' && (
                <div className="pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onFormGroups(a.offeringId, a.id)}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Manage Group Formation</span>
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Course Assignment"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Course Offering & Section" htmlFor="asg-off">
            <Select
              id="asg-off"
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
              required
            >
              {offerings.map((o) => (
                <option key={o.offeringId} value={o.offeringId}>
                  {o.courseCode} · {o.sectionCode} ({o.courseTitle})
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Format" htmlFor="asg-fmt">
              <Select
                id="asg-fmt"
                value={format}
                onChange={(e) => setFormat(e.target.value as 'group' | 'individual')}
              >
                <option value="group">Group Assignment</option>
                <option value="individual">Individual Assignment</option>
              </Select>
            </Field>
            <Field label="Due Date" htmlFor="asg-due">
              <Input
                id="asg-due"
                type="date"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Title" htmlFor="asg-title">
            <Input
              id="asg-title"
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field label="Instructions" htmlFor="asg-inst">
            <Textarea
              id="asg-inst"
              required
              minLength={10}
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Field>

          <Field label="Requirements (Optional)" htmlFor="asg-req">
            <Input
              id="asg-req"
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="e.g. Git repository + 5-page report"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Creating...' : 'Create Assignment'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
