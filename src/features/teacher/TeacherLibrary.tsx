import React, { useEffect, useMemo, useState } from 'react';
import { Archive, FileDown, Plus, Search } from 'lucide-react';
import { apiRequest, downloadPrivateFile, uploadPrivateFile } from '../../lib/api.ts';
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

interface LibraryResource {
  id: string;
  offeringId: string;
  title: string;
  description: string;
  category: string;
  version: string;
  approvalStatus: 'pending' | 'approved' | 'archived';
  fileId: string;
  fileName: string;
  sizeBytes: number;
  courseCode: string;
  sectionCode: string;
  updatedAt: string;
}

export function TeacherLibrary({ offerings }: { offerings: TeacherOffering[] }) {
  const { notify } = useToast();
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  // Upload form
  const [offeringId, setOfferingId] = useState(offerings[0]?.offeringId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'Syllabus' | 'Lecture Notes' | 'Lab Guide' | 'Readings' | 'Rubric' | 'Exam Prep'>('Lecture Notes');
  const [version, setVersion] = useState('1.0');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ resources: LibraryResource[] }>('/api/teacher/library');
      setResources(res.resources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load academic library.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      if (catFilter !== 'All' && r.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.courseCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [resources, catFilter, search]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      notify('Select a PDF or supported document file first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadPrivateFile(selectedFile, {
        visibility: 'section_resources',
        offeringId,
      });
      await apiRequest('/api/teacher/library', {
        method: 'POST',
        body: JSON.stringify({
          offeringId,
          fileId: uploaded.id,
          title,
          description,
          category,
          version,
        }),
      });
      notify('Resource uploaded and published to authorized students.', 'success');
      setTitle('');
      setDescription('');
      setSelectedFile(null);
      setShowUpload(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function updateResource(id: string, patch: { approvalStatus?: string; version?: string }) {
    try {
      await apiRequest(`/api/teacher/library/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('Resource updated.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  }

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Library"
        subtitle="Manage course resources with private authenticated delivery, version tracking, approval status, and archiving."
        actions={
          <Button variant="accent" onClick={() => setShowUpload(true)}>
            <Plus className="h-4 w-4" />
            <span>Upload Resource</span>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#66615B]" />
          <Input
            aria-label="Search library resources"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resources..."
            className="pl-10"
          />
        </div>
        <Select
          aria-label="Filter by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="All">All categories</option>
          <option value="Syllabus">Syllabus</option>
          <option value="Lecture Notes">Lecture Notes</option>
          <option value="Lab Guide">Lab Guide</option>
          <option value="Readings">Readings</option>
          <option value="Rubric">Rubric</option>
          <option value="Exam Prep">Exam Prep</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching resources"
          description="Upload PDFs, lecture notes, lab guides, or rubrics for your sections."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((res) => (
            <Card key={res.id} className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#66615B]">
                  <span className="font-mono font-semibold text-[#111111]">
                    {res.courseCode} · {res.sectionCode}
                  </span>
                  <span>·</span>
                  <span>{res.category}</span>
                  <span>·</span>
                  <span className="font-mono">v{res.version}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{Math.ceil(res.sizeBytes / 1024)} KB</span>
                </div>
                <h2 className="font-display text-base font-semibold text-[#111111]">{res.title}</h2>
                {res.description && <p className="text-xs text-[#66615B]">{res.description}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <StatusLabel
                  tone={res.approvalStatus === 'approved' ? 'success' : 'neutral'}
                  label={res.approvalStatus}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    downloadPrivateFile(res.fileId, res.fileName).catch((err) =>
                      notify(err.message, 'error')
                    )
                  }
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Open</span>
                </Button>
                {res.approvalStatus !== 'archived' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => updateResource(res.id, { approvalStatus: 'archived' })}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Archive</span>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload Course Resource"
        subtitle="Files are stored privately and served only to enrolled students and faculty."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <Field label="Course Offering" htmlFor="lib-off">
            <Select
              id="lib-off"
              value={offeringId}
              onChange={(e) => setOfferingId(e.target.value)}
              required
            >
              {offerings.map((o) => (
                <option key={o.offeringId} value={o.offeringId}>
                  {o.courseCode} · {o.sectionCode}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category" htmlFor="lib-cat">
              <Select
                id="lib-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
              >
                <option value="Lecture Notes">Lecture Notes</option>
                <option value="Lab Guide">Lab Guide</option>
                <option value="Syllabus">Syllabus</option>
                <option value="Readings">Readings</option>
                <option value="Rubric">Rubric</option>
                <option value="Exam Prep">Exam Prep</option>
              </Select>
            </Field>
            <Field label="Version" htmlFor="lib-ver">
              <Input
                id="lib-ver"
                required
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Resource Title" htmlFor="lib-title">
            <Input
              id="lib-title"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field label="Description" htmlFor="lib-desc">
            <Textarea
              id="lib-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <Field label="Document File (PDF, DOCX, TXT, MD, CSV, PNG, JPG · max 5 MB)" htmlFor="lib-file">
            <input
              id="lib-file"
              type="file"
              required
              accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.docx"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-[#66615B] file:mr-3 file:rounded-lg file:border file:border-[#E7E0D7] file:bg-[#F2EEE7] file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#111111]"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowUpload(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? 'Uploading...' : 'Upload & Approve'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
