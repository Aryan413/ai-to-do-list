import React, { useState } from 'react';
import { CheckCircle2, FolderKanban, Loader2, LogOut } from 'lucide-react';
import type { Profile, Project, ProjectMember } from '../types';
import { supabase } from '../lib/supabase';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  currentUser: Profile;
  projects: Project[];
  projectMembers: ProjectMember[];
  onSignOut: () => Promise<void>;
  onProfileUpdated: () => Promise<void>;
}

export function ProfileView({
  currentUser,
  projects,
  projectMembers,
  onSignOut,
  onProfileUpdated,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(currentUser.display_name);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ display_name: trimmed })
        .eq('user_id', currentUser.user_id);

      if (updateError) throw new Error(updateError.message);
      setSavedNotice('Profile updated.');
      await onProfileUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">Account</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B132B] tracking-tight mt-1">
          Profile & Access
        </h1>
      </div>

      {/* User Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <Avatar name={currentUser.display_name} seed={currentUser.user_id} size="lg" />
            <div>
              <h2 className="text-lg font-bold text-[#0B132B]">{currentUser.display_name}</h2>
              <p className="text-sm text-slate-500">{currentUser.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer self-start sm:self-auto"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleUpdateName} className="mt-5 space-y-4 max-w-md">
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}
          {savedNotice && (
            <p className="text-xs text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {savedNotice}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || displayName.trim() === currentUser.display_name}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Name
          </button>
        </form>
      </section>

      {/* Project Roles */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B132B]">Project Memberships</h3>
          <span className="text-xs text-slate-500 tabular-nums">{projects.length} projects</span>
        </div>

        {projects.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-slate-400" />
            You are not a member of any projects yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {projects.map((project) => {
              const membership = projectMembers.find(
                (m) => m.project_id === project.project_id && m.user_id === currentUser.user_id,
              );
              const role =
                project.owner_id === currentUser.user_id
                  ? 'owner'
                  : membership?.role ?? 'member';

              return (
                <div
                  key={project.project_id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B132B] truncate">{project.title}</p>
                    {project.repository_owner && project.repository_name && (
                      <p className="text-xs font-mono text-slate-400 truncate">
                        {project.repository_owner}/{project.repository_name}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] shrink-0">
                    {role}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
