-- ClassFlow 0.1 Initial Schema Migration (SQLite / Cloudflare D1 compatible)

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  institution_id TEXT,
  section_id TEXT,
  student_code TEXT,
  availability_hours TEXT,
  bio TEXT
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS session_user_idx ON session(user_id);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER,
  scope TEXT,
  password TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_user_idx ON account(user_id);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification(identifier);

CREATE TABLE IF NOT EXISTS institutions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  short_code TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faculties (
  id TEXT PRIMARY KEY NOT NULL,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY NOT NULL,
  faculty_id TEXT NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS programs (
  id TEXT PRIMARY KEY NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  degree_type TEXT NOT NULL,
  duration_years INTEGER NOT NULL DEFAULT 4
);

CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY NOT NULL,
  program_id TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  year_number INTEGER NOT NULL,
  label TEXT NOT NULL,
  term_label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sections (
  id TEXT PRIMARY KEY NOT NULL,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 40
);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 3,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS course_offerings (
  id TEXT PRIMARY KEY NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES user(id),
  term TEXT NOT NULL,
  academic_year_label TEXT NOT NULL,
  schedule_info TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS enrollments (
  id TEXT PRIMARY KEY NOT NULL,
  offering_id TEXT NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  role_in_section TEXT NOT NULL DEFAULT 'student',
  enrolled_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS enrollments_offering_student_idx ON enrollments(offering_id, student_id);

CREATE TABLE IF NOT EXISTS stored_files (
  id TEXT PRIMARY KEY NOT NULL,
  uploaded_by_id TEXT NOT NULL REFERENCES user(id),
  section_id TEXT,
  offering_id TEXT,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'section_resources',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY NOT NULL,
  institution_id TEXT NOT NULL,
  section_id TEXT NOT NULL,
  offering_id TEXT,
  author_id TEXT NOT NULL REFERENCES user(id),
  author_role TEXT NOT NULL,
  authority_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  scheduled_for TEXT,
  published_at TEXT,
  attachment_file_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS announcement_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  read_at TEXT,
  acknowledged_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS announcement_receipts_unique_idx ON announcement_receipts(announcement_id, user_id);

CREATE TABLE IF NOT EXISTS student_requests (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT NOT NULL,
  offering_id TEXT,
  student_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  assigned_to_id TEXT REFERENCES user(id),
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted',
  priority TEXT NOT NULL DEFAULT 'normal',
  attachment_file_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_comments (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES student_requests(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES user(id),
  is_internal INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS request_history (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES student_requests(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY NOT NULL,
  offering_id TEXT NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  created_by_id TEXT NOT NULL REFERENCES user(id),
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  requirements TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL DEFAULT 'group',
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS study_groups (
  id TEXT PRIMARY KEY NOT NULL,
  assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  offering_id TEXT NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  section_id TEXT NOT NULL,
  name TEXT NOT NULL,
  coordinator_id TEXT REFERENCES user(id),
  status TEXT NOT NULL DEFAULT 'draft_proposal',
  rationale TEXT NOT NULL,
  imbalance_notes TEXT,
  approved_by_id TEXT REFERENCES user(id),
  approved_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  responsibility TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'assigned',
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS group_members_unique_idx ON group_members(group_id, student_id);

CREATE TABLE IF NOT EXISTS group_updates (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES user(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS drift_activities (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES user(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  requires_joint_review INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'logged',
  approver_id TEXT REFERENCES user(id),
  approved_at TEXT,
  emergency_reason TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS drift_comments (
  id TEXT PRIMARY KEY NOT NULL,
  activity_id TEXT NOT NULL REFERENCES drift_activities(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES user(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS polls (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT NOT NULL,
  offering_id TEXT,
  created_by_id TEXT NOT NULL REFERENCES user(id),
  kind TEXT NOT NULL DEFAULT 'poll',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  options_json TEXT NOT NULL,
  starts_at TEXT,
  ends_at TEXT,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS poll_votes (
  id TEXT PRIMARY KEY NOT NULL,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  voter_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  option_index INTEGER NOT NULL,
  response_text TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS poll_votes_unique_idx ON poll_votes(poll_id, voter_id);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT NOT NULL,
  offering_id TEXT,
  created_by_id TEXT NOT NULL REFERENCES user(id),
  assigned_to_id TEXT REFERENCES user(id),
  assigned_group_id TEXT REFERENCES study_groups(id),
  task_type TEXT NOT NULL DEFAULT 'shared_rep',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'todo',
  due_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_comments (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES user(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_history (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contribution_events (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'individual',
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  title TEXT NOT NULL,
  weight INTEGER NOT NULL DEFAULT 1,
  occurred_on TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_resources (
  id TEXT PRIMARY KEY NOT NULL,
  offering_id TEXT NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  section_id TEXT NOT NULL,
  uploaded_by_id TEXT NOT NULL REFERENCES user(id),
  file_id TEXT NOT NULL REFERENCES stored_files(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  approval_status TEXT NOT NULL DEFAULT 'pending',
  approved_by_id TEXT REFERENCES user(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_modules (
  id TEXT PRIMARY KEY NOT NULL,
  track TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  objectives_json TEXT NOT NULL,
  lessons_json TEXT NOT NULL,
  practical_activity TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS learning_progress (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL REFERENCES learning_modules(id) ON DELETE CASCADE,
  completed_lessons_json TEXT NOT NULL DEFAULT '[]',
  activity_submitted_text TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS learning_progress_user_module_idx ON learning_progress(user_id, module_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_tab TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
