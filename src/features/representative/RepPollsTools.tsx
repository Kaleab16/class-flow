import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Plus } from 'lucide-react';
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

interface PollRecord {
  id: string;
  kind: 'poll' | 'survey' | 'availability' | 'meeting' | 'event';
  title: string;
  description: string;
  options: Array<{ label: string; count: number }>;
  totalVotes: number;
  myOptionIndex: number | null;
  endsAt: string | null;
  isAnonymous: boolean;
  status: string;
  creatorName: string;
}

export function RepPollsTools() {
  const { notify } = useToast();
  const [polls, setPolls] = useState<PollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [kind, setKind] = useState<PollRecord['kind']>('poll');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [optionsText, setOptionsText] = useState('Option A\nOption B');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ polls: PollRecord[] }>('/api/rep/polls');
      setPolls(res.polls);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load polls.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const options = optionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (options.length < 2) {
      notify('Provide at least two options (one per line).', 'error');
      return;
    }

    setBusy(true);
    try {
      await apiRequest('/api/rep/polls', {
        method: 'POST',
        body: JSON.stringify({ kind, title, description, options, isAnonymous }),
      });
      notify('Poll created.', 'success');
      setTitle('');
      setDescription('');
      setOptionsText('Option A\nOption B');
      setShowCreate(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create poll.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function vote(pollId: string, optionIndex: number) {
    try {
      await apiRequest(`/api/student/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIndex }),
      });
      notify('Vote recorded.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Vote failed.', 'error');
    }
  }

  async function closePoll(pollId: string) {
    try {
      await apiRequest(`/api/rep/polls/${pollId}/close`, { method: 'PATCH' });
      notify('Poll closed.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to close poll.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Polls & Tools"
        subtitle="Section polls, availability checks, meeting times, and event coordination with server-enforced duplicate-vote protection."
        actions={
          <Button variant="accent" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>Create Poll or Check</span>
          </Button>
        }
      />

      {polls.length === 0 ? (
        <EmptyState
          title="No polls created yet"
          description="Create an availability check, survey, or meeting poll for your section."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {polls.map((poll) => (
            <Card key={poll.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#66615B]">
                    {poll.kind} · {poll.isAnonymous ? 'Anonymous' : 'Recorded per account'} ·{' '}
                    <span className="tabular-nums">{poll.totalVotes} votes</span>
                  </p>
                  <h2 className="mt-1 font-display text-base font-semibold text-[#111111]">
                    {poll.title}
                  </h2>
                </div>
                <StatusLabel
                  tone={poll.status === 'open' ? 'success' : 'neutral'}
                  label={poll.status}
                />
              </div>

              {poll.description && (
                <p className="text-xs leading-relaxed text-[#66615B]">{poll.description}</p>
              )}

              <div className="space-y-2">
                {poll.options.map((opt, idx) => {
                  const pct = poll.totalVotes > 0 ? Math.round((opt.count / poll.totalVotes) * 100) : 0;
                  const chosen = poll.myOptionIndex === idx;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      disabled={poll.myOptionIndex !== null || poll.status !== 'open'}
                      onClick={() => vote(poll.id, idx)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-xs ${
                        chosen
                          ? 'border-[#EA580C] bg-[#EA580C]/8 font-semibold text-[#111111]'
                          : 'border-[#E7E0D7] bg-[#FAF7F2]/60 text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {chosen && <CheckCircle2 className="h-4 w-4 text-[#EA580C]" />}
                        <span>{opt.label}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#66615B]">
                        {opt.count} ({pct}%)
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-[#E7E0D7] pt-3 text-xs text-[#66615B]">
                <span>Created by {poll.creatorName}</span>
                {poll.status === 'open' && (
                  <Button size="sm" variant="secondary" onClick={() => closePoll(poll.id)}>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Close Poll</span>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create Poll or Coordination Tool"
        subtitle="Each eligible student account can submit one response."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Type" htmlFor="poll-kind">
            <Select
              id="poll-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as PollRecord['kind'])}
            >
              <option value="poll">Section Poll</option>
              <option value="availability">Availability Check</option>
              <option value="meeting">Meeting Coordination</option>
              <option value="event">Event Coordination</option>
              <option value="survey">Feedback Survey</option>
            </Select>
          </Field>

          <Field label="Question or Title" htmlFor="poll-title">
            <Input
              id="poll-title"
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field label="Context (Optional)" htmlFor="poll-desc">
            <Textarea
              id="poll-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <Field label="Options (One per line)" htmlFor="poll-opts">
            <Textarea
              id="poll-opts"
              rows={4}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
            />
          </Field>

          <label className="flex min-h-[44px] items-center gap-2.5 text-xs font-medium text-[#111111]">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="h-4 w-4 accent-[#EA580C]"
            />
            <span>Hide voter identities in results (duplicate prevention still enforced server-side)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Creating...' : 'Launch Poll'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
