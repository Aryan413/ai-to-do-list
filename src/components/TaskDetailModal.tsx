import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  ExternalLink,
  GitCommitHorizontal,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GithubCommit,
  ProjectPhase,
  ProjectTask,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';
import {
  formatRelativeTime,
  isSafeHttpUrl,
  isTaskOverdue,
  STATUS_META,
} from '../data/store';

interface TaskDetailModalProps {
  task: ProjectTask;
  phases: ProjectPhase[];
  members: UserProfile[];
  commits: GithubCommit[];
  currentUser: UserProfile;
  canApproveCompletion: boolean;
  onClose: () => void;
  onUpdateTask: (
    taskId: string,
    updates: Partial<
      Pick<
        ProjectTask,
        'title' | 'description' | 'assignedTo' | 'priority' | 'dueDate' | 'estimatedEffort' | 'status' | 'phaseId'
      >
    >,
  ) => void;
  onDeleteTask?: (taskId: string) => void;
}

export function TaskDetailModal({
  task,
  phases,
  members,
  commits,
  currentUser,
  canApproveCompletion,
  onClose,
  onUpdateTask,
  onDeleteTask,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [assignedTo, setAssignedTo] = useState<string>(task.assignedTo ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState<string>(task.dueDate ?? '');
  const [estimatedEffort, setEstimatedEffort] = useState<number>(task.estimatedEffort);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [phaseId, setPhaseId] = useState<string>(task.phaseId);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  const overdue = isTaskOverdue(task);
  const linkedCommits = commits.filter((c) => c.taskId === task.id || c.taskCode === task.taskCode);
  const isLeader = currentUser.role === 'leader' || canApproveCompletion;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationMsg(null);
    if (!title.trim()) {
      setValidationMsg('Task title is required.');
      return;
    }
    if (status === 'completed' && !isLeader && task.status !== 'completed') {
      setValidationMsg('Only an authorized Team Leader / reviewer can mark a task Completed.');
      return;
    }

    onUpdateTask(task.id, {
      title: title.trim(),
      description: description.trim(),
      assignedTo: assignedTo || null,
      priority,
      dueDate: dueDate || null,
      estimatedEffort: Math.max(1, Math.min(80, Number(estimatedEffort) || 1)),
      status,
      phaseId,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-sm font-semibold text-blue-700">{task.taskCode}</span>
            <span aria-hidden="true" className="text-slate-300">/</span>
            <span className={`text-xs font-semibold ${STATUS_META[task.status].textClass}`}>
              {STATUS_META[task.status].label}
            </span>
            {overdue && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Overdue
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="h-10 w-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSave} className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1">
          {validationMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{validationMsg}</span>
            </div>
          )}

          <div>
            <label htmlFor="task-detail-title" className="block text-xs font-medium text-slate-600 mb-1.5">
              Task title
            </label>
            <input
              id="task-detail-title"
              type="text"
              value={title}
              disabled={!isLeader}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 disabled:bg-slate-50 disabled:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label htmlFor="task-detail-desc" className="block text-xs font-medium text-slate-600 mb-1.5">
              Description & acceptance notes
            </label>
            <textarea
              id="task-detail-desc"
              rows={3}
              value={description}
              disabled={!isLeader}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-slate-800 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="task-status" className="block text-xs font-medium text-slate-600 mb-1.5">
                Current status
              </label>
              <select
                id="task-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="submitted_for_review">Submitted for Review</option>
                <option value="completed" disabled={!isLeader && task.status !== 'completed'}>
                  Completed {!isLeader ? '(Leader approval required)' : ''}
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="task-assignee" className="block text-xs font-medium text-slate-600 mb-1.5">
                Assigned member
              </label>
              <select
                id="task-assignee"
                value={assignedTo}
                disabled={!isLeader}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.displayName} ({m.role === 'leader' ? 'Leader' : 'Member'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-priority" className="block text-xs font-medium text-slate-600 mb-1.5">
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                disabled={!isLeader}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label htmlFor="task-phase" className="block text-xs font-medium text-slate-600 mb-1.5">
                Development phase
              </label>
              <select
                id="task-phase"
                value={phaseId}
                disabled={!isLeader}
                onChange={(e) => setPhaseId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {phases
                  .filter((p) => !p.isDraft)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.phaseName}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due" className="block text-xs font-medium text-slate-600 mb-1.5">
                Due date
              </label>
              <div className="relative">
                <Calendar className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  disabled={!isLeader}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="task-effort" className="block text-xs font-medium text-slate-600 mb-1.5">
                Estimated effort (hours)
              </label>
              <div className="relative">
                <Clock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="task-effort"
                  type="number"
                  min={1}
                  max={80}
                  value={estimatedEffort}
                  disabled={!isLeader}
                  onChange={(e) => setEstimatedEffort(Number(e.target.value))}
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {task.dependencies.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-600 mb-1.5">Suggested dependencies</p>
              <ul className="space-y-1 text-sm text-slate-700 list-disc list-inside">
                {task.dependencies.map((dep, i) => (
                  <li key={i}>{dep}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Linked GitHub Commits */}
          <div className="pt-3 border-t border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <GitCommitHorizontal className="h-4 w-4 text-blue-600" />
              <span>Linked GitHub Commits ({linkedCommits.length})</span>
            </h3>
            {linkedCommits.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No commits linked yet. Include <span className="font-mono text-slate-800">{task.taskCode}: message</span> in a commit to submit code for review.
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-slate-100">
                {linkedCommits.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{c.message}</p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {c.author} · {c.githubSha.slice(0, 7)} · {formatRelativeTime(c.committedAt)}
                      </p>
                    </div>
                    {isSafeHttpUrl(c.commitUrl) && (
                      <a
                        href={c.commitUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 shrink-0"
                      >
                        <span>Diff</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            {isLeader && onDeleteTask ? (
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(task.id);
                  onClose();
                }}
                className="h-11 px-3.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
