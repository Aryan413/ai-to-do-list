import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  GitCommitHorizontal,
  ListChecks,
  Plus,
  UserCheck,
} from 'lucide-react';
import type {
  Profile,
  Project,
  ProjectProgressRow,
  ProjectTask,
  TaskActivity,
} from '../types';
import {
  STATUS_META,
  formatRelativeTime,
  formatShortDate,
  isTaskDueToday,
  isTaskOverdue,
} from '../lib/formatters';
import { Avatar } from './Avatar';

interface HomeDashboardProps {
  currentUser: Profile;
  projects: Project[];
  tasks: ProjectTask[];
  activities: TaskActivity[];
  profiles: Profile[];
  progressByProject: Record<string, ProjectProgressRow>;
  onOpenProject: (projectId: string) => void;
  onSelectTask: (task: ProjectTask) => void;
  onGoToProjects: () => void;
  onGoToActivity: () => void;
}

export function HomeDashboard({
  currentUser,
  projects,
  tasks,
  activities,
  profiles,
  progressByProject,
  onOpenProject,
  onSelectTask,
  onGoToProjects,
  onGoToActivity,
}: HomeDashboardProps) {
  const activeTasks = tasks.filter((t) => !t.is_draft);
  const completedCount = activeTasks.filter((t) => t.status === 'completed').length;
  const pendingCount = activeTasks.filter((t) => t.status !== 'completed').length;
  const overdueTasks = activeTasks.filter((t) => isTaskOverdue(t));
  const todayTasks = activeTasks.filter((t) => isTaskDueToday(t));

  const upcomingDeadlines = activeTasks
    .filter((t) => t.status !== 'completed' && Boolean(t.due_date))
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
    .slice(0, 6);

  const profileMap = new Map(profiles.map((p) => [p.user_id, p]));
  const projectMap = new Map(projects.map((p) => [p.project_id, p]));

  const primaryProject = projects[0] ?? null;
  const primaryProgress = primaryProject
    ? progressByProject[primaryProject.project_id] ?? {
        project_id: primaryProject.project_id,
        total: 0,
        completed: 0,
        percent: 0,
      }
    : null;

  const firstName = currentUser.display_name.split(' ')[0] || currentUser.display_name;

  return (
    <div className="space-y-6">
      {/* Header Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Workspace Overview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mt-1">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Live summary across your Supabase projects, tasks, and recent team activity.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToProjects}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Projects</span>
            <FolderKanban className="h-4 w-4 text-[#2563EB]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0B132B] tabular-nums">{projects.length}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Tasks</span>
            <ListChecks className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0B132B] tabular-nums">
            {activeTasks.length}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">{completedCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pending</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0B132B] tabular-nums">{pendingCount}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Overdue</span>
            <AlertTriangle
              className={`h-4 w-4 ${overdueTasks.length > 0 ? 'text-red-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`mt-2 text-2xl font-bold tabular-nums ${
              overdueTasks.length > 0 ? 'text-red-700' : 'text-[#0B132B]'
            }`}
          >
            {overdueTasks.length}
          </p>
        </div>
      </div>

      {/* Project Progress From Postgres `project_progress` View */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B132B]">Project Progress</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Completion percentage read directly from the database progress view.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToProjects}
            className="text-xs font-semibold text-[#2563EB] hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
          >
            All Projects
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
            <FolderKanban className="h-7 w-7 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-700">No projects yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Create your first project to generate an AI roadmap and start tracking tasks.
            </p>
            <button
              type="button"
              onClick={onGoToProjects}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Project
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {primaryProject && primaryProgress && (
              <div
                onClick={() => onOpenProject(primaryProject.project_id)}
                className="rounded-xl bg-[#0B132B] text-white p-5 cursor-pointer hover:bg-[#131F42] transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-blue-300">Active Project</p>
                    <h3 className="text-lg font-bold tracking-tight mt-0.5 truncate">
                      {primaryProject.title}
                    </h3>
                    {primaryProject.description && (
                      <p className="text-xs text-slate-300 mt-1 line-clamp-2 max-w-2xl">
                        {primaryProject.description}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-bold tabular-nums">
                      {primaryProgress.percent}%
                    </span>
                    <p className="text-xs text-slate-300 tabular-nums">
                      {primaryProgress.completed} / {primaryProgress.total} completed
                    </p>
                  </div>
                </div>
                <div className="mt-4 h-2 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#3B82F6] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, primaryProgress.percent))}%` }}
                  />
                </div>
              </div>
            )}

            {projects.length > 1 && (
              <div className="divide-y divide-slate-100">
                {projects.slice(1, 5).map((project) => {
                  const prog = progressByProject[project.project_id] ?? {
                    project_id: project.project_id,
                    total: 0,
                    completed: 0,
                    percent: 0,
                  };
                  return (
                    <button
                      key={project.project_id}
                      type="button"
                      onClick={() => onOpenProject(project.project_id)}
                      className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 rounded-lg px-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B132B] truncate">
                          {project.title}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {prog.completed} of {prog.total} tasks completed
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 w-36 sm:w-44">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${Math.min(100, Math.max(0, prog.percent))}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-[#0B132B] tabular-nums w-9 text-right">
                          {prog.percent}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Main 2-column grid: Today & Deadlines + Live Team Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today's Tasks & Upcoming Deadlines */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0B132B]">Due Today</h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {todayTasks.length} {todayTasks.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            {todayTasks.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No tasks are due today across your active projects.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayTasks.map((task) => {
                  const assignee = task.assigned_to ? profileMap.get(task.assigned_to) : null;
                  const proj = projectMap.get(task.project_id);
                  return (
                    <button
                      key={task.task_id}
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg px-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#2563EB]">
                            {task.task_code}
                          </span>
                          {proj && <span className="truncate">· {proj.title}</span>}
                        </div>
                        <p className="text-sm font-semibold text-[#0B132B] truncate mt-0.5">
                          {task.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className={`text-xs font-medium ${STATUS_META[task.status].textClass}`}>
                          {STATUS_META[task.status].label}
                        </span>
                        {assignee && <Avatar name={assignee.display_name} seed={assignee.user_id} size="xs" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0B132B]">Upcoming & Overdue Deadlines</h2>
              <Calendar className="h-4 w-4 text-slate-400" />
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No pending tasks have due dates assigned yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingDeadlines.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const proj = projectMap.get(task.project_id);
                  return (
                    <button
                      key={task.task_id}
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-lg px-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#2563EB]">
                            {task.task_code}
                          </span>
                          {proj && <span className="truncate">· {proj.title}</span>}
                        </div>
                        <p className="text-sm font-medium text-[#0B132B] truncate mt-0.5">
                          {task.title}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold tabular-nums shrink-0 ${
                          overdue ? 'text-red-700' : 'text-slate-600'
                        }`}
                      >
                        {overdue ? 'Overdue · ' : ''}
                        {formatShortDate(task.due_date)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Live Team Activity */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#0B132B]">Recent Team Activity</h2>
            <button
              type="button"
              onClick={onGoToActivity}
              className="text-xs font-semibold text-[#2563EB] hover:text-blue-700 cursor-pointer"
            >
              View all
            </button>
          </div>

          {activities.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              Activity will stream here live as tasks change status, get assigned, or receive GitHub
              commits.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.slice(0, 7).map((item) => {
                const actor = item.actor_id ? profileMap.get(item.actor_id) : null;
                const proj = projectMap.get(item.project_id);
                return (
                  <div key={item.activity_id} className="py-3 flex items-start gap-3">
                    <div className="mt-0.5 h-7 w-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      {item.activity_type === 'commit' ? (
                        <GitCommitHorizontal className="h-4 w-4 text-[#2563EB]" />
                      ) : item.activity_type === 'assignment' ? (
                        <UserCheck className="h-4 w-4 text-indigo-600" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-800 leading-snug">
                        <span className="font-semibold text-[#0B132B]">
                          {actor ? actor.display_name : 'System'}
                        </span>{' '}
                        {item.message ??
                          (item.new_status
                            ? `moved task to ${STATUS_META[item.new_status].label}`
                            : 'updated a task')}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        {proj && <span className="truncate">{proj.title}</span>}
                        <span>·</span>
                        <span className="shrink-0">{formatRelativeTime(item.created_at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
