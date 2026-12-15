import type { ProjectTask, TaskPriority, TaskStatus } from '../types';

const AVATAR_PALETTE = ['#0B132B', '#1D4ED8', '#0F766E', '#4338CA', '#334155'];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isTaskOverdue(task: ProjectTask): boolean {
  if (!task.due_date || task.status === 'completed' || task.is_draft) return false;
  return task.due_date.slice(0, 10) < todayIsoDate();
}

export function isTaskDueToday(task: ProjectTask): boolean {
  if (!task.due_date || task.status === 'completed' || task.is_draft) return false;
  return task.due_date.slice(0, 10) === todayIsoDate();
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatShortDate(yyyyMmDd: string | null | undefined): string {
  if (!yyyyMmDd) return 'No due date';
  const clean = yyyyMmDd.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return clean;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const STATUS_META: Record<
  TaskStatus,
  { label: string; textClass: string }
> = {
  not_started: {
    label: 'Not Started',
    textClass: 'text-slate-600',
  },
  in_progress: {
    label: 'In Progress',
    textClass: 'text-blue-700',
  },
  submitted_for_review: {
    label: 'Submitted for Review',
    textClass: 'text-amber-700',
  },
  completed: {
    label: 'Completed',
    textClass: 'text-emerald-700',
  },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; textClass: string }> = {
  high: { label: 'High Priority', textClass: 'text-red-700 font-semibold' },
  medium: { label: 'Medium Priority', textClass: 'text-amber-700 font-medium' },
  low: { label: 'Low Priority', textClass: 'text-slate-600 font-medium' },
};
