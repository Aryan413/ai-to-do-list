import type {
  AppNotification,
  ChatMessage,
  DocumentChunk,
  GithubCommit,
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectPhase,
  ProjectProgressSummary,
  ProjectTask,
  TaskActivity,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';

export interface WorkspaceState {
  profiles: UserProfile[];
  credentials: Record<string, string>; // email -> password hash/plain demo store
  projects: Project[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  commits: GithubCommit[];
  activities: TaskActivity[];
  notifications: AppNotification[];
  documents: ProjectDocument[];
  documentChunks: DocumentChunk[];
  chatMessages: ChatMessage[];
}

export const STORAGE_KEY = 'teamflow_ai_workspace_v1';
export const SESSION_KEY = 'teamflow_ai_session_uid_v1';

export function todayIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function isTaskOverdue(task: ProjectTask): boolean {
  if (!task.dueDate || task.status === 'completed' || task.isDraft) return false;
  return task.dueDate < todayIsoDate(0);
}

export function isTaskDueToday(task: ProjectTask): boolean {
  if (!task.dueDate || task.status === 'completed' || task.isDraft) return false;
  return task.dueDate === todayIsoDate(0);
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatShortDate(yyyyMmDd: string | null): string {
  if (!yyyyMmDd) return 'No due date';
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const STATUS_META: Record<
  TaskStatus,
  { label: string; shortLabel: string; textClass: string; dotClass: string; barClass: string }
> = {
  not_started: {
    label: 'Not Started',
    shortLabel: 'Not Started',
    textClass: 'text-slate-600',
    dotClass: 'bg-slate-400',
    barClass: 'bg-slate-400',
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'In Progress',
    textClass: 'text-blue-700',
    dotClass: 'bg-blue-600',
    barClass: 'bg-blue-600',
  },
  submitted_for_review: {
    label: 'Submitted for Review',
    shortLabel: 'In Review',
    textClass: 'text-amber-700',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-500',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Completed',
    textClass: 'text-emerald-700',
    dotClass: 'bg-emerald-600',
    barClass: 'bg-emerald-600',
  },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; textClass: string }> = {
  high: { label: 'High Priority', textClass: 'text-red-700 font-semibold' },
  medium: { label: 'Medium Priority', textClass: 'text-amber-700 font-medium' },
  low: { label: 'Low Priority', textClass: 'text-slate-600 font-medium' },
};

/**
 * Computes project and phase-level progress strictly matching the specification:
 * Progress (%) = (Completed Tasks / Total Active Tasks) * 100
 * Ignores draft tasks/phases; returns 0% when there are no active tasks.
 * Only 'completed' counts as completed ('submitted_for_review' does NOT count).
 */
export function computeProjectProgress(
  projectId: string,
  phases: ProjectPhase[],
  tasks: ProjectTask[],
): ProjectProgressSummary {
  const activePhases = phases
    .filter((p) => p.projectId === projectId && !p.isDraft)
    .sort((a, b) => a.phaseOrder - b.phaseOrder);
  const activeTasks = tasks.filter((t) => t.projectId === projectId && !t.isDraft);

  const totalTasks = activeTasks.length;
  const completedTasks = activeTasks.filter((t) => t.status === 'completed').length;
  const inProgressTasks = activeTasks.filter((t) => t.status === 'in_progress').length;
  const reviewTasks = activeTasks.filter((t) => t.status === 'submitted_for_review').length;
  const notStartedTasks = activeTasks.filter((t) => t.status === 'not_started').length;
  const overdueTasks = activeTasks.filter((t) => isTaskOverdue(t)).length;

  const progressPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  const phaseSummaries = activePhases.map((phase) => {
    const pTasks = activeTasks.filter((t) => t.phaseId === phase.id);
    const pCompleted = pTasks.filter((t) => t.status === 'completed').length;
    const pPercent = pTasks.length === 0 ? 0 : Math.round((pCompleted / pTasks.length) * 100);
    return {
      phaseId: phase.id,
      phaseName: phase.phaseName,
      phaseOrder: phase.phaseOrder,
      totalTasks: pTasks.length,
      completedTasks: pCompleted,
      progressPercent: pPercent,
    };
  });

  return {
    projectId,
    totalTasks,
    completedTasks,
    inProgressTasks,
    reviewTasks,
    notStartedTasks,
    overdueTasks,
    progressPercent,
    phases: phaseSummaries,
  };
}

export function createSeedWorkspace(): WorkspaceState {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

  const profiles: UserProfile[] = [
    {
      id: 'usr-leader-1',
      displayName: 'Aarav Mehta',
      email: 'aarav.mehta@teamflow.edu',
      role: 'leader',
      specialty: 'Team Leader · Backend & Architecture',
      githubHandle: 'aarav-dev',
      avatarColor: '#0B132B',
      createdAt: hoursAgo(96),
    },
    {
      id: 'usr-member-2',
      displayName: 'Priya Nair',
      email: 'priya.nair@teamflow.edu',
      role: 'member',
      specialty: 'Mobile UI & Navigation',
      githubHandle: 'priyanair-ui',
      avatarColor: '#1D4ED8',
      createdAt: hoursAgo(94),
    },
    {
      id: 'usr-member-3',
      displayName: 'Rohan Kulkarni',
      email: 'rohan.k@teamflow.edu',
      role: 'member',
      specialty: 'AI Workflows & RAG Pipeline',
      githubHandle: 'rohank-ai',
      avatarColor: '#0F766E',
      createdAt: hoursAgo(92),
    },
    {
      id: 'usr-member-4',
      displayName: 'Maya Chen',
      email: 'maya.chen@teamflow.edu',
      role: 'member',
      specialty: 'GitHub Webhooks & DevOps',
      githubHandle: 'mayachen-ops',
      avatarColor: '#4338CA',
      createdAt: hoursAgo(90),
    },
    {
      id: 'usr-member-5',
      displayName: 'Daniel Okafor',
      email: 'daniel.o@teamflow.edu',
      role: 'member',
      specialty: 'QA, Notifications & Release',
      githubHandle: 'daniel-qa',
      avatarColor: '#334155',
      createdAt: hoursAgo(88),
    },
  ];

  const projectId = 'proj-smart-campus';
  const project2Id = 'proj-medtrack';

  const projects: Project[] = [
    {
      id: projectId,
      ownerId: 'usr-leader-1',
      title: 'TeamFlow AI Capstone Platform',
      description:
        'AI-powered student team project manager uniting structured roadmap planning, task ownership, GitHub commit verification, and proposal Q&A.',
      ideaSynopsis:
        'Build a collaborative project manager for a five-member student engineering team. Leaders enter a project synopsis or upload a proposal PDF/TXT, generate an editable phase-wise roadmap with priorities and hour estimates, confirm the plan, assign tasks (TASK-01, TASK-02...), and connect a shared GitHub repository so commits automatically move tasks to Submitted for Review while requiring authorized reviewer approval for Completion.',
      repositoryOwner: 'student-team-five',
      repositoryName: 'teamflow-ai-app',
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(1),
    },
    {
      id: project2Id,
      ownerId: 'usr-leader-1',
      title: 'CampusPulse Smart Transit',
      description:
        'Live campus shuttle telemetry, stop ETA alerts, and rider crowd reporting for university commuters.',
      ideaSynopsis:
        'A commuter assistant that collects real-time campus shuttle GPS beacons, computes stop ETAs, lets students report crowded buses, and sends low-latency departure alerts.',
      repositoryOwner: 'student-team-five',
      repositoryName: 'campuspulse-transit',
      createdAt: hoursAgo(48),
      updatedAt: hoursAgo(5),
    },
  ];

  const projectMembers: ProjectMember[] = [
    ...profiles.map((p) => ({
      projectId,
      userId: p.id,
      role: p.role,
      joinedAt: hoursAgo(70),
    })),
    { projectId: project2Id, userId: 'usr-leader-1', role: 'leader', joinedAt: hoursAgo(48) },
    { projectId: project2Id, userId: 'usr-member-2', role: 'member', joinedAt: hoursAgo(46) },
    { projectId: project2Id, userId: 'usr-member-3', role: 'member', joinedAt: hoursAgo(45) },
  ];

  const phases: ProjectPhase[] = [
    {
      id: 'phase-1',
      projectId,
      phaseName: 'Phase 1: Schema, Auth & Core Shell',
      description: 'Relational database schema, row-level access policies, user auth flows, and responsive navigation shell.',
      phaseOrder: 1,
      isDraft: false,
    },
    {
      id: 'phase-2',
      projectId,
      phaseName: 'Phase 2: AI Planning & Task Execution',
      description: 'Structured JSON roadmap generation, leader draft review, task assignment, and personal task tracking.',
      phaseOrder: 2,
      isDraft: false,
    },
    {
      id: 'phase-3',
      projectId,
      phaseName: 'Phase 3: GitHub Automation & Document RAG',
      description: 'HMAC-verified push webhooks, task-code commit linking, proposal ingestion, and grounded AI project chat.',
      phaseOrder: 3,
      isDraft: false,
    },
    {
      id: 'phase-p2-1',
      projectId: project2Id,
      phaseName: 'Phase 1: Telemetry & Route Ingestion',
      description: 'Shuttle GPS feed parser, route geometry definitions, and stop ETA calculator.',
      phaseOrder: 1,
      isDraft: false,
    },
  ];

  const tasks: ProjectTask[] = [
    {
      id: 'task-01',
      projectId,
      phaseId: 'phase-1',
      taskCode: 'TASK-01',
      title: 'Design relational schema and progress view',
      description: 'Create tables for profiles, projects, members, phases, tasks, commits, activity, and notifications with unique task codes.',
      assignedTo: 'usr-leader-1',
      priority: 'high',
      status: 'completed',
      dueDate: todayIsoDate(-2),
      estimatedEffort: 5,
      dependencies: [],
      taskOrder: 1,
      isDraft: false,
      createdAt: hoursAgo(68),
      updatedAt: hoursAgo(20),
    },
    {
      id: 'task-02',
      projectId,
      phaseId: 'phase-1',
      taskCode: 'TASK-02',
      title: 'Build authentication screens and role guards',
      description: 'Implement splash, login, registration, forgot password, and Team Leader vs Team Member access boundaries.',
      assignedTo: 'usr-member-2',
      priority: 'high',
      status: 'completed',
      dueDate: todayIsoDate(-1),
      estimatedEffort: 6,
      dependencies: ['Design relational schema and progress view'],
      taskOrder: 2,
      isDraft: false,
      createdAt: hoursAgo(66),
      updatedAt: hoursAgo(14),
    },
    {
      id: 'task-03',
      projectId,
      phaseId: 'phase-2',
      taskCode: 'TASK-03',
      title: 'Implement structured AI roadmap generation endpoint',
      description: 'Send project synopsis and document excerpts to LLM, validate JSON structure, and number TASK-XX codes on the server.',
      assignedTo: 'usr-member-3',
      priority: 'high',
      status: 'completed',
      dueDate: todayIsoDate(0),
      estimatedEffort: 8,
      dependencies: ['Design relational schema and progress view'],
      taskOrder: 3,
      isDraft: false,
      createdAt: hoursAgo(60),
      updatedAt: hoursAgo(8),
    },
    {
      id: 'task-04',
      projectId,
      phaseId: 'phase-2',
      taskCode: 'TASK-04',
      title: 'Build expandable phase review editor and Confirm Plan flow',
      description: 'Allow project leaders to edit phase names, adjust priorities/hours, remove tasks, and promote draft tasks to active.',
      assignedTo: 'usr-member-2',
      priority: 'high',
      status: 'in_progress',
      dueDate: todayIsoDate(0),
      estimatedEffort: 6,
      dependencies: ['Implement structured AI roadmap generation endpoint'],
      taskOrder: 4,
      isDraft: false,
      createdAt: hoursAgo(54),
      updatedAt: hoursAgo(3),
    },
    {
      id: 'task-05',
      projectId,
      phaseId: 'phase-3',
      taskCode: 'TASK-05',
      title: 'Implement GitHub push webhook signature verification & parser',
      description: 'Verify X-Hub-Signature-256 over raw body, extract TASK-XX codes, store idempotent commits, and move tasks to Submitted for Review.',
      assignedTo: 'usr-member-4',
      priority: 'high',
      status: 'submitted_for_review',
      dueDate: todayIsoDate(0),
      estimatedEffort: 7,
      dependencies: ['Design relational schema and progress view'],
      taskOrder: 5,
      isDraft: false,
      createdAt: hoursAgo(50),
      updatedAt: hoursAgo(1),
    },
    {
      id: 'task-06',
      projectId,
      phaseId: 'phase-3',
      taskCode: 'TASK-06',
      title: 'Add PDF/TXT ingestion pipeline and grounded Ask AI chat',
      description: 'Chunk uploaded project documents (~900 chars with overlap) and answer project queries strictly from indexed excerpts with source citations.',
      assignedTo: 'usr-member-3',
      priority: 'medium',
      status: 'in_progress',
      dueDate: todayIsoDate(1),
      estimatedEffort: 8,
      dependencies: ['Implement structured AI roadmap generation endpoint'],
      taskOrder: 6,
      isDraft: false,
      createdAt: hoursAgo(44),
      updatedAt: hoursAgo(2),
    },
    {
      id: 'task-07',
      projectId,
      phaseId: 'phase-3',
      taskCode: 'TASK-07',
      title: 'Complete end-to-end QA checklist and deadline reminders',
      description: 'Verify persistence across reloads, test invalid webhook signatures, duplicate SHA delivery, and mobile touch ergonomics.',
      assignedTo: 'usr-member-5',
      priority: 'medium',
      status: 'not_started',
      dueDate: todayIsoDate(-1), // Intentionally overdue so overdue highlights show real data
      estimatedEffort: 5,
      dependencies: ['Implement GitHub push webhook signature verification & parser'],
      taskOrder: 7,
      isDraft: false,
      createdAt: hoursAgo(40),
      updatedAt: hoursAgo(40),
    },
    {
      id: 'task-p2-01',
      projectId: project2Id,
      phaseId: 'phase-p2-1',
      taskCode: 'TASK-01',
      title: 'Configure shuttle GPS beacon ingestion service',
      description: 'Normalize latitude/longitude coordinates and compute rolling stop ETAs every 10 seconds.',
      assignedTo: 'usr-leader-1',
      priority: 'high',
      status: 'in_progress',
      dueDate: todayIsoDate(2),
      estimatedEffort: 6,
      dependencies: [],
      taskOrder: 1,
      isDraft: false,
      createdAt: hoursAgo(36),
      updatedAt: hoursAgo(6),
    },
    {
      id: 'task-p2-02',
      projectId: project2Id,
      phaseId: 'phase-p2-1',
      taskCode: 'TASK-02',
      title: 'Design live route stop list and commuter alert view',
      description: 'Display next 3 shuttles per stop with clear crowd-level indicators and quick subscribe buttons.',
      assignedTo: 'usr-member-2',
      priority: 'medium',
      status: 'not_started',
      dueDate: todayIsoDate(4),
      estimatedEffort: 5,
      dependencies: ['Configure shuttle GPS beacon ingestion service'],
      taskOrder: 2,
      isDraft: false,
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(30),
    },
  ];

  const commits: GithubCommit[] = [
    {
      id: 'commit-1',
      projectId,
      taskId: 'task-05',
      taskCode: 'TASK-05',
      githubSha: 'a94f2c8d1e7b',
      author: 'Maya Chen',
      message: 'TASK-05: Add HMAC-SHA256 verification and idempotent commit upsert',
      commitUrl: 'https://github.com/student-team-five/teamflow-ai-app/commit/a94f2c8d1e7b',
      committedAt: hoursAgo(1),
    },
    {
      id: 'commit-2',
      projectId,
      taskId: 'task-03',
      taskCode: 'TASK-03',
      githubSha: '7c3e91b04a2f',
      author: 'Rohan Kulkarni',
      message: 'TASK-03: Enforce structured JSON schema and server-side TASK numbering',
      commitUrl: 'https://github.com/student-team-five/teamflow-ai-app/commit/7c3e91b04a2f',
      committedAt: hoursAgo(9),
    },
    {
      id: 'commit-3',
      projectId,
      taskId: 'task-02',
      taskCode: 'TASK-02',
      githubSha: '4b8d10e92c5a',
      author: 'Priya Nair',
      message: 'TASK-02: Complete responsive bottom tab shell and auth role guards',
      commitUrl: 'https://github.com/student-team-five/teamflow-ai-app/commit/4b8d10e92c5a',
      committedAt: hoursAgo(16),
    },
  ];

  const activities: TaskActivity[] = [
    {
      id: 'act-1',
      projectId,
      taskId: 'task-05',
      taskCode: 'TASK-05',
      actorId: 'usr-member-4',
      actorName: 'Maya Chen',
      oldStatus: 'in_progress',
      newStatus: 'submitted_for_review',
      activityType: 'github_commit',
      summary: 'Pushed commit a94f2c8 linked to TASK-05 — moved to Submitted for Review (awaiting leader approval).',
      createdAt: hoursAgo(1),
    },
    {
      id: 'act-2',
      projectId,
      taskId: 'task-03',
      taskCode: 'TASK-03',
      actorId: 'usr-leader-1',
      actorName: 'Aarav Mehta',
      oldStatus: 'submitted_for_review',
      newStatus: 'completed',
      activityType: 'task_completed',
      summary: 'Approved and marked TASK-03 (Structured AI roadmap endpoint) as Completed.',
      createdAt: hoursAgo(8),
    },
    {
      id: 'act-3',
      projectId,
      taskId: 'task-04',
      taskCode: 'TASK-04',
      actorId: 'usr-member-2',
      actorName: 'Priya Nair',
      oldStatus: 'not_started',
      newStatus: 'in_progress',
      activityType: 'status_changed',
      summary: 'Started work on TASK-04 (Expandable phase review editor and Confirm Plan flow).',
      createdAt: hoursAgo(11),
    },
    {
      id: 'act-4',
      projectId,
      taskId: 'task-07',
      taskCode: 'TASK-07',
      actorId: 'usr-leader-1',
      actorName: 'Aarav Mehta',
      oldStatus: null,
      newStatus: 'not_started',
      activityType: 'task_assigned',
      summary: 'Assigned TASK-07 (End-to-end QA checklist & deadline reminders) to Daniel Okafor.',
      createdAt: hoursAgo(26),
    },
    {
      id: 'act-5',
      projectId,
      taskId: null,
      taskCode: null,
      actorId: 'usr-leader-1',
      actorName: 'Aarav Mehta',
      oldStatus: null,
      newStatus: null,
      activityType: 'plan_confirmed',
      summary: 'Confirmed AI-generated 3-phase development roadmap with 7 active tasks.',
      createdAt: hoursAgo(42),
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      projectId,
      recipientId: 'usr-leader-1',
      title: 'Review Requested: TASK-05',
      body: 'Maya Chen pushed commit a94f2c8 for TASK-05. Task moved to Submitted for Review and requires leader confirmation.',
      notificationType: 'github_commit',
      readAt: null,
      createdAt: hoursAgo(1),
    },
    {
      id: 'notif-2',
      projectId,
      recipientId: 'all',
      title: 'Overdue Task Alert: TASK-07',
      body: 'TASK-07 (Complete end-to-end QA checklist) passed its scheduled due date and is still Not Started.',
      notificationType: 'overdue_alert',
      readAt: null,
      createdAt: hoursAgo(3),
    },
    {
      id: 'notif-3',
      projectId,
      recipientId: 'usr-member-2',
      title: 'Due Today: TASK-04',
      body: 'TASK-04 (Expandable phase review editor) is scheduled for delivery today.',
      notificationType: 'deadline_reminder',
      readAt: null,
      createdAt: hoursAgo(5),
    },
    {
      id: 'notif-4',
      projectId,
      recipientId: 'usr-member-3',
      title: 'Task Approved: TASK-03',
      body: 'Aarav Mehta reviewed and marked TASK-03 as Completed. Project progress recalculated.',
      notificationType: 'task_completed',
      readAt: hoursAgo(6),
      createdAt: hoursAgo(8),
    },
  ];

  const documents: ProjectDocument[] = [
    {
      id: 'doc-scope-1',
      projectId,
      fileName: 'Project_Scope_Document_v1.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 248320,
      chunkCount: 3,
      status: 'indexed',
      uploadedBy: 'Aarav Mehta',
      uploadedAt: hoursAgo(48),
    },
  ];

  const documentChunks: DocumentChunk[] = [
    {
      id: 'chunk-1',
      projectId,
      sourceName: 'Project_Scope_Document_v1.pdf',
      chunkIndex: 0,
      content:
        'Project Overview: TeamFlow AI helps five-member student development teams convert a project idea or proposal document into an actionable phase-wise development plan, assign tasks with due dates and priorities, monitor completion progress, and share coding activity through GitHub webhook integration.',
    },
    {
      id: 'chunk-2',
      projectId,
      sourceName: 'Project_Scope_Document_v1.pdf',
      chunkIndex: 1,
      content:
        'GitHub Integration & Task Completion Rules: Developers include task identifiers like TASK-05 in commit messages (e.g., TASK-05: Implement email preprocessing). Webhooks verify X-Hub-Signature-256, store commits idempotently by SHA, and move Not Started or In Progress tasks to Submitted for Review. A GitHub commit must never automatically mark a task as Completed; only an authorized reviewer can mark it Completed.',
    },
    {
      id: 'chunk-3',
      projectId,
      sourceName: 'Project_Scope_Document_v1.pdf',
      chunkIndex: 2,
      content:
        'Progress Calculation & Roles: Progress (%) = (Completed Tasks / Total Active Tasks) * 100. Draft tasks are excluded. Team Leader creates projects, reviews AI plans, assigns tasks, and approves completed work. Team Members view assigned tasks, update permitted statuses, push commits to GitHub, and receive activity notifications.',
    },
  ];

  const chatMessages: ChatMessage[] = [
    {
      id: 'chat-welcome-1',
      projectId,
      role: 'assistant',
      content:
        'Hello! I am grounded in your project workspace, tasks, commits, and indexed documents (Project_Scope_Document_v1.pdf). Ask about project modules, requirements, TASK-05, or what to implement next.',
      sources: ['Project_Scope_Document_v1.pdf'],
      createdAt: hoursAgo(12),
    },
  ];

  // Demo credentials (passwords stored only in local browser storage for local preview mode)
  const credentials: Record<string, string> = {};
  for (const p of profiles) {
    credentials[p.email.toLowerCase()] = 'teamflow123';
  }

  return {
    profiles,
    credentials,
    projects,
    projectMembers,
    phases,
    tasks,
    commits,
    activities,
    notifications,
    documents,
    documentChunks,
    chatMessages,
  };
}

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!Array.isArray(parsed.profiles) || !Array.isArray(parsed.projects)) {
      const seed = createSeedWorkspace();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed as WorkspaceState;
  } catch {
    return createSeedWorkspace();
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist workspace state:', err);
  }
}
