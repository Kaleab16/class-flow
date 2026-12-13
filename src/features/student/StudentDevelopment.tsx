import React, { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Clock } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  Button,
  Card,
  ErrorState,
  Field,
  LoadingSkeleton,
  PageHeader,
  ProgressBar,
  Textarea,
  useToast,
} from '../../components/ui/Primitives.tsx';

export interface LearningModuleItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  objectives: string[];
  lessons: Array<{
    id: string;
    title: string;
    durationMinutes: number;
    content: string;
    takeaway: string;
  }>;
  practicalActivity: string;
  completedLessons: string[];
  activitySubmittedText: string;
  completedAt: string | null;
}

export function LearningWorkspaceView({
  endpoint,
  title,
  subtitle,
}: {
  endpoint: string;
  title: string;
  subtitle: string;
}) {
  const { notify } = useToast();
  const [modules, setModules] = useState<LearningModuleItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activityDraft, setActivityDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ modules: LearningModuleItem[] }>(endpoint);
      setModules(res.modules);
      if (res.modules.length > 0 && !activeId) {
        setActiveId(res.modules[0].id);
        setActivityDraft(res.modules[0].activitySubmittedText || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning modules.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [endpoint]);

  const active = modules.find((m) => m.id === activeId) ?? modules[0] ?? null;

  function selectModule(mod: LearningModuleItem) {
    setActiveId(mod.id);
    setActivityDraft(mod.activitySubmittedText || '');
  }

  async function toggleLesson(lessonId: string) {
    if (!active) return;
    setSaving(true);
    try {
      const res = await apiRequest<{
        completedLessons: string[];
        completedAt: string | null;
      }>(`/api/student/development/${active.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({ toggleLessonId: lessonId }),
      });
      setModules((prev) =>
        prev.map((m) =>
          m.id === active.id
            ? { ...m, completedLessons: res.completedLessons, completedAt: res.completedAt }
            : m
        )
      );
      notify('Lesson progress updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update lesson progress.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!active || activityDraft.trim().length < 10) {
      notify('Please write at least 10 characters for your practical reflection.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{
        completedLessons: string[];
        activitySubmittedText: string;
        completedAt: string | null;
      }>(`/api/student/development/${active.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({ activitySubmittedText: activityDraft.trim() }),
      });
      setModules((prev) =>
        prev.map((m) =>
          m.id === active.id
            ? {
                ...m,
                activitySubmittedText: res.activitySubmittedText,
                completedAt: res.completedAt,
              }
            : m
        )
      );
      notify(
        res.completedAt ? 'Module completed and recorded!' : 'Practical activity saved.',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save activity.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const completedCount = modules.filter((m) => Boolean(m.completedAt)).length;
  const totalLessons = modules.reduce((s, m) => s + m.lessons.length, 0);
  const doneLessons = modules.reduce((s, m) => s + m.completedLessons.length, 0);

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />

      <Card className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ProgressBar
          value={doneLessons}
          max={Math.max(1, totalLessons)}
          label={`Lessons completed (${doneLessons} of ${totalLessons})`}
        />
        <ProgressBar
          value={completedCount}
          max={Math.max(1, modules.length)}
          label={`Full modules completed (${completedCount} of ${modules.length})`}
        />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Module Directory */}
        <div className="space-y-2 lg:col-span-4">
          {modules.map((mod, idx) => {
            const isSelected = mod.id === active?.id;
            const lessonPct = `${mod.completedLessons.length}/${mod.lessons.length}`;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => selectModule(mod)}
                className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#111111] bg-white'
                    : 'border-[#E7E0D7] bg-white/80 hover:border-[#111111]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] text-[#66615B]">
                    {String(idx + 1).padStart(2, '0')}. {lessonPct} lessons
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#111111]">{mod.title}</p>
                </div>
                {mod.completedAt && (
                  <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-700" />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Module Reader */}
        {active && (
          <div className="space-y-5 lg:col-span-8">
            <Card className="space-y-5">
              <div className="border-b border-[#E7E0D7] pb-4">
                <h2 className="font-display text-xl font-bold text-[#111111]">{active.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#66615B]">{active.summary}</p>
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
                    Learning Objectives
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#111111]">
                    {active.objectives.map((obj) => (
                      <li key={obj} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EA580C]" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-4">
                {active.lessons.map((lesson) => {
                  const done = active.completedLessons.includes(lesson.id);
                  return (
                    <div
                      key={lesson.id}
                      className="rounded-xl border border-[#E7E0D7] bg-[#FAF7F2]/70 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-[#111111]">
                          {lesson.title}
                        </h3>
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-[#66615B]">
                          <Clock className="h-3.5 w-3.5" />
                          {lesson.durationMinutes} min
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-[#111111]">{lesson.content}</p>
                      <p className="mt-3 text-xs font-medium text-[#66615B]">
                        Key takeaway: <span className="text-[#111111]">{lesson.takeaway}</span>
                      </p>
                      <div className="mt-3">
                        <Button
                          size="sm"
                          variant={done ? 'secondary' : 'primary'}
                          disabled={saving}
                          onClick={() => toggleLesson(lesson.id)}
                        >
                          {done ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                              <span>Completed</span>
                            </>
                          ) : (
                            <>
                              <Circle className="h-4 w-4" />
                              <span>Mark Lesson Complete</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={saveActivity} className="space-y-3 border-t border-[#E7E0D7] pt-5">
                <h3 className="font-display text-base font-semibold text-[#111111]">
                  Practical Activity
                </h3>
                <p className="text-sm leading-relaxed text-[#66615B]">{active.practicalActivity}</p>
                <Field label="Your Practical Response" htmlFor="activity-response">
                  <Textarea
                    id="activity-response"
                    rows={4}
                    value={activityDraft}
                    onChange={(e) => setActivityDraft(e.target.value)}
                    placeholder="Write your practical draft or response here..."
                  />
                </Field>
                <div className="flex justify-end">
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Practical Response'}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

export function StudentDevelopment() {
  return (
    <LearningWorkspaceView
      endpoint="/api/student/development"
      title="Student Development"
      subtitle="11 practical skill modules with real lessons, applied activities, and persistent completion tracking."
    />
  );
}
