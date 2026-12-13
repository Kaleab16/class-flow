import { eq, and, inArray } from 'drizzle-orm';
import type { AppDatabase } from '../../db/index.ts';
import * as schema from '../../db/schema.ts';

export interface StudentWorkloadItem {
  studentId: string;
  name: string;
  role: string;
  availabilityHours: string | null;
  activeTasks: number;
  activeGroupResponsibilities: number;
  totalLoadScore: number;
  status: 'light' | 'balanced' | 'overloaded';
}

export interface FlowRecommendation {
  id: string;
  kind: 'assign_unassigned_task' | 'rebalance_overload' | 'deadline_risk' | 'group_balance';
  title: string;
  targetId: string;
  suggestedAssigneeId: string | null;
  suggestedAssigneeName: string | null;
  rationale: string;
  neutralFallbackUsed: boolean;
}

export interface FlowAnalysisResult {
  sectionId: string;
  workloads: StudentWorkloadItem[];
  overloadedCount: number;
  unassignedTasks: Array<{ id: string; title: string; priority: string; dueAt: string | null }>;
  upcomingDeadlines: Array<{ id: string; title: string; dueAt: string; kind: 'assignment' | 'task' }>;
  recommendations: FlowRecommendation[];
}

export async function analyzeSectionFlow(db: AppDatabase, sectionId: string): Promise<FlowAnalysisResult> {
  const sectionUsers = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.sectionId, sectionId));

  const studentsAndReps = sectionUsers.filter((u) => u.role === 'student' || u.role === 'representative');

  const sectionTasks = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.sectionId, sectionId));

  const activeTasks = sectionTasks.filter((t) => t.status !== 'done');

  const sectionGroups = await db
    .select()
    .from(schema.studyGroups)
    .where(and(eq(schema.studyGroups.sectionId, sectionId), eq(schema.studyGroups.status, 'published')));

  const groupIds = sectionGroups.map((g) => g.id);
  const allGroupMembers =
    groupIds.length > 0
      ? await db.select().from(schema.groupMembers).where(inArray(schema.groupMembers.groupId, groupIds))
      : [];

  const workloads: StudentWorkloadItem[] = studentsAndReps.map((member) => {
    const memberTasks = activeTasks.filter((t) => t.assignedToId === member.id).length;
    const memberGroupResp = allGroupMembers.filter(
      (gm) => gm.studentId === member.id && gm.status !== 'completed'
    ).length;
    const totalLoadScore = memberTasks * 2 + memberGroupResp;
    const status: 'light' | 'balanced' | 'overloaded' =
      totalLoadScore >= 4 ? 'overloaded' : totalLoadScore <= 1 ? 'light' : 'balanced';

    return {
      studentId: member.id,
      name: member.name,
      role: member.role,
      availabilityHours: member.availabilityHours,
      activeTasks: memberTasks,
      activeGroupResponsibilities: memberGroupResp,
      totalLoadScore,
      status,
    };
  });

  workloads.sort((a, b) => a.totalLoadScore - b.totalLoadScore || a.name.localeCompare(b.name));

  const unassignedTasks = activeTasks
    .filter((t) => !t.assignedToId && !t.assignedGroupId)
    .map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueAt: t.dueAt }));

  const offerings = await db
    .select()
    .from(schema.courseOfferings)
    .where(eq(schema.courseOfferings.sectionId, sectionId));
  const offeringIds = offerings.map((o) => o.id);
  const sectionAssignments =
    offeringIds.length > 0
      ? await db.select().from(schema.assignments).where(inArray(schema.assignments.offeringId, offeringIds))
      : [];

  const nowMs = Date.now();
  const upcomingDeadlines = [
    ...sectionAssignments.map((a) => ({
      id: a.id,
      title: a.title,
      dueAt: a.dueAt,
      kind: 'assignment' as const,
    })),
    ...activeTasks
      .filter((t) => Boolean(t.dueAt))
      .map((t) => ({
        id: t.id,
        title: t.title,
        dueAt: t.dueAt!,
        kind: 'task' as const,
      })),
  ]
    .filter((d) => new Date(d.dueAt).getTime() >= nowMs - 86400000)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .slice(0, 8);

  const recommendations: FlowRecommendation[] = [];

  // Deterministic assignment recommendations for unassigned tasks
  const repsFirst = [...workloads].sort((a, b) => a.totalLoadScore - b.totalLoadScore);
  for (let i = 0; i < unassignedTasks.length; i++) {
    const task = unassignedTasks[i];
    const candidate = repsFirst[i % Math.max(repsFirst.length, 1)];
    if (candidate) {
      const hasAvailability = Boolean(candidate.availabilityHours);
      recommendations.push({
        id: `rec-unassigned-${task.id}`,
        kind: 'assign_unassigned_task',
        title: `Assign "${task.title}" to ${candidate.name}`,
        targetId: task.id,
        suggestedAssigneeId: candidate.studentId,
        suggestedAssigneeName: candidate.name,
        rationale: hasAvailability
          ? `${candidate.name} currently has the lowest active load score (${candidate.totalLoadScore}) and stated availability (${candidate.availabilityHours}).`
          : `${candidate.name} currently has the lowest active load score (${candidate.totalLoadScore}); neutral load-based rotation applied because availability metadata is not set.`,
        neutralFallbackUsed: !hasAvailability,
      });
    }
  }

  // Overload mitigation recommendations
  const overloaded = workloads.filter((w) => w.status === 'overloaded');
  const lightest = workloads[0];
  for (const heavy of overloaded) {
    if (lightest && lightest.studentId !== heavy.studentId) {
      recommendations.push({
        id: `rec-overload-${heavy.studentId}`,
        kind: 'rebalance_overload',
        title: `Ease workload for ${heavy.name} (Load ${heavy.totalLoadScore})`,
        targetId: heavy.studentId,
        suggestedAssigneeId: lightest.studentId,
        suggestedAssigneeName: lightest.name,
        rationale: `${heavy.name} holds ${heavy.activeTasks} open tasks and ${heavy.activeGroupResponsibilities} group items. Shifting one non-blocking item to ${lightest.name} (Load ${lightest.totalLoadScore}) balances the section.`,
        neutralFallbackUsed: !lightest.availabilityHours,
      });
    }
  }

  // Overdue / urgent deadline warning
  for (const t of activeTasks) {
    if (t.dueAt && new Date(t.dueAt).getTime() < nowMs + 48 * 3600 * 1000) {
      const owner = workloads.find((w) => w.studentId === t.assignedToId);
      recommendations.push({
        id: `rec-due-${t.id}`,
        kind: 'deadline_risk',
        title: `Upcoming or overdue deadline: ${t.title}`,
        targetId: t.id,
        suggestedAssigneeId: owner?.studentId ?? null,
        suggestedAssigneeName: owner?.name ?? null,
        rationale: `Due ${new Date(t.dueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} while status is "${t.status.replace('_', ' ')}".`,
        neutralFallbackUsed: false,
      });
    }
  }

  return {
    sectionId,
    workloads,
    overloadedCount: overloaded.length,
    unassignedTasks,
    upcomingDeadlines,
    recommendations,
  };
}

