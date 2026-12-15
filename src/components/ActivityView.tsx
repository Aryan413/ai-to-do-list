import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  GitCommitHorizontal,
  UserCheck,
} from 'lucide-react';
import type { ActivityType, Profile, Project, ProjectTask, TaskActivity } from '../types';
import { STATUS_META, formatRelativeTime } from '../lib/formatters';

interface ActivityViewProps {
  projects: Project[];
  tasks: ProjectTask[];
  activities: TaskActivity[];
  profiles: Profile[];
  onSelectTask: (task: ProjectTask) => void;
}

export function ActivityView({
  projects,
  tasks,
  activities,
  profiles,
  onSelectTask,
}: ActivityViewProps) {
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all');

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.user_id, p])), [profiles]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.project_id, p])), [projects]);
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.task_id, t])), [tasks]);

  const filtered = useMemo(
    () =>
      activities.filter((item) => {
        if (projectFilter !== 'all' && item.project_id !== projectFilter) return false;
        if (typeFilter !== 'all' && item.activity_type !== typeFilter) return false;
        return true;
      }),
    [activities, projectFilter, typeFilter],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Realtime Feed
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mt-1">
            Team Activity
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Updates live via Supabase Realtime whenever tasks change status, get assigned, or
            receive GitHub commits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.project_id} value={p.project_id}>
                {p.title}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | ActivityType)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Event Types</option>
            <option value="status_change">Status Changes</option>
            <option value="commit">GitHub Commits</option>
            <option value="assignment">Assignments</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <Activity className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-base font-semibold text-[#0B132B]">No activity yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Status updates, task assignments, and GitHub webhook commits will appear here
            automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
          {filtered.map((item) => {
            const actor = item.actor_id ? profileMap.get(item.actor_id) : null;
            const proj = projectMap.get(item.project_id);
            const linkedTask = item.task_id ? taskMap.get(item.task_id) : null;

            return (
              <div key={item.activity_id} className="px-5 py-4 flex items-start gap-3.5">
                <div className="mt-0.5 h-8 w-8 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                  {item.activity_type === 'commit' ? (
                    <GitCommitHorizontal className="h-4 w-4 text-[#2563EB]" />
                  ) : item.activity_type === 'assignment' ? (
                    <UserCheck className="h-4 w-4 text-indigo-600" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">
                    <span className="font-semibold text-[#0B132B]">
                      {actor ? actor.display_name : 'System'}
                    </span>{' '}
                    {item.message ??
                      (item.new_status
                        ? `moved task to ${STATUS_META[item.new_status].label}`
                        : 'updated a task')}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {proj && <span>{proj.title}</span>}
                    {linkedTask && !linkedTask.is_draft && (
                      <>
                        <span>·</span>
                        <button
                          type="button"
                          onClick={() => onSelectTask(linkedTask)}
                          className="font-mono font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          {linkedTask.task_code}
                        </button>
                      </>
                    )}
                    {item.old_status && item.new_status && item.old_status !== item.new_status && (
                      <>
                        <span>·</span>
                        <span>
                          {STATUS_META[item.old_status].label} →{' '}
                          {STATUS_META[item.new_status].label}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>{formatRelativeTime(item.created_at)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
