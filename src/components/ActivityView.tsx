import { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  FolderKanban,
  GitCommitHorizontal,
  RefreshCw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { ActivityType, Project, TaskActivity } from '../types';
import { formatRelativeTime } from '../data/store';

interface ActivityViewProps {
  projects: Project[];
  activities: TaskActivity[];
  onOpenProject: (projectId: string) => void;
}

const TYPE_LABELS: Record<ActivityType, string> = {
  task_assigned: 'Assignment',
  status_changed: 'Status Update',
  github_commit: 'GitHub Commit',
  submitted_for_review: 'Submitted for Review',
  task_completed: 'Completed',
  project_updated: 'Project Update',
  plan_confirmed: 'Plan Confirmed',
  document_indexed: 'Document Indexed',
};

export function ActivityView({ projects, activities, onOpenProject }: ActivityViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<ActivityType | 'all'>('all');

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const visible = activities.filter((act) => {
    if (!projectById.has(act.projectId)) return false;
    if (selectedProjectId !== 'all' && act.projectId !== selectedProjectId) return false;
    if (selectedType !== 'all' && act.activityType !== selectedType) return false;
    return true;
  });

  const renderIcon = (type: ActivityType) => {
    switch (type) {
      case 'github_commit':
        return <GitCommitHorizontal className="h-4 w-4 text-blue-600" />;
      case 'task_completed':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case 'task_assigned':
        return <UserCheck className="h-4 w-4 text-indigo-600" />;
      case 'plan_confirmed':
        return <Sparkles className="h-4 w-4 text-blue-600" />;
      case 'document_indexed':
        return <FileText className="h-4 w-4 text-slate-600" />;
      case 'project_updated':
        return <FolderKanban className="h-4 w-4 text-slate-600" />;
      default:
        return <RefreshCw className="h-4 w-4 text-amber-600" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Team Activity Feed</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live stream of task updates, GitHub commits, reviews, and milestones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            aria-label="Filter activity by project"
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as ActivityType | 'all')}
            aria-label="Filter activity by event type"
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="all">All Event Types</option>
            {Object.entries(TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">No activity entries match your filters</p>
          <p className="mt-1 text-xs text-slate-500">
            Activity appears live whenever tasks are assigned, updated, completed, or linked to GitHub commits.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {visible.map((act) => {
            const proj = projectById.get(act.projectId);
            return (
              <div key={act.id} className="p-5 flex items-start gap-3.5">
                <div className="h-9 w-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                  {renderIcon(act.activityType)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{act.actorName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{TYPE_LABELS[act.activityType]}</span>
                    {act.taskCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-blue-700">{act.taskCode}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(act.createdAt)}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-slate-800 leading-relaxed">{act.summary}</p>

                  {proj && (
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="mt-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      {proj.title}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
