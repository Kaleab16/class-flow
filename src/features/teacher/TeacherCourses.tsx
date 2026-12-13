import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusLabel,
} from '../../components/ui/Primitives.tsx';

export interface TeacherOffering {
  offeringId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  courseDescription: string;
  credits: number;
  sectionId: string;
  sectionName: string;
  sectionCode: string;
  term: string;
  academicYearLabel: string;
  scheduleInfo: string;
  status: string;
  enrolledCount: number;
  assignmentCount: number;
  recentAnnouncementsCount: number;
}

export function TeacherCourses({
  selectedOfferingId,
  onSelectOffering,
  onNavigate,
}: {
  selectedOfferingId: string;
  onSelectOffering: (offeringId: string, sectionId: string) => void;
  onNavigate: (tab: string) => void;
}) {
  const [offerings, setOfferings] = useState<TeacherOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ offerings: TeacherOffering[] }>('/api/teacher/courses');
      setOfferings(res.offerings);
      if (res.offerings.length > 0 && !selectedOfferingId) {
        onSelectOffering(res.offerings[0].offeringId, res.offerings[0].sectionId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned courses.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Courses"
        subtitle="Manage multiple reusable courses and section-specific offerings across terms."
      />

      {offerings.length === 0 ? (
        <EmptyState
          title="No course offerings assigned"
          description="Assigned courses and sections for the current term will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {offerings.map((off) => {
            const isSelected = off.offeringId === selectedOfferingId;
            return (
              <Card
                key={off.offeringId}
                className={`flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'border-[#111111]' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#EA580C]">
                      {off.courseCode} · {off.sectionCode}
                    </span>
                    <StatusLabel tone="success" label={off.status} />
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#111111]">
                    {off.courseTitle}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#66615B]">
                    {off.courseDescription}
                  </p>
                </div>

                <div className="space-y-3 border-t border-[#E7E0D7] pt-3 text-xs text-[#66615B]">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>{off.scheduleInfo}</span>
                  </div>
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {off.enrolledCount} enrolled
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" />
                      {off.assignmentCount} assignments
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant={isSelected ? 'primary' : 'secondary'}
                      onClick={() => {
                        onSelectOffering(off.offeringId, off.sectionId);
                        onNavigate('sections');
                      }}
                    >
                      <span>Open Section</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        onSelectOffering(off.offeringId, off.sectionId);
                        onNavigate('assignments');
                      }}
                    >
                      Assignments
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
