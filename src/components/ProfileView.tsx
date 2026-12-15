import { Bell, LogOut, RotateCcw, ShieldCheck, Users } from 'lucide-react';
import type { ProjectTask, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  currentUser: UserProfile;
  allProfiles: UserProfile[];
  tasks: ProjectTask[];
  unreadNotifications: number;
  onSwitchUser: (userId: string) => void;
  onOpenNotifications: () => void;
  onResetWorkspace: () => void;
  onLogout: () => void;
}

export function ProfileView({
  currentUser,
  allProfiles,
  tasks,
  unreadNotifications,
  onSwitchUser,
  onOpenNotifications,
  onResetWorkspace,
  onLogout,
}: ProfileViewProps) {
  const myAssigned = tasks.filter((t) => !t.isDraft && t.assignedTo === currentUser.id);
  const myCompleted = myAssigned.filter((t) => t.status === 'completed');

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Profile & Account</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage your account role, notifications, and workspace session
        </p>
      </div>

      {/* User Identity Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
        <div className="flex items-center gap-4">
          <Avatar name={currentUser.displayName} color={currentUser.avatarColor} size="lg" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">{currentUser.displayName}</h2>
            <p className="text-sm text-slate-600">{currentUser.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              {currentUser.role === 'leader' ? 'Team Leader' : 'Team Member'} ·{' '}
              {currentUser.specialty} · <span className="font-mono">@{currentUser.githubHandle}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5 font-mono tabular-nums border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100">
          <div>
            <p className="text-xs font-sans text-slate-500">Assigned</p>
            <p className="text-lg font-bold text-slate-900">{myAssigned.length}</p>
          </div>
          <div>
            <p className="text-xs font-sans text-slate-500">Completed</p>
            <p className="text-lg font-bold text-emerald-700">{myCompleted.length}</p>
          </div>
        </div>
      </section>

      {/* Permissions Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          <span>Active Role Permissions</span>
        </div>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          {currentUser.role === 'leader'
            ? 'As a Team Leader, you can create projects, generate and edit AI roadmaps, confirm draft plans, add or remove team members, assign tasks with deadlines, and approve Completed work.'
            : 'As a Team Member, you can view authorized projects, manage your assigned tasks, move tasks from Not Started to In Progress or Submitted for Review, push linked GitHub commits, and query project documents.'}
        </p>
      </section>

      {/* Switch Active Team Member (For Testing Role Boundaries) */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Users className="h-4 w-4 text-blue-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Switch Team Member Account</h3>
            <p className="text-xs text-slate-500">
              Preview Team Leader vs. Team Member permissions across the five-member squad
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {allProfiles.map((member) => {
            const isCurrent = member.id === currentUser.id;
            return (
              <div
                key={member.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={member.displayName} color={member.avatarColor} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {member.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {member.role === 'leader' ? 'Team Leader' : 'Team Member'} · {member.email}
                    </p>
                  </div>
                </div>
                {isCurrent ? (
                  <span className="text-xs font-semibold text-emerald-700 shrink-0">Active</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSwitchUser(member.id)}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                  >
                    Switch
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Utilities & Session Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={onOpenNotifications}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-slate-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">In-App Notifications</p>
              <p className="text-xs text-slate-500">
                {unreadNotifications} unread alerts for deadlines, commits, and reviews
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-blue-600">Open</span>
        </button>

        <button
          type="button"
          onClick={onResetWorkspace}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <RotateCcw className="h-4 w-4 text-slate-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Reset Sample Workspace</p>
              <p className="text-xs text-slate-500">
                Restore the initial five-member capstone project, tasks, and scope document
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-slate-600">Reset</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-red-50/60 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <LogOut className="h-4 w-4 text-red-600" />
            <div>
              <p className="text-sm font-semibold text-red-600">Sign Out</p>
              <p className="text-xs text-slate-500">Return to the login screen</p>
            </div>
          </div>
        </button>
      </section>
    </div>
  );
}
