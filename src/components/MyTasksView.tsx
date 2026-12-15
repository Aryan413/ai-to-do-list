import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { Project, ProjectTask, TaskPriority, TaskStatus, UserProfile } from '../types';
import {
  formatShortDate,
  isTaskDueToday,
  isTaskOverdue,
  PRIORITY_META,
  STATUS_META,
} from '../data/store';

interface MyTasksViewProps {
  currentUser: UserProfile;
  projects: Project[];
  tasks: ProjectTask[];
  onUpdateTask: (taskId: string, updates: Partial<Pick<ProjectTask, 'status'>>) => void;
  onOpenTask: (task: ProjectTask) => void;
  onOpenProject: (projectId: string) => void;
}

export function MyTasksView({
  currentUser,
  projects,
  tasks,
  onUpdateTask,
  onOpenTask,
  onOpenProject,
}: MyTasksViewProps) {
  const [filterScope, setFilterScope] = useState<'all' | 'overdue' | 'today' | 'active' | 'completed'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [ruleAlert, setRuleAlert] = useState<string | null>(null);

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const myTasks = tasks.filter(
    (t) => !t.isDraft && t.assignedTo === currentUser.id && projectById.has(t.projectId),
  );

  const overdueCount = myTasks.filter((t) => isTaskOverdue(t)).length;
  const todayCount = myTasks.filter((t) => isTaskDueToday(t)).length;
  const completedCount = myTasks.filter((t) => t.status === 'completed').length;

  const visibleTasks = myTasks
    .filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (filterScope === 'overdue') return isTaskOverdue(t);
      if (filterScope === 'today') return isTaskDueToday(t);
      if (filterScope === 'active') return t.status !== 'completed';
      if (filterScope === 'completed') return t.status === 'completed';
      return true;
    })
    .sort((a, b) => {
      const aOver = isTaskOverdue(a) ? 0 : 1;
      const bOver = isTaskOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
    });

  const handleStatusChange = (task: ProjectTask, next: TaskStatus) => {
    setRuleAlert(null);
    const proj = projectById.get(task.projectId);
    const canApprove = currentUser.role === 'leader' || proj?.ownerId === currentUser.id;
    if (next === 'completed' && !canApprove) {
      setRuleAlert(
        `Only a Team Leader can approve ${task.taskCode} as Completed. Move it to Submitted for Review once ready.`,
      );
      return;
    }
    onUpdateTask(task.id, { status: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">My Tasks</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Personal deliverables assigned to {currentUser.displayName}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
          <span>{myTasks.length} assigned</span>
          <span aria-hidden="true">·</span>
          <span className={overdueCount > 0 ? 'text-red-600 font-semibold' : ''}>
            {overdueCount} overdue
          </span>
          <span aria-hidden="true">·</span>
          <span>{todayCount} due today</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 font-semibold">{completedCount} done</span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {(
            [
              ['all', 'All'],
              ['overdue', `Overdue (${overdueCount})`],
              ['today', `Today (${todayCount})`],
              ['active', 'Open'],
              ['completed', 'Completed'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterScope(id)}
              className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filterScope === id
                  ? 'bg-white text-[#0B132B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
          aria-label="Filter my tasks by priority"
          className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 sm:w-44"
        >
          <option value="all">All Priorities</option>
          <option value="high">High Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="low">Low Priority</option>
        </select>
      </div>

      {ruleAlert && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-800 flex items-center justify-between gap-3">
          <span>{ruleAlert}</span>
          <button
            type="button"
            onClick={() => setRuleAlert(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tasks List */}
      {visibleTasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <CheckCircle2 className="h-8 w-8 text-slate-300 mx-auto mb-3" />
          <h2 className="text-base font-bold text-slate-900">No tasks in this view</h2>
          <p className="mt-1 text-sm text-slate-500">
            {filterScope === 'all'
              ? 'No tasks are currently assigned to you.'
              : 'Try switching to All tasks to view your full assignment list.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {visibleTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            const dueToday = isTaskDueToday(task);
            const proj = projectById.get(task.projectId);
            const priorityMeta = PRIORITY_META[task.priority];
            const canApprove =
              currentUser.role === 'leader' || proj?.ownerId === currentUser.id;

            return (
              <div
                key={task.id}
                className={`p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-colors ${
                  overdue ? 'bg-red-50/40' : 'hover:bg-slate-50/60'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-blue-700">{task.taskCode}</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onOpenProject(task.projectId)}
                      className="hover:text-blue-700 font-medium cursor-pointer"
                    >
                      {proj?.title}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className={priorityMeta.textClass}>{priorityMeta.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {task.estimatedEffort}h
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="mt-1.5 text-left block w-full cursor-pointer"
                  >
                    <p className="text-base font-semibold text-slate-900 hover:text-blue-700 transition-colors">
                      {task.title}
                    </p>
                    {task.description && (
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {task.description}
                      </p>
                    )}
                  </button>

                  {(overdue || dueToday || task.dueDate) && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-mono tabular-nums">
                      {overdue ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Overdue since {formatShortDate(task.dueDate)}
                        </span>
                      ) : dueToday ? (
                        <span className="font-semibold text-amber-700">
                          Due today ({formatShortDate(task.dueDate)})
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Due {formatShortDate(task.dueDate)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <select
                    value={task.status}
                    onChange={(e) => handleStatusChange(task, e.target.value as TaskStatus)}
                    aria-label={`Update status for ${task.taskCode}`}
                    className={`h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold ${STATUS_META[task.status].textClass}`}
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="submitted_for_review">Submitted for Review</option>
                    <option value="completed">
                      Completed {!canApprove ? '(Leader)' : ''}
                    </option>
                  </select>

                  <button
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="h-10 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
