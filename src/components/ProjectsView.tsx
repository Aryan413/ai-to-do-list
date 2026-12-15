import React, { useState } from 'react';
import {
  ArrowUpRight,
  FolderKanban,
  GitBranch,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  Project,
  ProjectMember,
  ProjectPhase,
  ProjectTask,
  UserProfile,
} from '../types';
import { computeProjectProgress, formatRelativeTime } from '../data/store';

interface ProjectsViewProps {
  currentUser: UserProfile;
  projects: Project[];
  projectMembers: ProjectMember[];
  phases: ProjectPhase[];
  tasks: ProjectTask[];
  openCreateModalSignal: boolean;
  onCloseCreateModalSignal: () => void;
  onCreateProject: (input: {
    title: string;
    description: string;
    ideaSynopsis: string;
    repositoryOwner: string;
    repositoryName: string;
    includeAllTeam: boolean;
  }) => Promise<string> | string;
  onOpenProject: (projectId: string, subTab?: 'overview' | 'roadmap' | 'tasks') => void;
}

export function ProjectsView({
  currentUser,
  projects,
  projectMembers,
  phases,
  tasks,
  openCreateModalSignal,
  onCloseCreateModalSignal,
  onCreateProject,
  onOpenProject,
}: ProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ideaSynopsis, setIdeaSynopsis] = useState('');
  const [repoInput, setRepoInput] = useState('student-team-five/');
  const [includeAllTeam, setIncludeAllTeam] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const isCreateOpen = showCreate || openCreateModalSignal;
  const closeCreate = () => {
    setShowCreate(false);
    onCloseCreateModalSignal();
    setFormError(null);
  };

  const filteredProjects = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      `${p.repositoryOwner}/${p.repositoryName}`.toLowerCase().includes(q)
    );
  });

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 3) {
      setFormError('Project title must be at least 3 characters.');
      return;
    }
    const cleanRepo = repoInput.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    const [ownerPart = '', namePart = ''] = cleanRepo.split('/');

    try {
      const newProjectId = await onCreateProject({
        title: title.trim(),
        description: description.trim(),
        ideaSynopsis: ideaSynopsis.trim(),
        repositoryOwner: ownerPart.trim(),
        repositoryName: namePart.trim(),
        includeAllTeam,
      });

      setTitle('');
      setDescription('');
      setIdeaSynopsis('');
      setRepoInput('student-team-five/');
      closeCreate();
      onOpenProject(newProjectId, 'roadmap');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create project.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Projects</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Authorized workspaces with AI roadmaps, assigned tasks, and linked repositories
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          {currentUser.role === 'leader' && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="h-11 px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <FolderKanban className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {search ? 'No matching projects' : 'No projects yet'}
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {search
              ? 'Try a different keyword or clear the search filter.'
              : 'Create a project, enter an idea or upload a proposal, and generate an AI development roadmap.'}
          </p>
          {currentUser.role === 'leader' && !search && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="mt-5 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredProjects.map((project) => {
            const progress = computeProjectProgress(project.id, phases, tasks);
            const memberCount = projectMembers.filter((m) => m.projectId === project.id).length;
            const hasRepo = Boolean(project.repositoryOwner && project.repositoryName);

            return (
              <div
                key={project.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        Updated {formatRelativeTime(project.updatedAt)} · {memberCount}{' '}
                        {memberCount === 1 ? 'member' : 'members'}
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-slate-900 leading-snug">
                        {project.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.id, 'overview')}
                      aria-label={`Open ${project.title}`}
                      className="h-10 w-10 rounded-xl bg-slate-100 hover:bg-[#0B132B] hover:text-white text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="mt-2.5 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                    {project.description || project.ideaSynopsis || 'No project description provided yet.'}
                  </p>

                  {hasRepo && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-600 font-mono">
                      <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {project.repositoryOwner}/{project.repositoryName}
                      </span>
                    </div>
                  )}

                  {/* Progress Strip */}
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-600 font-medium">
                        Completion ({progress.completedTasks}/{progress.totalTasks} tasks)
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {progress.progressPercent}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${progress.progressPercent}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{progress.inProgressTasks} active</span>
                      <span aria-hidden="true">·</span>
                      <span>{progress.reviewTasks} in review</span>
                      {progress.overdueTasks > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-600 font-semibold">
                            {progress.overdueTasks} overdue
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenProject(project.id, 'roadmap')}
                    className="h-10 px-3.5 rounded-xl text-xs font-semibold text-blue-700 hover:bg-blue-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>AI Roadmap</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProject(project.id, 'overview')}
                    className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Open Dashboard</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-title"
        >
          <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 id="create-project-title" className="text-lg font-bold text-slate-900">
                  Create New Project
                </h2>
                <p className="text-xs text-slate-500">
                  Add your idea or synopsis, then generate an AI roadmap right away
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreate}
                aria-label="Close modal"
                className="h-10 w-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreate} className="overflow-y-auto p-5 sm:p-6 space-y-4">
              {formError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="proj-title" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Project title
                </label>
                <input
                  id="proj-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Smart Health Triage Assistant"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="proj-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Short description
                </label>
                <input
                  id="proj-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="One-line summary of the problem and users"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="proj-idea" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Project idea / synopsis (used for AI roadmap planning)
                </label>
                <textarea
                  id="proj-idea"
                  rows={4}
                  value={ideaSynopsis}
                  onChange={(e) => setIdeaSynopsis(e.target.value)}
                  placeholder="Describe the core modules, target users, tech stack, integrations, and deliverables..."
                  className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="proj-repo" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Linked GitHub repository (owner/repo)
                </label>
                <div className="relative">
                  <GitBranch className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="proj-repo"
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="student-team-five/project-repo"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAllTeam}
                  onChange={(e) => setIncludeAllTeam(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-blue-600" />
                    <span>Add all five team members automatically</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    You can adjust membership anytime inside the project Team tab.
                  </p>
                </div>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeCreate}
                  className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Create & Plan Roadmap
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
