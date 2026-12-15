export type UserRole = 'leader' | 'member';

export type TaskStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted_for_review'
  | 'completed';

export type TaskPriority = 'high' | 'medium' | 'low';

export type ActivityType =
  | 'task_assigned'
  | 'status_changed'
  | 'github_commit'
  | 'submitted_for_review'
  | 'task_completed'
  | 'project_updated'
  | 'plan_confirmed'
  | 'document_indexed';

export type NotificationType =
  | 'task_assigned'
  | 'deadline_reminder'
  | 'overdue_alert'
  | 'github_commit'
  | 'review_update'
  | 'task_completed';

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  specialty: string;
  githubHandle: string;
  avatarColor: string;
  createdAt: string;
}

export interface ProjectMember {
  projectId: string;
  userId: string;
  role: UserRole;
  joinedAt: string;
}

export interface Project {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  ideaSynopsis: string;
  repositoryOwner: string;
  repositoryName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectPhase {
  id: string;
  projectId: string;
  phaseName: string;
  description: string;
  phaseOrder: number;
  isDraft: boolean;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  phaseId: string;
  taskCode: string; // e.g., TASK-01
  title: string;
  description: string;
  assignedTo: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null; // YYYY-MM-DD
  estimatedEffort: number; // hours
  dependencies: string[];
  taskOrder: number;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GithubCommit {
  id: string;
  projectId: string;
  taskId: string | null;
  taskCode: string | null;
  githubSha: string;
  author: string;
  message: string;
  commitUrl: string;
  committedAt: string;
}

export interface TaskActivity {
  id: string;
  projectId: string;
  taskId: string | null;
  taskCode: string | null;
  actorId: string | null;
  actorName: string;
  oldStatus: TaskStatus | null;
  newStatus: TaskStatus | null;
  activityType: ActivityType;
  summary: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  projectId: string;
  recipientId: string; // userId or 'all'
  title: string;
  body: string;
  notificationType: NotificationType;
  readAt: string | null;
  createdAt: string;
}

export interface DocumentChunk {
  id: string;
  projectId: string;
  sourceName: string;
  chunkIndex: number;
  content: string;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount: number;
  status: 'uploading' | 'indexing' | 'indexed' | 'error';
  uploadedBy: string;
  uploadedAt: string;
  errorMessage?: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  createdAt: string;
}

export interface GeneratedDraftTask {
  id: string;
  taskCode: string;
  title: string;
  description: string;
  priority: TaskPriority;
  effortHours: number;
  dependencies: string[];
}

export interface GeneratedDraftPhase {
  id: string;
  name: string;
  description: string;
  order: number;
  tasks: GeneratedDraftTask[];
}

export interface ProjectProgressSummary {
  projectId: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  reviewTasks: number;
  notStartedTasks: number;
  overdueTasks: number;
  progressPercent: number;
  phases: Array<{
    phaseId: string;
    phaseName: string;
    phaseOrder: number;
    totalTasks: number;
    completedTasks: number;
    progressPercent: number;
  }>;
}

export type MainTab = 'home' | 'projects' | 'my-tasks' | 'activity' | 'profile';
export type ProjectSubTab = 'overview' | 'roadmap' | 'tasks' | 'team' | 'github' | 'chat';
