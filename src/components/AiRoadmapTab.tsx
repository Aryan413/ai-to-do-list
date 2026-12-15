import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Project, ProjectPhase, ProjectTask, TaskPriority } from '../types';
import {
  ApiError,
  callN8nEndpoint,
  createDraftPhase,
  createTask,
  deleteTask,
  discardDraftPlan,
  fetchDraftPlan,
  updatePhaseName,
  updateProject,
  updateTask,
} from '../lib/supabaseService';

interface AiRoadmapTabProps {
  project: Project;
  isOwner: boolean;
  onUnauthorized: () => void;
  onPlanConfirmed: () => Promise<void>;
}

export function AiRoadmapTab({
  project,
  isOwner,
  onUnauthorized,
  onPlanConfirmed,
}: AiRoadmapTabProps) {
  const [ideaText, setIdeaText] = useState(project.idea_text ?? '');
  const [draftPhases, setDraftPhases] = useState<ProjectPhase[]>([]);
  const [draftTasks, setDraftTasks] = useState<ProjectTask[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setIdeaText(project.idea_text ?? '');
  }, [project.project_id, project.idea_text]);

  const loadDrafts = useCallback(async () => {
    setLoadingDrafts(true);
    try {
      const { phases, tasks } = await fetchDraftPlan(project.project_id);
      setDraftPhases(phases);
      setDraftTasks(tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load draft plan.');
    } finally {
      setLoadingDrafts(false);
    }
  }, [project.project_id]);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  const handleGeneratePlan = async () => {
    setError(null);
    setSuccessMessage(null);

    const trimmedIdea = ideaText.trim();
    if (!trimmedIdea) {
      setError('Enter your project idea or synopsis before generating a roadmap.');
      return;
    }

    setGenerating(true);
    try {
      // Save latest synopsis to the project row if owner
      if (isOwner && trimmedIdea !== (project.idea_text ?? '')) {
        await updateProject(project.project_id, { idea_text: trimmedIdea });
      }

      await callN8nEndpoint(
        'generate-plan',
        {
          project_id: project.project_id,
          idea_text: trimmedIdea,
        },
        onUnauthorized,
      );

      // Load newly inserted is_draft = true rows from Supabase into the review screen
      await loadDrafts();
      setSuccessMessage(
        'Draft roadmap generated. Review or edit any phase or task below, then confirm to publish.',
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to generate AI plan.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmPlan = async () => {
    setError(null);
    setSuccessMessage(null);
    setConfirming(true);
    try {
      await callN8nEndpoint(
        'confirm-plan',
        {
          project_id: project.project_id,
        },
        onUnauthorized,
      );
      setDraftPhases([]);
      setDraftTasks([]);
      setSuccessMessage('Roadmap confirmed. Tasks are now active in your project board.');
      await onPlanConfirmed();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to confirm plan.');
      }
    } finally {
      setConfirming(false);
    }
  };

  const handleDiscardDrafts = async () => {
    setError(null);
    setSuccessMessage(null);
    setSavingId('discard');
    try {
      await discardDraftPlan(project.project_id);
      setDraftPhases([]);
      setDraftTasks([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discard draft plan.');
    } finally {
      setSavingId(null);
    }
  };

  const handlePhaseNameBlur = async (phase: ProjectPhase, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === phase.phase_name) return;
    setSavingId(phase.phase_id);
    try {
      await updatePhaseName(phase.phase_id, trimmed);
      setDraftPhases((prev) =>
        prev.map((p) => (p.phase_id === phase.phase_id ? { ...p, phase_name: trimmed } : p)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update phase name.');
    } finally {
      setSavingId(null);
    }
  };

  const handleTaskFieldSave = async (
    task: ProjectTask,
    updates: Partial<Pick<ProjectTask, 'title' | 'description' | 'priority' | 'estimated_effort'>>,
  ) => {
    setSavingId(task.task_id);
    setDraftTasks((prev) =>
      prev.map((t) => (t.task_id === task.task_id ? { ...t, ...updates } : t)),
    );
    try {
      await updateTask(task.task_id, updates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft task changes.');
      await loadDrafts();
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteDraftTask = async (taskId: string) => {
    setSavingId(taskId);
    try {
      await deleteTask(taskId);
      setDraftTasks((prev) => prev.filter((t) => t.task_id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove draft task.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddDraftPhase = async () => {
    setError(null);
    setSavingId('add-phase');
    try {
      const nextOrder =
        draftPhases.reduce((max, p) => Math.max(max, p.phase_order), 0) + 1;
      const created = await createDraftPhase(
        project.project_id,
        `Phase ${nextOrder}`,
        nextOrder,
      );
      setDraftPhases((prev) => [...prev, created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add draft phase.');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddDraftTask = async (phaseId: string) => {
    setError(null);
    setSavingId(`add-task-${phaseId}`);
    try {
      const nextNum = draftTasks.length + 1;
      const code = `TASK-${String(nextNum).padStart(2, '0')}`;
      const created = await createTask({
        project_id: project.project_id,
        phase_id: phaseId,
        task_code: code,
        title: 'New draft task',
        description: null,
        assigned_to: null,
        priority: 'medium',
        due_date: null,
        estimated_effort: 2,
        task_order: nextNum,
        is_draft: true,
      });
      setDraftTasks((prev) => [...prev, created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add draft task.');
    } finally {
      setSavingId(null);
    }
  };

  const hasDraft = draftPhases.length > 0 || draftTasks.length > 0;

  return (
    <div className="space-y-6">
      {/* Idea Input Card (Text Input Only) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0B132B]">AI Project Planner</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Describe your project scope and deliverables in plain text. Generating a plan can take
              up to 30 seconds.
            </p>
          </div>
          {!isOwner && (
            <span className="text-xs font-medium text-slate-500">
              Only the project owner can edit and confirm plans
            </span>
          )}
        </div>

        <label
          htmlFor="project-idea-input"
          className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
        >
          Project Idea & Synopsis
        </label>
        <textarea
          id="project-idea-input"
          rows={5}
          value={ideaText}
          disabled={generating}
          onChange={(e) => setIdeaText(e.target.value)}
          placeholder="Describe your application goals, modules, user roles, tech stack, and milestones..."
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 disabled:bg-slate-50"
        />

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={generating || confirming}
            onClick={handleGeneratePlan}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating Roadmap (up to 30s)...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {hasDraft ? 'Regenerate AI Plan' : 'Generate AI Roadmap'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loadingDrafts || generating}
            onClick={() => void loadDrafts()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingDrafts ? 'animate-spin' : ''}`} />
            Reload Drafts
          </button>
        </div>

        {generating && (
          <div className="mt-4 rounded-xl bg-blue-50 border border-blue-200 px-4 py-3.5 flex items-center gap-3 text-sm text-blue-950">
            <Loader2 className="h-4 w-4 text-[#2563EB] animate-spin shrink-0" />
            <div>
              <p className="font-semibold">Generating phases and tasks via n8n...</p>
              <p className="text-xs text-blue-800 mt-0.5">
                Please keep this tab open. This typically finishes within 10–30 seconds.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Draft Plan Review Screen (exclusively displays is_draft = true rows) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-[#0B132B]">Draft Plan Review</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Draft phases and tasks stay hidden from the rest of the workspace until you confirm
              the plan.
            </p>
          </div>

          {hasDraft && (
            <div className="flex flex-wrap items-center gap-2">
              {isOwner && (
                <button
                  type="button"
                  disabled={savingId === 'add-phase' || confirming}
                  onClick={handleAddDraftPhase}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Phase
                </button>
              )}

              {isOwner && (
                <button
                  type="button"
                  disabled={savingId === 'discard' || confirming}
                  onClick={handleDiscardDrafts}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Discard Draft
                </button>
              )}

              <button
                type="button"
                disabled={confirming || generating}
                onClick={handleConfirmPlan}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1A274A] disabled:opacity-60 cursor-pointer"
              >
                {confirming ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Confirming...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm Plan
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {loadingDrafts ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
            Loading draft roadmap...
          </div>
        ) : !hasDraft ? (
          <div className="py-10 text-center">
            <Sparkles className="h-7 w-7 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-700">No draft plan pending review</p>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              Enter your project synopsis above and click &ldquo;Generate AI Roadmap&rdquo; to
              create draft phases and numbered tasks here.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {draftPhases.map((phase, idx) => {
              const phaseTasks = draftTasks.filter((t) => t.phase_id === phase.phase_id);
              return (
                <div
                  key={phase.phase_id}
                  className="rounded-xl border border-slate-200 overflow-hidden"
                >
                  <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <span className="text-xs font-mono font-bold text-[#2563EB] shrink-0">
                        P{idx + 1}
                      </span>
                      <input
                        type="text"
                        defaultValue={phase.phase_name}
                        disabled={!isOwner}
                        onBlur={(e) => void handlePhaseNameBlur(phase, e.target.value)}
                        className="w-full bg-transparent text-sm font-bold text-[#0B132B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 rounded px-1.5 py-0.5"
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-500 tabular-nums">
                        {phaseTasks.length} {phaseTasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => void handleAddDraftTask(phase.phase_id)}
                          disabled={savingId === `add-task-${phase.phase_id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          Task
                        </button>
                      )}
                    </div>
                  </div>

                  {phaseTasks.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-slate-500">
                      No draft tasks in this phase.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {phaseTasks.map((task) => (
                        <div key={task.task_id} className="p-4 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <span className="font-mono text-xs font-bold text-[#2563EB] shrink-0">
                              {task.task_code}
                            </span>
                            <input
                              type="text"
                              defaultValue={task.title}
                              disabled={!isOwner}
                              onBlur={(e) => {
                                const val = e.target.value.trim();
                                if (val && val !== task.title) {
                                  void handleTaskFieldSave(task, { title: val });
                                }
                              }}
                              className="flex-1 rounded-lg border border-transparent hover:border-slate-200 focus:border-[#2563EB] bg-transparent px-2 py-1 text-sm font-semibold text-[#0B132B] focus:bg-white focus:outline-none"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={task.priority}
                                disabled={!isOwner}
                                onChange={(e) =>
                                  void handleTaskFieldSave(task, {
                                    priority: e.target.value as TaskPriority,
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
                              >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                              </select>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={500}
                                  defaultValue={task.estimated_effort ?? ''}
                                  disabled={!isOwner}
                                  placeholder="hrs"
                                  onBlur={(e) => {
                                    const num = e.target.value === '' ? null : Number(e.target.value);
                                    if (num !== task.estimated_effort) {
                                      void handleTaskFieldSave(task, { estimated_effort: num });
                                    }
                                  }}
                                  className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs tabular-nums text-slate-700 focus:border-[#2563EB] focus:outline-none"
                                />
                                <span className="text-xs text-slate-400">h</span>
                              </div>
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDraftTask(task.task_id)}
                                  disabled={savingId === task.task_id}
                                  aria-label="Delete draft task"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            defaultValue={task.description ?? ''}
                            disabled={!isOwner}
                            placeholder="Task description..."
                            onBlur={(e) => {
                              const val = e.target.value.trim() || null;
                              if (val !== (task.description ?? null)) {
                                void handleTaskFieldSave(task, { description: val });
                              }
                            }}
                            className="w-full rounded-lg border border-transparent hover:border-slate-200 focus:border-[#2563EB] bg-transparent px-2 py-1 text-xs text-slate-600 focus:bg-white focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Unphased draft tasks if backend returned tasks with null phase_id */}
            {draftTasks.some((t) => !t.phase_id) && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                  <span className="text-sm font-bold text-[#0B132B]">Unassigned Phase Tasks</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {draftTasks
                    .filter((t) => !t.phase_id)
                    .map((task) => (
                      <div key={task.task_id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-xs font-bold text-[#2563EB]">
                            {task.task_code}
                          </span>
                          <p className="text-sm font-semibold text-[#0B132B]">{task.title}</p>
                        </div>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDraftTask(task.task_id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
