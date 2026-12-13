import React, { useEffect, useState } from 'react';
import { Archive, Edit3, Eye, Plus } from 'lucide-react';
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

interface TeacherAnnouncement {
  id: string;
  title: string;
  body: string;
  category: string;
  status: string;
  authorityType: 'official_teacher' | 'authorized_representative';
  authorName: string;
  offeringId: string | null;
  sectionId: string;
  scheduledFor: string | null;
  publishedAt: string | null;
}

export function TeacherAnnouncements({ offerings }: { offerings: TeacherOffering[] }) {
  const { notify } = useToast();
  const [items, setItems] = useState<TeacherAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<'Academic' | 'Schedule' | 'Exams' | 'Logistics' | 'General'>('Academic');
  const [offeringId, setOfferingId] = useState(offerings[0]?.offeringId ?? '');
  const [status, setStatus] = useState<'draft' | 'scheduled' | 'published'>('published');
  const [scheduledFor, setScheduledFor] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ announcements: TeacherAnnouncement[] }>('/api/teacher/announcements');
      setItems(res.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditingId(null);
    setTitle('');
    setBody('');
    setCategory('Academic');
    setOfferingId(offerings[0]?.offeringId ?? '');
    setStatus('published');
    setScheduledFor('');
    setPreviewMode(false);
    setShowEditor(true);
  }

  function openEdit(item: TeacherAnnouncement) {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setCategory(item.category as typeof category);
    setOfferingId(item.offeringId ?? offerings[0]?.offeringId ?? '');
    setStatus(item.status === 'draft' ? 'draft' : item.status === 'scheduled' ? 'scheduled' : 'published');
    setScheduledFor(item.scheduledFor ? item.scheduledFor.slice(0, 16) : '');
    setPreviewMode(false);
    setShowEditor(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        title,
        body,
        category,
        offeringId: offeringId || null,
        status,
        scheduledFor: status === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : null,
      };
      if (editingId) {
        await apiRequest(`/api/teacher/announcements/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Official announcement updated.', 'success');
      } else {
        await apiRequest('/api/teacher/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(
          status === 'published'
            ? 'Official teacher announcement published.'
            : `Announcement saved (${status}).`,
          'success'
        );
      }
      setShowEditor(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function archiveItem(id: string) {
    try {
      await apiRequest(`/api/teacher/announcements/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'archived' }),
      });
      notify('Announcement archived.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Archive failed.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        subtitle="Publish official faculty communications scoped by course offering and section."
        actions={
          <Button variant="accent" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>New Official Notice</span>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Publish an official notice to any of your assigned course sections."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#66615B]">
                    <strong className="text-[#111111]">
                      {item.authorityType === 'official_teacher'
                        ? 'Official Teacher Announcement'
                        : 'Authorized Representative Notice'}
                    </strong>{' '}
                    · {item.authorName} · {item.category}
                  </p>
                  <h2 className="mt-1 font-display text-base font-semibold text-[#111111]">
                    {item.title}
                  </h2>
                </div>
                <StatusLabel
                  tone={item.status === 'published' ? 'success' : item.status === 'archived' ? 'neutral' : 'accent'}
                  label={item.status}
                />
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line text-[#66615B]">{item.body}</p>
              {item.authorityType === 'official_teacher' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(item)}>
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Button>
                  {item.status !== 'archived' && (
                    <Button size="sm" variant="ghost" onClick={() => archiveItem(item.id)}>
                      <Archive className="h-3.5 w-3.5" />
                      <span>Archive</span>
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showEditor}
        onClose={() => setShowEditor(false)}
        title={editingId ? 'Edit Official Announcement' : 'Create Official Announcement'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" size="sm" variant="secondary" onClick={() => setPreviewMode(!previewMode)}>
              <Eye className="h-3.5 w-3.5" />
              <span>{previewMode ? 'Edit' : 'Preview'}</span>
            </Button>
          </div>

          {previewMode ? (
            <div className="space-y-2 rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] p-4">
              <p className="text-xs font-semibold text-[#EA580C]">Official Teacher Announcement · {category}</p>
              <h3 className="font-display text-base font-bold text-[#111111]">{title || 'Untitled'}</h3>
              <p className="text-sm whitespace-pre-line text-[#111111]">{body || 'No body yet...'}</p>
            </div>
          ) : (
            <>
              <Field label="Course Offering & Section Audience" htmlFor="tch-ann-off">
                <Select
                  id="tch-ann-off"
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
                <Field label="Category" htmlFor="tch-ann-cat">
                  <Select
                    id="tch-ann-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as typeof category)}
                  >
                    <option value="Academic">Academic</option>
                    <option value="Exams">Exams</option>
                    <option value="Schedule">Schedule</option>
                    <option value="Logistics">Logistics</option>
                    <option value="General">General</option>
                  </Select>
                </Field>
                <Field label="Publication" htmlFor="tch-ann-status">
                  <Select
                    id="tch-ann-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as typeof status)}
                  >
                    <option value="published">Publish now</option>
                    <option value="scheduled">Schedule</option>
                    <option value="draft">Save draft</option>
                  </Select>
                </Field>
              </div>
              {status === 'scheduled' && (
                <Field label="Scheduled Date & Time" htmlFor="tch-ann-sched">
                  <Input
                    id="tch-ann-sched"
                    type="datetime-local"
                    required
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                  />
                </Field>
              )}
              <Field label="Title" htmlFor="tch-ann-title">
                <Input
                  id="tch-ann-title"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Field>
              <Field label="Message" htmlFor="tch-ann-body">
                <Textarea
                  id="tch-ann-body"
                  required
                  minLength={10}
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </Field>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowEditor(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Saving...' : status === 'published' ? 'Publish Official Notice' : 'Save'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
