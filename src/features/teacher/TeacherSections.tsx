import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api.ts';
import {
  Avatar,
  Card,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatusLabel,
} from '../../components/ui/Primitives.tsx';
import type { TeacherOffering } from './TeacherCourses.tsx';

interface SectionDetail {
  section: {
    id: string;
    name: string;
    code: string;
    capacity: number;
    yearLabel: string;
    termLabel: string;
    programName: string;
  };
  offerings: Array<{
    offeringId: string;
    courseCode: string;
    courseTitle: string;
    scheduleInfo: string;
  }>;
  representatives: Array<{ id: string; name: string; email: string }>;
  students: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    studentCode: string | null;
    availabilityHours: string | null;
  }>;
}

export function TeacherSections({
  offerings,
  selectedSectionId,
  onSelectSection,
}: {
  offerings: TeacherOffering[];
  selectedSectionId: string;
  onSelectSection: (sectionId: string) => void;
}) {
  const [detail, setDetail] = useState<SectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const uniqueSections = Array.from(
    new Map(offerings.map((o) => [o.sectionId, { id: o.sectionId, label: `${o.sectionCode} · ${o.sectionName}` }])).values()
  );

  const activeSecId = selectedSectionId || uniqueSections[0]?.id || '';

  async function load(secId: string) {
    if (!secId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SectionDetail>(`/api/teacher/sections/${secId}`);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load section roster.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(activeSecId);
  }, [activeSecId]);

  if (loading) return <LoadingSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={() => load(activeSecId)} />;
  if (!detail) return <ErrorState message="No assigned sections found." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sections"
        subtitle="Inspect enrolled student rosters, assigned class representatives, and course relationships within your teaching boundary."
        actions={
          uniqueSections.length > 0 && (
            <Select
              aria-label="Switch active section"
              value={activeSecId}
              onChange={(e) => onSelectSection(e.target.value)}
              className="w-56"
            >
              {uniqueSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <p className="text-xs text-[#66615B]">Program & Term</p>
          <p className="mt-1 font-display text-base font-bold text-[#111111]">
            {detail.section.programName}
          </p>
          <p className="mt-1 text-xs text-[#66615B]">
            {detail.section.yearLabel} · {detail.section.termLabel}
          </p>
        </Card>

        <Card>
          <p className="text-xs text-[#66615B]">Class Representatives</p>
          <div className="mt-2 space-y-1.5">
            {detail.representatives.map((rep) => (
              <p key={rep.id} className="text-sm font-semibold text-[#111111]">
                {rep.name} <span className="font-mono text-xs font-normal text-[#66615B]">· {rep.email}</span>
              </p>
            ))}
          </div>
        </Card>

        <Card>
          <p className="text-xs text-[#66615B]">Your Courses in {detail.section.code}</p>
          <div className="mt-2 space-y-1.5">
            {detail.offerings.map((o) => (
              <p key={o.offeringId} className="text-xs text-[#111111]">
                <strong className="font-mono">{o.courseCode}</strong> · {o.courseTitle}
              </p>
            ))}
          </div>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#111111]">
            Section Roster ({detail.students.length} / {detail.section.capacity})
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-2.5 md:hidden">
          {detail.students.map((st) => (
            <div key={st.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E0D7] p-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={st.name} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111111]">{st.name}</p>
                  <p className="truncate font-mono text-xs text-[#66615B]">{st.studentCode || st.email}</p>
                </div>
              </div>
              <StatusLabel
                tone={st.role === 'representative' ? 'accent' : 'neutral'}
                label={st.role}
              />
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E7E0D7] text-xs font-semibold text-[#66615B]">
              <tr>
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Student ID</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Availability</th>
                <th className="py-2.5 text-right">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0D7]">
              {detail.students.map((st) => (
                <tr key={st.id}>
                  <td className="py-3 pr-4 font-medium text-[#111111]">{st.name}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#66615B]">{st.studentCode || '—'}</td>
                  <td className="py-3 pr-4 text-xs text-[#66615B]">{st.email}</td>
                  <td className="py-3 pr-4 text-xs text-[#66615B]">{st.availabilityHours || 'Not set'}</td>
                  <td className="py-3 text-right">
                    <StatusLabel
                      tone={st.role === 'representative' ? 'accent' : 'neutral'}
                      label={st.role}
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
