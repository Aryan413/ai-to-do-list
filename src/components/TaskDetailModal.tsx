import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  GitCommitHorizontal,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GithubCommit,
  Profile,
  Project,
  ProjectMember,
  ProjectPhase,
  ProjectTask,
  TaskPriority,
  TaskStatus,
} from '../types';
import {
  STATUS_META,
  formatRelativeTime,
  isSafeHttpUrl,
  isTaskOverdue,
} from '../lib/formatters';
import { deleteTask, logTaskActivity, updateTask } from '../lib/supabaseService';

interface TaskDetailModalProps {
  task: ProjectTask;
  project: Project | undefined;
  currentUser: Profile;
  profiles: Profile[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  commits: GithubCommit[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS: TaskStatus[] = [
  'not_started',
  'in_progress',
  'submitted_for_review',
  'completed',
];

export function TaskDetailModal({
  task,
  project,
  currentUser,
  profiles,
  projectMembers,
  phases,
  commits,
  onClose,
  onRefresh,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [assignedTo, setAssignedTo] = useState<string>(task.assigned_to ?? '');
  const [phaseId, setPhaseId] = useState<string>(task.phase_id ?? '');
  const [dueDate, setDueDate] = useState<string>(task.due_date ? task.due_date.slice(0, 10) : '');
  const [effort, setEffort] = useState<string>(
    task.estimated_effort != null ? String(task.estimated_effort) : '',
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberIds = new Set(
    projectMembers.filter((m) => m.project_id === task.project_id).map((m) => m.user_id),
  );
  const assignableProfiles = profiles.filter(
    (p) => memberIds.size === 0 || memberIds.has(p.user_id),
  );
  const projectPhases = phases.filter(
    (p) => p.project_id === task.project_id && !p.is_draft,
  );
  const linkedCommits = commits.filter((c) => c.task_id === task.task_id);

  const isOwner =
    project?.owner_id === currentUser.user_id ||
    projectMembers.some(
      (m) =>
        m.project_id === task.project_id &&
        m.user_id === currentUser.user_id &&
        m.role === 'owner',
    );

  const overdue = isTaskOverdue({ ...task, status, due_date: dueDate || null });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const nextAssignedTo = assignedTo || null;
      await updateTask(task.task_id, {
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        assigned_to: nextAssignedTo,
        phase_id: phaseId || null,
        due_date: dueDate || null,
        estimated_effort: effort === '' ? null : Number(effort),
      });

      if (status !== task.status) {
        await logTaskActivity({
          project_id: task.project_id,
          task_id: task.task_id,
          actor_id: currentUser.user_id,
          old_status: task.status,
          new_status: status,
          activity_type: 'status_change',
          message: `changed ${task.task_code} to ${STATUS_META[status].label}`,
        });
      }

      if (nextAssignedTo !== task.assigned_to) {
        const assigneeName = nextAssignedTo
          ? profiles.find((p) => p.user_id === nextAssignedTo)?.display_name ?? 'a member'
          : 'Unassigned';
        await logTaskActivity({
          project_id: task.project_id,
          task_id: task.task_id,
          actor_id: currentUser.user_id,
          old_status: status,
          new_status: status,
          activity_type: 'assignment',
          message: `assigned ${task.task_code} to ${assigneeName}`,
        });
      }

      await onRefresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteTask(task.task_id);
      await onRefresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-sm font-bold text-[#2563EB]">{task.task_code}</span>
            {project && (
              <span className="text-xs text-slate-500 truncate">· {project.title}</span>
            )}
            {overdue && <span className="text-xs font-semibold text-red-700">· Overdue</span>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-[#0B132B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Implementation notes and acceptance criteria..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-[#2563EB] focus:outline-none ${STATUS_META[status].textClass}`}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {STATUS_META[opt].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Assigned To
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Unassigned</option>
                {assignableProfiles.map((p) => (
                  <option key={p.user_id} value={p.user_id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Phase
              </label>
              <select
                value={phaseId}
                onChange={(e) => setPhaseId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">None</option>
                {projectPhases.map((p) => (
                  <option key={p.phase_id} value={p.phase_id}>
                    {p.phase_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Effort (hrs)
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={effort}
                onChange={(e) => setEffort(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Linked Commits */}
          <div className="pt-2 border-t border-slate-100">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <GitCommitHorizontal className="h-3.5 w-3.5" />
              Linked Commits ({linkedCommits.length})
            </h3>
            {linkedCommits.length === 0 ? (
              <p className="text-xs text-slate-500">
                No GitHub commits linked yet. Mention{' '}
                <code className="font-mono text-[#2563EB]">{task.task_code}</code> in a commit
                message to link automatically.
              </p>
            ) : (
              <div className="space-y-2">
                {linkedCommits.map((commit) => (
                  <div
                    key={commit.commit_id}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">
                          {commit.github_sha.slice(0, 7)}
                        </span>{' '}
                        · {commit.author ?? 'Unknown'} · {formatRelativeTime(commit.committed_at)}
                      </p>
                      <p className="text-sm text-[#0B132B] mt-0.5">{commit.message}</p>
                    </div>
                    {isSafeHttpUrl(commit.commit_url) && (
                      <a
                        href={commit.commit_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 shrink-0"
                      >
                        View
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            {isOwner ? (
              <button
                type="button"
                disabled={deleting || saving}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Delete Task
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Task
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
