import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Upload,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  DocumentChunk,
  GeneratedDraftPhase,
  GithubCommit,
  Project,
  ProjectDocument,
  ProjectMember,
  ProjectPhase,
  ProjectSubTab,
  ProjectTask,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';
import {
  computeProjectProgress,
  formatRelativeTime,
  formatShortDate,
  isSafeHttpUrl,
  isTaskOverdue,
  PRIORITY_META,
  STATUS_META,
} from '../data/store';
import { Avatar } from './Avatar';
import { AiRoadmapTab } from './AiRoadmapTab';
import { getAccessToken } from '../lib/supabase';

interface ProjectWorkspaceProps {
  project: Project;
  isLiveBackend: boolean;
  activeSubTab: ProjectSubTab;
  onChangeSubTab: (tab: ProjectSubTab) => void;
  onBack: () => void;
  currentUser: UserProfile;
  allProfiles: UserProfile[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  commits: GithubCommit[];
  documents: ProjectDocument[];
  documentChunks: DocumentChunk[];
  chatMessages: ChatMessage[];
  onUpdateProject: (
    projectId: string,
    updates: Partial<Pick<Project, 'title' | 'description' | 'ideaSynopsis' | 'repositoryOwner' | 'repositoryName'>>,
  ) => void;
  onConfirmPlan: (projectId: string, phases: GeneratedDraftPhase[]) => void;
  onAddManualTask: (input: {
    projectId: string;
    phaseId: string;
    title: string;
    description: string;
    assignedTo: string | null;
    priority: TaskPriority;
    dueDate: string | null;
    estimatedEffort: number;
  }) => void;
  onUpdateTask: (
    taskId: string,
    updates: Partial<
      Pick<
        ProjectTask,
        'title' | 'description' | 'assignedTo' | 'priority' | 'dueDate' | 'estimatedEffort' | 'status' | 'phaseId'
      >
    >,
  ) => void;
  onOpenTask: (task: ProjectTask) => void;
  onAddProjectMember: (projectId: string, userId: string) => void;
  onRemoveProjectMember: (projectId: string, userId: string) => void;
  onUploadDocument: (projectId: string, file: File) => Promise<void>;
  onAddChatMessages: (projectId: string, userText: string, assistantText: string, sources: string[]) => void;
  onSimulateGithubPush: (input: {
    projectId: string;
    author: string;
    message: string;
    githubSha?: string;
  }) => Promise<{ ok: boolean; note: string }>;
}

const SUB_TABS: Array<{ id: ProjectSubTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'roadmap', label: 'AI Roadmap' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'team', label: 'Team' },
  { id: 'github', label: 'GitHub' },
  { id: 'chat', label: 'Docs & AI Chat' },
];

const SUGGESTED_QUESTIONS = [
  'What are the main modules of this project?',
  'Explain TASK-05.',
  'What should we implement next?',
  'Summarise the project architecture and completion rules.',
];

