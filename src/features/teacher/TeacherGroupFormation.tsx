import { useEffect, useState } from 'react';
import { ArrowRightLeft, Check, RefreshCw, Send, ShieldCheck } from 'lucide-react';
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
  Select,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';
import type { TeacherOffering } from './TeacherCourses.tsx';
import type { TeacherAssignmentItem } from './TeacherAssignments.tsx';

interface StudyGroupRecord {
  id: string;
  assignmentId: string;
  offeringId: string;
  sectionId: string;
  name: string;
  status: 'draft_proposal' | 'approved' | 'published';
  rationale: string;
  imbalanceNotes: string | null;
  members: Array<{
    id: string;
    studentId: string;
    studentName: string;
    responsibility: string;
    status: string;
  }>;
}

export function TeacherGroupFormation({
  offerings,
  initialOfferingId,
  initialAssignmentId,
}: {
  offerings: TeacherOffering[];
  initialOfferingId?: string;
  initialAssignmentId?: string;
}) {
  const { notify } = useToast();
  const [assignments, setAssignments] = useState<TeacherAssignmentItem[]>([]);
  const [groups, setGroups] = useState<StudyGroupRecord[]>([]);
  const [offeringId, setOfferingId] = useState(initialOfferingId || offerings[0]?.offeringId || '');
  const [assignmentId, setAssignmentId] = useState(initialAssignmentId || '');
  const [groupSize, setGroupSize] = useState(3);
  const [criteria, setCriteria] = useState<'balanced_workload' | 'availability_first' | 'neutral_random'>('balanced_workload');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [asgRes, grpRes] = await Promise.all([
        apiRequest<{ assignments: TeacherAssignmentItem[] }>('/api/teacher/assignments'),
        apiRequest<{ groups: StudyGroupRecord[] }>('/api/teacher/groups'),
      ]);
      setAssignments(asgRes.assignments);
      setGroups(grpRes.groups);

      if (!assignmentId && asgRes.assignments.length > 0) {
        const match =
          asgRes.assignments.find((a) => a.offeringId === offeringId && a.format === 'group') ??
          asgRes.assignments.find((a) => a.format === 'group') ??
          asgRes.assignments[0];
        if (match) {
          setOfferingId(match.offeringId);
          setAssignmentId(match.id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load group formation data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const offeringAssignments = assignments.filter(
    (a) => a.offeringId === offeringId && a.format === 'group'
  );
  const activeAssignmentId =
    offeringAssignments.some((a) => a.id === assignmentId)
      ? assignmentId
      : offeringAssignments[0]?.id ?? '';

  const currentGroups = groups.filter((g) => g.assignmentId === activeAssignmentId);
  const hasDrafts = currentGroups.some((g) => g.status === 'draft_proposal');
  const hasApproved = currentGroups.some((g) => g.status === 'approved');
  const allPublished = currentGroups.length > 0 && currentGroups.every((g) => g.status === 'published');

  async function generateProposal() {
    if (!offeringId || !activeAssignmentId) {
      notify('Select a group assignment first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ groupsCreated: number; neutralFallbackUsed: boolean }>(
        '/api/teacher/groups/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            offeringId,
            assignmentId: activeAssignmentId,
            groupSize,
            criteria,
          }),
        }
      );
      notify(
        `Generated ${res.groupsCreated} draft proposals. Review, adjust, and approve before publishing.`,
        'success'
      );
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function moveMember(studentId: string, fromGroupId: string, toGroupId: string) {
    if (!toGroupId || toGroupId === fromGroupId) return;
    setBusy(true);
    try {
      await apiRequest('/api/teacher/groups/adjust', {
        method: 'POST',
        body: JSON.stringify({ studentId, fromGroupId, toGroupId }),
      });
      notify('Member moved between groups.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Move failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function approveGroups() {
    setBusy(true);
    try {
      await apiRequest('/api/teacher/groups/approve', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: activeAssignmentId }),
      });
      notify('Proposed groups approved. You can now publish them to students.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Approval failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function publishGroups() {
    setBusy(true);
    try {
      await apiRequest('/api/teacher/groups/publish', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: activeAssignmentId }),
      });
      notify('Approved groups published to students!', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const selectedOffering = offerings.find((o) => o.offeringId === offeringId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Group Formation"
        subtitle="12-step deterministic group builder. Generated proposals always require explicit teacher approval before students can see them."
      />

      {/* Step 1–6 Controls */}
      <Card className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="1–2. Course & Section" htmlFor="gf-off">
            <Select
              id="gf-off"
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
            >
              {offerings.map((o) => (
                <option key={o.offeringId} value={o.offeringId}>
                  {o.courseCode} · {o.sectionCode}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="3. Group Assignment" htmlFor="gf-asg">
            <Select
              id="gf-asg"
              value={activeAssignmentId}
              onChange={(e) => setAssignmentId(e.target.value)}
            >
              {offeringAssignments.length === 0 ? (
                <option value="">No group assignments in offering</option>
              ) : (
                offeringAssignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))
              )}
            </Select>
          </Field>

          <Field label="4. Target Group Size" htmlFor="gf-size">
            <Input
              id="gf-size"
              type="number"
              min={2}
              max={10}
              value={groupSize}
              onChange={(e) => setGroupSize(Math.max(2, Math.min(10, Number(e.target.value) || 3)))}
            />
          </Field>

          <Field label="5. Balancing Criteria" htmlFor="gf-crit">
            <Select
              id="gf-crit"
              value={criteria}
              onChange={(e) => setCriteria(e.target.value as typeof criteria)}
            >
              <option value="balanced_workload">Balanced Workload (Snake Draft)</option>
              <option value="availability_first">Availability Overlap First</option>
              <option value="neutral_random">Neutral Deterministic Distribution</option>
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E0D7] pt-4">
          <p className="text-xs text-[#66615B]">
            {selectedOffering
              ? `Target section: ${selectedOffering.sectionName} (${selectedOffering.enrolledCount} enrolled)`
              : 'Select an offering'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              disabled={busy || !activeAssignmentId}
              onClick={generateProposal}
            >
              <RefreshCw className="h-4 w-4" />
              <span>{currentGroups.length > 0 ? 'Regenerate Draft Proposal' : 'Generate Proposed Groups'}</span>
            </Button>

            {hasDrafts && (
              <Button variant="primary" disabled={busy} onClick={approveGroups}>
                <ShieldCheck className="h-4 w-4" />
                <span>Approve Proposals</span>
              </Button>
            )}

            {hasApproved && (
              <Button variant="accent" disabled={busy} onClick={publishGroups}>
                <Send className="h-4 w-4" />
                <span>Publish to Students</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Step 7–12 Review, Imbalances, Manual Adjustment, Approval & Publish */}
      {currentGroups.length === 0 ? (
        <EmptyState
          title="No groups generated for this assignment yet"
          description="Click Generate Proposed Groups above to create balanced draft groups for your review."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
            <span>
              Workflow state:{' '}
              <strong className="text-[#111111]">
                {allPublished
                  ? 'Published to Students'
                  : hasApproved
                    ? 'Teacher Approved (Ready to Publish)'
                    : 'Draft Proposal (Hidden from Students)'}
              </strong>
            </span>
            {allPublished && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                <Check className="h-4 w-4" />
                Live in Student Workspace
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {currentGroups.map((grp) => (
              <Card key={grp.id} className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-[#E7E0D7] pb-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#111111]">{grp.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#66615B]">{grp.rationale}</p>
                    {grp.imbalanceNotes && (
                      <p className="mt-1 font-mono text-[11px] text-[#EA580C]">
                        Balance note: {grp.imbalanceNotes}
                      </p>
                    )}
                  </div>
                  <StatusLabel
                    tone={
                      grp.status === 'published'
                        ? 'success'
                        : grp.status === 'approved'
                          ? 'accent'
                          : 'warning'
                    }
                    label={grp.status.replace('_', ' ')}
                  />
                </div>

                <div className="divide-y divide-[#E7E0D7]">
                  {grp.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#111111]">{m.studentName}</p>
                        <p className="text-xs text-[#66615B]">{m.responsibility}</p>
                      </div>
                      {currentGroups.length > 1 && grp.status !== 'published' && (
                        <div className="flex items-center gap-1.5">
                          <ArrowRightLeft className="h-3.5 w-3.5 text-[#66615B]" />
                          <Select
                            aria-label={`Move ${m.studentName} to another group`}
                            value={grp.id}
                            disabled={busy}
                            onChange={(e) => moveMember(m.studentId, grp.id, e.target.value)}
                            className="w-40 text-xs"
                          >
                            {currentGroups.map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
