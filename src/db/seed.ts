import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from 'better-auth/crypto';
import { count } from 'drizzle-orm';
import type { AppDatabase } from './index.ts';
import * as schema from './schema.ts';
import { LEARNING_MODULES_DATA } from './learning-content.ts';

export const PREVIEW_SEED_PASSWORD = process.env.PREVIEW_SEED_PASSWORD || 'ClassFlow2026!';

function isoDaysOffset(daysOffset: number, hour = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

function dateOnlyOffset(daysOffset: number): string {
  return isoDaysOffset(daysOffset).slice(0, 10);
}

function createMinimalPdfBuffer(title: string, bodyLines: string[]): Buffer {
  const escaped = [title, ...bodyLines]
    .map((line) => line.replace(/[()\\]/g, '\\$&'))
    .map((line, idx) => `BT /F1 ${idx === 0 ? 15 : 11} Tf 54 ${740 - idx * 22} Td (${line}) Tj ET`)
    .join('\n');

  const stream = escaped;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export async function seedDatabaseIfEmpty(
  db: AppDatabase,
  options?: { uploadsDir?: string }
): Promise<{ seeded: boolean }> {
  const existingUsers = await db.select({ total: count() }).from(schema.user);
  if ((existingUsers[0]?.total ?? 0) > 0) {
    return { seeded: false };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const passwordHash = await hashPassword(PREVIEW_SEED_PASSWORD);

  // 1. Multi-Institution Hierarchy
  await db.insert(schema.institutions).values([
    {
      id: 'inst-fit',
      name: 'Frontier Institute of Technology',
      shortCode: 'FIT',
      domain: 'frontiertech.edu',
      createdAt: nowIso,
    },
    {
      id: 'inst-nbu',
      name: 'Northbridge University',
      shortCode: 'NBU',
      domain: 'northbridge.edu',
      createdAt: nowIso,
    },
  ]);

  await db.insert(schema.faculties).values([
    {
      id: 'fac-eng',
      institutionId: 'inst-fit',
      name: 'Faculty of Engineering & Computing',
      code: 'FEC',
    },
    {
      id: 'fac-sci',
      institutionId: 'inst-nbu',
      name: 'Faculty of Life Sciences',
      code: 'FLS',
    },
  ]);

  await db.insert(schema.departments).values([
    {
      id: 'dept-cs',
      facultyId: 'fac-eng',
      name: 'Department of Computer Science & Systems',
      code: 'CS',
    },
    {
      id: 'dept-bio',
      facultyId: 'fac-sci',
      name: 'Department of Molecular Biology',
      code: 'BIO',
    },
  ]);

  await db.insert(schema.programs).values([
    {
      id: 'prog-se',
      departmentId: 'dept-cs',
      name: 'B.Sc. Software Engineering',
      degreeType: 'Bachelor of Science',
      durationYears: 4,
    },
    {
      id: 'prog-bio',
      departmentId: 'dept-bio',
      name: 'B.Sc. Cellular & Molecular Biology',
      degreeType: 'Bachelor of Science',
      durationYears: 4,
    },
  ]);

  await db.insert(schema.academicYears).values([
    {
      id: 'ay-fit-y3',
      programId: 'prog-se',
      yearNumber: 3,
      label: 'Year 3',
      termLabel: 'Fall 2026',
    },
    {
      id: 'ay-nbu-y2',
      programId: 'prog-bio',
      yearNumber: 2,
      label: 'Year 2',
      termLabel: 'Fall 2026',
    },
  ]);

  await db.insert(schema.sections).values([
    {
      id: 'sec-se-3a',
      academicYearId: 'ay-fit-y3',
      name: 'Section SE-3A',
      code: 'SE-3A',
      capacity: 36,
    },
    {
      id: 'sec-se-3b',
      academicYearId: 'ay-fit-y3',
      name: 'Section SE-3B',
      code: 'SE-3B',
      capacity: 34,
    },
    {
      id: 'sec-bio-2a',
      academicYearId: 'ay-nbu-y2',
      name: 'Section BIO-2A',
      code: 'BIO-2A',
      capacity: 30,
    },
  ]);

  // 2. Users + Credential Accounts (Better Auth compatible)
  const seededUsers = [
    {
      id: 'usr-student-kaleab',
      name: 'Kaleab Yilma',
      email: 'kaleab.yilma@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-014',
      availabilityHours: 'Mon/Wed/Fri 14:00–18:00',
      bio: 'Third-year Software Engineering student focusing on distributed storage and developer tooling.',
    },
    {
      id: 'usr-student-maya',
      name: 'Maya Chen',
      email: 'maya.chen@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-019',
      availabilityHours: 'Tue/Thu 13:00–17:00',
      bio: 'Undergraduate researcher interested in consensus protocols and accessible interfaces.',
    },
    {
      id: 'usr-student-arjun',
      name: 'Arjun Mehta',
      email: 'arjun.mehta@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-027',
      availabilityHours: 'Mon/Wed 15:00–19:00',
      bio: 'Systems programming enthusiast and lab peer tutor.',
    },
    {
      id: 'usr-student-claire',
      name: 'Claire Dubois',
      email: 'claire.dubois@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-033',
      availabilityHours: 'Tue/Fri 10:00–15:00',
      bio: 'Focused on human-computer interaction and user research.',
    },
    {
      id: 'usr-student-samira',
      name: 'Samira Al-Mansoor',
      email: 'samira.almansoor@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-041',
      availabilityHours: 'Thu/Fri 14:00–18:00',
      bio: 'Interested in reliability engineering and technical writing.',
    },
    {
      id: 'usr-rep-liam',
      name: 'Liam Vance',
      email: 'liam.vance@frontiertech.edu',
      role: 'representative',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-003',
      availabilityHours: 'Mon–Thu 12:00–16:00',
      bio: 'Co-Representative for Section SE-3A handling academic schedules and lab coordination.',
    },
    {
      id: 'usr-rep-sofia',
      name: 'Sofia Patel',
      email: 'sofia.patel@frontiertech.edu',
      role: 'representative',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FIT-2024-008',
      availabilityHours: 'Tue–Fri 11:00–16:00',
      bio: 'Co-Representative for Section SE-3A coordinating student requests and group workflows.',
    },
    {
      id: 'usr-teacher-elena',
      name: 'Dr. Elena Rostova',
      email: 'elena.rostova@frontiertech.edu',
      role: 'teacher',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      studentCode: 'FAC-CS-104',
      availabilityHours: 'Tue/Thu 10:00–12:00 Office Hours',
      bio: 'Associate Professor of Distributed Systems and Interaction Engineering.',
    },
    {
      id: 'usr-student-lucas',
      name: 'Lucas Meyer',
      email: 'lucas.meyer@frontiertech.edu',
      role: 'student',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3b',
      studentCode: 'FIT-2024-112',
      availabilityHours: 'Mon/Wed 13:00–17:00',
      bio: 'Section SE-3B Software Engineering student.',
    },
    {
      id: 'usr-rep-hana',
      name: 'Hana Sato',
      email: 'hana.sato@frontiertech.edu',
      role: 'representative',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3b',
      studentCode: 'FIT-2024-102',
      availabilityHours: 'Tue/Thu 14:00–17:00',
      bio: 'Representative for Section SE-3B.',
    },
    {
      id: 'usr-teacher-marcus',
      name: 'Dr. Marcus Wright',
      email: 'marcus.wright@northbridge.edu',
      role: 'teacher',
      institutionId: 'inst-nbu',
      sectionId: 'sec-bio-2a',
      studentCode: 'NBU-BIO-22',
      availabilityHours: 'Wed 14:00–16:00',
      bio: 'Senior Lecturer in Molecular Biology at Northbridge University.',
    },
    {
      id: 'usr-student-noah',
      name: 'Noah Kim',
      email: 'noah.kim@northbridge.edu',
      role: 'student',
      institutionId: 'inst-nbu',
      sectionId: 'sec-bio-2a',
      studentCode: 'NBU-2025-071',
      availabilityHours: 'Mon/Fri 09:00–13:00',
      bio: 'Second-year Biology student at Northbridge University.',
    },
  ];

  await db.insert(schema.user).values(
    seededUsers.map((u) => ({
      ...u,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    }))
  );

  await db.insert(schema.account).values(
    seededUsers.map((u) => ({
      id: `acc-${u.id}`,
      accountId: u.id,
      providerId: 'credential',
      userId: u.id,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    }))
  );

  // 3. Reusable Courses & Course Offerings (Multi-course, Multi-section)
  await db.insert(schema.courses).values([
    {
      id: 'crs-cs301',
      departmentId: 'dept-cs',
      code: 'CS-301',
      title: 'Distributed Systems & Cloud Architecture',
      credits: 4,
      description: 'Consensus, replication, fault tolerance, clocks, and practical cloud service design.',
    },
    {
      id: 'crs-cs314',
      departmentId: 'dept-cs',
      code: 'CS-314',
      title: 'Human-Computer Interaction & Product Design',
      credits: 3,
      description: 'User research, cognitive ergonomics, accessible interface design, and empirical usability testing.',
    },
    {
      id: 'crs-bio204',
      departmentId: 'dept-bio',
      code: 'BIO-204',
      title: 'Cellular Signaling & Gene Regulation',
      credits: 4,
      description: 'Experimental methods in transcriptional control and intracellular signaling.',
    },
  ]);

  await db.insert(schema.courseOfferings).values([
    {
      id: 'off-cs301-3a',
      courseId: 'crs-cs301',
      sectionId: 'sec-se-3a',
      teacherId: 'usr-teacher-elena',
      term: 'Fall 2026',
      academicYearLabel: '2026–2027',
      scheduleInfo: 'Mon & Wed · 09:30–11:00 · Hall B-204',
      status: 'active',
    },
    {
      id: 'off-cs301-3b',
      courseId: 'crs-cs301',
      sectionId: 'sec-se-3b',
      teacherId: 'usr-teacher-elena',
      term: 'Fall 2026',
      academicYearLabel: '2026–2027',
      scheduleInfo: 'Tue & Thu · 11:00–12:30 · Hall B-204',
      status: 'active',
    },
    {
      id: 'off-cs314-3a',
      courseId: 'crs-cs314',
      sectionId: 'sec-se-3a',
      teacherId: 'usr-teacher-elena',
      term: 'Fall 2026',
      academicYearLabel: '2026–2027',
      scheduleInfo: 'Fri · 10:00–12:30 · Studio Lab 3',
      status: 'active',
    },
    {
      id: 'off-bio204-2a',
      courseId: 'crs-bio204',
      sectionId: 'sec-bio-2a',
      teacherId: 'usr-teacher-marcus',
      term: 'Fall 2026',
      academicYearLabel: '2026–2027',
      scheduleInfo: 'Mon & Thu · 14:00–15:30 · Bio Wing 101',
      status: 'active',
    },
  ]);

  const se3aMembers = [
    { id: 'usr-student-kaleab', role: 'student' },
    { id: 'usr-student-maya', role: 'student' },
    { id: 'usr-student-arjun', role: 'student' },
    { id: 'usr-student-claire', role: 'student' },
    { id: 'usr-student-samira', role: 'student' },
    { id: 'usr-rep-liam', role: 'representative' },
    { id: 'usr-rep-sofia', role: 'representative' },
  ];

  const enrollmentRows = [
    ...se3aMembers.map((m) => ({
      id: `enr-cs301-3a-${m.id}`,
      offeringId: 'off-cs301-3a',
      studentId: m.id,
      roleInSection: m.role,
      enrolledAt: isoDaysOffset(-40),
    })),
    ...se3aMembers.map((m) => ({
      id: `enr-cs314-3a-${m.id}`,
      offeringId: 'off-cs314-3a',
      studentId: m.id,
      roleInSection: m.role,
      enrolledAt: isoDaysOffset(-40),
    })),
    {
      id: 'enr-cs301-3b-lucas',
      offeringId: 'off-cs301-3b',
      studentId: 'usr-student-lucas',
      roleInSection: 'student',
      enrolledAt: isoDaysOffset(-40),
    },
    {
      id: 'enr-cs301-3b-hana',
      offeringId: 'off-cs301-3b',
      studentId: 'usr-rep-hana',
      roleInSection: 'representative',
      enrolledAt: isoDaysOffset(-40),
    },
    {
      id: 'enr-bio204-2a-noah',
      offeringId: 'off-bio204-2a',
      studentId: 'usr-student-noah',
      roleInSection: 'student',
      enrolledAt: isoDaysOffset(-40),
    },
  ];
  await db.insert(schema.enrollments).values(enrollmentRows);

  // 4. Stored Files & Approved Academic Library Resources
  const uploadsDir = options?.uploadsDir ?? path.resolve(process.cwd(), '.data/uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const fileSpecs = [
    {
      id: 'file-raft-guide',
      offeringId: 'off-cs301-3a',
      sectionId: 'sec-se-3a',
      uploadedById: 'usr-teacher-elena',
      originalName: 'CS301-Raft-Lab-Architecture-Guide.pdf',
      storageKey: 'cs301-raft-lab-guide-v2.pdf',
      title: 'CS-301 Raft Replication Lab Architecture Guide (v2.1)',
      lines: [
        'Frontier Institute of Technology — Department of Computer Science',
        'Course: CS-301 Distributed Systems & Cloud Architecture',
        '1. Use deterministic timers between 150ms and 300ms for leader elections.',
        '2. Log entries must persist before replying to AppendEntries RPCs.',
        '3. Verify partition recovery with 5 simulated nodes in your group test suite.',
      ],
    },
    {
      id: 'file-hci-rubric',
      offeringId: 'off-cs314-3a',
      sectionId: 'sec-se-3a',
      uploadedById: 'usr-teacher-elena',
      originalName: 'CS314-Field-Study-Usability-Rubric.pdf',
      storageKey: 'cs314-usability-rubric-v1.pdf',
      title: 'CS-314 Field Study & Accessibility Rubric',
      lines: [
        'Frontier Institute of Technology — CS-314 HCI & Product Design',
        'Evaluation Dimensions: Task Completion (30%), Accessibility Audit (25%),',
        'Mobile Ergonomics & Touch Targets (25%), Synthesis & Clarity (20%).',
        'Submit raw participant notes anonymized with participant IDs P1-P6.',
      ],
    },
    {
      id: 'file-bio-syllabus',
      offeringId: 'off-bio204-2a',
      sectionId: 'sec-bio-2a',
      uploadedById: 'usr-teacher-marcus',
      originalName: 'BIO204-Lab-Safety-and-Protocol.pdf',
      storageKey: 'bio204-protocol-v1.pdf',
      title: 'BIO-204 Assay Protocol & Lab Safety',
      lines: [
        'Northbridge University — BIO-204 Cellular Signaling',
        'All wet-lab bench runs require dual verification before reagent mixing.',
      ],
    },
  ];

  for (const spec of fileSpecs) {
    const pdfBuf = createMinimalPdfBuffer(spec.title, spec.lines);
    const dest = path.join(uploadsDir, spec.storageKey);
    fs.writeFileSync(dest, pdfBuf);

    await db.insert(schema.storedFiles).values({
      id: spec.id,
      uploadedById: spec.uploadedById,
      sectionId: spec.sectionId,
      offeringId: spec.offeringId,
      originalName: spec.originalName,
      mimeType: 'application/pdf',
      sizeBytes: pdfBuf.length,
      storageKey: spec.storageKey,
      visibility: 'section_resources',
      createdAt: isoDaysOffset(-7),
    });
  }

  await db.insert(schema.libraryResources).values([
    {
      id: 'res-raft-guide',
      offeringId: 'off-cs301-3a',
      sectionId: 'sec-se-3a',
      uploadedById: 'usr-teacher-elena',
      fileId: 'file-raft-guide',
      title: 'Raft Replication Lab Architecture Guide',
      description: 'Updated protocol notes covering RPC timeouts, log persistence invariants, and partition test cases.',
      category: 'Lab Guide',
      version: '2.1',
      approvalStatus: 'approved',
      approvedById: 'usr-teacher-elena',
      createdAt: isoDaysOffset(-7),
      updatedAt: isoDaysOffset(-2),
    },
    {
      id: 'res-hci-rubric',
      offeringId: 'off-cs314-3a',
      sectionId: 'sec-se-3a',
      uploadedById: 'usr-teacher-elena',
      fileId: 'file-hci-rubric',
      title: 'Field Study & Accessibility Evaluation Rubric',
      description: 'Grading breakdown and anonymization checklist for the mobile usability audit milestone.',
      category: 'Rubric',
      version: '1.0',
      approvalStatus: 'approved',
      approvedById: 'usr-teacher-elena',
      createdAt: isoDaysOffset(-5),
      updatedAt: isoDaysOffset(-5),
    },
    {
      id: 'res-bio-protocol',
      offeringId: 'off-bio204-2a',
      sectionId: 'sec-bio-2a',
      uploadedById: 'usr-teacher-marcus',
      fileId: 'file-bio-syllabus',
      title: 'BIO-204 Assay Protocol & Lab Safety',
      description: 'Required safety procedures for Molecular Biology Section 2A.',
      category: 'Lab Guide',
      version: '1.0',
      approvalStatus: 'approved',
      approvedById: 'usr-teacher-marcus',
      createdAt: isoDaysOffset(-6),
      updatedAt: isoDaysOffset(-6),
    },
  ]);

  // 5. Announcements (Distinguishing Official Teacher vs Authorized Representative)
  await db.insert(schema.announcements).values([
    {
      id: 'ann-cs301-midterm',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      authorId: 'usr-teacher-elena',
      authorRole: 'teacher',
      authorityType: 'official_teacher',
      title: 'CS-301 Fault Tolerance Lab — Partition Test Suite Updated',
      body: 'Please pull version 2.1 of the Raft Replication Lab Architecture Guide from the Academic Library before running your final benchmark.\n\nKey change: Test Case 4 now checks split-brain recovery under asymmetric packet drop. Please acknowledge this announcement once your group has reviewed the updated rubric.',
      category: 'Academic',
      status: 'published',
      publishedAt: isoDaysOffset(-2, 9),
      attachmentFileId: 'file-raft-guide',
      createdAt: isoDaysOffset(-2, 9),
      updatedAt: isoDaysOffset(-2, 9),
    },
    {
      id: 'ann-rep-room-shift',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs314-3a',
      authorId: 'usr-rep-liam',
      authorRole: 'representative',
      authorityType: 'authorized_representative',
      title: 'Friday CS-314 Usability Critique — Studio Lab 3 Seating & Peer Pairings',
      body: 'Liam and Sofia coordinated with the lab technician to reserve extra power strips and whiteboard stands in Studio Lab 3 for Friday’s 10:00 critique.\n\nBring your mobile prototype on an actual phone or tablet for the 15-minute peer walkthrough.',
      category: 'Logistics',
      status: 'published',
      publishedAt: isoDaysOffset(-1, 14),
      createdAt: isoDaysOffset(-1, 14),
      updatedAt: isoDaysOffset(-1, 14),
    },
    {
      id: 'ann-cs301-3b-only',
      institutionId: 'inst-fit',
      sectionId: 'sec-se-3b',
      offeringId: 'off-cs301-3b',
      authorId: 'usr-teacher-elena',
      authorRole: 'teacher',
      authorityType: 'official_teacher',
      title: 'SE-3B Tuesday Tutorial Moved to Room B-210',
      body: 'For Section SE-3B only: our Tuesday tutorial session moves to Room B-210 due to AV maintenance in B-204.',
      category: 'Schedule',
      status: 'published',
      publishedAt: isoDaysOffset(-1, 11),
      createdAt: isoDaysOffset(-1, 11),
      updatedAt: isoDaysOffset(-1, 11),
    },
    {
      id: 'ann-nbu-bio',
      institutionId: 'inst-nbu',
      sectionId: 'sec-bio-2a',
      offeringId: 'off-bio204-2a',
      authorId: 'usr-teacher-marcus',
      authorRole: 'teacher',
      authorityType: 'official_teacher',
      title: 'BIO-204 Pre-Lab Safety Check',
      body: 'Confirm your bench partner assignment prior to Thursday’s microscopy session.',
      category: 'Academic',
      status: 'published',
      publishedAt: isoDaysOffset(-1, 10),
      createdAt: isoDaysOffset(-1, 10),
      updatedAt: isoDaysOffset(-1, 10),
    },
  ]);

  await db.insert(schema.announcementReceipts).values([
    {
      id: 'rec-maya-1',
      announcementId: 'ann-cs301-midterm',
      userId: 'usr-student-maya',
      readAt: isoDaysOffset(-1, 12),
      acknowledgedAt: isoDaysOffset(-1, 12),
    },
  ]);

  // 6. Private Student Requests (with Internal Rep Notes that must stay hidden from students!)
  await db.insert(schema.studentRequests).values([
    {
      id: 'req-kaleab-lab',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      studentId: 'usr-student-kaleab',
      assignedToId: 'usr-rep-sofia',
      category: 'attendance_related',
      subject: 'Medical clinic conflict during Wednesday morning lab',
      description: 'I have an off-campus dental appointment at 09:45 this Wednesday and will arrive around 10:20. Could I complete the pair-check step with my lab group during the afternoon slot?',
      status: 'under_review',
      priority: 'normal',
      createdAt: isoDaysOffset(-2, 16),
      updatedAt: isoDaysOffset(-1, 11),
    },
    {
      id: 'req-maya-group',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs314-3a',
      studentId: 'usr-student-maya',
      assignedToId: 'usr-rep-liam',
      category: 'group_assignment_issue',
      subject: 'Need clarification on shared testing device checkout',
      description: 'Our HCI team needs a second Android test handset for Friday’s usability evaluation. Is there a sign-out sheet with the department lab coordinator?',
      status: 'assigned',
      priority: 'normal',
      createdAt: isoDaysOffset(-3, 10),
      updatedAt: isoDaysOffset(-2, 15),
    },
  ]);

  await db.insert(schema.requestComments).values([
    {
      id: 'reqc-1',
      requestId: 'req-kaleab-lab',
      authorId: 'usr-rep-sofia',
      isInternal: true,
      body: 'INTERNAL COORDINATION: Checked with Liam — let us verify with Dr. Rostova whether afternoon make-up sign-off is fine before confirming.',
      createdAt: isoDaysOffset(-1, 11),
    },
    {
      id: 'reqc-2',
      requestId: 'req-kaleab-lab',
      authorId: 'usr-rep-sofia',
      isInternal: false,
      body: 'Thanks for letting us know ahead of time, Kaleab. I have logged your note and am confirming the afternoon check-off slot with Dr. Rostova.',
      createdAt: isoDaysOffset(-1, 12),
    },
    {
      id: 'reqc-3',
      requestId: 'req-maya-group',
      authorId: 'usr-rep-liam',
      isInternal: false,
      body: 'Yes — Lab Technician Desk B has four Pixel test units available for 24-hour checkout with student ID.',
      createdAt: isoDaysOffset(-2, 15),
    },
  ]);

  await db.insert(schema.requestHistory).values([
    {
      id: 'reqh-1',
      requestId: 'req-kaleab-lab',
      actorId: 'usr-student-kaleab',
      action: 'submitted',
      fromStatus: null,
      toStatus: 'submitted',
      note: 'Initial request submitted',
      createdAt: isoDaysOffset(-2, 16),
    },
    {
      id: 'reqh-2',
      requestId: 'req-kaleab-lab',
      actorId: 'usr-rep-sofia',
      action: 'status_changed',
      fromStatus: 'submitted',
      toStatus: 'under_review',
      note: 'Assigned to Sofia Patel for review',
      createdAt: isoDaysOffset(-1, 11),
    },
  ]);

  // 7. Assignments & Study Groups (1 Published + 1 Pending Draft Proposal)
  await db.insert(schema.assignments).values([
    {
      id: 'asg-cs301-raft',
      offeringId: 'off-cs301-3a',
      createdById: 'usr-teacher-elena',
      title: 'Milestone 2: Fault-Tolerant Key-Value Cluster',
      instructions: 'Implement leader election, AppendEntries heartbeat, and simulated network partition recovery in a 5-node cluster. Document failure modes and benchmark tail latency.',
      requirements: 'Working reproducible repository, partition test report, and 10-minute group walkthrough.',
      format: 'group',
      dueAt: isoDaysOffset(5, 23),
      status: 'active',
      createdAt: isoDaysOffset(-10),
    },
    {
      id: 'asg-cs314-audit',
      offeringId: 'off-cs314-3a',
      createdById: 'usr-teacher-elena',
      title: 'Mobile Accessibility & Field Study Audit',
      instructions: 'Conduct a structured 360px–430px mobile usability evaluation with 4 participants, log friction points, and deliver revised wireframes.',
      requirements: 'Anonymized session notes, heuristic table, and annotated screen comparisons.',
      format: 'group',
      dueAt: isoDaysOffset(11, 23),
      status: 'active',
      createdAt: isoDaysOffset(-4),
    },
  ]);

  await db.insert(schema.studyGroups).values([
    {
      id: 'grp-raft-alpha',
      assignmentId: 'asg-cs301-raft',
      offeringId: 'off-cs301-3a',
      sectionId: 'sec-se-3a',
      name: 'Cluster Group Alpha',
      coordinatorId: 'usr-student-kaleab',
      status: 'published',
      rationale: 'Balanced afternoon availability (Mon/Wed/Tue overlaps) and evenly distributed open task load.',
      imbalanceNotes: 'None — 3 members with complementary schedule windows.',
      approvedById: 'usr-teacher-elena',
      approvedAt: isoDaysOffset(-8),
      publishedAt: isoDaysOffset(-8),
      createdAt: isoDaysOffset(-9),
    },
    {
      id: 'grp-raft-beta',
      assignmentId: 'asg-cs301-raft',
      offeringId: 'off-cs301-3a',
      sectionId: 'sec-se-3a',
      name: 'Cluster Group Beta',
      coordinatorId: 'usr-student-claire',
      status: 'published',
      rationale: 'Grouped by Tue/Fri overlapping availability and equal workload score.',
      imbalanceNotes: 'None.',
      approvedById: 'usr-teacher-elena',
      approvedAt: isoDaysOffset(-8),
      publishedAt: isoDaysOffset(-8),
      createdAt: isoDaysOffset(-9),
    },
  ]);

  await db.insert(schema.groupMembers).values([
    {
      id: 'gm-1',
      groupId: 'grp-raft-alpha',
      studentId: 'usr-student-kaleab',
      responsibility: 'Leader election state machine & timeout harness',
      status: 'in_progress',
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 'gm-2',
      groupId: 'grp-raft-alpha',
      studentId: 'usr-student-maya',
      responsibility: 'Log replication consistency & snapshot tests',
      status: 'completed',
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 'gm-3',
      groupId: 'grp-raft-alpha',
      studentId: 'usr-student-arjun',
      responsibility: 'Partition fault injector & latency benchmark report',
      status: 'assigned',
      updatedAt: isoDaysOffset(-2),
    },
    {
      id: 'gm-4',
      groupId: 'grp-raft-beta',
      studentId: 'usr-student-claire',
      responsibility: 'Client retry protocol & cluster coordinator',
      status: 'in_progress',
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 'gm-5',
      groupId: 'grp-raft-beta',
      studentId: 'usr-student-samira',
      responsibility: 'Deterministic chaos test suite & writeup',
      status: 'assigned',
      updatedAt: isoDaysOffset(-2),
    },
  ]);

  await db.insert(schema.groupUpdates).values([
    {
      id: 'gupd-1',
      groupId: 'grp-raft-alpha',
      authorId: 'usr-student-maya',
      body: 'Completed log compaction unit tests; merging branch after Kaleab verifies election term edge case.',
      createdAt: isoDaysOffset(-1, 17),
    },
    {
      id: 'gupd-2',
      groupId: 'grp-raft-alpha',
      authorId: 'usr-student-kaleab',
      body: 'Election timeout jitter looks solid under 3-node tests — running 5-node split-brain case tonight.',
      createdAt: isoDaysOffset(-1, 19),
    },
  ]);

  // 8. Representative HQ: DRIFT Sync, Polls, Shared & Delegated Tasks
  await db.insert(schema.driftActivities).values([
    {
      id: 'drift-1',
      sectionId: 'sec-se-3a',
      actorId: 'usr-rep-liam',
      kind: 'routine_action',
      title: 'Confirmed Studio Lab 3 power & whiteboard booking',
      summary: 'Coordinated directly with Facilities Desk for Friday CS-314 usability critique. No joint vote required.',
      requiresJointReview: false,
      status: 'logged',
      createdAt: isoDaysOffset(-2, 13),
    },
    {
      id: 'drift-2',
      sectionId: 'sec-se-3a',
      actorId: 'usr-rep-liam',
      kind: 'decision_proposal',
      title: 'Propose moving CS-301 peer review clinic from Thursday 18:00 to Friday 15:00',
      summary: 'Three project groups flagged an overlapping Algorithms seminar on Thursday evening. Requires co-representative sign-off before publishing the updated slot.',
      requiresJointReview: true,
      status: 'pending_co_rep',
      createdAt: isoDaysOffset(-1, 15),
    },
    {
      id: 'drift-3',
      sectionId: 'sec-se-3a',
      actorId: 'usr-rep-sofia',
      kind: 'decision_proposal',
      title: 'Standardize midterm week quiet-study room request',
      summary: 'Submitted request for Library Seminar Room 4B across Exam Week Mon–Thu.',
      requiresJointReview: true,
      status: 'approved',
      approverId: 'usr-rep-liam',
      approvedAt: isoDaysOffset(-3, 16),
      createdAt: isoDaysOffset(-4, 10),
    },
  ]);

  await db.insert(schema.driftComments).values([
    {
      id: 'drc-1',
      activityId: 'drift-2',
      authorId: 'usr-rep-liam',
      body: 'Availability poll shows 82% of SE-3A is free Friday 15:00–16:30. Sofia, please verify if this conflicts with any student requests before approving.',
      createdAt: isoDaysOffset(-1, 15),
    },
  ]);

  await db.insert(schema.polls).values([
    {
      id: 'poll-review-slot',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      createdById: 'usr-rep-sofia',
      kind: 'availability',
      title: 'Preferred CS-301 Midterm Review Clinic Window',
      description: 'Select the time window that works best for your group without conflicting with lab sections. Votes are tracked per student account to prevent duplicates.',
      optionsJson: JSON.stringify([
        'Friday 15:00–16:30 (Hall B-204)',
        'Saturday 10:30–12:00 (Online + Library 4B)',
        'Monday 17:30–19:00 (Hall B-204)',
      ]),
      startsAt: isoDaysOffset(-2),
      endsAt: isoDaysOffset(4),
      isAnonymous: false,
      status: 'open',
      createdAt: isoDaysOffset(-2),
    },
    {
      id: 'poll-hci-feedback',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs314-3a',
      createdById: 'usr-teacher-elena',
      kind: 'survey',
      title: 'Mid-Semester Course Pace & Lab Support Pulse',
      description: 'Quick check-in for Section SE-3A on CS-314 studio critique pacing and rubric clarity.',
      optionsJson: JSON.stringify([
        'Pacing is well balanced — keep current format',
        'Would benefit from 15 more minutes of live prototype feedback',
        'Need clearer rubric examples before next milestone',
      ]),
      startsAt: isoDaysOffset(-3),
      endsAt: isoDaysOffset(6),
      isAnonymous: true,
      status: 'open',
      createdAt: isoDaysOffset(-3),
    },
  ]);

  await db.insert(schema.pollVotes).values([
    {
      id: 'pv-1',
      pollId: 'poll-review-slot',
      voterId: 'usr-student-maya',
      optionIndex: 0,
      createdAt: isoDaysOffset(-1),
    },
    {
      id: 'pv-2',
      pollId: 'poll-review-slot',
      voterId: 'usr-student-arjun',
      optionIndex: 0,
      createdAt: isoDaysOffset(-1),
    },
    {
      id: 'pv-3',
      pollId: 'poll-hci-feedback',
      voterId: 'usr-student-maya',
      optionIndex: 1,
      responseText: 'Live critique of mobile layouts has been very helpful.',
      createdAt: isoDaysOffset(-2),
    },
  ]);

  await db.insert(schema.tasks).values([
    {
      id: 'tsk-rep-1',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      createdById: 'usr-rep-liam',
      assignedToId: 'usr-rep-sofia',
      taskType: 'shared_rep',
      title: 'Compile SE-3A lab partner change requests before Friday',
      description: 'Review open partner notes and share a clean summary with Dr. Rostova.',
      priority: 'high',
      status: 'in_progress',
      dueAt: isoDaysOffset(2, 17),
      createdAt: isoDaysOffset(-3),
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 'tsk-rep-2',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs314-3a',
      createdById: 'usr-rep-sofia',
      assignedToId: 'usr-rep-liam',
      taskType: 'shared_rep',
      title: 'Publish Studio Lab 3 equipment checklist',
      description: 'Confirm HDMI adapters, test phones, and tripod mounts.',
      priority: 'medium',
      status: 'done',
      dueAt: isoDaysOffset(-1, 17),
      completedAt: isoDaysOffset(-1, 15),
      createdAt: isoDaysOffset(-4),
      updatedAt: isoDaysOffset(-1),
    },
    {
      id: 'tsk-del-1',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      createdById: 'usr-teacher-elena',
      assignedToId: 'usr-rep-liam',
      taskType: 'delegated',
      title: 'Coordinate 10-minute walkthrough slot sign-ups for Milestone 2',
      description: 'Operational task delegated by Dr. Rostova: collect team time-slot preferences for next Wednesday demo sessions.',
      priority: 'high',
      status: 'todo',
      dueAt: isoDaysOffset(3, 18),
      createdAt: isoDaysOffset(-2),
      updatedAt: isoDaysOffset(-2),
    },
    {
      id: 'tsk-del-2',
      sectionId: 'sec-se-3a',
      offeringId: 'off-cs301-3a',
      createdById: 'usr-teacher-elena',
      assignedGroupId: 'grp-raft-alpha',
      taskType: 'delegated',
      title: 'Verify benchmark script compatibility on Lab Linux image',
      description: 'Ensure the starter latency script runs cleanly on Lab B-204 machines and report any dependency issues.',
      priority: 'medium',
      status: 'in_progress',
      dueAt: isoDaysOffset(2, 16),
      createdAt: isoDaysOffset(-2),
      updatedAt: isoDaysOffset(-1),
    },
  ]);

  await db.insert(schema.taskComments).values([
    {
      id: 'tc-1',
      taskId: 'tsk-rep-1',
      authorId: 'usr-rep-sofia',
      body: 'Two requests reviewed so far; waiting on one confirmation from SE-3A.',
      createdAt: isoDaysOffset(-1),
    },
  ]);

  await db.insert(schema.taskHistory).values([
    {
      id: 'th-1',
      taskId: 'tsk-rep-2',
      actorId: 'usr-rep-liam',
      action: 'Completed Studio Lab 3 equipment checklist',
      createdAt: isoDaysOffset(-1, 15),
    },
  ]);

  // 9. Verified Contribution Events (No clicks/logins counted — only verified work!)
  const contributionSeed = [
    { id: 'ce-1', userId: 'usr-rep-liam', eventType: 'task_completed', scope: 'shared', entityType: 'task', entityId: 'tsk-rep-2', title: 'Completed Studio Lab 3 equipment checklist', weight: 2, daysAgo: 1 },
    { id: 'ce-2', userId: 'usr-rep-sofia', eventType: 'request_resolved', scope: 'individual', entityType: 'request', entityId: 'req-maya-group', title: 'Coordinated lab test device checkout info', weight: 2, daysAgo: 2 },
    { id: 'ce-3', userId: 'usr-rep-liam', eventType: 'decision_approved', scope: 'shared', entityType: 'drift', entityId: 'drift-3', title: 'Joint approval: Library quiet-study booking', weight: 2, daysAgo: 3 },
    { id: 'ce-4', userId: 'usr-rep-sofia', eventType: 'decision_proposed', scope: 'shared', entityType: 'drift', entityId: 'drift-3', title: 'Prepared quiet-study room schedule proposal', weight: 2, daysAgo: 4 },
    { id: 'ce-5', userId: 'usr-student-maya', eventType: 'group_milestone', scope: 'shared', entityType: 'group', entityId: 'grp-raft-alpha', title: 'Completed log replication unit test suite', weight: 2, daysAgo: 1 },
    { id: 'ce-6', userId: 'usr-rep-liam', eventType: 'coordination_work', scope: 'individual', entityType: 'announcement', entityId: 'ann-rep-room-shift', title: 'Published CS-314 lab logistics brief', weight: 1, daysAgo: 1 },
    { id: 'ce-7', userId: 'usr-rep-sofia', eventType: 'coordination_work', scope: 'shared', entityType: 'poll', entityId: 'poll-review-slot', title: 'Launched CS-301 review window poll', weight: 1, daysAgo: 2 },
    { id: 'ce-8', userId: 'usr-rep-liam', eventType: 'task_completed', scope: 'shared', entityType: 'task', entityId: 'tsk-hist-1', title: 'Finalized week 2 tutorial roster', weight: 2, daysAgo: 9 },
    { id: 'ce-9', userId: 'usr-rep-sofia', eventType: 'task_completed', scope: 'individual', entityType: 'task', entityId: 'tsk-hist-2', title: 'Consolidated textbook reserve list', weight: 2, daysAgo: 14 },
    { id: 'ce-10', userId: 'usr-rep-liam', eventType: 'coordination_work', scope: 'shared', entityType: 'task', entityId: 'tsk-hist-3', title: 'Organized peer study pairings', weight: 1, daysAgo: 21 },
    { id: 'ce-11', userId: 'usr-rep-sofia', eventType: 'task_completed', scope: 'shared', entityType: 'task', entityId: 'tsk-hist-4', title: 'Verified lab access badge list', weight: 2, daysAgo: 28 },
  ];

  await db.insert(schema.contributionEvents).values(
    contributionSeed.map((c) => ({
      id: c.id,
      sectionId: 'sec-se-3a',
      userId: c.userId,
      eventType: c.eventType,
      scope: c.scope,
      entityType: c.entityType,
      entityId: c.entityId,
      title: c.title,
      weight: c.weight,
      occurredOn: dateOnlyOffset(-c.daysAgo),
      createdAt: isoDaysOffset(-c.daysAgo),
    }))
  );

  // 10. Learning Modules (11 Student + 5 Leadership)
  await db.insert(schema.learningModules).values(
    LEARNING_MODULES_DATA.map((m) => ({
      id: m.id,
      track: m.track,
      slug: m.slug,
      title: m.title,
      summary: m.summary,
      objectivesJson: JSON.stringify(m.objectives),
      lessonsJson: JSON.stringify(m.lessons),
      practicalActivity: m.practicalActivity,
      sortOrder: m.sortOrder,
    }))
  );

  await db.insert(schema.learningProgress).values([
    {
      id: 'lp-kaleab-comm',
      userId: 'usr-student-kaleab',
      moduleId: 'mod-stu-comm',
      completedLessonsJson: JSON.stringify(['comm-1']),
      updatedAt: isoDaysOffset(-3),
    },
  ]);

  // 11. Notifications
  await db.insert(schema.notifications).values([
    {
      id: 'notif-kaleab-1',
      userId: 'usr-student-kaleab',
      title: 'Acknowledgment requested in CS-301',
      body: 'Dr. Elena Rostova updated the Raft Replication Lab Architecture Guide (v2.1).',
      linkTab: 'announcements',
      isRead: false,
      createdAt: isoDaysOffset(-2, 9),
    },
    {
      id: 'notif-kaleab-2',
      userId: 'usr-student-kaleab',
      title: 'Request status updated',
      body: 'Sofia Patel replied to your attendance request for Wednesday lab.',
      linkTab: 'ask_permission',
      isRead: false,
      createdAt: isoDaysOffset(-1, 12),
    },
    {
      id: 'notif-sofia-1',
      userId: 'usr-rep-sofia',
      title: 'Joint review pending in DRIFT Sync',
      body: 'Liam Vance proposed moving the CS-301 peer review clinic to Friday 15:00.',
      linkTab: 'drift_sync',
      isRead: false,
      createdAt: isoDaysOffset(-1, 15),
    },
    {
      id: 'notif-elena-1',
      userId: 'usr-teacher-elena',
      title: '2 group proposals ready for review',
      body: 'Run group generation or review assignments in CS-314 Section SE-3A.',
      linkTab: 'group_formation',
      isRead: false,
      createdAt: isoDaysOffset(-1, 16),
    },
  ]);

  return { seeded: true };
}
