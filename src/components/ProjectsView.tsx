import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  FolderKanban,
  GitBranch,
  Loader2,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import type { Profile, Project, ProjectMember, ProjectProgressRow } from '../types';
import { createProject } from '../lib/supabaseService';

interface ProjectsViewProps {
  currentUser: Profile;
  projects: Project[];
  projectMembers: ProjectMember[];
  progressByProject: Record<string, ProjectProgressRow>;
  onOpenProject: (projectId: string) => void;
  onRefresh: () => Promise<void>;
}

export function ProjectsView({
  currentUser,
  projects,
  projectMembers,
  progressByProject,
  onOpenProject,
  onRefresh,
}: ProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [ideaText, setIdeaText] = useState('');
  const [repoOwner, setRepoOwner] = useState('');
  const [repoName, setRepoName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      (p.description ?? '').toLowerCase().includes(q) ||
      (p.repository_name ?? '').toLowerCase().includes(q)
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Project title is required.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createProject({
        owner_id: currentUser.user_id,
        title: title.trim(),
        description: description.trim(),
        idea_text: ideaText.trim(),
        repository_owner: repoOwner.trim(),
        repository_name: repoName.trim(),
      });
      setTitle('');
      setDescription('');
      setIdeaText('');
      setRepoOwner('');
      setRepoName('');
      setShowCreateModal(false);
      await onRefresh();
      onOpenProject(created.project_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Workspace Projects
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mt-1">
            Projects
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Select a project to generate AI roadmaps, manage tasks, and track commits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowCreateModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Create Project
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects by title or repository..."
          className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
        />
      </div>

      {/* Project Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <FolderKanban className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-base font-semibold text-[#0B132B]">
            {projects.length === 0 ? 'No projects found' : 'No matching projects'}
          </p>
          <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">
            {projects.length === 0
              ? 'Create a project with your title, description, and idea synopsis to get started.'
              : 'Try a different search keyword.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((project) => {
            const members = projectMembers.filter((m) => m.project_id === project.project_id);
            const myMembership = members.find((m) => m.user_id === currentUser.user_id);
            const isOwner =
              project.owner_id === currentUser.user_id || myMembership?.role === 'owner';
            const prog = progressByProject[project.project_id] ?? {
              project_id: project.project_id,
              total: 0,
              completed: 0,
              percent: 0,
            };

            return (
              <div
                key={project.project_id}
                onClick={() => onOpenProject(project.project_id)}
                className="group bg-white rounded-2xl border border-slate-200 p-5 hover:border-[#2563EB]/60 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {isOwner ? 'Owner' : 'Member'}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-[#2563EB] transition-colors" />
                  </div>

                  <h3 className="mt-2 text-lg font-bold text-[#0B132B] tracking-tight group-hover:text-[#2563EB] transition-colors">
                    {project.title}
                  </h3>

                  {project.description && (
                    <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">
                      {project.description}
                    </p>
                  )}

                  {project.repository_owner && project.repository_name && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 font-mono truncate">
                      <GitBranch className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {project.repository_owner}/{project.repository_name}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 tabular-nums">
                      {prog.completed} / {prog.total} tasks completed
                    </span>
                    <span className="font-bold text-[#0B132B] tabular-nums">{prog.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, prog.percent))}%` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {members.length} {members.length === 1 ? 'member' : 'members'}
                    </span>
                    <span className="font-medium text-[#2563EB]">Open workspace</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B132B]">Create New Project</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Smart Campus Issue Tracker"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of what the team is building."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Project Idea / Synopsis
                </label>
                <textarea
                  rows={4}
                  value={ideaText}
                  onChange={(e) => setIdeaText(e.target.value)}
                  placeholder="Describe features, user roles, tech stack, and deliverables. Used as input for AI roadmap generation."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    GitHub Owner
                  </label>
                  <input
                    type="text"
                    value={repoOwner}
                    onChange={(e) => setRepoOwner(e.target.value)}
                    placeholder="team-org"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Repository Name
                  </label>
                  <input
                    type="text"
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="project-repo"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
