import { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckSquare, X } from 'lucide-react';
import type { Profile, Project, ProjectTask, TaskStatus } from '../types';
import {
  PRIORITY_META,
  STATUS_META,
  formatShortDate,
  isTaskOverdue,
} from '../lib/formatters';
import { logTaskActivity, updateTask } from '../lib/supabaseService';

interface MyTasksViewProps {
  currentUser: Profile;
  projects: Project[];
  tasks: ProjectTask[];
  onSelectTask: (task: ProjectTask) => void;
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS: TaskStatus[] = [
  'not_started',
  'in_progress',
  'submitted_for_review',
  'completed',
];

export function MyTasksView({
  currentUser,
  projects,
  tasks,
  onSelectTask,
  onRefresh,
}: MyTasksViewProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'overdue' | 'completed'>('active');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.project_id, p])), [projects]);

  const myTasks = useMemo(
    () => tasks.filter((t) => !t.is_draft && t.assigned_to === currentUser.user_id),
    [tasks, currentUser.user_id],
  );

  const overdueCount = useMemo(() => myTasks.filter(isTaskOverdue).length, [myTasks]);

  const visibleTasks = useMemo(() => {
    const filtered = myTasks.filter((t) => {
      if (filter === 'active') return t.status !== 'completed';
      if (filter === 'overdue') return isTaskOverdue(t);
      if (filter === 'completed') return t.status === 'completed';
      return true;
    });

    return filtered.sort((a, b) => {
      const aOver = isTaskOverdue(a) ? 0 : 1;
      const bOver = isTaskOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31');
    });
  }, [myTasks, filter]);

  const handleStatusChange = async (task: ProjectTask, nextStatus: TaskStatus) => {
    if (nextStatus === task.status) return;
    setError(null);
    setBusyTaskId(task.task_id);
    try {
      await updateTask(task.task_id, { status: nextStatus });
      await logTaskActivity({
        project_id: task.project_id,
        task_id: task.task_id,
        actor_id: currentUser.user_id,
        old_status: task.status,
        new_status: nextStatus,
        activity_type: 'status_change',
        message: `changed ${task.task_code} to ${STATUS_META[nextStatus].label}`,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task status.');
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Personal Queue
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mt-1">
            My Tasks
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tasks assigned directly to {currentUser.display_name}. Overdue items are highlighted.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 self-start sm:self-auto">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'overdue', label: `Overdue (${overdueCount})` },
              { id: 'completed', label: 'Completed' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                filter === item.id
                  ? 'bg-[#0B132B] text-white'
                  : 'text-slate-600 hover:text-[#0B132B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {visibleTasks.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <CheckSquare className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-base font-semibold text-[#0B132B]">No tasks in this view</p>
          <p className="mt-1 text-sm text-slate-500">
            {myTasks.length === 0
              ? 'When a project owner assigns tasks to you, they will appear here.'
              : 'Switch the filter above to see your other assigned tasks.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
          {visibleTasks.map((task) => {
            const overdue = isTaskOverdue(task);
            const proj = projectMap.get(task.project_id);
            return (
              <div
                key={task.task_id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  overdue ? 'bg-red-50/50' : 'hover:bg-slate-50/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#2563EB]">{task.task_code}</span>
                    {proj && <span className="text-slate-500 truncate">· {proj.title}</span>}
                    <span className={PRIORITY_META[task.priority].textClass}>
                      · {PRIORITY_META[task.priority].label}
                    </span>
                    {overdue && (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Overdue ({formatShortDate(task.due_date)})
                      </span>
                    )}
                    {!overdue && task.due_date && (
                      <span className="text-slate-500 tabular-nums">
                        · Due {formatShortDate(task.due_date)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#0B132B]">{task.title}</p>
                </button>

                <select
                  aria-label={`Update status for ${task.task_code}`}
                  value={task.status}
                  disabled={busyTaskId === task.task_id}
                  onChange={(e) => void handleStatusChange(task, e.target.value as TaskStatus)}
                  className={`rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none shrink-0 ${STATUS_META[task.status].textClass}`}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {STATUS_META[opt].label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