export interface ProposedGroupResult {
  groups: Array<{
    name: string;
    coordinatorId: string;
    rationale: string;
    imbalanceNotes: string;
    members: Array<{
      studentId: string;
      name: string;
      responsibility: string;
    }>;
  }>;
  neutralFallbackUsed: boolean;
}

const DEFAULT_ROLES = [
  'Architecture & Integration Coordinator',
  'Implementation & Verification Lead',
  'Research, Testing & Documentation',
  'Peer Review & Quality Assurance',
];

export async function generateDeterministicGroupProposal(
  db: AppDatabase,
  params: {
    offeringId: string;
    groupSize: number;
    criteria: 'balanced_workload' | 'availability_first' | 'neutral_random';
  }
): Promise<ProposedGroupResult> {
  const enrolledRows = await db
    .select({
      studentId: schema.enrollments.studentId,
      roleInSection: schema.enrollments.roleInSection,
      name: schema.user.name,
      availabilityHours: schema.user.availabilityHours,
    })
    .from(schema.enrollments)
    .innerJoin(schema.user, eq(schema.enrollments.studentId, schema.user.id))
    .where(eq(schema.enrollments.offeringId, params.offeringId));

  const students = enrolledRows.filter((r) => r.roleInSection === 'student' || r.roleInSection === 'representative');
  if (students.length === 0) {
    return { groups: [], neutralFallbackUsed: true };
  }

  const missingAvailabilityCount = students.filter((s) => !s.availabilityHours).length;
  const neutralFallbackUsed = params.criteria === 'neutral_random' || missingAvailabilityCount > students.length / 2;

  const offering = (
    await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, params.offeringId))
  )[0];
  const analysis = offering ? await analyzeSectionFlow(db, offering.sectionId) : null;
  const loadMap = new Map(analysis?.workloads.map((w) => [w.studentId, w.totalLoadScore]) ?? []);

  // Deterministic ordering without fabricating skills
  const ordered = [...students].sort((a, b) => {
    if (params.criteria === 'availability_first') {
      const avA = a.availabilityHours ?? 'zzz';
      const avB = b.availabilityHours ?? 'zzz';
      return avA.localeCompare(avB) || a.name.localeCompare(b.name);
    }
    if (params.criteria === 'balanced_workload') {
      const loadA = loadMap.get(a.studentId) ?? 0;
      const loadB = loadMap.get(b.studentId) ?? 0;
      return loadB - loadA || a.name.localeCompare(b.name);
    }
    return a.studentId.localeCompare(b.studentId);
  });

  const groupCount = Math.max(1, Math.ceil(ordered.length / params.groupSize));
  const buckets: typeof ordered[] = Array.from({ length: groupCount }, () => []);

  // Snake draft distribution balances heavy and light workloads evenly across groups
  ordered.forEach((student, idx) => {
    const cycle = Math.floor(idx / groupCount);
    const bucketIdx = cycle % 2 === 0 ? idx % groupCount : groupCount - 1 - (idx % groupCount);
    buckets[bucketIdx].push(student);
  });

  const groups = buckets.map((bucket, gIdx) => {
    const groupLetter = String.fromCharCode(65 + gIdx);
    const loads = bucket.map((m) => loadMap.get(m.studentId) ?? 0);
    const avgLoad = loads.length ? (loads.reduce((s, n) => s + n, 0) / loads.length).toFixed(1) : '0.0';
    const availSummary = bucket
      .map((m) => m.availabilityHours)
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ');

    const imbalanceNotes =
      bucket.length < params.groupSize
        ? `Group has ${bucket.length} members (target ${params.groupSize}) due to cohort size ${ordered.length}.`
        : 'Balanced group size and workload spread.';

    const rationale =
      params.criteria === 'balanced_workload'
        ? `Snake-draft balanced by active workload (avg load ${avgLoad}). ${availSummary ? `Stated windows: ${availSummary}.` : 'Neutral distribution applied where availability was unset.'}`
        : params.criteria === 'availability_first'
          ? `Grouped by overlapping availability metadata (${availSummary || 'neutral fallback used for missing schedules'}).`
          : 'Neutral deterministic distribution across enrolled students (no assumed skills).';

    return {
      name: `Project Group ${groupLetter}`,
      coordinatorId: bucket[0]?.studentId ?? '',
      rationale,
      imbalanceNotes,
      members: bucket.map((m, mIdx) => ({
        studentId: m.studentId,
        name: m.name,
        responsibility: DEFAULT_ROLES[mIdx % DEFAULT_ROLES.length],
      })),
    };
  });

  return { groups, neutralFallbackUsed };
}
