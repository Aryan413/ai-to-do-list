import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DocumentChunk,
  GeneratedDraftPhase,
  GeneratedDraftTask,
  Project,
  ProjectDocument,
  TaskPriority,
  UserProfile,
} from '../types';

import { getAccessToken } from '../lib/supabase';

interface AiRoadmapTabProps {
  project: Project;
  currentUser: UserProfile;
  isLiveBackend: boolean;
  existingTaskCount: number;
  documents: ProjectDocument[];
  documentChunks: DocumentChunk[];
  onSaveSynopsis: (projectId: string, ideaSynopsis: string) => void;
  onUploadDocument: (projectId: string, file: File) => Promise<void>;
  onConfirmPlan: (projectId: string, phases: GeneratedDraftPhase[]) => Promise<void> | void;
  onGoToTasks: () => void;
}

export function AiRoadmapTab({
  project,
  currentUser,
  isLiveBackend,
  existingTaskCount,
  documents,
  documentChunks,
  onSaveSynopsis,
  onUploadDocument,
  onConfirmPlan,
  onGoToTasks,
}: AiRoadmapTabProps) {
  const [ideaText, setIdeaText] = useState(project.ideaSynopsis);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedSources, setUsedSources] = useState<string[]>([]);
  const [draftPhases, setDraftPhases] = useState<GeneratedDraftPhase[]>([]);
  const [expandedPhases, setExpandedPhases] = useState<Record<string, boolean>>({});
  const [confirmedSuccess, setConfirmedSuccess] = useState<string | null>(null);

  const isLeader = currentUser.role === 'leader' || project.ownerId === currentUser.id;
  const projectDocs = documents.filter((d) => d.projectId === project.id && d.status === 'indexed');
  const projectChunks = documentChunks.filter((c) => c.projectId === project.id);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingDoc(true);
    try {
      await onUploadDocument(project.id, file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const normalizeExternalPhases = (rawPhases: unknown): GeneratedDraftPhase[] => {
    if (!Array.isArray(rawPhases)) return [];
    let counter = existingTaskCount;
    return rawPhases
      .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
      .map((p, idx) => {
        const rawTasks = Array.isArray(p.tasks) ? p.tasks : [];
        const tasks: GeneratedDraftTask[] = rawTasks
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
          .map((t) => {
            counter += 1;
            const pr = String(t.priority ?? 'medium').toLowerCase();
            const priority: TaskPriority = pr === 'high' || pr === 'low' ? pr : 'medium';
            const hrs = Number(t.effort_hours ?? t.effortHours ?? t.estimated_effort ?? 4);
            return {
              id: typeof t.id === 'string' ? t.id : crypto.randomUUID(),
              taskCode:
                typeof t.task_code === 'string'
                  ? t.task_code
                  : typeof t.taskCode === 'string'
                    ? t.taskCode
                    : `TASK-${String(counter).padStart(2, '0')}`,
              title: String(t.title ?? 'Untitled task').trim(),
              description: String(t.description ?? '').trim(),
              priority,
              effortHours: Number.isFinite(hrs) && hrs > 0 ? Math.round(hrs) : 4,
              dependencies: Array.isArray(t.dependencies)
                ? t.dependencies.filter((d): d is string => typeof d === 'string')
                : [],
            };
          });
        return {
          id: typeof p.id === 'string' ? p.id : crypto.randomUUID(),
          name: String(p.name ?? p.phase_name ?? `Phase ${idx + 1}`).trim(),
          description: String(p.description ?? '').trim(),
          order: Number(p.order ?? p.phase_order ?? idx + 1),
          tasks,
        };
      })
      .filter((p) => p.tasks.length > 0);
  };

  const handleGenerate = async () => {
    setError(null);
    setConfirmedSuccess(null);
    if (!ideaText.trim() && projectChunks.length === 0) {
      setError('Enter a project idea/synopsis or upload a PDF/TXT document before generating.');
      return;
    }

    onSaveSynopsis(project.id, ideaText.trim());
    setGenerating(true);

    try {
      const token = isLiveBackend ? await getAccessToken() : null;
      const endpoint = token ? '/api/n8n/generate-plan' : '/api/generate-plan';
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
          title: project.title,
          description: project.description,
          idea: ideaText.trim(),
          ideaSynopsis: ideaText.trim(),
          existingTaskCount,
          documentChunks: projectChunks.map((c) => ({
            sourceName: c.sourceName,
            chunkIndex: c.chunkIndex,
            content: c.content,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate AI roadmap.');
      }

      const rawPhases = data.phases ?? data.plan?.phases ?? data.data?.phases ?? [];
      const phases = normalizeExternalPhases(rawPhases);
      if (phases.length === 0) {
        throw new Error('The AI workflow returned no phases or tasks.');
      }

      setDraftPhases(phases);
      setUsedSources(Array.isArray(data.usedSources) ? data.usedSources : []);
      const openMap: Record<string, boolean> = {};
      phases.forEach((p) => {
        openMap[p.id] = true;
      });
      setExpandedPhases(openMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach AI roadmap service.');
    } finally {
      setGenerating(false);
    }
  };

  const renumberDraftTasks = (phases: GeneratedDraftPhase[]): GeneratedDraftPhase[] => {
    let counter = existingTaskCount;
    return phases.map((phase, idx) => ({
      ...phase,
      order: idx + 1,
      tasks: phase.tasks.map((task) => {
        counter += 1;
        return {
          ...task,
          taskCode: `TASK-${String(counter).padStart(2, '0')}`,
        };
      }),
    }));
  };

  const updatePhaseField = (phaseId: string, field: 'name' | 'description', value: string) => {
    setDraftPhases((prev) =>
      prev.map((p) => (p.id === phaseId ? { ...p, [field]: value } : p)),
    );
  };

  const updateTaskField = <K extends keyof GeneratedDraftTask>(
    phaseId: string,
    taskId: string,
    field: K,
    value: GeneratedDraftTask[K],
  ) => {
    setDraftPhases((prev) =>
      prev.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, [field]: value } : t)),
            }
          : p,
      ),
    );
  };

  const removeTask = (phaseId: string, taskId: string) => {
    setDraftPhases((prev) =>
      renumberDraftTasks(
        prev.map((p) =>
          p.id === phaseId ? { ...p, tasks: p.tasks.filter((t) => t.id !== taskId) } : p,
        ),
      ),
    );
  };

  const addTaskToPhase = (phaseId: string) => {
    const newTask: GeneratedDraftTask = {
      id: crypto.randomUUID(),
      taskCode: 'TASK-00',
      title: 'New development task',
      description: 'Specify deliverables and verification criteria.',
      priority: 'medium',
      effortHours: 4,
      dependencies: [],
    };
    setDraftPhases((prev) =>
      renumberDraftTasks(
        prev.map((p) => (p.id === phaseId ? { ...p, tasks: [...p.tasks, newTask] } : p)),
      ),
    );
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: true }));
  };

  const addNewPhase = () => {
    const phaseId = crypto.randomUUID();
    const nextPhase: GeneratedDraftPhase = {
      id: phaseId,
      name: `Phase ${draftPhases.length + 1}: New Milestone`,
      description: 'Define deliverables for this phase.',
      order: draftPhases.length + 1,
      tasks: [
        {
          id: crypto.randomUUID(),
          taskCode: 'TASK-00',
          title: 'Initial milestone task',
          description: 'Describe technical scope.',
          priority: 'medium',
          effortHours: 4,
          dependencies: [],
        },
      ],
    };
    setDraftPhases((prev) => renumberDraftTasks([...prev, nextPhase]));
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: true }));
  };

  const handleConfirm = async () => {
    if (draftPhases.length === 0) return;
    setError(null);
    setConfirming(true);
    try {
      const token = isLiveBackend ? await getAccessToken() : null;
      const endpoint = token ? '/api/n8n/confirm-plan' : '/api/confirm-plan';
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
          phases: draftPhases.map((p) => ({
            ...p,
            tasks: p.tasks.map((t) => ({
              ...t,
              task_code: t.taskCode,
              effort_hours: t.effortHours,
            })),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not confirm plan.');
      }

      const confirmedPhases: GeneratedDraftPhase[] =
        Array.isArray(data.phases) && data.phases.length > 0
          ? normalizeExternalPhases(data.phases)
          : draftPhases;
      const totalAdded = confirmedPhases.reduce((acc, p) => acc + p.tasks.length, 0);
      await onConfirmPlan(project.id, confirmedPhases);
      setDraftPhases([]);
      setConfirmedSuccess(
        `Confirmed ${confirmedPhases.length} phases and activated ${totalAdded} tasks in ${project.title}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm roadmap.');
    } finally {
      setConfirming(false);
    }
  };

  const totalDraftTasks = draftPhases.reduce((sum, p) => sum + p.tasks.length, 0);
  const totalDraftHours = draftPhases.reduce(
    (sum, p) => sum + p.tasks.reduce((tSum, t) => tSum + (Number(t.effortHours) || 0), 0),
    0,
  );

  return (
    <div className="space-y-6">
      {/* Input & Generation Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">AI Project Planning</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter your project idea or attach a PDF/TXT proposal. Review and edit every phase and task before confirming.
            </p>
          </div>
          {!isLeader && (
            <p className="text-xs font-medium text-amber-700 shrink-0">
              Read-only · Team Leader confirms roadmaps
            </p>
          )}
        </div>

        <div className="mt-5">
          <label htmlFor="roadmap-synopsis" className="block text-sm font-medium text-slate-700 mb-1.5">
            Project idea or synopsis
          </label>
          <textarea
            id="roadmap-synopsis"
            rows={4}
            value={ideaText}
            onChange={(e) => setIdeaText(e.target.value)}
            placeholder="Describe what your five-member team is building, target users, core modules, integrations, and constraints..."
            className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        {/* Attached Proposal Context + Actions */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="h-10 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-2 cursor-pointer transition-colors">
              {uploadingDoc ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              ) : (
                <Upload className="h-4 w-4 text-slate-500" />
              )}
              <span>{uploadingDoc ? 'Indexing document...' : 'Upload PDF / TXT'}</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,application/pdf,text/plain"
                onChange={handleFileSelect}
                disabled={uploadingDoc}
                className="hidden"
              />
            </label>

            {projectDocs.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <FileText className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {projectDocs.length} indexed {projectDocs.length === 1 ? 'document' : 'documents'} (
                  {projectChunks.length} chunks ready)
                </span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !isLeader}
            className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating AI Roadmap...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate AI Roadmap</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {confirmedSuccess && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{confirmedSuccess}</span>
            </div>
            <button
              type="button"
              onClick={onGoToTasks}
              className="text-xs font-semibold text-emerald-900 underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Assign active tasks
            </button>
          </div>
        )}
      </section>

      {/* Generating Skeleton */}
      {generating && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Analyzing scope and structuring phases...
              </p>
              <p className="text-xs text-slate-500">
                Validating structured JSON output and numbering TASK-XX identifiers
              </p>
            </div>
          </div>
          <div className="space-y-3 pt-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        </div>
      )}

      {/* Editable Draft Roadmap Review */}
      {!generating && draftPhases.length > 0 && (
        <section className="space-y-4">
          {/* Review Toolbar */}
          <div className="bg-[#0B132B] text-white rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-blue-300">
                Draft Roadmap Ready for Leader Review · Not Active Yet
              </p>
              <h3 className="mt-1 text-lg font-bold text-white">
                {draftPhases.length} Phases · {totalDraftTasks} Tasks ·{' '}
                <span className="font-mono tabular-nums">{totalDraftHours}h</span> estimated
              </h3>
              {usedSources.length > 0 && (
                <p className="mt-1 text-xs text-slate-300">
                  Grounded with: {usedSources.join(', ')}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={addNewPhase}
                className="h-11 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Add Phase</span>
              </button>
              <button
                type="button"
                onClick={() => setDraftPhases([])}
                className="h-11 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Discard Draft
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={confirming || totalDraftTasks === 0}
                className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {confirming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Confirm Plan</span>
              </button>
            </div>
          </div>

          {/* Expandable Phase Cards */}
          <div className="space-y-4">
            {draftPhases.map((phase) => {
              const isOpen = expandedPhases[phase.id] ?? true;
              const phaseHours = phase.tasks.reduce((acc, t) => acc + (Number(t.effortHours) || 0), 0);

              return (
                <div
                  key={phase.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                >
                  {/* Phase Header */}
                  <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-200 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPhases((prev) => ({ ...prev, [phase.id]: !isOpen }))
                      }
                      aria-label={isOpen ? 'Collapse phase' : 'Expand phase'}
                      className="h-9 w-9 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-600 shrink-0 cursor-pointer mt-0.5"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          value={phase.name}
                          onChange={(e) => updatePhaseField(phase.id, 'name', e.target.value)}
                          aria-label="Phase name"
                          className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                          {phase.tasks.length} tasks · {phaseHours}h
                        </span>
                      </div>
                      <input
                        type="text"
                        value={phase.description}
                        onChange={(e) => updatePhaseField(phase.id, 'description', e.target.value)}
                        aria-label="Phase description"
                        placeholder="Phase description"
                        className="w-full bg-transparent text-xs text-slate-600 focus:bg-white focus:border focus:border-slate-200 rounded-lg px-2 py-1 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Phase Tasks */}
                  {isOpen && (
                    <div className="divide-y divide-slate-100">
                      {phase.tasks.map((task) => (
                        <div key={task.id} className="p-4 sm:p-5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <span className="font-mono text-xs font-semibold text-blue-700 shrink-0">
                              {task.taskCode}
                            </span>
                            <input
                              type="text"
                              value={task.title}
                              onChange={(e) =>
                                updateTaskField(phase.id, task.id, 'title', e.target.value)
                              }
                              aria-label="Task title"
                              className="flex-1 h-10 px-3 rounded-lg border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={task.priority}
                                onChange={(e) =>
                                  updateTaskField(
                                    phase.id,
                                    task.id,
                                    'priority',
                                    e.target.value as TaskPriority,
                                  )
                                }
                                aria-label="Task priority"
                                className="h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-blue-600"
                              >
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                              </select>

                              <div className="relative w-20">
                                <Clock className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="number"
                                  min={1}
                                  max={40}
                                  value={task.effortHours}
                                  onChange={(e) =>
                                    updateTaskField(
                                      phase.id,
                                      task.id,
                                      'effortHours',
                                      Math.max(1, Number(e.target.value) || 1),
                                    )
                                  }
                                  aria-label="Estimated hours"
                                  className="w-full h-10 pl-7 pr-2 rounded-lg border border-slate-200 text-xs font-mono tabular-nums text-slate-800 focus:outline-none focus:border-blue-600"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => removeTask(phase.id, task.id)}
                                aria-label={`Remove ${task.taskCode}`}
                                className="h-10 w-10 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={task.description}
                            onChange={(e) =>
                              updateTaskField(phase.id, task.id, 'description', e.target.value)
                            }
                            aria-label="Task description"
                            className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-blue-600"
                          />

                          {task.dependencies.length > 0 && (
                            <p className="text-xs text-slate-500">
                              Depends on: {task.dependencies.join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}

                      <div className="px-4 py-3 bg-slate-50/50">
                        <button
                          type="button"
                          onClick={() => addTaskToPhase(phase.id)}
                          className="h-9 px-3 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add task to this phase</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
