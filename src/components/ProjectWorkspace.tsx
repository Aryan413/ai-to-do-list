import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  ListChecks,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  GithubCommit,
  MemberRole,
  Profile,
  Project,
  ProjectMember,
  ProjectPhase,
  ProjectProgressRow,
  ProjectSubTab,
  ProjectTask,
  TaskActivity,
  TaskPriority,
  TaskStatus,
} from '../types';
import {
  PRIORITY_META,
  STATUS_META,
  formatRelativeTime,
  formatShortDate,
  isSafeHttpUrl,
  isTaskOverdue,
} from '../lib/formatters';
import {
  ApiError,
  addProjectMember,
  callN8nEndpoint,
  createTask,
  logTaskActivity,
  removeProjectMember,
  updateProject,
  updateTask,
} from '../lib/supabaseService';
import { Avatar } from './Avatar';
import { AiRoadmapTab } from './AiRoadmapTab';

interface ProjectWorkspaceProps {
  project: Project;
  currentUser: Profile;
  profiles: Profile[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  commits: GithubCommit[];
  activities: TaskActivity[];
  progress: ProjectProgressRow;
  onBack: () => void;
  onSelectTask: (task: ProjectTask) => void;
  onRefresh: () => Promise<void>;
  onUnauthorized: () => void;
}

const SUB_TABS: Array<{ id: ProjectSubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'roadmap', label: 'AI Plan' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'team', label: 'Team' },
  { id: 'github', label: 'GitHub' },
  { id: 'chat', label: 'Ask Project' },
];

const STATUS_OPTIONS: TaskStatus[] = [
  'not_started',
  'in_progress',
  'submitted_for_review',
  'completed',
];

