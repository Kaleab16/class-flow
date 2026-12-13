export interface LearningLesson {
  id: string;
  title: string;
  durationMinutes: number;
  content: string;
  takeaway: string;
}

export interface LearningModuleSeed {
  id: string;
  track: 'student_development' | 'leadership_development';
  slug: string;
  title: string;
  summary: string;
  objectives: string[];
  lessons: LearningLesson[];
  practicalActivity: string;
  sortOrder: number;
}

export const LEARNING_MODULES_DATA: LearningModuleSeed[] = [
  // =========================================================================
  // STUDENT DEVELOPMENT (11 MODULES)
  // =========================================================================
  {
    id: 'mod-stu-comm',
    track: 'student_development',
    slug: 'communication',
    title: 'Clear Academic & Team Communication',
    summary: 'Write concise messages to faculty, set expectations in study groups, and resolve misunderstandings early.',
    objectives: [
      'Structure emails and requests using the Context–Ask–Timeline pattern.',
      'Separate observations from assumptions when giving peer feedback.',
      'Confirm shared decisions in writing after group meetings.',
    ],
    lessons: [
      {
        id: 'comm-1',
        title: 'The Context–Ask–Timeline Formula',
        durationMinutes: 6,
        content:
          'Faculty and class representatives triage dozens of messages daily. Lead with the course and section in the subject line, state the specific context in two sentences, make one clear ask, and propose a concrete next step or deadline.',
        takeaway: 'Never bury the ask in paragraph three; put the specific request in the first 50 words.',
      },
      {
        id: 'comm-2',
        title: 'Asynchronous Group Check-ins',
        durationMinutes: 5,
        content:
          'Effective student teams avoid vague check-ins like "how is it going?" Replace them with status-first updates: Completed, In Progress, Blockers, and Exact Handoff Time.',
        takeaway: 'A 3-line written update saves a 45-minute coordination meeting.',
      },
    ],
    practicalActivity:
      'Draft a 4-sentence message to a teammate or instructor clarifying a delayed deliverable, including a revised handoff time.',
    sortOrder: 1,
  },
  {
    id: 'mod-stu-crit',
    track: 'student_development',
    slug: 'critical-thinking',
    title: 'Critical Thinking & Evidence Evaluation',
    summary: 'Interrogate claims, compare primary sources, and spot hidden assumptions in technical and academic arguments.',
    objectives: [
      'Distinguish empirical evidence from plausible-sounding consensus.',
      'Map counterarguments before committing to a thesis or architecture.',
      'Identify common reasoning fallacies in peer reviews.',
    ],
    lessons: [
      {
        id: 'crit-1',
        title: 'Steelmanning Before Critiquing',
        durationMinutes: 7,
        content:
          'Before rejecting a classmate’s proposal or research claim, articulate the strongest version of their argument in one sentence. Steelmanning reveals whether you disagree on facts, constraints, or priorities.',
        takeaway: 'Critique the strongest version of an idea, not its weakest phrasing.',
      },
      {
        id: 'crit-2',
        title: 'Separating Mechanism from Correlation',
        durationMinutes: 6,
        content:
          'When evaluating lab results or case studies, verify sample size, boundary conditions, and confounding variables. Ask: "What would have to be true for the opposite conclusion to hold?"',
        takeaway: 'Every claim has boundary conditions; naming them strengthens your work.',
      },
    ],
    practicalActivity:
      'Write down one assumption behind your current group project approach and list two tests that could falsify it.',
    sortOrder: 2,
  },
  {
    id: 'mod-stu-time',
    track: 'student_development',
    slug: 'time-management',
    title: 'Time Management & Deadline Architecture',
    summary: 'Plan multi-course weeks around energy windows, buffer critical milestones, and prevent last-minute crunches.',
    objectives: [
      'Work backward from submission deadlines using 48-hour integration buffers.',
      'Batch low-cognitive administrative tasks away from deep study blocks.',
      'Estimate realistic task duration by splitting deliverables into concrete outputs.',
    ],
    lessons: [
      {
        id: 'time-1',
        title: 'Backward Scheduling with Buffers',
        durationMinutes: 6,
        content:
          'Group assignments rarely fail during research; they fail during final assembly. Schedule internal drafts 48 hours before the official LMS deadline so formatting, citations, and merge conflicts have breathing room.',
        takeaway: 'Your true internal deadline is always 48 hours before submission.',
      },
      {
        id: 'time-2',
        title: 'Output-Based Study Blocks',
        durationMinutes: 5,
        content:
          'Replace "Study CS-301 for 2 hours" with a verifiable output: "Diagram Raft leader election and answer 3 past questions." Output goals prevent passive rereading.',
        takeaway: 'Define every study session by the artifact it leaves behind.',
      },
    ],
    practicalActivity:
      'Break an upcoming assignment into three timed milestones with an explicit 48-hour integration buffer.',
    sortOrder: 3,
  },
  {
    id: 'mod-stu-prob',
    track: 'student_development',
    slug: 'problem-solving',
    title: 'Structured Problem Solving',
    summary: 'Decompose ambiguous prompts, isolate root causes, and iterate on solutions systematically.',
    objectives: [
      'Frame the exact problem boundary before brainstorming fixes.',
      'Apply root-cause analysis when an experiment or build fails.',
      'Compare trade-offs across at least two viable options.',
    ],
    lessons: [
      {
        id: 'prob-1',
        title: 'Define Before Solving',
        durationMinutes: 6,
        content:
          'Half of technical debugging and essay rewrites happen because teams solve the wrong constraint. Write a one-sentence problem statement specifying what is broken, for whom, and under what condition.',
        takeaway: 'A precise problem statement eliminates half of wasted effort.',
      },
      {
        id: 'prob-2',
        title: 'Controlled Isolation',
        durationMinutes: 6,
        content:
          'Change one variable at a time when testing hypotheses or diagnosing project failures. Keep a short log of what you tested and observed so teammates do not repeat dead ends.',
        takeaway: 'Documented negative tests save teammates hours of duplicate debugging.',
      },
    ],
    practicalActivity:
      'Document a current blocker using: Symptom → Suspected Root Cause → Minimal Test → Next Action.',
    sortOrder: 4,
  },
  {
    id: 'mod-stu-lead',
    track: 'student_development',
    slug: 'leadership-fundamentals',
    title: 'Leadership Fundamentals for Peers',
    summary: 'Coordinate without formal authority by creating clarity, fairness, and follow-through.',
    objectives: [
      'Facilitate balanced participation in peer teams.',
      'Assign clear owners and deadlines without micromanaging.',
      'Model accountability when plans change.',
    ],
    lessons: [
      {
        id: 'lead-1',
        title: 'Clarity Over Command',
        durationMinutes: 6,
        content:
          'Peer leadership in university teams is about making the path obvious: summarizing agreements, confirming who owns each piece, and checking in early on blockers rather than issuing orders.',
        takeaway: 'People follow clarity and reliability far more willingly than titles.',
      },
      {
        id: 'lead-2',
        title: 'Fair Workload Visibility',
        durationMinutes: 5,
        content:
          'Resentment grows when invisible work (formatting, coordinating, integrating) falls on one person silently. List integration and review as explicit group responsibilities.',
        takeaway: 'Make coordination and final review visible line items on the group plan.',
      },
    ],
    practicalActivity:
      'Write a short charter for your next group project naming each member’s core deliverable and review partner.',
    sortOrder: 5,
  },
  {
    id: 'mod-stu-team',
    track: 'student_development',
    slug: 'teamwork',
    title: 'High-Trust Teamwork & Collaboration',
    summary: 'Build reliable handoffs, handle uneven availability respectfully, and review peer work constructively.',
    objectives: [
      'Establish realistic availability windows at the start of a project.',
      'Give actionable, respectful feedback on drafts.',
      'Address missed commitments directly before escalation.',
    ],
    lessons: [
      {
        id: 'team-1',
        title: 'Early Alignment on Standards',
        durationMinutes: 5,
        content:
          'Agree in week one on file naming, citation style, communication channel, and response window. Most team friction comes from unstated expectations, not bad intent.',
        takeaway: 'Ten minutes of alignment in week one prevents week-four conflict.',
      },
      {
        id: 'team-2',
        title: 'Constructive Peer Review',
        durationMinutes: 6,
        content:
          'Anchor feedback in rubric criteria and concrete suggestions: "In section 2, adding a sequence diagram would clarify the timeout flow" instead of "Section 2 is confusing."',
        takeaway: 'Pair every critique with a concrete path to improvement.',
      },
    ],
    practicalActivity:
      'Write two rubric-anchored improvement notes for a sample draft without using vague adjectives.',
    sortOrder: 6,
  },
  {
    id: 'mod-stu-prof',
    track: 'student_development',
    slug: 'professional-conduct',
    title: 'Academic Integrity & Professional Conduct',
    summary: 'Navigate faculty interactions, confidentiality, citations, and workplace-ready reliability.',
    objectives: [
      'Practice transparent attribution of sources, code, and AI assistance.',
      'Communicate proactively when illness or emergencies affect attendance.',
      'Maintain confidentiality in peer feedback and class governance.',
    ],
    lessons: [
      {
        id: 'prof-1',
        title: 'Proactive Reliability',
        durationMinutes: 5,
        content:
          'Professionals notify stakeholders before a deadline slips, not three days after. Using formal channels like Ask Permission with supporting context shows maturity and respect for faculty time.',
        takeaway: 'Early transparency preserves trust even when circumstances go wrong.',
      },
    ],
    practicalActivity:
      'Review one current course syllabus policy on collaboration and summarize what requires explicit attribution.',
    sortOrder: 7,
  },
  {
    id: 'mod-stu-career',
    track: 'student_development',
    slug: 'career-preparation',
    title: 'Career Preparation & Portfolio Storytelling',
    summary: 'Translate coursework, group projects, and campus leadership into evidence-backed CV bullets.',
    objectives: [
      'Rewrite generic course descriptions into Action–Context–Result statements.',
      'Select artifacts from assignments that demonstrate real problem solving.',
      'Prepare concise behavioral stories for internships and interviews.',
    ],
    lessons: [
      {
        id: 'car-1',
        title: 'Evidence-Backed CV Bullets',
        durationMinutes: 7,
        content:
          'Recruiters skip "Worked on a distributed systems project." Instead write: "Implemented Raft log replication in TypeScript across 5 simulated nodes, cutting failover recovery under 400ms in course benchmark tests."',
        takeaway: 'Every CV bullet should answer: what did you build, how, and what changed?',
      },
    ],
    practicalActivity:
      'Draft two Action–Context–Result bullets from a recent lab, assignment, or student role.',
    sortOrder: 8,
  },
  {
    id: 'mod-stu-dec',
    track: 'student_development',
    slug: 'decision-making',
    title: 'Practical Decision-Making Under Uncertainty',
    summary: 'Choose between competing priorities, evaluate reversible vs. irreversible choices, and avoid analysis paralysis.',
    objectives: [
      'Distinguish reversible two-way decisions from high-stakes one-way commitments.',
      'Use weighted criteria when selecting project topics or architectures.',
      'Document rationale so teams do not relitigate settled choices.',
    ],
    lessons: [
      {
        id: 'dec-1',
        title: 'Reversible vs. Irreversible Choices',
        durationMinutes: 6,
        content:
          'Spend 80% of deliberation on choices that are costly to reverse (team scope, research dataset, core architecture) and move quickly on reversible details (slide template, meeting slot).',
        takeaway: 'Match decision speed to the cost of reversing course.',
      },
    ],
    practicalActivity:
      'Write a 3-line decision record for a choice your team made this week, noting the alternative rejected and why.',
    sortOrder: 9,
  },
  {
    id: 'mod-stu-pres',
    track: 'student_development',
    slug: 'presentation-skills',
    title: 'Presentation Skills & Technical Storytelling',
    summary: 'Structure seminars, design uncluttered slides, and handle Q&A calmly under time limits.',
    objectives: [
      'Open with the core takeaway in the first 30 seconds.',
      'Keep each slide to one claim and one supporting visual or table.',
      'Answer unexpected questions concisely without bluffing.',
    ],
    lessons: [
      {
        id: 'pres-1',
        title: 'Headline-First Slides',
        durationMinutes: 6,
        content:
          'Replace topic titles like "Methodology" with assertion titles like "Queueing batch writes reduced tail latency by 42%." If someone reads only your slide titles, they should understand the full story.',
        takeaway: 'Turn every slide title into the conclusion of that slide.',
      },
    ],
    practicalActivity:
      'Rewrite three generic slide titles from an upcoming talk into clear assertion headlines.',
    sortOrder: 10,
  },
  {
    id: 'mod-stu-conf',
    track: 'student_development',
    slug: 'confidence',
    title: 'Academic Confidence & Speaking Up',
    summary: 'Build poise through preparation, ask clarifying questions in lectures, and recover smoothly from mistakes.',
    objectives: [
      'Separate self-worth from early drafts and constructive critique.',
      'Use prepared question frames in seminars and office hours.',
      'Build competence loops through small, consistent public contributions.',
    ],
    lessons: [
      {
        id: 'conf-1',
        title: 'Preparation Creates Composure',
        durationMinutes: 6,
        content:
          'Confidence is rarely a personality trait; it is familiarity earned in advance. Preparing one genuine question before lecture or rehearsing your 60-second opening aloud removes most speaking friction.',
        takeaway: 'Rehearse your first 60 seconds aloud once; momentum handles the rest.',
      },
    ],
    practicalActivity:
      'Prepare one concise question for your next class or office hour and note the key concept you want clarified.',
    sortOrder: 11,
  },

  // =========================================================================
  // LEADERSHIP DEVELOPMENT FOR REPRESENTATIVES (5 MODULES)
  // =========================================================================
  {
    id: 'mod-rep-drift',
    track: 'leadership_development',
    slug: 'rep-drift-alignment',
    title: 'Co-Representative Alignment & DRIFT Protocol',
    summary: 'Balance independent speed on routine logistics with deliberate dual review on high-impact section decisions.',
    objectives: [
      'Decide which actions belong in routine autonomy vs. joint co-rep review.',
      'Leave clear context trails so neither representative duplicates effort.',
      'Respect the no-self-approval rule on major section commitments.',
    ],
    lessons: [
      {
        id: 'rep-drift-1',
        title: 'Autonomy with Shared Visibility',
        durationMinutes: 6,
        content:
          'Two equal representatives slow down if every reminder requires two signatures. Handle routine clarifications independently while logging a 2-line DRIFT record, and reserve joint review for schedule shifts, formal escalations, or section-wide polls.',
        takeaway: 'Fast on routine logistics, deliberate and dual-reviewed on shared commitments.',
      },
    ],
    practicalActivity:
      'Categorize three recent class issues into Routine Action, Joint Decision Proposal, or Teacher Escalation.',
    sortOrder: 1,
  },
  {
    id: 'mod-rep-triage',
    track: 'leadership_development',
    slug: 'rep-request-triage',
    title: 'Private Request Triage & Confidentiality',
    summary: 'Handle sensitive student requests discreetly, coordinate internally without leaking details, and escalate appropriately.',
    objectives: [
      'Protect student privacy in all public and co-rep channels.',
      'Ask targeted follow-up questions when requests lack needed context.',
      'Escalate academic authority decisions promptly to the course instructor.',
    ],
    lessons: [
      {
        id: 'rep-triage-1',
        title: 'Boundaries of Representative Authority',
        durationMinutes: 6,
        content:
          'Class representatives coordinate logistics and surface blockers, but never grant grade waivers or official exam deferrals alone. When an issue touches academic policy, summarize facts cleanly and escalate to the instructor.',
        takeaway: 'Know where peer coordination ends and faculty authority begins.',
      },
    ],
    practicalActivity:
      'Draft an internal coordination note and a separate student-facing status update for a sensitive request.',
    sortOrder: 2,
  },
  {
    id: 'mod-rep-polls',
    track: 'leadership_development',
    slug: 'rep-neutral-polling',
    title: 'Unbiased Polling & Availability Synthesis',
    summary: 'Write neutral poll options, set realistic voting windows, and interpret results fairly for minority cohorts.',
    objectives: [
      'Eliminate leading wording in class surveys.',
      'Check for scheduling conflicts before locking review session times.',
      'Communicate poll outcomes transparently with participation counts.',
    ],
    lessons: [
      {
        id: 'rep-polls-1',
        title: 'Writing Neutral Options',
        durationMinutes: 5,
        content:
          'Avoid "Should we move the helpful Friday tutorial to Monday?" Instead present concrete trade-offs: "Option A: Keep Friday 14:00 · Option B: Move to Monday 16:00 (after CS-314)".',
        takeaway: 'Good polls present concrete trade-offs rather than nudging one answer.',
      },
    ],
    practicalActivity:
      'Rewrite a biased schedule question into two neutral options with explicit time trade-offs.',
    sortOrder: 3,
  },
  {
    id: 'mod-rep-flow',
    track: 'leadership_development',
    slug: 'rep-flow-stewardship',
    title: 'Stewarding Fair Workloads with Flow Coordinator',
    summary: 'Spot overloaded peers early, verify neutral assignments when data is missing, and explain group rationale clearly.',
    objectives: [
      'Audit overload flags before delegating additional section tasks.',
      'Explain deterministic assignment rationale to students transparently.',
      'Adjust operational allocations when personal constraints arise.',
    ],
    lessons: [
      {
        id: 'rep-flow-1',
        title: 'Explainability Builds Buy-In',
        durationMinutes: 6,
        content:
          'Students accept task and group allocations when they see the logic: open workload count, stated availability, and balanced rotation—never guesswork or favoritism.',
        takeaway: 'Transparent criteria turn potential complaints into shared ownership.',
      },
    ],
    practicalActivity:
      'Review your section workload table and note one adjustment to relieve an overloaded student.',
    sortOrder: 4,
  },
  {
    id: 'mod-rep-conflict',
    track: 'leadership_development',
    slug: 'rep-deescalation',
    title: 'De-escalation & Constructive Representation',
    summary: 'Turn frustrated group complaints into concrete, actionable proposals for faculty and teams.',
    objectives: [
      'Listen to concerns without taking sides prematurely.',
      'Translate emotional frustration into specific, solvable constraints.',
      'Close the loop with students once a resolution is reached.',
    ],
    lessons: [
      {
        id: 'rep-conf-1',
        title: 'From Complaint to Proposal',
        durationMinutes: 6,
        content:
          'When relaying class concern to a lecturer, bring three elements: how many students are affected, the exact bottleneck (e.g., overlapping midterm week), and two workable remedies.',
        takeaway: 'Faculty respond fastest to specific data paired with realistic remedies.',
      },
    ],
    practicalActivity:
      'Convert a hypothetical complaint about overlapping lab deadlines into a concise 3-part faculty briefing.',
    sortOrder: 5,
  },
];
