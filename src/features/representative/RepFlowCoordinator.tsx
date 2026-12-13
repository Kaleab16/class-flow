import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, GitBranch } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  Button,
  Card,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface FlowData {
  sectionId: string;
  overloadedCount: number;
  workloads: Array<{
    studentId: string;
    name: string;
    role: string;
    availabilityHours: string | null;
    activeTasks: number;
    activeGroupResponsibilities: number;
    totalLoadScore: number;
    status: 'light' | 'balanced' | 'overloaded';
  }>;
  unassignedTasks: Array<{ id: string; title: string; priority: string; dueAt: string | null }>;
  upcomingDeadlines: Array<{ id: string; title: string; dueAt: string; kind: string }>;
  recommendations: Array<{
    id: string;
    kind: string;
    title: string;
    targetId: string;
    suggestedAssigneeId: string | null;
    suggestedAssigneeName: string | null;
    rationale: string;
    neutralFallbackUsed: boolean;
  }>;
}

export function FlowCoordinatorPanel({
  endpoint,
  allowRepApply = false,
}: {
  endpoint: string;
  allowRepApply?: boolean;
}) {
  const { notify } = useToast();
  const [data, setData] = useState<FlowData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<FlowData>(endpoint);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Flow Coordinator analysis.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [endpoint]);

  async function applyAssignment(recId: string, taskId: string, assigneeId: string) {
    setApplyingId(recId);
    try {
      await apiRequest('/api/rep/flow/apply', {
        method: 'POST',
        body: JSON.stringify({ taskId, assigneeId }),
      });
      notify('Operational task assignment applied.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not apply recommendation.', 'error');
    } finally {
      setApplyingId(null);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !data) return <ErrorState message={error || 'Missing Flow data'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Flow Coordinator"
        subtitle="Deterministic workload balancing, overload detection, unassigned work detection, and explainable operational recommendations."
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <GitBranch className="h-4 w-4" />
            <span>Re-evaluate Section</span>
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-[#66615B]">Overloaded Members</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.overloadedCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Unassigned Open Tasks</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.unassignedTasks.length}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Upcoming Deadlines</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.upcomingDeadlines.length}
          </p>
        </Card>
      </div>

      {/* Explainable Recommendations */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[#111111]">
          Explainable Recommendations
        </h2>
        {data.recommendations.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>Section workload is balanced and all active tasks have owners.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#E7E0D7]">
            {data.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#EA580C]" />
                    <p className="text-sm font-semibold text-[#111111]">{rec.title}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-[#66615B]">{rec.rationale}</p>
                  {rec.neutralFallbackUsed && (
                    <p className="font-mono text-[11px] text-[#66615B]">
                      Neutral load distribution applied (no fabricated skill assumptions).
                    </p>
                  )}
                </div>

                {allowRepApply &&
                  rec.kind === 'assign_unassigned_task' &&
                  rec.suggestedAssigneeId && (
                    <Button
                      size="sm"
                      variant="accent"
                      disabled={applyingId === rec.id}
                      onClick={() =>
                        applyAssignment(rec.id, rec.targetId, rec.suggestedAssigneeId!)
                      }
                    >
                      {applyingId === rec.id ? 'Assigning...' : 'Apply Assignment'}
                    </Button>
                  )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Section Workload Table / Mobile Cards */}
      <Card className="space-y-4">
        <h2 className="font-display text-base font-semibold text-[#111111]">
          Section Workload & Availability
        </h2>

        <div className="space-y-2.5 md:hidden">
          {data.workloads.map((w) => (
            <div key={w.studentId} className="rounded-xl border border-[#E7E0D7] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#111111]">{w.name}</p>
                <StatusLabel
                  tone={
                    w.status === 'overloaded'
                      ? 'danger'
                      : w.status === 'balanced'
                        ? 'success'
                        : 'neutral'
                  }
                  label={`${w.status} (${w.totalLoadScore})`}
                />
              </div>
              <p className="mt-1 text-xs text-[#66615B]">
                {w.role} · Tasks: {w.activeTasks} · Group items: {w.activeGroupResponsibilities}
              </p>
              <p className="mt-1 text-xs text-[#66615B]">
                Availability: {w.availabilityHours || 'Not specified (neutral distribution)'}
              </p>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E7E0D7] text-xs font-semibold text-[#66615B]">
              <tr>
                <th className="py-2.5 pr-4">Member</th>
                <th className="py-2.5 pr-4">Availability</th>
                <th className="py-2.5 pr-4 text-right">Open Tasks</th>
                <th className="py-2.5 pr-4 text-right">Group Items</th>
                <th className="py-2.5 pr-4 text-right">Load Score</th>
                <th className="py-2.5 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D7]">
              {data.workloads.map((w) => (
                <tr key={w.studentId}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-[#111111]">{w.name}</p>
                    <p className="text-xs text-[#66615B]">{w.role}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-[#66615B]">
                    {w.availabilityHours || 'Not specified'}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">{w.activeTasks}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {w.activeGroupResponsibilities}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                    {w.totalLoadScore}
                  </td>
                  <td className="py-3 text-right">
                    <StatusLabel
                      tone={
                        w.status === 'overloaded'
                          ? 'danger'
                          : w.status === 'balanced'
                            ? 'success'
                            : 'neutral'
                      }
                      label={w.status}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
