export type MemberRole = 'owner' | 'member';

export type TaskStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted_for_review'
  | 'completed';

export type TaskPriority = 'low' | 'medium' | 'high';

export type ActivityType = 'commit' | 'status_change' | 'assignment';

export interface Profile {
  user_id: string;
  display_name: string;
  email: string;
}

export interface Project {
  project_id: string;
  owner_id: string;
  title: string;
  description: string | null;
  idea_text: string | null;
  repository_owner: string | null;
  repository_name: string | null;
  created_at?: string;
}

export interface ProjectMember {
  project_id: string;
  user_id: string;
  role: MemberRole;
  joined_at?: string;
}

export interface ProjectPhase {
  phase_id: string;
  project_id: string;
  phase_name: string;
  phase_order: number;
  is_draft: boolean;
}

export interface ProjectTask {
  task_id: string;
  project_id: string;
  phase_id: string | null;
  task_code: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null; // YYYY-MM-DD
  estimated_effort: number | null;
  task_order: number;
  is_draft: boolean;
}

export interface GithubCommit {
  commit_id: string;
  project_id: string;
  task_id: string | null;
  github_sha: string;
  author: string | null;
  message: string | null;
  commit_url: string | null;
  committed_at: string;
}

export interface TaskActivity {
  activity_id: string;
  project_id: string;
  task_id: string | null;
  actor_id: string | null;
  old_status: TaskStatus | null;
  new_status: TaskStatus | null;
  activity_type: ActivityType;
  message: string | null;
  created_at: string;
}

/**
 * Row returned directly by the PostgreSQL `project_progress` view.
 * Always display `percent`, `completed`, and `total` from this view.
 */
export interface ProjectProgressRow {
  project_id: string;
  total: number;
  completed: number;
  percent: number;
}

export interface ChatMessage {
  id: string;
  project_id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  created_at: string;
}

export type MainTab = 'home' | 'projects' | 'my-tasks' | 'activity' | 'profile';
export type ProjectSubTab = 'overview' | 'roadmap' | 'tasks' | 'team' | 'github' | 'chat';
