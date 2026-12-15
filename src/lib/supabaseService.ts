import { supabase, STORAGE_BUCKET } from './supabase';
import type {
  AppNotification,
  GithubCommit,
  Project,
  ProjectMember,
  ProjectPhase,
  ProjectTask,
  TaskActivity,
  TaskPriority,
  TaskStatus,
  UserProfile,
  UserRole,
} from '../types';

const AVATAR_PALETTE = ['#0B132B', '#1D4ED8', '#0F766E', '#4338CA', '#334155'];

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function normalizeStatus(raw: unknown): TaskStatus {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'in_progress' || s === 'in progress') return 'in_progress';
  if (s === 'submitted_for_review' || s === 'submitted for review') return 'submitted_for_review';
  if (s === 'completed' || s === 'done') return 'completed';
  return 'not_started';
}

function normalizePriority(raw: unknown): TaskPriority {
  const p = String(raw ?? '').toLowerCase().trim();
  if (p === 'high' || p === 'low') return p;
  return 'medium';
}

function normalizeRole(raw: unknown): UserRole {
  const r = String(raw ?? '').toLowerCase().trim();
  return r === 'leader' || r === 'owner' || r === 'team_leader' || r === 'admin'
    ? 'leader'
    : 'member';
}

export function mapProfileRow(row: Record<string, unknown>): UserProfile {
  const id = String(row.user_id ?? row.id ?? '');
  const email = String(row.email ?? '');
  const displayName = String(row.display_name ?? row.full_name ?? email.split('@')[0] ?? 'Member');
  return {
    id,
    displayName,
    email,
    role: normalizeRole(row.role),
    specialty: String(row.specialty ?? (normalizeRole(row.role) === 'leader' ? 'Team Leader' : 'Team Member')),
    githubHandle: String(row.github_handle ?? email.split('@')[0] ?? 'developer'),
    avatarColor: pickColor(id || email),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapProjectRow(row: Record<string, unknown>): Project {
  return {
    id: String(row.project_id ?? row.id ?? ''),
    ownerId: String(row.owner_id ?? ''),
    title: String(row.title ?? 'Untitled Project'),
    description: String(row.description ?? ''),
    ideaSynopsis: String(row.idea_synopsis ?? row.idea_text ?? row.description ?? ''),
    repositoryOwner: String(row.repository_owner ?? ''),
    repositoryName: String(row.repository_name ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

export function mapMemberRow(row: Record<string, unknown>): ProjectMember {
  return {
    projectId: String(row.project_id ?? ''),
    userId: String(row.user_id ?? ''),
    role: normalizeRole(row.role),
    joinedAt: String(row.joined_at ?? new Date().toISOString()),
  };
}

export function mapPhaseRow(row: Record<string, unknown>): ProjectPhase {
  return {
    id: String(row.phase_id ?? row.id ?? ''),
    projectId: String(row.project_id ?? ''),
    phaseName: String(row.phase_name ?? row.name ?? 'Phase'),
    description: String(row.description ?? ''),
    phaseOrder: Number(row.phase_order ?? 1),
    isDraft: Boolean(row.is_draft ?? false),
  };
}

export function mapTaskRow(row: Record<string, unknown>): ProjectTask {
  const deps = Array.isArray(row.dependencies)
    ? row.dependencies.filter((d): d is string => typeof d === 'string')
    : [];
  return {
    id: String(row.task_id ?? row.id ?? ''),
    projectId: String(row.project_id ?? ''),
    phaseId: String(row.phase_id ?? ''),
    taskCode: String(row.task_code ?? 'TASK-00'),
    title: String(row.title ?? 'Untitled Task'),
    description: String(row.description ?? ''),
    assignedTo: row.assigned_to ? String(row.assigned_to) : null,
    priority: normalizePriority(row.priority),
    status: normalizeStatus(row.status),
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    estimatedEffort: Number(row.estimated_effort ?? row.effort_hours ?? 4),
    dependencies: deps,
    taskOrder: Number(row.task_order ?? 1),
    isDraft: Boolean(row.is_draft ?? false),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

export function mapCommitRow(row: Record<string, unknown>): GithubCommit {
  const sha = String(row.github_sha ?? '');
  return {
    id: String(row.commit_id ?? row.id ?? sha),
    projectId: String(row.project_id ?? ''),
    taskId: row.task_id ? String(row.task_id) : null,
    taskCode: row.task_code ? String(row.task_code) : null,
    githubSha: sha,
    author: String(row.author ?? 'GitHub Contributor'),
    message: String(row.message ?? ''),
    commitUrl: String(row.commit_url ?? ''),
    committedAt: String(row.committed_at ?? row.created_at ?? new Date().toISOString()),
  };
}

export function mapActivityRow(
  row: Record<string, unknown>,
  profileMap: Map<string, UserProfile>,
  taskMap: Map<string, ProjectTask>,
): TaskActivity {
  const actorId = row.actor_id ? String(row.actor_id) : null;
  const taskId = row.task_id ? String(row.task_id) : null;
  const task = taskId ? taskMap.get(taskId) : undefined;
  const actor = actorId ? profileMap.get(actorId) : undefined;
  const rawType = String(row.activity_type ?? 'status_changed');
  const oldStatus = row.old_status ? normalizeStatus(row.old_status) : null;
  const newStatus = row.new_status ? normalizeStatus(row.new_status) : null;
  const summary =
    typeof row.summary === 'string' && row.summary.trim()
      ? row.summary
      : newStatus
        ? `Updated ${task?.taskCode ?? 'task'} status to ${newStatus.replace(/_/g, ' ')}.`
        : `Logged ${rawType.replace(/_/g, ' ')} activity.`;

  return {
    id: String(row.activity_id ?? row.id ?? crypto.randomUUID()),
    projectId: String(row.project_id ?? task?.projectId ?? ''),
    taskId,
    taskCode: task?.taskCode ?? (row.task_code ? String(row.task_code) : null),
    actorId,
    actorName: actor?.displayName ?? String(row.actor_name ?? 'Team Member'),
    oldStatus,
    newStatus,
    activityType: (
      [
        'task_assigned',
        'status_changed',
        'github_commit',
        'submitted_for_review',
        'task_completed',
        'project_updated',
        'plan_confirmed',
        'document_indexed',
      ].includes(rawType)
        ? rawType
        : 'status_changed'
    ) as TaskActivity['activityType'],
    summary,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapNotificationRow(row: Record<string, unknown>): AppNotification {
  const rawType = String(row.notification_type ?? 'review_update');
  return {
    id: String(row.notification_id ?? row.id ?? crypto.randomUUID()),
    projectId: String(row.project_id ?? ''),
    recipientId: String(row.recipient_id ?? 'all'),
    title: String(row.title ?? 'Notification'),
    body: String(row.body ?? ''),
    notificationType: (
      [
        'task_assigned',
        'deadline_reminder',
        'overdue_alert',
        'github_commit',
        'review_update',
        'task_completed',
      ].includes(rawType)
        ? rawType
        : 'review_update'
    ) as AppNotification['notificationType'],
    readAt: row.read_at ? String(row.read_at) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export interface SupabaseWorkspacePayload {
  profiles: UserProfile[];
  projects: Project[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  commits: GithubCommit[];
  activities: TaskActivity[];
  notifications: AppNotification[];
}

export async function ensureSupabaseProfile(user: {
  id: string;
  email?: string;
  displayName?: string;
  role?: UserRole;
}): Promise<UserProfile> {
  const email = user.email ?? '';
  const displayName = user.displayName || email.split('@')[0] || 'Team Member';

  // Try fetching existing profile first (supports user_id or id PK)
  const existing = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing.data) {
    return mapProfileRow(existing.data as Record<string, unknown>);
  }

  // Upsert profile row
  const inserted = await supabase
    .from('profiles')
    .upsert(
      {
        user_id: user.id,
        display_name: displayName,
        email,
      },
      { onConflict: 'user_id' },
    )
    .select('*')
    .maybeSingle();

  if (inserted.data) {
    return mapProfileRow(inserted.data as Record<string, unknown>);
  }

  return {
    id: user.id,
    displayName,
    email,
    role: user.role ?? 'leader',
    specialty: user.role === 'member' ? 'Team Member' : 'Team Leader',
    githubHandle: email.split('@')[0] || 'developer',
    avatarColor: pickColor(user.id),
    createdAt: new Date().toISOString(),
  };
}

export async function fetchSupabaseWorkspace(): Promise<SupabaseWorkspacePayload> {
  const [
    profilesRes,
    projectsRes,
    membersRes,
    phasesRes,
    tasksRes,
    commitsRes,
    activityRes,
    notifRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').limit(100),
    supabase.from('projects').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('project_members').select('*').limit(250),
    supabase.from('project_phases').select('*').order('phase_order', { ascending: true }).limit(250),
    supabase.from('tasks').select('*').order('task_order', { ascending: true }).limit(500),
    supabase.from('github_commits').select('*').order('committed_at', { ascending: false }).limit(200),
    supabase.from('task_activity').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
  ]);

  const profiles = (profilesRes.data ?? []).map((r) => mapProfileRow(r as Record<string, unknown>));
  const projects = (projectsRes.data ?? []).map((r) => mapProjectRow(r as Record<string, unknown>));
  const projectMembers = (membersRes.data ?? []).map((r) => mapMemberRow(r as Record<string, unknown>));
  const phases = (phasesRes.data ?? []).map((r) => mapPhaseRow(r as Record<string, unknown>));
  const tasks = (tasksRes.data ?? []).map((r) => mapTaskRow(r as Record<string, unknown>));
  const commits = (commitsRes.data ?? []).map((r) => mapCommitRow(r as Record<string, unknown>));

  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const activities = (activityRes.data ?? []).map((r) =>
    mapActivityRow(r as Record<string, unknown>, profileMap, taskMap),
  );
  const notifications = (notifRes.data ?? []).map((r) =>
    mapNotificationRow(r as Record<string, unknown>),
  );

  // Reflect project owner/member roles onto profile list for UI role guards
  const leaderIds = new Set<string>();
  projects.forEach((p) => leaderIds.add(p.ownerId));
  projectMembers.forEach((pm) => {
    if (pm.role === 'leader') leaderIds.add(pm.userId);
  });
  const enrichedProfiles = profiles.map((p) =>
    leaderIds.has(p.id) ? { ...p, role: 'leader' as UserRole } : p,
  );

  return {
    profiles: enrichedProfiles,
    projects,
    projectMembers,
    phases,
    tasks,
    commits,
    activities,
    notifications,
  };
}

export async function createSupabaseProject(input: {
  ownerId: string;
  title: string;
  description: string;
  repositoryOwner: string;
  repositoryName: string;
}): Promise<Project> {
  const { data, error } = await supabase
    .from('projects')
    .insert({
      owner_id: input.ownerId,
      title: input.title,
      description: input.description,
      repository_owner: input.repositoryOwner || null,
      repository_name: input.repositoryName || null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not create project in Supabase.');
  }

  const project = mapProjectRow(data as Record<string, unknown>);

  await supabase.from('project_members').upsert(
    {
      project_id: project.id,
      user_id: input.ownerId,
      role: 'leader',
    },
    { onConflict: 'project_id,user_id' },
  );

  return project;
}

export async function updateSupabaseProject(
  projectId: string,
  updates: {
    title?: string;
    description?: string;
    repositoryOwner?: string;
    repositoryName?: string;
  },
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.title !== undefined) payload.title = updates.title;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.repositoryOwner !== undefined) payload.repository_owner = updates.repositoryOwner || null;
  if (updates.repositoryName !== undefined) payload.repository_name = updates.repositoryName || null;

  const { error } = await supabase
    .from('projects')
    .update(payload)
    .eq('project_id', projectId);

  if (error) {
    // Fallback if primary key column is named `id`
    await supabase.from('projects').update(payload).eq('id', projectId);
  }
}

export async function updateSupabaseTask(
  taskId: string,
  updates: Partial<{
    title: string;
    description: string;
    assignedTo: string | null;
    priority: TaskPriority;
    dueDate: string | null;
    estimatedEffort: number;
    status: TaskStatus;
    phaseId: string;
  }>,
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.title !== undefined) payload.title = updates.title;
  if (updates.description !== undefined) payload.description = updates.description;
  if (updates.assignedTo !== undefined) payload.assigned_to = updates.assignedTo;
  if (updates.priority !== undefined) payload.priority = updates.priority;
  if (updates.dueDate !== undefined) payload.due_date = updates.dueDate;
  if (updates.estimatedEffort !== undefined) payload.estimated_effort = updates.estimatedEffort;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.phaseId !== undefined) payload.phase_id = updates.phaseId;

  const { error } = await supabase.from('tasks').update(payload).eq('task_id', taskId);
  if (error) {
    const fallback = await supabase.from('tasks').update(payload).eq('id', taskId);
    if (fallback.error) {
      throw new Error(fallback.error.message);
    }
  }
}

export async function uploadToSupabaseStorage(
  projectId: string,
  file: File,
): Promise<{ storagePath: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const storagePath = `${projectId}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, file, {
    upsert: true,
    contentType: file.type || 'application/octet-stream',
  });
  if (error) {
    throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }
  return { storagePath };
}

export function subscribeSupabaseRealtime(onChange: () => void): () => void {
  const channel = supabase
    .channel('teamflow-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'task_activity' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'github_commits' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, onChange)
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
