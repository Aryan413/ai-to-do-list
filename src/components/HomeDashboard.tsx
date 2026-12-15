import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  GitCommitHorizontal,
  Plus,
} from 'lucide-react';
import type {
  Project,
  ProjectPhase,
  ProjectTask,
  TaskActivity,
  UserProfile,
} from '../types';
import {
  computeProjectProgress,
  formatRelativeTime,
  formatShortDate,
  isTaskDueToday,
  isTaskOverdue,
  PRIORITY_META,
  STATUS_META,
  todayIsoDate,
} from '../data/store';

interface HomeDashboardProps {
  currentUser: UserProfile;
  userProjects: Project[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  activities: TaskActivity[];
  profiles: UserProfile[];
  onOpenProject: (projectId: string, subTab?: 'overview' | 'roadmap' | 'tasks') => void;
  onCreateProject: () => void;
  onOpenTask: (task: ProjectTask) => void;
  onOpenActivity: () => void;
  onOpenMyTasks: () => void;
}

export function HomeDashboard({
  currentUser,
  userProjects,
  phases,
  tasks,
  activities,
  profiles,
  onOpenProject,
  onCreateProject,
  onOpenTask,
  onOpenActivity,
  onOpenMyTasks,
}: HomeDashboardProps) {
  const projectIds = new Set(userProjects.map((p) => p.id));
  const activeTasks = tasks.filter((t) => projectIds.has(t.projectId) && !t.isDraft);
  const completedTasks = activeTasks.filter((t) => t.status === 'completed');
  const pendingTasks = activeTasks.filter((t) => t.status !== 'completed');
  const overdueTasks = activeTasks.filter((t) => isTaskOverdue(t));

  const overallPercent =
    activeTasks.length === 0 ? 0 : Math.round((completedTasks.length / activeTasks.length) * 100);

  const todaysTasks = activeTasks
    .filter((t) => isTaskDueToday(t) || (t.assignedTo === currentUser.id && t.status === 'in_progress'))
    .slice(0, 5);

  const today = todayIsoDate(0);
  const upcomingDeadlines = activeTasks
    .filter((t) => t.status !== 'completed' && t.dueDate && t.dueDate >= today)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 5);

  const recentActivity = activities
    .filter((a) => projectIds.has(a.projectId))
    .slice(0, 6);

  const projectById = new Map(userProjects.map((p) => [p.id, p]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-[#0B132B] text-white rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-300">
            {currentUser.role === 'leader' ? 'Team Leader Workspace' : 'Team Member Workspace'} ·{' '}
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome back, {currentUser.displayName.split(' ')[0]}
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {overdueTasks.length > 0
              ? `You have ${overdueTasks.length} overdue ${overdueTasks.length === 1 ? 'task' : 'tasks'} and ${pendingTasks.length} active deliverables across ${userProjects.length} ${userProjects.length === 1 ? 'project' : 'projects'}.`
              : `All deadlines are on track with ${overallPercent}% overall completion across ${userProjects.length} active ${userProjects.length === 1 ? 'project' : 'projects'}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {currentUser.role === 'leader' && (
            <button
              type="button"
              onClick={onCreateProject}
              className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMyTasks}
            className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>My Tasks</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 5 Key Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Projects</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {userProjects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Authorized spaces</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Tasks</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Confirmed active</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Completed</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {completedTasks.length}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-mono tabular-nums">
            {overallPercent}% verified
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Pending</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {pendingTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Open or in review</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Overdue</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              overdueTasks.length > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {overdueTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {overdueTasks.length > 0 ? 'Needs attention' : 'All on schedule'}
          </p>
        </div>
      </div>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Overall Progress + Today's Focus */}
        <div className="lg:col-span-7 space-y-6">
          {/* Overall Project Progress */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Overall Project Progress</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calculated strictly from tasks approved as Completed
                </p>
              </div>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#0B132B]">
                {overallPercent}%
              </span>
            </div>

            <div className="mt-4 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {userProjects.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-slate-600">You are not part of any projects yet.</p>
                  {currentUser.role === 'leader' && (
                    <button
                      type="button"
                      onClick={onCreateProject}
                      className="mt-3 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer"
                    >
                      Create First Project
                    </button>
                  )}
                </div>
              ) : (
                userProjects.map((project) => {
                  const progress = computeProjectProgress(project.id, phases, tasks);
                  return (
                    <button
                      key={project.id}
                      type="button"
                      onClick={() => onOpenProject(project.id, 'overview')}
                      className="w-full py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <FolderKanban className="h-4 w-4 text-blue-600 shrink-0" />
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {project.title}
                          </p>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>
                            {progress.completedTasks}/{progress.totalTasks} completed
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{progress.reviewTasks} in review</span>
                          {progress.overdueTasks > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-red-600 font-medium">
                                {progress.overdueTasks} overdue
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-2 h-1.5 w-full max-w-md rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0B132B]"
                            style={{ width: `${progress.progressPercent}%` }}
                          />
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {progress.progressPercent}%
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Today's Tasks */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Today&apos;s Tasks</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Due today or actively in progress
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMyTasks}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
              >
                View all
              </button>
            </div>

            {todaysTasks.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No tasks scheduled specifically for today.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todaysTasks.map((task) => {
                  const assignee = task.assignedTo ? profileById.get(task.assignedTo) : null;
                  const proj = projectById.get(task.projectId);
                  const statusMeta = STATUS_META[task.status];
                  const priorityMeta = PRIORITY_META[task.priority];
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="w-full py-3.5 text-left flex items-start justify-between gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-900">
                            {task.taskCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={statusMeta.textClass}>{statusMeta.label}</span>
                          <span aria-hidden="true">·</span>
                          <span className={priorityMeta.textClass}>{priorityMeta.label}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          {proj?.title} · {assignee ? assignee.displayName : 'Unassigned'}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0 mt-1">
                        {task.estimatedEffort}h
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Upcoming Deadlines + Recent Team Activity */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Deadlines */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Upcoming Deadlines</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Overdue alerts and upcoming target dates
            </p>

            {overdueTasks.length === 0 && upcomingDeadlines.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">No upcoming deadlines.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {[...overdueTasks.slice(0, 2), ...upcomingDeadlines].slice(0, 5).map((task) => {
                  const overdue = isTaskOverdue(task);
                  const assignee = task.assignedTo ? profileById.get(task.assignedTo) : null;
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs">
                          {overdue ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                          ) : (
                            <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="font-mono font-semibold text-slate-800">
                            {task.taskCode}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className={overdue ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                            {overdue ? 'Overdue' : formatShortDate(task.dueDate)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900 truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {assignee ? assignee.displayName : 'Unassigned'}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                        {formatShortDate(task.dueDate)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Team Activity */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Team Activity</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Commits, status transitions, and approvals
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenActivity}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
              >
                Full feed
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 text-center">No activity logged yet.</p>
            ) : (
              <div className="space-y-4">
                {recentActivity.map((act) => (
                  <div key={act.id} className="flex items-start gap-3">
                    <div className="mt-0.5 h-7 w-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                      {act.activityType === 'github_commit' ? (
                        <GitCommitHorizontal className="h-4 w-4 text-blue-600" />
                      ) : act.activityType === 'task_completed' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Clock className="h-4 w-4 text-slate-500" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-800 leading-snug">
                        <span className="font-semibold text-slate-900">{act.actorName}</span>{' '}
                        {act.summary}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                        {act.taskCode ? `${act.taskCode} · ` : ''}
                        {formatRelativeTime(act.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
