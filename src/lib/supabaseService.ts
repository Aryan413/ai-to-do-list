import { getAccessToken, supabase } from './supabase';
import type {
  ActivityType,
  GithubCommit,
  MemberRole,
  Profile,
  Project,
  ProjectMember,
  ProjectPhase,
  ProjectProgressRow,
  ProjectTask,
  TaskActivity,
  TaskPriority,
  TaskStatus,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface WorkspaceData {
  profiles: Profile[];
  projects: Project[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  commits: GithubCommit[];
  activities: TaskActivity[];
  progressByProject: Record<string, ProjectProgressRow>;
}

/**
 * Ensures the signed-in user has a row in `profiles(user_id, display_name, email)`.
 */
export async function ensureProfile(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): Promise<Profile> {
  const email = user.email ?? '';
  const metaName =
    typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name.trim()
      ? user.user_metadata.display_name.trim()
      : email.split('@')[0] || 'Team Member';

  const { data: existing } = await supabase
    .from('profiles')
    .select('user_id, display_name, email')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existing) {
    return existing as Profile;
  }

  const { data: created, error } = await supabase
    .from('profiles')
    .upsert(
      {
        user_id: user.id,
        display_name: metaName,
        email,
      },
      { onConflict: 'user_id' },
    )
    .select('user_id, display_name, email')
    .maybeSingle();

  if (error) {
    console.warn('Profile upsert notice:', error.message);
  }

  return (
    (created as Profile | null) ?? {
      user_id: user.id,
      display_name: metaName,
      email,
    }
  );
}

/**
 * Loads all active (non-draft) data from Supabase plus the `project_progress` view.
 * Draft rows (`is_draft = true`) are excluded here and loaded exclusively on the plan review screen.
 */
export async function fetchWorkspaceData(): Promise<WorkspaceData> {
  const [
    profilesRes,
    projectsRes,
    membersRes,
    phasesRes,
    tasksRes,
    commitsRes,
    activityRes,
    progressRes,
  ] = await Promise.all([
    supabase.from('profiles').select('user_id, display_name, email').limit(200),
    supabase
      .from('projects')
      .select(
        'project_id, owner_id, title, description, idea_text, repository_owner, repository_name, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('project_members')
      .select('project_id, user_id, role')
      .limit(500),
    supabase
      .from('project_phases')
      .select('phase_id, project_id, phase_name, phase_order, is_draft')
      .eq('is_draft', false)
      .order('phase_order', { ascending: true })
      .limit(500),
    supabase
      .from('tasks')
      .select(
        'task_id, project_id, phase_id, task_code, title, description, assigned_to, priority, status, due_date, estimated_effort, task_order, is_draft',
      )
      .eq('is_draft', false)
      .order('task_order', { ascending: true })
      .limit(1000),
    supabase
      .from('github_commits')
      .select(
        'commit_id, project_id, task_id, github_sha, author, message, commit_url, committed_at',
      )
      .order('committed_at', { ascending: false })
      .limit(300),
    supabase
      .from('task_activity')
      .select(
        'activity_id, project_id, task_id, actor_id, old_status, new_status, activity_type, message, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('project_progress')
      .select('project_id, total, completed, percent')
      .limit(100),
  ]);

  const firstError =
    projectsRes.error ||
    tasksRes.error ||
    phasesRes.error ||
    membersRes.error ||
    activityRes.error ||
    progressRes.error;
  if (firstError) {
    throw new Error(firstError.message);
  }

  const progressByProject: Record<string, ProjectProgressRow> = {};
  for (const row of (progressRes.data ?? []) as Array<Record<string, unknown>>) {
    const pid = String(row.project_id ?? '');
    if (!pid) continue;
    progressByProject[pid] = {
      project_id: pid,
      total: Number(row.total ?? 0),
      completed: Number(row.completed ?? 0),
      percent: Math.round(Number(row.percent ?? 0)),
    };
  }

  return {
    profiles: (profilesRes.data ?? []) as Profile[],
    projects: (projectsRes.data ?? []) as Project[],
    projectMembers: (membersRes.data ?? []) as ProjectMember[],
    phases: (phasesRes.data ?? []) as ProjectPhase[],
    tasks: (tasksRes.data ?? []) as ProjectTask[],
    commits: (commitsRes.data ?? []) as GithubCommit[],
    activities: (activityRes.data ?? []) as TaskActivity[],
    progressByProject,
  };
}

/**
 * Loads draft phases and draft tasks (`is_draft = true`) strictly for the Plan Review screen.
 */
export async function fetchDraftPlan(projectId: string): Promise<{
  phases: ProjectPhase[];
  tasks: ProjectTask[];
}> {
  const [phasesRes, tasksRes] = await Promise.all([
    supabase
      .from('project_phases')
      .select('phase_id, project_id, phase_name, phase_order, is_draft')
      .eq('project_id', projectId)
      .eq('is_draft', true)
      .order('phase_order', { ascending: true }),
    supabase
      .from('tasks')
      .select(
        'task_id, project_id, phase_id, task_code, title, description, assigned_to, priority, status, due_date, estimated_effort, task_order, is_draft',
      )
      .eq('project_id', projectId)
      .eq('is_draft', true)
      .order('task_order', { ascending: true }),
  ]);

  if (phasesRes.error) throw new Error(phasesRes.error.message);
  if (tasksRes.error) throw new Error(tasksRes.error.message);

  return {
    phases: (phasesRes.data ?? []) as ProjectPhase[],
    tasks: (tasksRes.data ?? []) as ProjectTask[],
  };
}

// --- Project CRUD ---
export async function createProject(input: {
  owner_id: string;
  title: string;
  description: string;
  idea_text: string;
  repository_owner: string;
  repository_name: string;
}): Promise<Project> {
  const { data, error } = await supabase
    .from('projects')
    .insert({
      owner_id: input.owner_id,
      title: input.title,
      description: input.description || null,
      idea_text: input.idea_text || null,
      repository_owner: input.repository_owner || null,
      repository_name: input.repository_name || null,
    })
    .select(
      'project_id, owner_id, title, description, idea_text, repository_owner, repository_name, created_at',
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create project.');
  }

  const project = data as Project;

  // Ensure owner is registered in project_members with role = 'owner'
  const { error: memberError } = await supabase.from('project_members').upsert(
    {
      project_id: project.project_id,
      user_id: input.owner_id,
      role: 'owner' satisfies MemberRole,
    },
    { onConflict: 'project_id,user_id' },
  );
  if (memberError) {
    console.warn('Owner membership upsert notice:', memberError.message);
  }

  return project;
}

export async function updateProject(
  projectId: string,
  updates: Partial<
    Pick<Project, 'title' | 'description' | 'idea_text' | 'repository_owner' | 'repository_name'>
  >,
): Promise<void> {
  const { error } = await supabase
    .from('projects')
    .update(updates)
    .eq('project_id', projectId);
  if (error) throw new Error(error.message);
}

// --- Project Members CRUD ---
export async function addProjectMember(
  projectId: string,
  userId: string,
  role: MemberRole = 'member',
): Promise<void> {
  const { error } = await supabase.from('project_members').upsert(
    {
      project_id: projectId,
      user_id: userId,
      role,
    },
    { onConflict: 'project_id,user_id' },
  );
  if (error) throw new Error(error.message);
}

export async function removeProjectMember(projectId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('project_members')
    .delete()
    .eq('project_id', projectId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

// --- Phase CRUD (Draft Review & Active) ---
export async function updatePhaseName(phaseId: string, phaseName: string): Promise<void> {
  const { error } = await supabase
    .from('project_phases')
    .update({ phase_name: phaseName })
    .eq('phase_id', phaseId);
  if (error) throw new Error(error.message);
}

export async function createDraftPhase(
  projectId: string,
  phaseName: string,
  phaseOrder: number,
): Promise<ProjectPhase> {
  const { data, error } = await supabase
    .from('project_phases')
    .insert({
      project_id: projectId,
      phase_name: phaseName,
      phase_order: phaseOrder,
      is_draft: true,
    })
    .select('phase_id, project_id, phase_name, phase_order, is_draft')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to add draft phase.');
  return data as ProjectPhase;
}

export async function discardDraftPlan(projectId: string): Promise<void> {
  const { error: taskErr } = await supabase
    .from('tasks')
    .delete()
    .eq('project_id', projectId)
    .eq('is_draft', true);
  if (taskErr) throw new Error(taskErr.message);

  const { error: phaseErr } = await supabase
    .from('project_phases')
    .delete()
    .eq('project_id', projectId)
    .eq('is_draft', true);
  if (phaseErr) throw new Error(phaseErr.message);
}

// --- Task CRUD ---
export async function createTask(input: {
  project_id: string;
  phase_id: string | null;
  task_code: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  priority: TaskPriority;
  due_date: string | null;
  estimated_effort: number | null;
  task_order: number;
  is_draft: boolean;
}): Promise<ProjectTask> {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      ...input,
      status: 'not_started' satisfies TaskStatus,
    })
    .select(
      'task_id, project_id, phase_id, task_code, title, description, assigned_to, priority, status, due_date, estimated_effort, task_order, is_draft',
    )
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Failed to create task.');
  return data as ProjectTask;
}

export async function updateTask(
  taskId: string,
  updates: Partial<
    Pick<
      ProjectTask,
      | 'phase_id'
      | 'title'
      | 'description'
      | 'assigned_to'
      | 'priority'
      | 'status'
      | 'due_date'
      | 'estimated_effort'
    >
  >,
): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('task_id', taskId);
  if (error) throw new Error(error.message);
}

export async function deleteTask(taskId: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('task_id', taskId);
  if (error) throw new Error(error.message);
}

export async function logTaskActivity(input: {
  project_id: string;
  task_id: string | null;
  actor_id: string;
  old_status: TaskStatus | null;
  new_status: TaskStatus | null;
  activity_type: ActivityType;
  message: string;
}): Promise<void> {
  const { error } = await supabase.from('task_activity').insert(input);
  if (error) {
    console.warn('Activity insert notice:', error.message);
  }
}

// --- Supabase Realtime on `tasks` and `task_activity` ---
export function subscribeWorkspaceRealtime(onChange: () => void): () => void {
  const channel = supabase
    .channel('teamflow-live-sync')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'task_activity' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'github_commits' }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

// --- n8n Server Proxy Client (always forwards Supabase Bearer JWT) ---
export async function callN8nEndpoint<T = Record<string, unknown>>(
  action: 'generate-plan' | 'confirm-plan' | 'ingest' | 'ask',
  body: Record<string, unknown>,
  onUnauthorized?: () => void,
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    onUnauthorized?.();
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  const response = await fetch(`/api/n8n/${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (response.status === 401) {
    await supabase.auth.signOut();
    onUnauthorized?.();
    const msg = typeof data.error === 'string' && data.error ? data.error : 'Session expired. Please sign in again.';
    throw new ApiError(401, msg);
  }

  if (response.status === 403) {
    const detail = typeof data.error === 'string' && data.error ? ` (${data.error})` : '';
    throw new ApiError(403, `Not allowed${detail}`);
  }

  if (!response.ok || data.ok === false) {
    const msg =
      (typeof data.error === 'string' && data.error) ||
      `Request to /${action} failed (HTTP ${response.status}).`;
    throw new ApiError(response.status, msg);
  }

  return data as T;
}
