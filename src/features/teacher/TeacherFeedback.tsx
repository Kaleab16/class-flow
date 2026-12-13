import { useEffect, useState } from 'react';
import { AlertCircle, BarChart3, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  ProgressBar,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface FeedbackData {
  polls: Array<{
    id: string;
    kind: string;
    title: string;
    status: string;
    isAnonymous: boolean;
    totalVotes: number;
    options: Array<{ label: string; count: number }>;
    comments: string[];
  }>;
  escalatedRequests: Array<{
    id: string;
    category: string;
    subject: string;
    status: string;
    updatedAt: string;
  }>;
  summary: {
    totalPolls: number;
    totalResponses: number;
    escalatedCount: number;
  };
}

export function TeacherFeedback() {
  const { notify } = useToast();
  const [data, setData] = useState<FeedbackData | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<FeedbackData>('/api/teacher/feedback');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feedback summary.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function resolveEscalated(reqId: string) {
    setBusyId(reqId);
    try {
      await apiRequest(`/api/teacher/feedback/escalated/${reqId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'resolved',
          note: notes[reqId]?.trim() || 'Reviewed and resolved by course instructor.',
        }),
      });
      notify('Escalated request resolved and student notified.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not resolve request.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error || !data) return <ErrorState message={error || 'Missing feedback'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Feedback"
        subtitle="Confidential course pulse summaries, poll trends, and escalated student concerns requiring faculty attention."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-[#66615B]">Active Surveys & Polls</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.summary.totalPolls}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Total Student Responses</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.summary.totalResponses}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Escalated Issues</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.summary.escalatedCount}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#111111]">
            <BarChart3 className="h-4 w-4 text-[#EA580C]" />
            <span>Polls & Pulse Results</span>
          </h2>
          {data.polls.length === 0 ? (
            <EmptyState
              title="No feedback polls yet"
              description="Results from section surveys and availability polls will summarize here."
            />
          ) : (
            data.polls.map((poll) => (
              <Card key={poll.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] text-[#66615B]">
                      {poll.kind} · {poll.isAnonymous ? 'Confidential' : 'Recorded'} · {poll.totalVotes} responses
                    </p>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-[#111111]">
                      {poll.title}
                    </h3>
                  </div>
                  <StatusLabel tone={poll.status === 'open' ? 'success' : 'neutral'} label={poll.status} />
                </div>

                <div className="space-y-2.5">
                  {poll.options.map((opt) => (
                    <ProgressBar
                      key={opt.label}
                      value={opt.count}
                      max={Math.max(1, poll.totalVotes)}
                      label={`${opt.label} (${opt.count})`}
                    />
                  ))}
                </div>

                {poll.comments.length > 0 && (
                  <div className="space-y-1.5 border-t border-[#E7E0D7] pt-3">
                    <p className="text-xs font-semibold text-[#66615B]">Written Feedback</p>
                    {poll.comments.map((cm, idx) => (
                      <p key={idx} className="rounded-lg bg-[#FAF7F2] px-3 py-2 text-xs text-[#111111]">
                        {cm}
                      </p>
                    ))}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#111111]">
            <AlertCircle className="h-4 w-4 text-[#EA580C]" />
            <span>Escalated Student Concerns</span>
          </h2>
          {data.escalatedRequests.length === 0 ? (
            <Card>
              <p className="text-sm text-[#66615B]">
                No escalated requests at the moment. Representatives handle routine logistics unless escalation is needed.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {data.escalatedRequests.map((req) => (
                <Card key={req.id} className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#66615B]">
                    <span>{req.category.replace(/_/g, ' ')}</span>
                    <StatusLabel tone="danger" label="Escalated" />
                  </div>
                  <p className="font-display text-sm font-semibold text-[#111111]">
                    {req.subject}
                  </p>
                  <div className="space-y-2 border-t border-[#E7E0D7] pt-3">
                    <label htmlFor={`esc-note-${req.id}`} className="sr-only">
                      Instructor resolution note
                    </label>
                    <Input
                      id={`esc-note-${req.id}`}
                      value={notes[req.id] ?? ''}
                      onChange={(e) => setNotes({ ...notes, [req.id]: e.target.value })}
                      placeholder="Add official instructor response..."
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      fullWidth
                      disabled={busyId === req.id}
                      onClick={() => resolveEscalated(req.id)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{busyId === req.id ? 'Resolving...' : 'Respond & Resolve'}</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
