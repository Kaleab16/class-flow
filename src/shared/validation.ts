import { z } from 'zod';

export const requestCategorySchema = z.enum([
  'academic_concern',
  'attendance_related',
  'personal_consideration',
  'group_assignment_issue',
  'class_activity_request',
  'other',
]);

export const requestStatusSchema = z.enum([
  'submitted',
  'under_review',
  'assigned',
  'waiting_for_information',
  'resolved',
  'escalated',
  'closed',
]);

export const createStudentRequestSchema = z.object({
  category: requestCategorySchema,
  subject: z.string().trim().min(4, 'Subject must be at least 4 characters').max(140),
  description: z.string().trim().min(12, 'Please provide enough detail (at least 12 characters)').max(4000),
  offeringId: z.string().trim().optional().nullable(),
  attachmentFileId: z.string().trim().optional().nullable(),
});

export const updateRequestStatusSchema = z.object({
  status: requestStatusSchema,
  assignedToId: z.string().trim().optional().nullable(),
  note: z.string().trim().max(1000).optional(),
});

export const addRequestCommentSchema = z.object({
  body: z.string().trim().min(2, 'Message cannot be empty').max(2000),
  isInternal: z.boolean().default(false),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(4).max(160),
  body: z.string().trim().min(10).max(8000),
  category: z.enum(['Academic', 'Schedule', 'Logistics', 'Exams', 'Events', 'General']),
  offeringId: z.string().trim().optional().nullable(),
  sectionId: z.string().trim().optional().nullable(),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).default('published'),
  scheduledFor: z.string().trim().optional().nullable(),
  attachmentFileId: z.string().trim().optional().nullable(),
});

export const updateAnnouncementSchema = createAnnouncementSchema.partial();

export const createPollSchema = z.object({
  kind: z.enum(['poll', 'survey', 'availability', 'meeting', 'event']).default('poll'),
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().max(1500).default(''),
  options: z.array(z.string().trim().min(1).max(120)).min(2).max(10),
  offeringId: z.string().trim().optional().nullable(),
  startsAt: z.string().trim().optional().nullable(),
  endsAt: z.string().trim().optional().nullable(),
  isAnonymous: z.boolean().default(false),
});

export const votePollSchema = z.object({
  optionIndex: z.number().int().min(0).max(20),
  responseText: z.string().trim().max(1000).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assignedToId: z.string().trim().optional().nullable(),
  assignedGroupId: z.string().trim().optional().nullable(),
  offeringId: z.string().trim().optional().nullable(),
  dueAt: z.string().trim().optional().nullable(),
  taskType: z.enum(['shared_rep', 'delegated']).default('shared_rep'),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  assignedToId: z.string().trim().optional().nullable(),
  dueAt: z.string().trim().optional().nullable(),
});

export const createDriftActivitySchema = z.object({
  kind: z.enum(['routine_action', 'decision_proposal', 'emergency_action', 'delegation']),
  title: z.string().trim().min(4).max(160),
  summary: z.string().trim().min(6).max(2000),
  requiresJointReview: z.boolean().default(false),
  emergencyReason: z.string().trim().max(500).optional().nullable(),
});

export const decideDriftSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  comment: z.string().trim().max(1000).optional(),
});

export const createAssignmentSchema = z.object({
  offeringId: z.string().trim().min(1),
  title: z.string().trim().min(4).max(160),
  instructions: z.string().trim().min(10).max(6000),
  requirements: z.string().trim().max(2000).default(''),
  format: z.enum(['individual', 'group']).default('group'),
  dueAt: z.string().trim().min(4),
});

export const generateGroupsSchema = z.object({
  offeringId: z.string().trim().min(1),
  assignmentId: z.string().trim().min(1),
  groupSize: z.number().int().min(2).max(10),
  criteria: z.enum(['balanced_workload', 'availability_first', 'neutral_random']).default('balanced_workload'),
});

export const adjustGroupMemberSchema = z.object({
  studentId: z.string().trim().min(1),
  fromGroupId: z.string().trim().min(1),
  toGroupId: z.string().trim().min(1),
});

export const updateGroupMemberStatusSchema = z.object({
  status: z.enum(['assigned', 'in_progress', 'completed']),
});

export const createLibraryResourceSchema = z.object({
  offeringId: z.string().trim().min(1),
  fileId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
  category: z.enum(['Syllabus', 'Lecture Notes', 'Lab Guide', 'Readings', 'Rubric', 'Exam Prep']),
  version: z.string().trim().min(1).max(24).default('1.0'),
});

export const aiAssistantPromptSchema = z.object({
  prompt: z.string().trim().min(2).max(2000),
  mode: z
    .enum([
      'explain_announcement',
      'summarize_responsibilities',
      'explain_group_progress',
      'prepare_cv',
      'recommend_lessons',
      'draft_communication',
      'explain_features',
      'explain_flow_plan',
      'general',
    ])
    .default('general'),
  contextId: z.string().trim().optional(),
});
