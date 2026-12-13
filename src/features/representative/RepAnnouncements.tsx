import React, { useEffect, useState } from 'react';
import { Archive, Edit3, Eye, Plus } from 'lucide-react';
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
  Textarea,
  Dialog,
  useToast,
} from '../../components/ui/Primitives.tsx';

interface RepAnnouncement {
  id: string;
  title: string;
  body: string;
  category: string;
  status: string;
  authorityType: 'official_teacher' | 'authorized_representative';
  authorName: string;
  offeringId: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export function RepAnnouncements({
  offerings,
}: {
  offerings: Array<{ id: string; courseCode: string; courseTitle: string }>;
}) {
  const { notify } = useToast();
  const [items, setItems] = useState<RepAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<'Academic' | 'Schedule' | 'Logistics' | 'Exams' | 'Events' | 'General'>('Logistics');
  const [offeringId, setOfferingId] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ announcements: RepAnnouncement[] }>('/api/rep/announcements');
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

  function openNew() {
    setEditingId(null);
    setTitle('');
    setBody('');
    setCategory('Logistics');
    setOfferingId('');
    setStatus('published');
    setPreviewMode(false);
    setShowEditor(true);
  }

  function openEdit(item: RepAnnouncement) {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setCategory(item.category as typeof category);
    setOfferingId(item.offeringId ?? '');
    setStatus(item.status === 'draft' ? 'draft' : 'published');
    setPreviewMode(false);
    setShowEditor(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (editingId) {
        await apiRequest(`/api/rep/announcements/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, body, category, offeringId: offeringId || null, status }),
        });
        notify('Announcement updated.', 'success');
      } else {
        await apiRequest('/api/rep/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, body, category, offeringId: offeringId || null, status }),
        });
        notify(status === 'published' ? 'Announcement published to your section.' : 'Draft saved.', 'success');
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
      await apiRequest(`/api/rep/announcements/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'archived' }),
      });
      notify('Announcement archived.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not archive.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        subtitle="Publish authorized representative updates for your section while keeping official teacher communications clearly separated."
        actions={
          <Button variant="accent" onClick={openNew}>
            <Plus className="h-4 w-4" />
            <span>New Representative Notice</span>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Draft or publish a logistics, schedule, or class event update for your section."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#66615B]">
                    <strong className="text-[#111111]">
                      {item.authorityType === 'official_teacher'
                        ? 'Official Teacher (Read-only)'
                        : 'Authorized Representative'}
                    </strong>{' '}
                    · {item.authorName} · {item.category}
                  </p>
                  <h2 className="mt-1 font-display text-base font-semibold text-[#111111]">
                    {item.title}
                  </h2>
                </div>
                <StatusLabel
                  tone={
                    item.status === 'published'
                      ? 'success'
                      : item.status === 'draft'
                        ? 'accent'
                        : 'neutral'
                  }
                  label={item.status}
                />
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line text-[#66615B]">{item.body}</p>
              {item.authorityType === 'authorized_representative' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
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
        title={editingId ? 'Edit Representative Announcement' : 'Create Representative Announcement'}
        subtitle="Published notices appear as Authorized Representative Announcements."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setPreviewMode(!previewMode)}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{previewMode ? 'Back to Edit' : 'Preview'}</span>
            </Button>
          </div>

          {previewMode ? (
            <div className="space-y-2 rounded-xl border border-[#E7E0D7] bg-[#FAF7F2] p-4">
              <p className="text-xs text-[#66615B]">Authorized Representative Notice · {category}</p>
              <h3 className="font-display text-base font-bold text-[#111111]">
                {title || 'Untitled Notice'}
              </h3>
              <p className="text-sm whitespace-pre-line text-[#111111]">
                {body || 'Announcement body preview...'}
              </p>
            </div>
          ) : (
            <>
              <Field label="Title" htmlFor="rep-ann-title">
                <Input
                  id="rep-ann-title"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Category" htmlFor="rep-ann-cat">
                  <Select
                    id="rep-ann-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as typeof category)}
                  >
                    <option value="Logistics">Logistics</option>
                    <option value="Schedule">Schedule</option>
                    <option value="Events">Events</option>
                    <option value="Academic">Academic</option>
                    <option value="General">General</option>
                  </Select>
                </Field>
                <Field label="Course Audience" htmlFor="rep-ann-off">
                  <Select
                    id="rep-ann-off"
                    value={offeringId}
                    onChange={(e) => setOfferingId(e.target.value)}
                  >
                    <option value="">Entire Section</option>
                    {offerings.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.courseCode} · {o.courseTitle}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Message" htmlFor="rep-ann-body">
                <Textarea
                  id="rep-ann-body"
                  required
                  minLength={10}
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
              </Field>
              <Field label="Publication Status" htmlFor="rep-ann-status">
                <Select
                  id="rep-ann-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                >
                  <option value="published">Publish immediately</option>
                  <option value="draft">Save as draft</option>
                </Select>
              </Field>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowEditor(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Saving...' : status === 'published' ? 'Publish' : 'Save Draft'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
