import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';

// ============================================================================
// Better Auth Core Tables + ClassFlow Academic Identity Fields
// ============================================================================

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  role: text('role').notNull().default('student'),
  institutionId: text('institution_id'),
  sectionId: text('section_id'),
  studentCode: text('student_code'),
  availabilityHours: text('availability_hours'),
  bio: text('bio'),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

// ============================================================================
// Multi-Institution Academic Hierarchy
// University -> Faculty -> Department -> Program -> Academic Year -> Section
// ============================================================================

export const institutions = sqliteTable('institutions', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  shortCode: text('short_code').notNull().unique(),
  domain: text('domain').notNull(),
  createdAt: text('created_at').notNull(),
});

export const faculties = sqliteTable('faculties', {
  id: text('id').primaryKey(),
  institutionId: text('institution_id')
    .notNull()
    .references(() => institutions.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code').notNull(),
});

export const departments = sqliteTable('departments', {
  id: text('id').primaryKey(),
  facultyId: text('faculty_id')
    .notNull()
    .references(() => faculties.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code').notNull(),
});

export const programs = sqliteTable('programs', {
  id: text('id').primaryKey(),
  departmentId: text('department_id')
    .notNull()
    .references(() => departments.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  degreeType: text('degree_type').notNull(),
  durationYears: integer('duration_years').notNull().default(4),
});

export const academicYears = sqliteTable('academic_years', {
  id: text('id').primaryKey(),
  programId: text('program_id')
    .notNull()
    .references(() => programs.id, { onDelete: 'cascade' }),
  yearNumber: integer('year_number').notNull(),
  label: text('label').notNull(),
  termLabel: text('term_label').notNull(),
});

export const sections = sqliteTable('sections', {
  id: text('id').primaryKey(),
  academicYearId: text('academic_year_id')
    .notNull()
    .references(() => academicYears.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code').notNull(),
  capacity: integer('capacity').notNull().default(40),
});

// Reusable Courses vs. Specific Course Offerings
export const courses = sqliteTable('courses', {
  id: text('id').primaryKey(),
  departmentId: text('department_id')
    .notNull()
    .references(() => departments.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  credits: integer('credits').notNull().default(3),
  description: text('description').notNull(),
});

export const courseOfferings = sqliteTable('course_offerings', {
  id: text('id').primaryKey(),
  courseId: text('course_id')
    .notNull()
    .references(() => courses.id, { onDelete: 'cascade' }),
  sectionId: text('section_id')
    .notNull()
    .references(() => sections.id, { onDelete: 'cascade' }),
  teacherId: text('teacher_id')
    .notNull()
    .references(() => user.id),
  term: text('term').notNull(),
  academicYearLabel: text('academic_year_label').notNull(),
  scheduleInfo: text('schedule_info').notNull(),
  status: text('status').notNull().default('active'),
});

export const enrollments = sqliteTable(
  'enrollments',
  {
    id: text('id').primaryKey(),
    offeringId: text('offering_id')
      .notNull()
      .references(() => courseOfferings.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    roleInSection: text('role_in_section').notNull().default('student'),
    enrolledAt: text('enrolled_at').notNull(),
  },
  (table) => [uniqueIndex('enrollments_offering_student_idx').on(table.offeringId, table.studentId)]
);

// ============================================================================
// Private File Metadata (R2 in Prod / Confined Local Disk in Dev)
// ============================================================================

export const storedFiles = sqliteTable('stored_files', {
  id: text('id').primaryKey(),
  uploadedById: text('uploaded_by_id')
    .notNull()
    .references(() => user.id),
  sectionId: text('section_id'),
  offeringId: text('offering_id'),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: text('storage_key').notNull(),
  visibility: text('visibility').notNull().default('section_resources'),
  createdAt: text('created_at').notNull(),
});

// ============================================================================
// Announcements & Read/Acknowledgment Receipts
// ============================================================================

export const announcements = sqliteTable('announcements', {
  id: text('id').primaryKey(),
  institutionId: text('institution_id').notNull(),
  sectionId: text('section_id').notNull(),
  offeringId: text('offering_id'),
  authorId: text('author_id')
    .notNull()
    .references(() => user.id),
  authorRole: text('author_role').notNull(),
  authorityType: text('authority_type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull(),
  status: text('status').notNull().default('published'),
  scheduledFor: text('scheduled_for'),
  publishedAt: text('published_at'),
  attachmentFileId: text('attachment_file_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const announcementReceipts = sqliteTable(
  'announcement_receipts',
  {
    id: text('id').primaryKey(),
    announcementId: text('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    readAt: text('read_at'),
    acknowledgedAt: text('acknowledged_at'),
  },
  (table) => [uniqueIndex('announcement_receipts_unique_idx').on(table.announcementId, table.userId)]
);

// ============================================================================
// Private Student Requests (Ask Permission)
// ============================================================================

export const studentRequests = sqliteTable('student_requests', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull(),
  offeringId: text('offering_id'),
  studentId: text('student_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  assignedToId: text('assigned_to_id').references(() => user.id),
  category: text('category').notNull(),
  subject: text('subject').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('submitted'),
  priority: text('priority').notNull().default('normal'),
  attachmentFileId: text('attachment_file_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const requestComments = sqliteTable('request_comments', {
  id: text('id').primaryKey(),
  requestId: text('request_id')
    .notNull()
    .references(() => studentRequests.id, { onDelete: 'cascade' }),
  authorId: text('author_id')
    .notNull()
    .references(() => user.id),
  isInternal: integer('is_internal', { mode: 'boolean' }).notNull().default(false),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

export const requestHistory = sqliteTable('request_history', {
  id: text('id').primaryKey(),
  requestId: text('request_id')
    .notNull()
    .references(() => studentRequests.id, { onDelete: 'cascade' }),
  actorId: text('actor_id')
    .notNull()
    .references(() => user.id),
  action: text('action').notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status'),
  note: text('note'),
  createdAt: text('created_at').notNull(),
});

// ============================================================================
// Assignments & Group Formation
// ============================================================================

export const assignments = sqliteTable('assignments', {
  id: text('id').primaryKey(),
  offeringId: text('offering_id')
    .notNull()
    .references(() => courseOfferings.id, { onDelete: 'cascade' }),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  title: text('title').notNull(),
  instructions: text('instructions').notNull(),
  requirements: text('requirements').notNull().default(''),
  format: text('format').notNull().default('group'),
  dueAt: text('due_at').notNull(),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at').notNull(),
});

export const studyGroups = sqliteTable('study_groups', {
  id: text('id').primaryKey(),
  assignmentId: text('assignment_id')
    .notNull()
    .references(() => assignments.id, { onDelete: 'cascade' }),
  offeringId: text('offering_id')
    .notNull()
    .references(() => courseOfferings.id, { onDelete: 'cascade' }),
  sectionId: text('section_id').notNull(),
  name: text('name').notNull(),
  coordinatorId: text('coordinator_id').references(() => user.id),
  status: text('status').notNull().default('draft_proposal'),
  rationale: text('rationale').notNull(),
  imbalanceNotes: text('imbalance_notes'),
  approvedById: text('approved_by_id').references(() => user.id),
  approvedAt: text('approved_at'),
  publishedAt: text('published_at'),
  createdAt: text('created_at').notNull(),
});

export const groupMembers = sqliteTable(
  'group_members',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => studyGroups.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    responsibility: text('responsibility').notNull(),
    status: text('status').notNull().default('assigned'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('group_members_unique_idx').on(table.groupId, table.studentId)]
);

export const groupUpdates = sqliteTable('group_updates', {
  id: text('id').primaryKey(),
  groupId: text('group_id')
    .notNull()
    .references(() => studyGroups.id, { onDelete: 'cascade' }),
  authorId: text('author_id')
    .notNull()
    .references(() => user.id),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

// ============================================================================
// Representative HQ: DRIFT Sync, Polls, Shared/Delegated Tasks, Contribution
// ============================================================================

export const driftActivities = sqliteTable('drift_activities', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull(),
  actorId: text('actor_id')
    .notNull()
    .references(() => user.id),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  requiresJointReview: integer('requires_joint_review', { mode: 'boolean' }).notNull().default(false),
  status: text('status').notNull().default('logged'),
  approverId: text('approver_id').references(() => user.id),
  approvedAt: text('approved_at'),
  emergencyReason: text('emergency_reason'),
  createdAt: text('created_at').notNull(),
});

export const driftComments = sqliteTable('drift_comments', {
  id: text('id').primaryKey(),
  activityId: text('activity_id')
    .notNull()
    .references(() => driftActivities.id, { onDelete: 'cascade' }),
  authorId: text('author_id')
    .notNull()
    .references(() => user.id),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

export const polls = sqliteTable('polls', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull(),
  offeringId: text('offering_id'),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  kind: text('kind').notNull().default('poll'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  optionsJson: text('options_json').notNull(),
  startsAt: text('starts_at'),
  endsAt: text('ends_at'),
  isAnonymous: integer('is_anonymous', { mode: 'boolean' }).notNull().default(false),
  status: text('status').notNull().default('open'),
  createdAt: text('created_at').notNull(),
});

export const pollVotes = sqliteTable(
  'poll_votes',
  {
    id: text('id').primaryKey(),
    pollId: text('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    voterId: text('voter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    optionIndex: integer('option_index').notNull(),
    responseText: text('response_text'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [uniqueIndex('poll_votes_unique_idx').on(table.pollId, table.voterId)]
);

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull(),
  offeringId: text('offering_id'),
  createdById: text('created_by_id')
    .notNull()
    .references(() => user.id),
  assignedToId: text('assigned_to_id').references(() => user.id),
  assignedGroupId: text('assigned_group_id').references(() => studyGroups.id),
  taskType: text('task_type').notNull().default('shared_rep'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('todo'),
  dueAt: text('due_at'),
  completedAt: text('completed_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const taskComments = sqliteTable('task_comments', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  authorId: text('author_id')
    .notNull()
    .references(() => user.id),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

export const taskHistory = sqliteTable('task_history', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  actorId: text('actor_id')
    .notNull()
    .references(() => user.id),
  action: text('action').notNull(),
  createdAt: text('created_at').notNull(),
});

export const contributionEvents = sqliteTable('contribution_events', {
  id: text('id').primaryKey(),
  sectionId: text('section_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  eventType: text('event_type').notNull(),
  scope: text('scope').notNull().default('individual'),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  title: text('title').notNull(),
  weight: integer('weight').notNull().default(1),
  occurredOn: text('occurred_on').notNull(),
  createdAt: text('created_at').notNull(),
});

// ============================================================================
// Academic Library, Learning Modules & Notifications
// ============================================================================

export const libraryResources = sqliteTable('library_resources', {
  id: text('id').primaryKey(),
  offeringId: text('offering_id')
    .notNull()
    .references(() => courseOfferings.id, { onDelete: 'cascade' }),
  sectionId: text('section_id').notNull(),
  uploadedById: text('uploaded_by_id')
    .notNull()
    .references(() => user.id),
  fileId: text('file_id')
    .notNull()
    .references(() => storedFiles.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category').notNull(),
  version: text('version').notNull().default('1.0'),
  approvalStatus: text('approval_status').notNull().default('pending'),
  approvedById: text('approved_by_id').references(() => user.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const learningModules = sqliteTable('learning_modules', {
  id: text('id').primaryKey(),
  track: text('track').notNull(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  objectivesJson: text('objectives_json').notNull(),
  lessonsJson: text('lessons_json').notNull(),
  practicalActivity: text('practical_activity').notNull(),
  sortOrder: integer('sort_order').notNull().default(1),
});

export const learningProgress = sqliteTable(
  'learning_progress',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => learningModules.id, { onDelete: 'cascade' }),
    completedLessonsJson: text('completed_lessons_json').notNull().default('[]'),
    activitySubmittedText: text('activity_submitted_text'),
    completedAt: text('completed_at'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [uniqueIndex('learning_progress_user_module_idx').on(table.userId, table.moduleId)]
);

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull(),
  linkTab: text('link_tab'),
  isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});
