import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckSquare,
  FolderKanban,
  Home,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  User,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import type { MainTab, Profile, ProjectTask } from './types';
import { supabase } from './lib/supabase';
import {
  type WorkspaceData,
  ensureProfile,
  fetchWorkspaceData,
  subscribeWorkspaceRealtime,
} from './lib/supabaseService';
import { AuthFlow } from './components/AuthFlow';
import { Avatar } from './components/Avatar';
import { HomeDashboard } from './components/HomeDashboard';
import { ProjectsView } from './components/ProjectsView';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { MyTasksView } from './components/MyTasksView';
import { ActivityView } from './components/ActivityView';
import { ProfileView } from './components/ProfileView';
import { TaskDetailModal } from './components/TaskDetailModal';

const EMPTY_WORKSPACE: WorkspaceData = {
  profiles: [],
  projects: [],
  projectMembers: [],
  phases: [],
  tasks: [],
  commits: [],
  activities: [],
  progressByProject: {},
};

const NAV_ITEMS: Array<{ id: MainTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceData>(EMPTY_WORKSPACE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const realtimeTimerRef = useRef<number | null>(null);

  const refreshWorkspace = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await fetchWorkspaceData();
      setWorkspace(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    }
  }, []);

  // Listen to Supabase Auth session lifecycle (keep callback synchronous per supabase-js v2 best practice)
  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load profile and workspace data once the authenticated session is committed
  useEffect(() => {
    let mounted = true;

    if (!session?.user) {
      setCurrentUser(null);
      setWorkspace(EMPTY_WORKSPACE);
      setActiveProjectId(null);
      setSelectedTaskId(null);
      setLoadError(null);
      return;
    }

    const loadUserWorkspace = async () => {
      setLoadingWorkspace(true);
      try {
        const profile = await ensureProfile(session.user);
        if (!mounted) return;
        setCurrentUser(profile);
        await refreshWorkspace();
      } catch (err) {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load your account.');
      } finally {
        if (mounted) {
          setLoadingWorkspace(false);
        }
      }
    };

    void loadUserWorkspace();

    return () => {
      mounted = false;
    };
  }, [session?.user?.id, session?.access_token, refreshWorkspace]);

  // Subscribe to Supabase Realtime on tasks, task_activity, and github_commits
  useEffect(() => {
    if (!session?.user) return;

    const unsubscribe = subscribeWorkspaceRealtime(() => {
      if (realtimeTimerRef.current) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(() => {
        void refreshWorkspace();
      }, 250);
    });

    return () => {
      if (realtimeTimerRef.current) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      unsubscribe();
    };
  }, [session?.user, refreshWorkspace]);

  const handleUnauthorized = useCallback(() => {
    setAuthNotice('Your session expired or was rejected (401). Please sign in again.');
    void supabase.auth.signOut();
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthNotice(null);
    await supabase.auth.signOut();
  }, []);

  const handleProfileUpdated = useCallback(async () => {
    if (!session?.user) return;
    const profile = await ensureProfile(session.user);
    setCurrentUser(profile);
    await refreshWorkspace();
  }, [session, refreshWorkspace]);

  if (!authReady || (session?.user && !currentUser)) {
    return (
      <div className="min-h-screen bg-[#0B132B] flex flex-col items-center justify-center text-white gap-3">
        <div className="h-12 w-12 rounded-2xl bg-[#2563EB] flex items-center justify-center">
          <Layers className="h-6 w-6 text-white" />
        </div>
        <p className="text-base font-bold tracking-tight">TeamFlow AI</p>
        <Loader2 className="h-4 w-4 animate-spin text-blue-300" />
      </div>
    );
  }

  if (!session || !currentUser) {
    return (
      <AuthFlow
        authNotice={authNotice}
        onDismissNotice={() => setAuthNotice(null)}
      />
    );
  }

  const activeProject = activeProjectId
    ? workspace.projects.find((p) => p.project_id === activeProjectId) ?? null
    : null;

  const selectedTask: ProjectTask | null = selectedTaskId
    ? workspace.tasks.find((t) => t.task_id === selectedTaskId) ?? null
    : null;

  const openProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setActiveTab('projects');
  };

  const navigateMainTab = (tab: MainTab) => {
    setActiveTab(tab);
    if (tab !== 'projects') {
      setActiveProjectId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B132B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0B132B] text-white">
        <div className="px-6 py-5 flex items-center gap-3 border-b border-white/10">
          <div className="h-9 w-9 rounded-xl bg-[#2563EB] flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <span className="text-base font-bold tracking-tight block leading-none">
              TeamFlow AI
            </span>
            <span className="text-[11px] text-slate-400">Team Workspace</span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateMainTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 px-2 py-1.5">
            <Avatar name={currentUser.display_name} seed={currentUser.user_id} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">
                {currentUser.display_name}
              </p>
              <p className="text-xs text-slate-400 truncate">{currentUser.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="h-8 w-8 rounded-lg bg-[#2563EB] flex items-center justify-center">
              <Layers className="h-4 w-4 text-white" />
            </div>
            <span className="text-sm font-bold tracking-tight text-[#0B132B]">TeamFlow AI</span>
          </div>

          <div className="hidden lg:block text-sm font-semibold text-slate-500">
            {activeProject ? activeProject.title : NAV_ITEMS.find((i) => i.id === activeTab)?.label}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              disabled={loadingWorkspace}
              aria-label="Refresh workspace"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingWorkspace ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => navigateMainTab('profile')}
              className="lg:hidden cursor-pointer"
              aria-label="Open profile"
            >
              <Avatar name={currentUser.display_name} seed={currentUser.user_id} size="sm" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {loadError && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={() => void refreshWorkspace()}
                className="text-xs font-semibold text-red-700 underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {loadingWorkspace && workspace.projects.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-6 w-6 animate-spin text-[#2563EB]" />
              <p className="text-sm">Loading your projects from Supabase...</p>
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeDashboard
                  currentUser={currentUser}
                  projects={workspace.projects}
                  tasks={workspace.tasks}
                  activities={workspace.activities}
                  profiles={workspace.profiles}
                  progressByProject={workspace.progressByProject}
                  onOpenProject={openProject}
                  onSelectTask={(task) => setSelectedTaskId(task.task_id)}
                  onGoToProjects={() => {
                    setActiveProjectId(null);
                    setActiveTab('projects');
                  }}
                  onGoToActivity={() => navigateMainTab('activity')}
                />
              )}

              {activeTab === 'projects' && !activeProject && (
                <ProjectsView
                  currentUser={currentUser}
                  projects={workspace.projects}
                  projectMembers={workspace.projectMembers}
                  progressByProject={workspace.progressByProject}
                  onOpenProject={openProject}
                  onRefresh={refreshWorkspace}
                />
              )}

              {activeTab === 'projects' && activeProject && (
                <ProjectWorkspace
                  project={activeProject}
                  currentUser={currentUser}
                  profiles={workspace.profiles}
                  projectMembers={workspace.projectMembers}
                  phases={workspace.phases}
                  tasks={workspace.tasks}
                  commits={workspace.commits}
                  activities={workspace.activities}
                  progress={
                    workspace.progressByProject[activeProject.project_id] ?? {
                      project_id: activeProject.project_id,
                      total: 0,
                      completed: 0,
                      percent: 0,
                    }
                  }
                  onBack={() => setActiveProjectId(null)}
                  onSelectTask={(task) => setSelectedTaskId(task.task_id)}
                  onRefresh={refreshWorkspace}
                  onUnauthorized={handleUnauthorized}
                />
              )}

              {activeTab === 'my-tasks' && (
                <MyTasksView
                  currentUser={currentUser}
                  projects={workspace.projects}
                  tasks={workspace.tasks}
                  onSelectTask={(task) => setSelectedTaskId(task.task_id)}
                  onRefresh={refreshWorkspace}
                />
              )}

              {activeTab === 'activity' && (
                <ActivityView
                  projects={workspace.projects}
                  tasks={workspace.tasks}
                  activities={workspace.activities}
                  profiles={workspace.profiles}
                  onSelectTask={(task) => setSelectedTaskId(task.task_id)}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileView
                  currentUser={currentUser}
                  projects={workspace.projects}
                  projectMembers={workspace.projectMembers}
                  onSignOut={handleSignOut}
                  onProfileUpdated={handleProfileUpdated}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateMainTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#2563EB]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Task Detail Modal */}
      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          project={workspace.projects.find((p) => p.project_id === selectedTask.project_id)}
          currentUser={currentUser}
          profiles={workspace.profiles}
          projectMembers={workspace.projectMembers}
          phases={workspace.phases}
          commits={workspace.commits}
          onClose={() => setSelectedTaskId(null)}
          onRefresh={refreshWorkspace}
        />
      )}
    </div>
  );
}