export function ProjectWorkspace({
  project,
  currentUser,
  profiles,
  projectMembers,
  phases,
  tasks,
  commits,
  activities,
  progress,
  onBack,
  onSelectTask,
  onRefresh,
  onUnauthorized,
}: ProjectWorkspaceProps) {
  const [subTab, setSubTab] = useState<ProjectSubTab>('overview');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  // Edit Project Modal
  const [editingProject, setEditingProject] = useState(false);
  const [editTitle, setEditTitle] = useState(project.title);
  const [editDesc, setEditDesc] = useState(project.description ?? '');
  const [editIdea, setEditIdea] = useState(project.idea_text ?? '');
  const [editRepoOwner, setEditRepoOwner] = useState(project.repository_owner ?? '');
  const [editRepoName, setEditRepoName] = useState(project.repository_name ?? '');
  const [savingProject, setSavingProject] = useState(false);

  // Add Task Modal
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPhaseId, setNewTaskPhaseId] = useState<string>('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskAssignee, setNewTaskAssignee] = useState<string>('');
  const [newTaskDueDate, setNewTaskDueDate] = useState<string>('');
  const [newTaskEffort, setNewTaskEffort] = useState<string>('3');
  const [creatingTask, setCreatingTask] = useState(false);

  // Team Management
  const [selectedUserIdToAdd, setSelectedUserIdToAdd] = useState('');
  const [selectedRoleToAdd, setSelectedRoleToAdd] = useState<MemberRole>('member');
  const [teamBusy, setTeamBusy] = useState(false);

  // Ask Project (n8n /ask)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const members = useMemo(
    () => projectMembers.filter((m) => m.project_id === project.project_id),
    [projectMembers, project.project_id],
  );

  const isOwner = useMemo(
    () =>
      project.owner_id === currentUser.user_id ||
      members.some((m) => m.user_id === currentUser.user_id && m.role === 'owner'),
    [project.owner_id, currentUser.user_id, members],
  );

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.user_id, p])), [profiles]);

  const activePhases = useMemo(
    () =>
      phases
        .filter((p) => p.project_id === project.project_id && !p.is_draft)
        .sort((a, b) => a.phase_order - b.phase_order),
    [phases, project.project_id],
  );

  const activeTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.project_id === project.project_id && !t.is_draft)
        .sort((a, b) => a.task_order - b.task_order),
    [tasks, project.project_id],
  );

  const filteredTasks = useMemo(
    () =>
      activeTasks.filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        return true;
      }),
    [activeTasks, statusFilter, priorityFilter],
  );

  const projectCommits = useMemo(
    () => commits.filter((c) => c.project_id === project.project_id),
    [commits, project.project_id],
  );

  const projectActivities = useMemo(
    () => activities.filter((a) => a.project_id === project.project_id),
    [activities, project.project_id],
  );

  const taskById = useMemo(() => new Map(activeTasks.map((t) => [t.task_id, t])), [activeTasks]);

  const memberProfiles = useMemo(
    () =>
      members
        .map((m) => ({
          member: m,
          profile: profileMap.get(m.user_id),
        }))
        .filter((entry): entry is { member: ProjectMember; profile: Profile } => Boolean(entry.profile)),
    [members, profileMap],
  );

  const availableProfilesToAdd = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.user_id));
    return profiles.filter((p) => !memberIds.has(p.user_id));
  }, [profiles, members]);

  const handleStatusChange = async (task: ProjectTask, nextStatus: TaskStatus) => {
    if (nextStatus === task.status) return;
    setMutationError(null);
    setBusyTaskId(task.task_id);
    try {
      await updateTask(task.task_id, { status: nextStatus });
      await logTaskActivity({
        project_id: project.project_id,
        task_id: task.task_id,
        actor_id: currentUser.user_id,
        old_status: task.status,
        new_status: nextStatus,
        activity_type: 'status_change',
        message: `changed ${task.task_code} to ${STATUS_META[nextStatus].label}`,
      });
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to update task status.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleAssigneeChange = async (task: ProjectTask, nextUserId: string) => {
    const assigned_to = nextUserId || null;
    if (assigned_to === task.assigned_to) return;
    setMutationError(null);
    setBusyTaskId(task.task_id);
    try {
      await updateTask(task.task_id, { assigned_to });
      const assigneeName = assigned_to
        ? profileMap.get(assigned_to)?.display_name ?? 'a member'
        : 'Unassigned';
      await logTaskActivity({
        project_id: project.project_id,
        task_id: task.task_id,
        actor_id: currentUser.user_id,
        old_status: task.status,
        new_status: task.status,
        activity_type: 'assignment',
        message: `assigned ${task.task_code} to ${assigneeName}`,
      });
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to update assignment.');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    setSavingProject(true);
    setMutationError(null);
    try {
      await updateProject(project.project_id, {
        title: editTitle.trim(),
        description: editDesc.trim() || null,
        idea_text: editIdea.trim() || null,
        repository_owner: editRepoOwner.trim() || null,
        repository_name: editRepoName.trim() || null,
      });
      setEditingProject(false);
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to save project settings.');
    } finally {
      setSavingProject(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setCreatingTask(true);
    setMutationError(null);
    try {
      const existingNums = activeTasks
        .map((t) => {
          const match = /TASK-(\d+)/i.exec(t.task_code);
          return match ? Number(match[1]) : 0;
        })
        .filter((n) => Number.isFinite(n));
      const nextNum = (existingNums.length ? Math.max(...existingNums) : 0) + 1;
      const taskCode = `TASK-${String(nextNum).padStart(2, '0')}`;

      await createTask({
        project_id: project.project_id,
        phase_id: newTaskPhaseId || activePhases[0]?.phase_id || null,
        task_code: taskCode,
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim() || null,
        assigned_to: newTaskAssignee || null,
        priority: newTaskPriority,
        due_date: newTaskDueDate || null,
        estimated_effort: newTaskEffort ? Number(newTaskEffort) : null,
        task_order: nextNum,
        is_draft: false,
      });

      setNewTaskTitle('');
      setNewTaskDesc('');
      setNewTaskDueDate('');
      setNewTaskAssignee('');
      setShowAddTask(false);
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserIdToAdd) return;
    setTeamBusy(true);
    setMutationError(null);
    try {
      await addProjectMember(project.project_id, selectedUserIdToAdd, selectedRoleToAdd);
      setSelectedUserIdToAdd('');
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    setTeamBusy(true);
    setMutationError(null);
    try {
      await removeProjectMember(project.project_id, userId);
      await onRefresh();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Failed to remove member.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAskError(null);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      project_id: project.project_id,
      role: 'user',
      content: q,
      created_at: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setAsking(true);

    try {
      const res = await callN8nEndpoint<{
        ok?: boolean;
        answer?: string;
        reply?: string;
        sources?: string[];
      }>(
        'ask',
        {
          project_id: project.project_id,
          question: q,
        },
        onUnauthorized,
      );

      const answerText =
        (typeof res.answer === 'string' && res.answer) ||
        (typeof res.reply === 'string' && res.reply) ||
        'No answer was returned by the assistant.';

      setChatMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          project_id: project.project_id,
          role: 'assistant',
          content: answerText,
          sources: Array.isArray(res.sources) ? res.sources.map(String) : undefined,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      if (err instanceof ApiError) {
        setAskError(err.message);
      } else {
        setAskError(err instanceof Error ? err.message : 'Unable to reach /ask workflow.');
      }
    } finally {
      setAsking(false);
    }
  };

  const openEditModal = () => {
    setEditTitle(project.title);
    setEditDesc(project.description ?? '');
    setEditIdea(project.idea_text ?? '');
    setEditRepoOwner(project.repository_owner ?? '');
    setEditRepoName(project.repository_name ?? '');
    setEditingProject(true);
  };

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B132B] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Projects
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isOwner ? 'Project Owner' : 'Team Member'}
            </span>
            {isOwner && (
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Project
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#0B132B] tracking-tight">{project.title}</h1>
            {project.description && (
              <p className="mt-1 text-sm text-slate-600 max-w-3xl">{project.description}</p>
            )}
            {project.repository_owner && project.repository_name && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-mono text-slate-500">
                <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {project.repository_owner}/{project.repository_name}
                </span>
              </div>
            )}
          </div>

          {/* Progress from Postgres `project_progress` view */}
          <div className="lg:w-64 shrink-0">
            <div className="flex items-baseline justify-between text-xs mb-1.5">
              <span className="text-slate-500 tabular-nums">
                {progress.completed} / {progress.total} completed
              </span>
              <span className="text-base font-bold text-[#0B132B] tabular-nums">
                {progress.percent}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 -mb-5 sm:-mb-6 flex items-center gap-1 overflow-x-auto border-t border-slate-100 pt-2">
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#2563EB] text-[#2563EB]'
                    : 'border-transparent text-slate-500 hover:text-[#0B132B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {mutationError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{mutationError}</span>
          </div>
          <button
            type="button"
            onClick={() => setMutationError(null)}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* SUB-TAB: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-[#0B132B]">Project Synopsis</h2>
              <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap leading-relaxed">
                {project.idea_text || 'No project synopsis entered yet. Open the AI Plan tab to enter an idea and generate a roadmap.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setSubTab('roadmap')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Open AI Plan
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('tasks')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  View Tasks ({activeTasks.length})
                </button>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-[#0B132B] mb-3">Phase Breakdown</h2>
              {activePhases.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No confirmed phases yet. Generate and confirm a roadmap in the AI Plan tab.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activePhases.map((phase, idx) => {
                    const phaseTasks = activeTasks.filter((t) => t.phase_id === phase.phase_id);
                    const done = phaseTasks.filter((t) => t.status === 'completed').length;
                    return (
                      <div key={phase.phase_id} className="py-3 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-[#2563EB]">
                            P{idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-[#0B132B] truncate">
                            {phase.phase_name}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums shrink-0">
                          {done} / {phaseTasks.length} completed
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-base font-bold text-[#0B132B] mb-3">Recent Project Activity</h2>
            {projectActivities.length === 0 ? (
              <p className="text-sm text-slate-500">No activity recorded for this project yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {projectActivities.slice(0, 8).map((item) => {
                  const actor = item.actor_id ? profileMap.get(item.actor_id) : null;
                  return (
                    <div key={item.activity_id} className="py-3">
                      <p className="text-sm text-slate-800">
                        <span className="font-semibold text-[#0B132B]">
                          {actor ? actor.display_name : 'System'}
                        </span>{' '}
                        {item.message ??
                          (item.new_status
                            ? `moved task to ${STATUS_META[item.new_status].label}`
                            : 'updated a task')}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatRelativeTime(item.created_at)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB: AI ROADMAP & PLAN REVIEW */}
      {subTab === 'roadmap' && (
        <AiRoadmapTab
          project={project}
          isOwner={isOwner}
          onUnauthorized={onUnauthorized}
          onPlanConfirmed={async () => {
            await onRefresh();
            setSubTab('tasks');
          }}
        />
      )}

      {/* SUB-TAB: TASKS */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="all">All Priorities</option>
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setNewTaskPhaseId(activePhases[0]?.phase_id ?? '');
                setShowAddTask(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </div>

          {activeTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
              <ListChecks className="h-7 w-7 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-[#0B132B]">No active tasks yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Generate and confirm an AI roadmap or add a task manually.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {activePhases.map((phase, idx) => {
                const phaseTasks = filteredTasks.filter((t) => t.phase_id === phase.phase_id);
                if (phaseTasks.length === 0 && (statusFilter !== 'all' || priorityFilter !== 'all')) {
                  return null;
                }
                return (
                  <section
                    key={phase.phase_id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
                  >
                    <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#2563EB]">
                          P{idx + 1}
                        </span>
                        <h3 className="text-sm font-bold text-[#0B132B]">{phase.phase_name}</h3>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {phaseTasks.length} {phaseTasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                    </div>

                    {phaseTasks.length === 0 ? (
                      <p className="px-5 py-4 text-xs text-slate-500">No tasks in this phase.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {phaseTasks.map((task) => {
                          const overdue = isTaskOverdue(task);
                          const isBusy = busyTaskId === task.task_id;
                          return (
                            <div
                              key={task.task_id}
                              className={`px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                                overdue ? 'bg-red-50/40' : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectTask(task)}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-mono font-bold text-[#2563EB]">
                                    {task.task_code}
                                  </span>
                                  <span className={PRIORITY_META[task.priority].textClass}>
                                    {PRIORITY_META[task.priority].label}
                                  </span>
                                  {task.due_date && (
                                    <span
                                      className={`tabular-nums ${
                                        overdue ? 'text-red-700 font-semibold' : 'text-slate-500'
                                      }`}
                                    >
                                      · {overdue ? 'Overdue: ' : 'Due '}
                                      {formatShortDate(task.due_date)}
                                    </span>
                                  )}
                                  {task.estimated_effort != null && (
                                    <span className="text-slate-400 tabular-nums">
                                      · {task.estimated_effort}h
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-sm font-semibold text-[#0B132B] truncate">
                                  {task.title}
                                </p>
                              </button>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <select
                                  aria-label={`Assign ${task.task_code}`}
                                  value={task.assigned_to ?? ''}
                                  disabled={isBusy}
                                  onChange={(e) => void handleAssigneeChange(task, e.target.value)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#2563EB] focus:outline-none max-w-[150px]"
                                >
                                  <option value="">Unassigned</option>
                                  {memberProfiles.map(({ profile }) => (
                                    <option key={profile.user_id} value={profile.user_id}>
                                      {profile.display_name}
                                    </option>
                                  ))}
                                </select>

                                <select
                                  aria-label={`Status for ${task.task_code}`}
                                  value={task.status}
                                  disabled={isBusy}
                                  onChange={(e) =>
                                    void handleStatusChange(task, e.target.value as TaskStatus)
                                  }
                                  className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-[#2563EB] focus:outline-none ${STATUS_META[task.status].textClass}`}
                                >
                                  {STATUS_OPTIONS.map((status) => (
                                    <option key={status} value={status}>
                                      {STATUS_META[status].label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}

              {/* Tasks without a phase_id */}
              {filteredTasks.some((t) => !t.phase_id) && (
                <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-5 py-3 border-b border-slate-200">
                    <h3 className="text-sm font-bold text-[#0B132B]">General Tasks</h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {filteredTasks
                      .filter((t) => !t.phase_id)
                      .map((task) => (
                        <div
                          key={task.task_id}
                          className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <span className="font-mono text-xs font-bold text-[#2563EB]">
                              {task.task_code}
                            </span>
                            <p className="text-sm font-semibold text-[#0B132B]">{task.title}</p>
                          </button>
                          <select
                            value={task.status}
                            disabled={busyTaskId === task.task_id}
                            onChange={(e) =>
                              void handleStatusChange(task, e.target.value as TaskStatus)
                            }
                            className={`rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold ${STATUS_META[task.status].textClass}`}
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {STATUS_META[status].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: TEAM */}
      {subTab === 'team' && (
        <div className="space-y-6">
          {isOwner && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-[#0B132B]">Add Team Member</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a registered user profile to grant access to this project.
              </p>

              {availableProfilesToAdd.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  All registered profiles are already members of this project.
                </p>
              ) : (
                <form
                  onSubmit={handleAddMember}
                  className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                >
                  <select
                    value={selectedUserIdToAdd}
                    onChange={(e) => setSelectedUserIdToAdd(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="">Choose a user...</option>
                    {availableProfilesToAdd.map((p) => (
                      <option key={p.user_id} value={p.user_id}>
                        {p.display_name} ({p.email})
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedRoleToAdd}
                    onChange={(e) => setSelectedRoleToAdd(e.target.value as MemberRole)}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="member">Member</option>
                    <option value="owner">Owner</option>
                  </select>

                  <button
                    type="submit"
                    disabled={!selectedUserIdToAdd || teamBusy}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add
                  </button>
                </form>
              )}
            </section>
          )}

          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0B132B]">Project Members</h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {members.length} total
              </span>
            </div>

            {memberProfiles.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No project members found.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {memberProfiles.map(({ member, profile }) => {
                  const assignedCount = activeTasks.filter(
                    (t) => t.assigned_to === profile.user_id,
                  ).length;
                  const canRemove =
                    isOwner &&
                    profile.user_id !== project.owner_id &&
                    profile.user_id !== currentUser.user_id;

                  return (
                    <div
                      key={profile.user_id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={profile.display_name} seed={profile.user_id} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B132B] truncate">
                            {profile.display_name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{profile.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right hidden sm:block">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                            {member.role}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {assignedCount} assigned
                          </p>
                        </div>
                        {canRemove && (
                          <button
                            type="button"
                            disabled={teamBusy}
                            onClick={() => void handleRemoveMember(profile.user_id)}
                            className="text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB: GITHUB COMMITS */}
      {subTab === 'github' && (
        <div className="space-y-4">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0B132B]">Linked GitHub Repository</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reference task codes in commit messages (for example,{' '}
                <code className="font-mono text-[#2563EB]">TASK-05: implement login flow</code>) so
                the n8n webhook records commits and moves tasks to Submitted for Review.
              </p>
            </div>
            {project.repository_owner && project.repository_name ? (
              <span className="font-mono text-xs font-semibold text-[#0B132B] shrink-0">
                {project.repository_owner}/{project.repository_name}
              </span>
            ) : (
              <span className="text-xs text-slate-400 shrink-0">No repository configured</span>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B132B]">Recorded Commits</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {projectCommits.length} commits
              </span>
            </div>

            {projectCommits.length === 0 ? (
              <div className="p-10 text-center">
                <GitCommitHorizontal className="h-7 w-7 text-slate-300 mx-auto" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No commits recorded yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Commits pushed to your linked GitHub repository will appear here live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {projectCommits.map((commit) => {
                  const linkedTask = commit.task_id ? taskById.get(commit.task_id) : null;
                  return (
                    <div
                      key={commit.commit_id}
                      className="px-5 py-3.5 flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-600">
                            {commit.github_sha.slice(0, 7)}
                          </span>
                          {linkedTask && (
                            <button
                              type="button"
                              onClick={() => onSelectTask(linkedTask)}
                              className="font-mono font-bold text-[#2563EB] hover:underline cursor-pointer"
                            >
                              {linkedTask.task_code}
                            </button>
                          )}
                          <span className="text-slate-500">
                            by {commit.author ?? 'Unknown author'}
                          </span>
                          <span className="text-slate-400">
                            · {formatRelativeTime(commit.committed_at)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#0B132B]">
                          {commit.message ?? '(no commit message)'}
                        </p>
                      </div>

                      {isSafeHttpUrl(commit.commit_url) && (
                        <a
                          href={commit.commit_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-blue-700 shrink-0"
                        >
                          GitHub
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB: ASK PROJECT (n8n /ask) */}
      {subTab === 'chat' && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col min-h-[460px]">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-[#0B132B]">Ask Your Project</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Queries the n8n <code className="font-mono">/ask</code> workflow with your project
              context.
            </p>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[440px]">
            {chatMessages.length === 0 ? (
              <div className="py-12 text-center">
                <MessageSquare className="h-7 w-7 text-slate-300 mx-auto" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  Ask a question about this project
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  Answers are generated from indexed project documents and scope details via n8n.
                </p>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0B132B] text-white'
                        : 'bg-slate-100 text-slate-900'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                    {msg.sources && msg.sources.length > 0 && (
                      <p className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-500">
                        Sources: {msg.sources.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}

            {asking && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                Querying project knowledge base...
              </div>
            )}
          </div>

          {askError && (
            <div className="mx-5 mb-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
              <span>{askError}</span>
            </div>
          )}

          <form
            onSubmit={handleAskQuestion}
            className="p-4 border-t border-slate-100 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={question}
              disabled={asking}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about scope, milestones, or requirements..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
            <button
              type="submit"
              disabled={!question.trim() || asking}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              Ask
            </button>
          </form>
        </section>
      )}

      {/* EDIT PROJECT MODAL */}
      {editingProject && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B132B]">Edit Project Details</h2>
              <button
                type="button"
                onClick={() => setEditingProject(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProject} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Project Idea / Synopsis
                </label>
                <textarea
                  rows={4}
                  value={editIdea}
                  onChange={(e) => setEditIdea(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    GitHub Owner
                  </label>
                  <input
                    type="text"
                    value={editRepoOwner}
                    onChange={(e) => setEditRepoOwner(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Repository Name
                  </label>
                  <input
                    type="text"
                    value={editRepoName}
                    onChange={(e) => setEditRepoName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProject(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProject}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingProject && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD MANUAL TASK MODAL */}
      {showAddTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B132B]">Add Task</h2>
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Implement database schema"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Phase
                  </label>
                  <select
                    value={newTaskPhaseId}
                    onChange={(e) => setNewTaskPhaseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="">No phase</option>
                    {activePhases.map((p) => (
                      <option key={p.phase_id} value={p.phase_id}>
                        {p.phase_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Assignee
                  </label>
                  <select
                    value={newTaskAssignee}
                    onChange={(e) => setNewTaskAssignee(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {memberProfiles.map(({ profile }) => (
                      <option key={profile.user_id} value={profile.user_id}>
                        {profile.display_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Priority
                  </label>
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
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
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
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
                    value={newTaskEffort}
                    onChange={(e) => setNewTaskEffort(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTask}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {creatingTask && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
