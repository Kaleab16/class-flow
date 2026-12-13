export type UserRole = 'student' | 'representative' | 'teacher' | 'admin';

export type WorkspaceType = 'student' | 'representative' | 'teacher';

export type RequestCategory =
  | 'academic_concern'
  | 'attendance_related'
  | 'personal_consideration'
  | 'group_assignment_issue'
  | 'class_activity_request'
  | 'other';

export type RequestStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'waiting_for_information'
  | 'resolved'
  | 'escalated'
  | 'closed';

export type AnnouncementAuthority = 'official_teacher' | 'authorized_representative';
export type AnnouncementStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export type PollKind = 'poll' | 'survey' | 'availability' | 'meeting' | 'event';

export type GroupStatus = 'draft_proposal' | 'approved' | 'published';

export type DriftKind = 'routine_action' | 'decision_proposal' | 'emergency_action' | 'delegation';
export type DriftStatus = 'logged' | 'pending_co_rep' | 'approved' | 'rejected' | 'executed';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  institutionId: string | null;
  sectionId: string | null;
  studentCode: string | null;
  availabilityHours: string | null;
  bio: string | null;
  institutionName?: string | null;
  sectionName?: string | null;
  programName?: string | null;
  academicYearLabel?: string | null;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
