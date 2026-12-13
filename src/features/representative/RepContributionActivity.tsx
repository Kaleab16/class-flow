import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import {
  Card,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SegmentedTabs,
  StatusLabel,
} from '../../components/ui/Primitives.tsx';

interface ContributionResponse {
  heatmapDays: Array<{ date: string; individual: number; shared: number; total: number }>;
  events: Array<{
    id: string;
    userName: string;
    userRole: string;
    eventType: string;
    scope: 'individual' | 'shared';
    title: string;
    weight: number;
    occurredOn: string;
  }>;
  totals: { individual: number; shared: number; myEvents: number };
}

export function RepContributionActivity() {
  const [data, setData] = useState<ContributionResponse | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'individual' | 'shared'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ContributionResponse>('/api/rep/contributions');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verified contributions.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Build last 84 days (12 weeks) grid for GitHub-style heatmap
  const calendarDays = useMemo(() => {
    const map = new Map((data?.heatmapDays ?? []).map((d) => [d.date, d]));
    const days: Array<{ date: string; value: number; shared: number; individual: number }> = [];
    const today = new Date();
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const hit = map.get(iso);
      const individual = hit?.individual ?? 0;
      const shared = hit?.shared ?? 0;
      const value =
        scopeFilter === 'individual' ? individual : scopeFilter === 'shared' ? shared : individual + shared;
      days.push({ date: iso, value, shared, individual });
    }
    return days;
  }, [data, scopeFilter]);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error || !data) return <ErrorState message={error || 'Missing data'} onRetry={load} />;

  const visibleEvents = data.events.filter((e) => scopeFilter === 'all' || e.scope === scopeFilter);

  function cellColor(val: number) {
    if (val === 0) return 'bg-[#F2EEE7] border-[#E7E0D7]';
    if (val === 1) return 'bg-[#EA580C]/25 border-[#EA580C]/30';
    if (val <= 3) return 'bg-[#EA580C]/55 border-[#EA580C]/60';
    return 'bg-[#EA580C] border-[#EA580C]';
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contribution Activity"
        subtitle="Verified coordination ledger counting only completed tasks, resolved requests, joint reviews, and group milestones — never clicks or logins."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-[#66615B]">Shared Coordination Weight</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.totals.shared}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Individual Work Weight</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.totals.individual}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-[#66615B]">Your Verified Actions</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#111111]">
            {data.totals.myEvents}
          </p>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#111111]">
              12-Week Verified Activity Heatmap
            </h2>
            <p className="text-xs text-[#66615B]">
              Hover or tap any square to inspect verified coordination weight by day.
            </p>
          </div>
          <SegmentedTabs
            value={scopeFilter}
            onChange={setScopeFilter}
            items={[
              { value: 'all', label: 'All' },
              { value: 'shared', label: 'Shared' },
              { value: 'individual', label: 'Individual' },
            ]}
          />
        </div>

        <div className="pb-1">
          <div className="grid w-full grid-cols-12 gap-1 sm:grid-cols-14 sm:gap-1.5">
            {calendarDays.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.value} verified weight (${day.shared} shared, ${day.individual} individual)`}
                className={`h-5 w-full rounded-sm border ${cellColor(day.value)}`}
              />
            ))}
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#111111]">
          Verified Contribution Ledger
        </h2>
        <div className="divide-y divide-[#E7E0D7]">
          {visibleEvents.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-[#111111]">{ev.title}</p>
                <p className="text-xs text-[#66615B]">
                  {ev.userName} · {ev.eventType.replace(/_/g, ' ')} ·{' '}
                  <span className="font-mono tabular-nums">{ev.occurredOn}</span>
                </p>
              </div>
              <StatusLabel
                tone={ev.scope === 'shared' ? 'accent' : 'neutral'}
                label={`${ev.scope} (+${ev.weight})`}
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
