import { useEffect, useMemo, useState } from 'react';
import { Check, FileDown, Search } from 'lucide-react';
import { apiRequest, downloadPrivateFile } from '../../lib/api.ts';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  PageHeader,
  SegmentedTabs,
  Select,
  StatusLabel,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface StudentAnnouncement {
  id: string;
  title: string;
  body: string;
  category: string;
  authorityType: 'official_teacher' | 'authorized_representative';
  authorRole: string;
  authorName: string;
  attachmentFileId: string | null;
  attachmentName: string | null;
  publishedAt: string;
  readAt: string | null;
  acknowledgedAt: string | null;
}

export function StudentAnnouncements() {
  const { notify } = useToast();
  const [items, setItems] = useState<StudentAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [dateWindow, setDateWindow] = useState<'all' | '7d' | '30d'>('all');
  const [selected, setSelected] = useState<StudentAnnouncement | null>(null);
  const [acking, setAcking] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ announcements: StudentAnnouncement[] }>('/api/student/announcements');
      setItems(res.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    return items.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (dateWindow === '7d' && now - new Date(item.publishedAt).getTime() > 7 * 86400000) return false;
      if (dateWindow === '30d' && now - new Date(item.publishedAt).getTime() > 30 * 86400000) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.body.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, category, dateWindow, search]);

  async function openAnnouncement(item: StudentAnnouncement) {
    setSelected(item);
    if (!item.readAt) {
      try {
        const res = await apiRequest<{ readAt: string }>(`/api/student/announcements/${item.id}/read`, {
          method: 'POST',
        });
        setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, readAt: res.readAt } : x)));
        setSelected((prev) => (prev && prev.id === item.id ? { ...prev, readAt: res.readAt } : prev));
      } catch {
        // Non-blocking
      }
    }
  }

  async function acknowledge(id: string) {
    setAcking(true);
    try {
      const res = await apiRequest<{ acknowledgedAt: string }>(
        `/api/student/announcements/${id}/acknowledge`,
        { method: 'POST' }
      );
      setItems((prev) =>
        prev.map((x) =>
          x.id === id ? { ...x, readAt: x.readAt ?? res.acknowledgedAt, acknowledgedAt: res.acknowledgedAt } : x
        )
      );
      setSelected((prev) =>
        prev && prev.id === id
          ? { ...prev, readAt: prev.readAt ?? res.acknowledgedAt, acknowledgedAt: res.acknowledgedAt }
          : prev
      );
      notify('Announcement acknowledged.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to acknowledge announcement.', 'error');
    } finally {
      setAcking(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        subtitle="Official course notices from faculty and section updates from your authorized class representatives."
      />

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#66615B]" />
          <Input
            aria-label="Search announcements"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notices or authors..."
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-auto min-w-[140px]"
          >
            <option value="All">All categories</option>
            <option value="Academic">Academic</option>
            <option value="Schedule">Schedule</option>
            <option value="Logistics">Logistics</option>
            <option value="Exams">Exams</option>
            <option value="Events">Events</option>
            <option value="General">General</option>
          </Select>

          <SegmentedTabs
            value={dateWindow}
            onChange={setDateWindow}
            items={[
              { value: 'all', label: 'All dates' },
              { value: '7d', label: '7 days' },
              { value: '30d', label: '30 days' },
            ]}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching announcements"
          description="Try clearing your search or choosing a wider date range."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Card key={item.id} padding="p-0" className="overflow-hidden">
              <button
                type="button"
                onClick={() => openAnnouncement(item)}
                className="flex w-full flex-col gap-2 p-5 text-left transition-colors hover:bg-[#FAF7F2]/70"
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[#66615B]">
                  <span>
                    <strong className="font-semibold text-[#111111]">
                      {item.authorityType === 'official_teacher'
                        ? 'Official Teacher Announcement'
                        : 'Authorized Representative Notice'}
                    </strong>{' '}
                    · {item.authorName} · {item.category} ·{' '}
                    <span className="font-mono tabular-nums">
                      {new Date(item.publishedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </span>
                  <StatusLabel
                    tone={item.acknowledgedAt ? 'success' : item.readAt ? 'neutral' : 'accent'}
                    label={item.acknowledgedAt ? 'Acknowledged' : item.readAt ? 'Read' : 'Unread'}
                  />
                </div>
                <h2 className="font-display text-base font-semibold text-[#111111]">{item.title}</h2>
                <p className="line-clamp-2 text-sm leading-relaxed text-[#66615B]">{item.body}</p>
              </button>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ''}
        subtitle={
          selected
            ? `${selected.authorityType === 'official_teacher' ? 'Official Teacher' : 'Authorized Representative'} · ${selected.authorName} · ${selected.category}`
            : ''
        }
        footer={
          selected && (
            <>
              {selected.attachmentFileId && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    downloadPrivateFile(
                      selected.attachmentFileId!,
                      selected.attachmentName || 'attachment.pdf'
                    ).catch((err) => notify(err.message, 'error'))
                  }
                >
                  <FileDown className="h-4 w-4" />
                  <span>{selected.attachmentName || 'Download Attachment'}</span>
                </Button>
              )}
              {selected.acknowledgedAt ? (
                <span className="inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-emerald-800">
                  <Check className="h-4 w-4" />
                  Acknowledged on{' '}
                  {new Date(selected.acknowledgedAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              ) : (
                <Button variant="accent" disabled={acking} onClick={() => acknowledge(selected.id)}>
                  <Check className="h-4 w-4" />
                  <span>{acking ? 'Recording...' : 'Acknowledge Notice'}</span>
                </Button>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-sm leading-relaxed whitespace-pre-line text-[#111111]">
            {selected.body}
          </div>
        )}
      </Dialog>
    </div>
  );
}