export function ProjectWorkspace({
  project,
  isLiveBackend,
  activeSubTab,
  onChangeSubTab,
  onBack,
  currentUser,
  allProfiles,
  projectMembers,
  phases,
  tasks,
  commits,
  documents,
  documentChunks,
  chatMessages,
  onUpdateProject,
  onConfirmPlan,
  onAddManualTask,
  onUpdateTask,
  onOpenTask,
  onAddProjectMember,
  onRemoveProjectMember,
  onUploadDocument,
  onAddChatMessages,
  onSimulateGithubPush,
}: ProjectWorkspaceProps) {
  const isLeader = currentUser.role === 'leader' || project.ownerId === currentUser.id;

  const projectPhases = phases
    .filter((p) => p.projectId === project.id && !p.isDraft)
    .sort((a, b) => a.phaseOrder - b.phaseOrder);
  const projectTasks = tasks.filter((t) => t.projectId === project.id && !t.isDraft);
  const progress = computeProjectProgress(project.id, phases, tasks);

  const memberIds = new Set(
    projectMembers.filter((pm) => pm.projectId === project.id).map((pm) => pm.userId),
  );
  const teamMembers = allProfiles.filter((u) => memberIds.has(u.id));
  const nonMembers = allProfiles.filter((u) => !memberIds.has(u.id));
  const profileById = new Map(allProfiles.map((p) => [p.id, p]));

  const projectCommits = commits.filter((c) => c.projectId === project.id);
  const projectDocs = documents.filter((d) => d.projectId === project.id);
  const projectChunks = documentChunks.filter((c) => c.projectId === project.id);
  const projectChat = chatMessages.filter((m) => m.projectId === project.id);

  // Edit Project Modal state
  const [editingProject, setEditingProject] = useState(false);
  const [editTitle, setEditTitle] = useState(project.title);
  const [editDesc, setEditDesc] = useState(project.description);
  const [editRepo, setEditRepo] = useState(
    project.repositoryOwner && project.repositoryName
      ? `${project.repositoryOwner}/${project.repositoryName}`
      : '',
  );

  // Task filtering & quick add state
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPhaseId, setNewTaskPhaseId] = useState(projectPhases[0]?.id ?? '');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskEffort, setNewTaskEffort] = useState(4);
  const [statusRuleNotice, setStatusRuleNotice] = useState<string | null>(null);

  // GitHub Push Simulator state
  const [commitMessage, setCommitMessage] = useState('TASK-04: Add editable draft phase validation');
  const [commitAuthor, setCommitAuthor] = useState(currentUser.displayName);
  const [commitShaInput, setCommitShaInput] = useState('');
  const [pushingCommit, setPushingCommit] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Docs & AI Chat state
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [askingAi, setAskingAi] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const filteredTasks = projectTasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
    const q = taskSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.taskCode.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  });

  const handleSaveProjectMeta = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRepo = editRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    const [ownerPart = '', namePart = ''] = cleanRepo.split('/');
    onUpdateProject(project.id, {
      title: editTitle.trim() || project.title,
      description: editDesc.trim(),
      repositoryOwner: ownerPart.trim(),
      repositoryName: namePart.trim(),
    });
    setEditingProject(false);
  };

  const handleQuickStatusChange = (task: ProjectTask, nextStatus: TaskStatus) => {
    setStatusRuleNotice(null);
    if (nextStatus === 'completed' && !isLeader) {
      setStatusRuleNotice(
        `Only an authorized Team Leader can mark ${task.taskCode} as Completed. Submit it for review instead.`,
      );
      return;
    }
    onUpdateTask(task.id, { status: nextStatus });
  };

  const handleCreateManualTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddManualTask({
      projectId: project.id,
      phaseId: newTaskPhaseId || projectPhases[0]?.id || '',
      title: newTaskTitle.trim(),
      description: newTaskDesc.trim(),
      assignedTo: newTaskAssignee || null,
      priority: newTaskPriority,
      dueDate: newTaskDue || null,
      estimatedEffort: Math.max(1, Number(newTaskEffort) || 2),
    });
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDue('');
    setShowAddTask(false);
  };

  const handlePushCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim()) return;
    setPushingCommit(true);
    setPushFeedback(null);
    try {
      const result = await onSimulateGithubPush({
        projectId: project.id,
        author: commitAuthor.trim() || currentUser.displayName,
        message: commitMessage.trim(),
        githubSha: commitShaInput.trim() || undefined,
      });
      setPushFeedback({ ok: result.ok, text: result.note });
      if (result.ok) {
        setCommitShaInput('');
      }
    } catch (err) {
      setPushFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to process commit event.',
      });
    } finally {
      setPushingCommit(false);
    }
  };

  const handleDocumentInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingFile(true);
    try {
      await onUploadDocument(project.id, file);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload document.');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleAskQuestion = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || askingAi) return;
    setChatError(null);
    setAskingAi(true);
    if (!promptText) setQuestion('');

    try {
      const contextSummary = [
        `Project Title: ${project.title}`,
        `Description: ${project.description}`,
        `Synopsis: ${project.ideaSynopsis}`,
        `GitHub Repository: ${project.repositoryOwner}/${project.repositoryName}`,
        `Progress: ${progress.completedTasks}/${progress.totalTasks} tasks completed (${progress.progressPercent}%)`,
        `Phases & Tasks:`,
        ...projectPhases.map((ph) => {
          const phTasks = projectTasks.filter((t) => t.phaseId === ph.id);
          return `${ph.phaseName}: ${phTasks
            .map(
              (t) =>
                `${t.taskCode} "${t.title}" [${STATUS_META[t.status].label}, ${t.priority} priority, ${t.estimatedEffort}h, assigned: ${
                  t.assignedTo ? profileById.get(t.assignedTo)?.displayName ?? 'Member' : 'Unassigned'
                }, due: ${t.dueDate ?? 'none'}] — ${t.description}`,
            )
            .join(' | ')}`;
        }),
        `Recent Commits: ${projectCommits
          .slice(0, 6)
          .map((c) => `${c.githubSha.slice(0, 7)} (${c.author}): ${c.message}`)
          .join(' | ')}`,
      ].join('\n');

      const token = isLiveBackend ? await getAccessToken() : null;
      const endpoint = token ? '/api/n8n/ask' : '/api/ask';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          project_id: project.id,
          projectId: project.id,
          question: q,
          projectContext: contextSummary,
          documentChunks: projectChunks.map((c) => ({
            sourceName: c.sourceName,
            chunkIndex: c.chunkIndex,
            content: c.content,
          })),
          history: projectChat.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI assistant failed to respond.');
      }

      const answerText =
        typeof data.answer === 'string'
          ? data.answer
          : typeof data.response === 'string'
            ? data.response
            : typeof data.message === 'string'
              ? data.message
              : JSON.stringify(data);

      onAddChatMessages(
        project.id,
        q,
        answerText,
        Array.isArray(data.sources) ? data.sources : [],
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to get an AI response.');
    } finally {
      setAskingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Project Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-2 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Projects</span>
            </button>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {project.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-3xl">
              {project.description || project.ideaSynopsis}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-mono">
              {project.repositoryOwner && project.repositoryName ? (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <GitBranch className="h-3.5 w-3.5 text-blue-600" />
                  {project.repositoryOwner}/{project.repositoryName}
                </span>
              ) : (
                <span>No repository linked</span>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{teamMembers.length} team members</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-slate-900 font-semibold">
                {progress.progressPercent}% complete
              </span>
            </div>
          </div>

          {isLeader && (
            <button
              type="button"
              onClick={() => {
                setEditTitle(project.title);
                setEditDesc(project.description);
                setEditRepo(
                  project.repositoryOwner && project.repositoryName
                    ? `${project.repositoryOwner}/${project.repositoryName}`
                    : '',
                );
                setEditingProject(true);
              }}
              className="h-10 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="h-4 w-4" />
              <span>Project Settings</span>
            </button>
          )}
        </div>

        {/* Sub-tab Segmented Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 overflow-x-auto">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl min-w-full sm:min-w-0">
            {SUB_TABS.map((tab) => {
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeSubTab(tab.id)}
                  className={`h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#0B132B] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: OVERVIEW & PROGRESS */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">Overall Progress</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0B132B]">
                {progress.progressPercent}%
              </p>
              <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {progress.completedTasks} of {progress.totalTasks} completed
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">In Progress</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-700">
                {progress.inProgressTasks}
              </p>
              <p className="mt-1 text-xs text-slate-500">Active engineering</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">Submitted for Review</p>
              <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
                {progress.reviewTasks}
              </p>
              <p className="mt-1 text-xs text-slate-500">Awaiting leader sign-off</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">Overdue Tasks</p>
              <p
                className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                  progress.overdueTasks > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {progress.overdueTasks}
              </p>
              <p className="mt-1 text-xs text-slate-500">Past due date</p>
            </div>
          </div>

          {/* Phase-by-Phase Progress Breakdown */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Phase-Level Progress</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Progress (%) = (Completed Tasks ÷ Total Active Tasks) × 100
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSubTab('roadmap')}
                className="h-10 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate / Expand Roadmap</span>
              </button>
            </div>

            {progress.phases.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No confirmed development phases yet (0% progress).
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Use the AI Roadmap tab to generate a structured plan from your project synopsis or proposal.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {progress.phases.map((phase) => (
                  <div key={phase.phaseId}>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="font-semibold text-slate-900">{phase.phaseName}</span>
                      <span className="font-mono tabular-nums text-xs text-slate-600 shrink-0">
                        {phase.completedTasks}/{phase.totalTasks} completed ·{' '}
                        <strong className="text-slate-900">{phase.progressPercent}%</strong>
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          phase.progressPercent === 100 ? 'bg-emerald-600' : 'bg-blue-600'
                        }`}
                        style={{ width: `${phase.progressPercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: AI ROADMAP */}
      {activeSubTab === 'roadmap' && (
        <AiRoadmapTab
          project={project}
          currentUser={currentUser}
          isLiveBackend={isLiveBackend}
          existingTaskCount={projectTasks.length}
          documents={documents}
          documentChunks={documentChunks}
          onSaveSynopsis={(pid, ideaSynopsis) => onUpdateProject(pid, { ideaSynopsis })}
          onUploadDocument={onUploadDocument}
          onConfirmPlan={onConfirmPlan}
          onGoToTasks={() => onChangeSubTab('tasks')}
        />
      )}

      {/* TAB 3: TASKS */}
      {activeSubTab === 'tasks' && (
        <div className="space-y-5">
          {/* Filter & Action Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search TASK-01 or title..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-blue-600"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
                aria-label="Filter by status"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="submitted_for_review">Submitted for Review</option>
                <option value="completed">Completed</option>
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
                aria-label="Filter by priority"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                <option value="all">All Priorities</option>
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
            </div>

            {isLeader && projectPhases.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setNewTaskPhaseId(projectPhases[0]?.id ?? '');
                  setShowAddTask(true);
                }}
                className="h-10 px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Add Task</span>
              </button>
            )}
          </div>

          {statusRuleNotice && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-800 flex items-center justify-between gap-3">
              <span>{statusRuleNotice}</span>
              <button
                type="button"
                onClick={() => setStatusRuleNotice(null)}
                className="text-amber-700 hover:text-amber-900 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Tasks Grouped by Phase */}
          {projectPhases.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-800">No active tasks yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Generate and confirm an AI roadmap to populate phases and numbered tasks.
              </p>
              <button
                type="button"
                onClick={() => onChangeSubTab('roadmap')}
                className="mt-4 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Open AI Roadmap
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {projectPhases.map((phase) => {
                const phaseTasks = filteredTasks
                  .filter((t) => t.phaseId === phase.id)
                  .sort((a, b) => a.taskOrder - b.taskOrder);
                const phaseCompleted = phaseTasks.filter((t) => t.status === 'completed').length;

                return (
                  <section
                    key={phase.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                  >
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{phase.phaseName}</h3>
                        {phase.description && (
                          <p className="text-xs text-slate-500 mt-0.5">{phase.description}</p>
                        )}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                        {phaseCompleted}/{phaseTasks.length} done
                      </span>
                    </div>

                    {phaseTasks.length === 0 ? (
                      <p className="px-5 py-5 text-xs text-slate-500">
                        No tasks match the current filters in this phase.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {phaseTasks.map((task) => {
                          const overdue = isTaskOverdue(task);
                          const assignee = task.assignedTo ? profileById.get(task.assignedTo) : null;
                          const priorityMeta = PRIORITY_META[task.priority];

                          return (
                            <div
                              key={task.id}
                              className={`px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-slate-50/70 transition-colors ${
                                overdue ? 'bg-red-50/30' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onOpenTask(task)}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono font-semibold text-blue-700">
                                    {task.taskCode}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className={priorityMeta.textClass}>
                                    {priorityMeta.label}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {task.estimatedEffort}h
                                  </span>
                                  {task.dueDate && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={`font-mono tabular-nums inline-flex items-center gap-1 ${
                                          overdue ? 'text-red-600 font-semibold' : 'text-slate-600'
                                        }`}
                                      >
                                        {overdue && <AlertTriangle className="h-3 w-3" />}
                                        {overdue ? 'Overdue ' : 'Due '}
                                        {formatShortDate(task.dueDate)}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="mt-1 text-sm font-semibold text-slate-900">
                                  {task.title}
                                </p>
                              </button>

                              {/* Quick Inline Controls */}
                              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                {isLeader ? (
                                  <select
                                    value={task.assignedTo ?? ''}
                                    onChange={(e) =>
                                      onUpdateTask(task.id, { assignedTo: e.target.value || null })
                                    }
                                    aria-label={`Assign ${task.taskCode}`}
                                    className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 max-w-[155px]"
                                  >
                                    <option value="">Unassigned</option>
                                    {teamMembers.map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.displayName}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <div className="flex items-center gap-1.5 text-xs text-slate-600 pr-1">
                                    {assignee ? (
                                      <>
                                        <Avatar
                                          name={assignee.displayName}
                                          color={assignee.avatarColor}
                                          size="xs"
                                        />
                                        <span>{assignee.displayName.split(' ')[0]}</span>
                                      </>
                                    ) : (
                                      <span>Unassigned</span>
                                    )}
                                  </div>
                                )}

                                <select
                                  value={task.status}
                                  onChange={(e) =>
                                    handleQuickStatusChange(task, e.target.value as TaskStatus)
                                  }
                                  aria-label={`Status for ${task.taskCode}`}
                                  className={`h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold ${STATUS_META[task.status].textClass}`}
                                >
                                  <option value="not_started">Not Started</option>
                                  <option value="in_progress">In Progress</option>
                                  <option value="submitted_for_review">Submitted for Review</option>
                                  <option value="completed">
                                    Completed {!isLeader ? '(Leader)' : ''}
                                  </option>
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
            </div>
          )}

          {/* Add Task Modal */}
          {showAddTask && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Add Task to Project</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddTask(false)}
                    className="h-9 w-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={handleCreateManualTask} className="p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Task title</label>
                    <input
                      type="text"
                      required
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="e.g. Implement offline retry queue"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={newTaskDesc}
                      onChange={(e) => setNewTaskDesc(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Phase</label>
                      <select
                        value={newTaskPhaseId}
                        onChange={(e) => setNewTaskPhaseId(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        {projectPhases.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.phaseName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Assignee</label>
                      <select
                        value={newTaskAssignee}
                        onChange={(e) => setNewTaskAssignee(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                      <select
                        value={newTaskPriority}
                        onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Due date</label>
                      <input
                        type="date"
                        value={newTaskDue}
                        onChange={(e) => setNewTaskDue(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Estimated hours</label>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={newTaskEffort}
                      onChange={(e) => setNewTaskEffort(Number(e.target.value))}
                      className="w-28 h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddTask(false)}
                      className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Create Task
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TEAM MEMBERS */}
      {activeSubTab === 'team' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Project Team ({teamMembers.length} Members)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Task ownership and completion totals per member
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {teamMembers.map((member) => {
                const assigned = projectTasks.filter((t) => t.assignedTo === member.id);
                const completed = assigned.filter((t) => t.status === 'completed');
                const inReview = assigned.filter((t) => t.status === 'submitted_for_review');
                const canRemove = isLeader && member.id !== project.ownerId;

                return (
                  <div
                    key={member.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar name={member.displayName} color={member.avatarColor} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {member.displayName}
                        </p>
                        <p className="text-xs text-slate-600 truncate">
                          {member.role === 'leader' ? 'Team Leader' : 'Team Member'} ·{' '}
                          {member.email}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {member.specialty} · @{member.githubHandle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6">
                      <div className="flex items-center gap-5 text-right font-mono tabular-nums">
                        <div>
                          <p className="text-xs text-slate-500 font-sans">Assigned</p>
                          <p className="text-sm font-bold text-slate-900">{assigned.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 font-sans">In Review</p>
                          <p className="text-sm font-bold text-amber-700">{inReview.length}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 font-sans">Completed</p>
                          <p className="text-sm font-bold text-emerald-700">{completed.length}</p>
                        </div>
                      </div>

                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => onRemoveProjectMember(project.id, member.id)}
                          aria-label={`Remove ${member.displayName}`}
                          className="h-10 w-10 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Add Available Team Members */}
          {isLeader && nonMembers.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">Add Team Members to Project</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grant authorized project access to registered members
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {nonMembers.map((person) => (
                  <div key={person.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={person.displayName} color={person.avatarColor} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {person.displayName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{person.email}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddProjectMember(project.id, person.id)}
                      className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 5: GITHUB ACTIVITY & WEBHOOK */}
      {activeSubTab === 'github' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Commit Stream */}
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Repository Commit Activity</h2>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {project.repositoryOwner && project.repositoryName
                      ? `${project.repositoryOwner}/${project.repositoryName}`
                      : 'Configure a GitHub repository in Project Settings'}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {projectCommits.length} {projectCommits.length === 1 ? 'commit' : 'commits'}
                </span>
              </div>

              {projectCommits.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No commits recorded for this project yet. Push a commit with{' '}
                  <span className="font-mono text-slate-800">TASK-01: description</span> to link it automatically.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {projectCommits.map((commit) => (
                    <div key={commit.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-blue-600">
                          <GitCommitHorizontal className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 break-words">
                            {commit.message}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                            <span className="font-sans font-medium text-slate-700">
                              {commit.author}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{commit.githubSha.slice(0, 7)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(commit.committedAt)}</span>
                            {commit.taskCode && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 font-semibold">
                                  Linked {commit.taskCode}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      {isSafeHttpUrl(commit.commitUrl) && (
                        <a
                          href={commit.commitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0"
                        >
                          <span>View</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Push Simulator + Webhook Rules */}
          <div className="lg:col-span-5 space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5">
              <h3 className="text-base font-bold text-slate-900">Push Commit to Webhook</h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Test the live commit parser. Matching a <span className="font-mono text-slate-900">TASK-XX</span> identifier links the commit and moves Not Started / In Progress tasks to{' '}
                <strong className="text-amber-700">Submitted for Review</strong> (never Completed).
              </p>

              <form onSubmit={handlePushCommitSubmit} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Commit message (format: TASK-05: summary)
                  </label>
                  <input
                    type="text"
                    required
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="TASK-05: Implement email preprocessing"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Contributor
                    </label>
                    <input
                      type="text"
                      value={commitAuthor}
                      onChange={(e) => setCommitAuthor(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      SHA (optional, idempotent)
                    </label>
                    <input
                      type="text"
                      value={commitShaInput}
                      onChange={(e) => setCommitShaInput(e.target.value)}
                      placeholder="Auto-generated"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={pushingCommit}
                  className="w-full h-11 rounded-xl bg-[#0B132B] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pushingCommit ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <GitCommitHorizontal className="h-4 w-4" />
                  )}
                  <span>Send GitHub Push Event</span>
                </button>
              </form>

              {pushFeedback && (
                <div
                  className={`mt-4 rounded-xl px-3.5 py-2.5 text-xs border ${
                    pushFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {pushFeedback.text}
                </div>
              )}
            </section>

            <section className="bg-slate-900 text-slate-200 rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-white font-semibold text-sm">
                <ShieldCheck className="h-4 w-4 text-blue-400" />
                <span>Webhook Verification Policy</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                External GitHub webhooks target <span className="font-mono text-white">POST /api/webhooks/github</span> with <span className="font-mono text-white">X-Hub-Signature-256</span> HMAC verification over the raw payload.
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Duplicate commit SHAs are safely ignored. Completed tasks are never moved backward, and commits never auto-approve completion.
              </p>
            </section>
          </div>
        </div>
      )}

      {/* TAB 6: DOCUMENTS & AI PROJECT CHAT */}
      {activeSubTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Document Upload & Indexed Sources */}
          <div className="lg:col-span-4 space-y-4">
            <section className="bg-white border border-slate-200 rounded-2xl p-5">
              <h2 className="text-base font-bold text-slate-900">Project Documents</h2>
              <p className="mt-1 text-xs text-slate-600">
                Upload PDF or TXT proposals. Text is chunked and indexed for roadmap generation and grounded AI Q&amp;A.
              </p>

              <label className="mt-4 w-full h-12 px-4 rounded-xl border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                {uploadingFile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <span>Uploading & Indexing...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 text-blue-600" />
                    <span>Upload PDF or TXT Document</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain"
                  onChange={handleDocumentInput}
                  disabled={uploadingFile}
                  className="hidden"
                />
              </label>

              {uploadError && (
                <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {uploadError}
                </p>
              )}

              <div className="mt-4 divide-y divide-slate-100">
                {projectDocs.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500 text-center">
                    No files uploaded yet.
                  </p>
                ) : (
                  projectDocs.map((doc) => (
                    <div key={doc.id} className="py-3 flex items-start gap-2.5">
                      <FileText className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {doc.fileName}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                          {doc.status === 'indexed' ? (
                            <span className="text-emerald-700 font-medium">
                              Indexed · {doc.chunkCount} chunks
                            </span>
                          ) : doc.status === 'error' ? (
                            <span className="text-red-600">Error: {doc.errorMessage}</span>
                          ) : (
                            <span>Processing...</span>
                          )}
                          {' · '}
                          {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Right: Ask Your Project Chat */}
          <div className="lg:col-span-8">
            <section className="bg-white border border-slate-200 rounded-2xl flex flex-col h-[580px] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="h-4 w-4 text-blue-600" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Ask Your Project</h2>
                    <p className="text-xs text-slate-500">
                      Answers strictly from indexed documents, tasks, and commits
                    </p>
                  </div>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {projectChat.length === 0 && (
                  <div className="py-10 text-center">
                    <p className="text-sm font-semibold text-slate-800">
                      Ask a question about {project.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                      If information is missing from your uploaded proposal and task list, the assistant will tell you explicitly.
                    </p>
                  </div>
                )}

                {projectChat.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#0B132B] text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-800'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                        <p className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-mono text-slate-500">
                          Sources: {msg.sources.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}

                {askingAi && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl px-4 py-3 bg-slate-50 border border-slate-200 text-xs text-slate-600 inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      <span>Searching indexed excerpts and drafting grounded answer...</span>
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                    {chatError}
                  </div>
                )}
              </div>

              {/* Suggested Prompts */}
              <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2 overflow-x-auto">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={askingAi}
                    onClick={() => handleAskQuestion(q)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-500 text-xs text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskQuestion();
                }}
                className="p-3.5 border-t border-slate-200 flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about modules, technologies, TASK-05, or next steps..."
                  className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={askingAi || !question.trim()}
                  aria-label="Send question"
                  className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Ask</span>
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      {editingProject && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Project Settings</h3>
              <button
                type="button"
                onClick={() => setEditingProject(false)}
                className="h-9 w-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveProjectMeta} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Project title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Linked GitHub repository (owner/repo)
                </label>
                <input
                  type="text"
                  value={editRepo}
                  onChange={(e) => setEditRepo(e.target.value)}
                  placeholder="student-team-five/teamflow-ai-app"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingProject(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Save Settings</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
