import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  CheckSquare,
  FolderKanban,
  Home,
  Layers,
  LogOut,
  Plus,
  User,
} from 'lucide-react';
import type {
  AppNotification,
  GeneratedDraftPhase,
  GithubCommit,
  MainTab,
  Project,
  ProjectDocument,
  ProjectPhase,
  ProjectSubTab,
  ProjectTask,
  TaskActivity,
  TaskPriority,
  UserProfile,
  UserRole,
} from './types';
import {
  createSeedWorkspace,
  loadWorkspace,
  saveWorkspace,
  SESSION_KEY,
  STATUS_META,
  type WorkspaceState,
} from './data/store';
import { getAccessToken, supabase } from './lib/supabase';
import {
  createSupabaseProject,
  ensureSupabaseProfile,
  fetchSupabaseWorkspace,
  subscribeSupabaseRealtime,
  updateSupabaseProject,
  updateSupabaseTask,
  uploadToSupabaseStorage,
} from './lib/supabaseService';
import { AuthFlow } from './components/AuthFlow';
import { Avatar } from './components/Avatar';
import { HomeDashboard } from './components/HomeDashboard';
import { ProjectsView } from './components/ProjectsView';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { MyTasksView } from './components/MyTasksView';
import { ActivityView } from './components/ActivityView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { ProfileView } from './components/ProfileView';
import { TaskDetailModal } from './components/TaskDetailModal';

const NAV_ITEMS: Array<{ id: MainTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'profile', label: 'Profile', icon: User },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [authMode, setAuthMode] = useState<'supabase' | 'local'>('local');
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectSubTab, setProjectSubTab] = useState<ProjectSubTab>('overview');
  const [openCreateProjectSignal, setOpenCreateProjectSignal] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const syncFromSupabase = useCallback(
    async (user: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => {
      try {
        const displayName =
          typeof user.user_metadata?.display_name === 'string'
            ? user.user_metadata.display_name
            : undefined;
        const roleMeta =
          user.user_metadata?.role === 'member' ? ('member' as UserRole) : ('leader' as UserRole);

        const ensuredProfile = await ensureSupabaseProfile({
          id: user.id,
          email: user.email,
          displayName,
          role: roleMeta,
        });

        const live = await fetchSupabaseWorkspace();
        const profilesWithSelf = live.profiles.some((p) => p.id === ensuredProfile.id)
          ? live.profiles
          : [ensuredProfile, ...live.profiles];

        setWorkspace((prev) => ({
          ...prev,
          profiles: profilesWithSelf,
          projects: live.projects,
          projectMembers: live.projectMembers,
          phases: live.phases,
          tasks: live.tasks,
          commits: live.commits,
          activities: live.activities,
          notifications: live.notifications,
        }));
        setAuthMode('supabase');
        setCurrentUserId(ensuredProfile.id);
      } catch (err) {
        console.error('Supabase workspace sync failed:', err);
      }
    },
    [],
  );

  // Restore active Supabase session on mount & listen for auth changes
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted && data.session?.user) {
        void syncFromSupabase(data.session.user);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        void syncFromSupabase(session.user);
      } else if (authMode === 'supabase') {
        setAuthMode('local');
        setCurrentUserId(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [syncFromSupabase, authMode]);

  // Subscribe to Supabase Realtime updates when connected to Supabase
  useEffect(() => {
    if (authMode !== 'supabase' || !currentUserId) return;
    const unsubscribe = subscribeSupabaseRealtime(() => {
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          void syncFromSupabase(data.user);
        }
      });
    });
    return unsubscribe;
  }, [authMode, currentUserId, syncFromSupabase]);

  // Persist local workspace in local preview mode
  useEffect(() => {
    if (authMode === 'local') {
      saveWorkspace(workspace);
    }
  }, [workspace, authMode]);

  // Persist session UID for local mode
  useEffect(() => {
    try {
      if (authMode === 'local' && currentUserId) {
        localStorage.setItem(SESSION_KEY, currentUserId);
      } else if (!currentUserId) {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [currentUserId, authMode]);

  const currentUser = useMemo(
    () => workspace.profiles.find((p) => p.id === currentUserId) ?? null,
    [workspace.profiles, currentUserId],
  );

  // Projects authorized for the logged-in user (owner or member)
  const authorizedProjects = useMemo(() => {
    if (!currentUser) return [];
    const memberProjectIds = new Set(
      workspace.projectMembers
        .filter((pm) => pm.userId === currentUser.id)
        .map((pm) => pm.projectId),
    );
    return workspace.projects.filter(
      (p) => p.ownerId === currentUser.id || memberProjectIds.has(p.id),
    );
  }, [workspace.projects, workspace.projectMembers, currentUser]);

  // Apply an incoming GitHub commit event idempotently
  const applyGithubCommitEvent = useCallback(
    (eventData: {
      projectId?: string;
      repoFullName?: string;
      githubSha: string;
      author: string;
      message: string;
      commitUrl: string;
      committedAt: string;
      taskCode: string | null;
    }): { ok: boolean; note: string } => {
      let resultNote = 'Commit recorded.';
      let resultOk = true;

      setWorkspace((prev) => {
        const matchedProject =
          (eventData.projectId
            ? prev.projects.find((p) => p.id === eventData.projectId)
            : null) ??
          prev.projects.find(
            (p) =>
              `${p.repositoryOwner}/${p.repositoryName}`.toLowerCase() ===
              (eventData.repoFullName ?? '').toLowerCase(),
          );

        if (!matchedProject) {
          resultOk = false;
          resultNote = 'No project matches the incoming repository name.';
          return prev;
        }

        const alreadyExists = prev.commits.some(
          (c) =>
            c.projectId === matchedProject.id &&
            c.githubSha.toLowerCase() === eventData.githubSha.toLowerCase(),
        );
        if (alreadyExists) {
          resultOk = false;
          resultNote = `Duplicate commit SHA ${eventData.githubSha.slice(0, 7)} ignored (idempotent delivery).`;
          return prev;
        }

        const matchedTask = eventData.taskCode
          ? prev.tasks.find(
              (t) =>
                t.projectId === matchedProject.id &&
                !t.isDraft &&
                t.taskCode.toUpperCase() === eventData.taskCode?.toUpperCase(),
            )
          : null;

        const newCommit: GithubCommit = {
          id: crypto.randomUUID(),
          projectId: matchedProject.id,
          taskId: matchedTask?.id ?? null,
          taskCode: matchedTask?.taskCode ?? eventData.taskCode,
          githubSha: eventData.githubSha,
          author: eventData.author,
          message: eventData.message,
          commitUrl: eventData.commitUrl,
          committedAt: eventData.committedAt,
        };

        let nextTasks = prev.tasks;
        const oldStatus = matchedTask?.status ?? null;
        let newStatus = matchedTask?.status ?? null;
        let summaryText = `Pushed commit ${eventData.githubSha.slice(0, 7)} ("${eventData.message}") with no matching task code.`;

        if (matchedTask) {
          if (matchedTask.status === 'not_started' || matchedTask.status === 'in_progress') {
            newStatus = 'submitted_for_review';
            nextTasks = prev.tasks.map((t) =>
              t.id === matchedTask.id
                ? { ...t, status: 'submitted_for_review', updatedAt: new Date().toISOString() }
                : t,
            );
            summaryText = `Pushed commit ${eventData.githubSha.slice(0, 7)} linked to ${matchedTask.taskCode} — moved from ${STATUS_META[oldStatus!].label} to Submitted for Review (leader approval required for Completed).`;
            resultNote = `Linked commit ${eventData.githubSha.slice(0, 7)} to ${matchedTask.taskCode} and moved it to Submitted for Review.`;
          } else if (matchedTask.status === 'completed') {
            summaryText = `Pushed follow-up commit ${eventData.githubSha.slice(0, 7)} linked to ${matchedTask.taskCode} (Completed status preserved).`;
            resultNote = `Linked commit ${eventData.githubSha.slice(0, 7)} to ${matchedTask.taskCode}. Completed task was not moved backwards.`;
          } else {
            summaryText = `Pushed additional commit ${eventData.githubSha.slice(0, 7)} linked to ${matchedTask.taskCode} (already Submitted for Review).`;
            resultNote = `Linked commit ${eventData.githubSha.slice(0, 7)} to ${matchedTask.taskCode} (already Submitted for Review).`;
          }
        } else {
          resultNote = `Stored commit ${eventData.githubSha.slice(0, 7)} with no matching TASK-XX identifier (no task status changed).`;
        }

        const newActivity: TaskActivity = {
          id: crypto.randomUUID(),
          projectId: matchedProject.id,
          taskId: matchedTask?.id ?? null,
          taskCode: matchedTask?.taskCode ?? eventData.taskCode,
          actorId: null,
          actorName: eventData.author,
          oldStatus,
          newStatus,
          activityType: 'github_commit',
          summary: summaryText,
          createdAt: new Date().toISOString(),
        };

        const newNotification: AppNotification = {
          id: crypto.randomUUID(),
          projectId: matchedProject.id,
          recipientId: 'all',
          title: matchedTask
            ? `GitHub Commit Linked: ${matchedTask.taskCode}`
            : 'New Repository Commit',
          body: `${eventData.author}: ${eventData.message}`,
          notificationType: 'github_commit',
          readAt: null,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          commits: [newCommit, ...prev.commits],
          tasks: nextTasks,
          activities: [newActivity, ...prev.activities],
          notifications: [newNotification, ...prev.notifications],
        };
      });

      return { ok: resultOk, note: resultNote };
    },
    [],
  );

  // Subscribe to Express SSE stream for local webhook simulator events
  useEffect(() => {
    if (!currentUser) return;
    const es = new EventSource('/api/events');
    const handleCommitEvent = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        applyGithubCommitEvent(data);
      } catch {
        // Ignore malformed event payloads
      }
    };
    es.addEventListener('github_commit', handleCommitEvent as EventListener);
    return () => {
      es.removeEventListener('github_commit', handleCommitEvent as EventListener);
      es.close();
    };
  }, [currentUser, applyGithubCommitEvent]);

  // Real Supabase Authentication handlers
  const handleLogin = async (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalized,
      password,
    });
    if (!error && data.user) {
      await syncFromSupabase(data.user);
      setActiveTab('home');
      setSelectedProjectId(null);
      return { ok: true };
    }
    return { ok: false, error: error?.message ?? 'Invalid email or password.' };
  };

  const handleQuickSignIn = (userId: string) => {
    const localSeed = loadWorkspace();
    setWorkspace(localSeed);
    setAuthMode('local');
    setCurrentUserId(userId);
    setActiveTab('home');
    setSelectedProjectId(null);
  };

  const handleRegister = async (input: {
    displayName: string;
    email: string;
    password: string;
    role: UserRole;
    specialty: string;
    githubHandle: string;
  }) => {
    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        data: {
          display_name: input.displayName,
          role: input.role,
          specialty: input.specialty,
          github_handle: input.githubHandle,
        },
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    if (data.session?.user) {
      await syncFromSupabase(data.session.user);
      setActiveTab('home');
      return { ok: true };
    }
    return {
      ok: true,
      info: 'Account created in Supabase. Confirm your email if verification is enabled, then sign in.',
    };
  };

  const handleResetPassword = async (email: string, _newPassword: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    if (error) {
      return { ok: false, error: error.message };
    }
    return {
      ok: true,
      info: 'Supabase sent password reset instructions to your email address.',
    };
  };

  const handleLogout = async () => {
    if (authMode === 'supabase') {
      await supabase.auth.signOut();
    }
    setAuthMode('local');
    setCurrentUserId(null);
    setSelectedProjectId(null);
    setActiveTab('home');
  };

  // Project mutations (Supabase when live, local state in preview mode)
  const handleCreateProject = async (input: {
    title: string;
    description: string;
    ideaSynopsis: string;
    repositoryOwner: string;
    repositoryName: string;
    includeAllTeam: boolean;
  }): Promise<string> => {
    const owner = currentUser!;
    const now = new Date().toISOString();

    if (authMode === 'supabase') {
      const created = await createSupabaseProject({
        ownerId: owner.id,
        title: input.title,
        description: input.description || input.ideaSynopsis,
        repositoryOwner: input.repositoryOwner,
        repositoryName: input.repositoryName,
      });

      if (input.includeAllTeam) {
        const others = workspace.profiles.filter((p) => p.id !== owner.id).slice(0, 4);
        if (others.length > 0) {
          await supabase.from('project_members').upsert(
            others.map((m) => ({
              project_id: created.id,
              user_id: m.id,
              role: 'member',
            })),
            { onConflict: 'project_id,user_id' },
          );
        }
      }

      const { data } = await supabase.auth.getUser();
      if (data.user) {
        await syncFromSupabase(data.user);
      }
      return created.id;
    }

    const projectId = `proj-${crypto.randomUUID().slice(0, 8)}`;
    const newProject: Project = {
      id: projectId,
      ownerId: owner.id,
      title: input.title,
      description: input.description,
      ideaSynopsis: input.ideaSynopsis,
      repositoryOwner: input.repositoryOwner,
      repositoryName: input.repositoryName,
      createdAt: now,
      updatedAt: now,
    };

    const membersToAdd = input.includeAllTeam ? workspace.profiles.slice(0, 5) : [owner];
    const uniqueMemberIds = Array.from(new Set([owner.id, ...membersToAdd.map((m) => m.id)]));

    const newMemberships = uniqueMemberIds.map((uid) => ({
      projectId,
      userId: uid,
      role: (uid === owner.id ? 'leader' : 'member') as UserRole,
      joinedAt: now,
    }));

    const newAct: TaskActivity = {
      id: crypto.randomUUID(),
      projectId,
      taskId: null,
      taskCode: null,
      actorId: owner.id,
      actorName: owner.displayName,
      oldStatus: null,
      newStatus: null,
      activityType: 'project_updated',
      summary: `Created project "${input.title}".`,
      createdAt: now,
    };

    setWorkspace((prev) => ({
      ...prev,
      projects: [newProject, ...prev.projects],
      projectMembers: [...prev.projectMembers, ...newMemberships],
      activities: [newAct, ...prev.activities],
    }));

    return projectId;
  };

  const handleUpdateProject = (
    projectId: string,
    updates: Partial<
      Pick<Project, 'title' | 'description' | 'ideaSynopsis' | 'repositoryOwner' | 'repositoryName'>
    >,
  ) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, ...updates, updatedAt: now } : p,
      ),
    }));
    if (authMode === 'supabase') {
      void updateSupabaseProject(projectId, updates);
    }
  };

  const handleConfirmPlan = async (projectId: string, confirmedPhases: GeneratedDraftPhase[]) => {
    if (!currentUser) return;

    if (authMode === 'supabase') {
      // Refresh live phases & tasks from Supabase after n8n /confirm-plan completes
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        await syncFromSupabase(data.user);
      }
      return;
    }

    const now = new Date().toISOString();
    setWorkspace((prev) => {
      const existingPhases = prev.phases.filter((p) => p.projectId === projectId && !p.isDraft);
      const existingTasks = prev.tasks.filter((t) => t.projectId === projectId && !t.isDraft);
      let taskNum = existingTasks.length;

      const newPhases: ProjectPhase[] = [];
      const newTasks: ProjectTask[] = [];

      confirmedPhases.forEach((draftPhase, idx) => {
        const phaseId = draftPhase.id || crypto.randomUUID();
        newPhases.push({
          id: phaseId,
          projectId,
          phaseName: draftPhase.name,
          description: draftPhase.description,
          phaseOrder: existingPhases.length + idx + 1,
          isDraft: false,
        });

        draftPhase.tasks.forEach((draftTask, tIdx) => {
          taskNum += 1;
          newTasks.push({
            id: draftTask.id || crypto.randomUUID(),
            projectId,
            phaseId,
            taskCode: `TASK-${String(taskNum).padStart(2, '0')}`,
            title: draftTask.title,
            description: draftTask.description,
            assignedTo: null,
            priority: draftTask.priority,
            status: 'not_started',
            dueDate: null,
            estimatedEffort: draftTask.effortHours,
            dependencies: draftTask.dependencies ?? [],
            taskOrder: tIdx + 1,
            isDraft: false,
            createdAt: now,
            updatedAt: now,
          });
        });
      });

      const act: TaskActivity = {
        id: crypto.randomUUID(),
        projectId,
        taskId: null,
        taskCode: null,
        actorId: currentUser.id,
        actorName: currentUser.displayName,
        oldStatus: null,
        newStatus: null,
        activityType: 'plan_confirmed',
        summary: `Confirmed AI roadmap: activated ${newPhases.length} phases and ${newTasks.length} tasks.`,
        createdAt: now,
      };

      const notif: AppNotification = {
        id: crypto.randomUUID(),
        projectId,
        recipientId: 'all',
        title: 'AI Roadmap Confirmed',
        body: `${currentUser.displayName} activated ${newTasks.length} new tasks across ${newPhases.length} development phases.`,
        notificationType: 'review_update',
        readAt: null,
        createdAt: now,
      };

      return {
        ...prev,
        phases: [...prev.phases, ...newPhases],
        tasks: [...prev.tasks, ...newTasks],
        activities: [act, ...prev.activities],
        notifications: [notif, ...prev.notifications],
      };
    });
  };

  const handleAddManualTask = (input: {
    projectId: string;
    phaseId: string;
    title: string;
    description: string;
    assignedTo: string | null;
    priority: TaskPriority;
    dueDate: string | null;
    estimatedEffort: number;
  }) => {
    if (!currentUser) return;
    const now = new Date().toISOString();
    const projTasks = workspace.tasks.filter((t) => t.projectId === input.projectId && !t.isDraft);
    const nextNum = projTasks.length + 1;
    const taskCode = `TASK-${String(nextNum).padStart(2, '0')}`;

    if (authMode === 'supabase') {
      void supabase
        .from('tasks')
        .insert({
          project_id: input.projectId,
          phase_id: input.phaseId,
          task_code: taskCode,
          title: input.title,
          description: input.description,
          assigned_to: input.assignedTo,
          priority: input.priority,
          status: 'not_started',
          due_date: input.dueDate,
          estimated_effort: input.estimatedEffort,
          task_order: nextNum,
          is_draft: false,
        })
        .then(async () => {
          const { data } = await supabase.auth.getUser();
          if (data.user) await syncFromSupabase(data.user);
        });
      return;
    }

    setWorkspace((prev) => {
      const newTask: ProjectTask = {
        id: crypto.randomUUID(),
        projectId: input.projectId,
        phaseId: input.phaseId,
        taskCode,
        title: input.title,
        description: input.description,
        assignedTo: input.assignedTo,
        priority: input.priority,
        status: 'not_started',
        dueDate: input.dueDate,
        estimatedEffort: input.estimatedEffort,
        dependencies: [],
        taskOrder: nextNum,
        isDraft: false,
        createdAt: now,
        updatedAt: now,
      };

      const assigneeName = input.assignedTo
        ? prev.profiles.find((p) => p.id === input.assignedTo)?.displayName
        : null;

      const act: TaskActivity = {
        id: crypto.randomUUID(),
        projectId: input.projectId,
        taskId: newTask.id,
        taskCode,
        actorId: currentUser.id,
        actorName: currentUser.displayName,
        oldStatus: null,
        newStatus: 'not_started',
        activityType: 'task_assigned',
        summary: assigneeName
          ? `Created ${taskCode} ("${input.title}") and assigned it to ${assigneeName}.`
          : `Created ${taskCode} ("${input.title}").`,
        createdAt: now,
      };

      const notifications = input.assignedTo
        ? [
            {
              id: crypto.randomUUID(),
              projectId: input.projectId,
              recipientId: input.assignedTo,
              title: `New Assignment: ${taskCode}`,
              body: `${currentUser.displayName} assigned "${input.title}" to you.`,
              notificationType: 'task_assigned' as const,
              readAt: null,
              createdAt: now,
            },
            ...prev.notifications,
          ]
        : prev.notifications;

      return {
        ...prev,
        tasks: [...prev.tasks, newTask],
        activities: [act, ...prev.activities],
        notifications,
      };
    });
  };

  const handleUpdateTask = (
    taskId: string,
    updates: Partial<
      Pick<
        ProjectTask,
        | 'title'
        | 'description'
        | 'assignedTo'
        | 'priority'
        | 'dueDate'
        | 'estimatedEffort'
        | 'status'
        | 'phaseId'
      >
    >,
  ) => {
    if (!currentUser) return;
    const now = new Date().toISOString();

    if (authMode === 'supabase') {
      void updateSupabaseTask(taskId, updates);
    }

    setWorkspace((prev) => {
      const existing = prev.tasks.find((t) => t.id === taskId);
      if (!existing) return prev;

      const updatedTask: ProjectTask = { ...existing, ...updates, updatedAt: now };
      const newActivities: TaskActivity[] = [];
      const newNotifications: AppNotification[] = [];

      if (updates.status && updates.status !== existing.status) {
        const isCompletion = updates.status === 'completed';
        const isSubmission = updates.status === 'submitted_for_review';
        newActivities.push({
          id: crypto.randomUUID(),
          projectId: existing.projectId,
          taskId: existing.id,
          taskCode: existing.taskCode,
          actorId: currentUser.id,
          actorName: currentUser.displayName,
          oldStatus: existing.status,
          newStatus: updates.status,
          activityType: isCompletion
            ? 'task_completed'
            : isSubmission
              ? 'submitted_for_review'
              : 'status_changed',
          summary: isCompletion
            ? `Approved and marked ${existing.taskCode} ("${updatedTask.title}") as Completed.`
            : `Updated ${existing.taskCode} from ${STATUS_META[existing.status].label} to ${STATUS_META[updates.status].label}.`,
          createdAt: now,
        });

        if (authMode === 'supabase') {
          void supabase.from('task_activity').insert({
            task_id: existing.id,
            actor_id: currentUser.id,
            old_status: existing.status,
            new_status: updates.status,
            activity_type: isCompletion ? 'task_completed' : 'status_changed',
          });
        }

        if (isCompletion || isSubmission) {
          newNotifications.push({
            id: crypto.randomUUID(),
            projectId: existing.projectId,
            recipientId: 'all',
            title: isCompletion
              ? `Task Completed: ${existing.taskCode}`
              : `Review Requested: ${existing.taskCode}`,
            body: `${currentUser.displayName} moved "${updatedTask.title}" to ${STATUS_META[updates.status].label}.`,
            notificationType: isCompletion ? 'task_completed' : 'review_update',
            readAt: null,
            createdAt: now,
          });
        }
      }

      if (updates.assignedTo !== undefined && updates.assignedTo !== existing.assignedTo) {
        const assignee = updates.assignedTo
          ? prev.profiles.find((p) => p.id === updates.assignedTo)
          : null;
        newActivities.push({
          id: crypto.randomUUID(),
          projectId: existing.projectId,
          taskId: existing.id,
          taskCode: existing.taskCode,
          actorId: currentUser.id,
          actorName: currentUser.displayName,
          oldStatus: null,
          newStatus: null,
          activityType: 'task_assigned',
          summary: assignee
            ? `Assigned ${existing.taskCode} ("${updatedTask.title}") to ${assignee.displayName}.`
            : `Unassigned ${existing.taskCode} ("${updatedTask.title}").`,
          createdAt: now,
        });

        if (assignee) {
          newNotifications.push({
            id: crypto.randomUUID(),
            projectId: existing.projectId,
            recipientId: assignee.id,
            title: `Task Assigned: ${existing.taskCode}`,
            body: `You were assigned "${updatedTask.title}"${updatedTask.dueDate ? ` (due ${updatedTask.dueDate})` : ''}.`,
            notificationType: 'task_assigned',
            readAt: null,
            createdAt: now,
          });
        }
      }

      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updatedTask : t)),
        activities: [...newActivities, ...prev.activities],
        notifications: [...newNotifications, ...prev.notifications],
      };
    });
  };

  const handleDeleteTask = (taskId: string) => {
    if (authMode === 'supabase') {
      void supabase.from('tasks').delete().eq('task_id', taskId);
    }
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleAddProjectMember = (projectId: string, userId: string) => {
    const now = new Date().toISOString();
    const member = workspace.profiles.find((p) => p.id === userId);
    if (authMode === 'supabase') {
      void supabase.from('project_members').upsert(
        {
          project_id: projectId,
          user_id: userId,
          role: member?.role ?? 'member',
        },
        { onConflict: 'project_id,user_id' },
      );
    }
    setWorkspace((prev) => {
      if (prev.projectMembers.some((pm) => pm.projectId === projectId && pm.userId === userId)) {
        return prev;
      }
      return {
        ...prev,
        projectMembers: [
          ...prev.projectMembers,
          { projectId, userId, role: member?.role ?? 'member', joinedAt: now },
        ],
      };
    });
  };

  const handleRemoveProjectMember = (projectId: string, userId: string) => {
    if (authMode === 'supabase') {
      void supabase
        .from('project_members')
        .delete()
        .eq('project_id', projectId)
        .eq('user_id', userId);
    }
    setWorkspace((prev) => ({
      ...prev,
      projectMembers: prev.projectMembers.filter(
        (pm) => !(pm.projectId === projectId && pm.userId === userId),
      ),
    }));
  };

  const handleUploadDocument = async (projectId: string, file: File) => {
    if (!currentUser) return;
    const docId = crypto.randomUUID();
    const now = new Date().toISOString();

    const pendingDoc: ProjectDocument = {
      id: docId,
      projectId,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      chunkCount: 0,
      status: 'indexing',
      uploadedBy: currentUser.displayName,
      uploadedAt: now,
    };

    setWorkspace((prev) => ({
      ...prev,
      documents: [pendingDoc, ...prev.documents],
    }));

    try {
      if (authMode === 'supabase') {
        const token = await getAccessToken();
        if (!token) throw new Error('Supabase session expired. Please sign in again.');
        const { storagePath } = await uploadToSupabaseStorage(projectId, file);

        const response = await fetch('/api/n8n/ingest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            project_id: projectId,
            storage_path: storagePath,
            bucket: 'project-docs',
            file_name: file.name,
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'n8n document ingestion failed.');
        }

        const chunkCount = Number(data.chunkCount ?? data.chunks_indexed ?? data.chunks ?? 1);
        setWorkspace((prev) => ({
          ...prev,
          documents: prev.documents.map((d) =>
            d.id === docId ? { ...d, status: 'indexed', chunkCount } : d,
          ),
        }));
        return;
      }

      const contentBase64 = await fileToBase64(file);
      const response = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          fileName: file.name,
          mimeType: file.type,
          contentBase64,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to ingest document.');
      }

      const chunks = Array.isArray(data.chunks) ? data.chunks : [];
      const act: TaskActivity = {
        id: crypto.randomUUID(),
        projectId,
        taskId: null,
        taskCode: null,
        actorId: currentUser.id,
        actorName: currentUser.displayName,
        oldStatus: null,
        newStatus: null,
        activityType: 'document_indexed',
        summary: `Uploaded and indexed "${file.name}" (${chunks.length} searchable chunks).`,
        createdAt: new Date().toISOString(),
      };

      setWorkspace((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId ? { ...d, status: 'indexed', chunkCount: chunks.length } : d,
        ),
        documentChunks: [
          ...prev.documentChunks.filter(
            (c) => !(c.projectId === projectId && c.sourceName === data.sourceName),
          ),
          ...chunks,
        ],
        activities: [act, ...prev.activities],
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document ingestion failed.';
      setWorkspace((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId ? { ...d, status: 'error', errorMessage: msg } : d,
        ),
      }));
      throw err;
    }
  };

  const handleAddChatMessages = (
    projectId: string,
    userText: string,
    assistantText: string,
    sources: string[],
  ) => {
    const now = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      chatMessages: [
        ...prev.chatMessages,
        {
          id: crypto.randomUUID(),
          projectId,
          role: 'user',
          content: userText,
          createdAt: now,
        },
        {
          id: crypto.randomUUID(),
          projectId,
          role: 'assistant',
          content: assistantText,
          sources,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleSimulateGithubPush = async (input: {
    projectId: string;
    author: string;
    message: string;
    githubSha?: string;
  }) => {
    const project = workspace.projects.find((p) => p.id === input.projectId);
    const repoFullName =
      project && project.repositoryOwner && project.repositoryName
        ? `${project.repositoryOwner}/${project.repositoryName}`
        : 'student-team-five/teamflow-ai-app';

    const response = await fetch('/api/github/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: input.projectId,
        repoFullName,
        author: input.author,
        message: input.message,
        githubSha: input.githubSha,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to simulate GitHub push.');
    }
    return applyGithubCommitEvent(data.commit);
  };

  const userNotifications = useMemo(() => {
    if (!currentUser) return [];
    const projIds = new Set(authorizedProjects.map((p) => p.id));
    return workspace.notifications.filter(
      (n) =>
        projIds.has(n.projectId) &&
        (n.recipientId === 'all' || n.recipientId === currentUser.id),
    );
  }, [workspace.notifications, authorizedProjects, currentUser]);

  const unreadCount = userNotifications.filter((n) => !n.readAt).length;

  const handleMarkNotificationRead = (notificationId: string) => {
    const now = new Date().toISOString();
    if (authMode === 'supabase') {
      void supabase.from('notifications').update({ read_at: now }).eq('notification_id', notificationId);
    }
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, readAt: n.readAt ?? now } : n,
      ),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    const now = new Date().toISOString();
    const ids = new Set(userNotifications.map((n) => n.id));
    if (authMode === 'supabase' && currentUser) {
      void supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('recipient_id', currentUser.id)
        .is('read_at', null);
    }
    setWorkspace((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        ids.has(n.id) && !n.readAt ? { ...n, readAt: now } : n,
      ),
    }));
  };

  const handleResetWorkspace = () => {
    const fresh = createSeedWorkspace();
    setWorkspace(fresh);
    setAuthMode('local');
    setCurrentUserId('usr-leader-1');
    setSelectedProjectId(null);
    setActiveTab('home');
  };

  if (!currentUser) {
    return (
      <AuthFlow
        profiles={workspace.profiles}
        onLogin={handleLogin}
        onQuickSignIn={handleQuickSignIn}
        onRegister={handleRegister}
        onResetPassword={handleResetPassword}
      />
    );
  }

  const selectedProject = selectedProjectId
    ? authorizedProjects.find((p) => p.id === selectedProjectId) ?? null
    : null;

  const selectedTask = selectedTaskId
    ? workspace.tasks.find((t) => t.id === selectedTaskId) ?? null
    : null;

  const selectedTaskProject = selectedTask
    ? authorizedProjects.find((p) => p.id === selectedTask.projectId) ?? null
    : null;

  const openProject = (projectId: string, subTab: ProjectSubTab = 'overview') => {
    setSelectedProjectId(projectId);
    setProjectSubTab(subTab);
    setActiveTab('projects');
  };

  const handleSelectNav = (tab: MainTab) => {
    setActiveTab(tab);
    if (tab !== 'projects') {
      setSelectedProjectId(null);
    } else if (activeTab === 'projects') {
      setSelectedProjectId(null);
    }
  };

  const pageTitle = selectedProject
    ? selectedProject.title
    : NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'TeamFlow AI';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0B132B] text-white border-r border-slate-800/80 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            TeamFlow AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {authorizedProjects.length > 0 && (
          <div className="px-4 py-3 border-t border-white/10">
            <p className="px-2 text-[11px] font-medium text-slate-400 mb-2">Your Projects</p>
            <div className="space-y-1">
              {authorizedProjects.slice(0, 4).map((proj) => {
                const isSelected = selectedProjectId === proj.id && activeTab === 'projects';
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => openProject(proj.id, 'overview')}
                    className={`w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium truncate transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/12 text-white'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {proj.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-4 border-t border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleSelectNav('profile')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <Avatar name={currentUser.displayName} color={currentUser.avatarColor} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{currentUser.displayName}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {currentUser.role === 'leader' ? 'Team Leader' : 'Team Member'}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="h-9 w-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white shrink-0 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex lg:hidden h-8 w-8 rounded-lg bg-[#0B132B] items-center justify-center shrink-0">
              <Layers className="h-4 w-4 text-blue-400" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                {pageTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {currentUser.role === 'leader' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('projects');
                  setSelectedProjectId(null);
                  setOpenCreateProjectSignal(true);
                }}
                className="hidden sm:inline-flex h-10 px-3.5 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>New Project</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative h-10 w-10 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {activeTab === 'home' && (
            <HomeDashboard
              currentUser={currentUser}
              userProjects={authorizedProjects}
              phases={workspace.phases}
              tasks={workspace.tasks}
              activities={workspace.activities}
              profiles={workspace.profiles}
              onOpenProject={(pid, sub) => openProject(pid, sub ?? 'overview')}
              onCreateProject={() => {
                setActiveTab('projects');
                setSelectedProjectId(null);
                setOpenCreateProjectSignal(true);
              }}
              onOpenTask={(task) => setSelectedTaskId(task.id)}
              onOpenActivity={() => handleSelectNav('activity')}
              onOpenMyTasks={() => handleSelectNav('my-tasks')}
            />
          )}

          {activeTab === 'projects' && !selectedProject && (
            <ProjectsView
              currentUser={currentUser}
              projects={authorizedProjects}
              projectMembers={workspace.projectMembers}
              phases={workspace.phases}
              tasks={workspace.tasks}
              openCreateModalSignal={openCreateProjectSignal}
              onCloseCreateModalSignal={() => setOpenCreateProjectSignal(false)}
              onCreateProject={handleCreateProject}
              onOpenProject={(pid, sub) => openProject(pid, sub ?? 'overview')}
            />
          )}

          {activeTab === 'projects' && selectedProject && (
            <ProjectWorkspace
              project={selectedProject}
              isLiveBackend={authMode === 'supabase'}
              activeSubTab={projectSubTab}
              onChangeSubTab={setProjectSubTab}
              onBack={() => setSelectedProjectId(null)}
              currentUser={currentUser}
              allProfiles={workspace.profiles}
              projectMembers={workspace.projectMembers}
              phases={workspace.phases}
              tasks={workspace.tasks}
              commits={workspace.commits}
              documents={workspace.documents}
              documentChunks={workspace.documentChunks}
              chatMessages={workspace.chatMessages}
              onUpdateProject={handleUpdateProject}
              onConfirmPlan={handleConfirmPlan}
              onAddManualTask={handleAddManualTask}
              onUpdateTask={handleUpdateTask}
              onOpenTask={(task) => setSelectedTaskId(task.id)}
              onAddProjectMember={handleAddProjectMember}
              onRemoveProjectMember={handleRemoveProjectMember}
              onUploadDocument={handleUploadDocument}
              onAddChatMessages={handleAddChatMessages}
              onSimulateGithubPush={handleSimulateGithubPush}
            />
          )}

          {activeTab === 'my-tasks' && (
            <MyTasksView
              currentUser={currentUser}
              projects={authorizedProjects}
              tasks={workspace.tasks}
              onUpdateTask={(taskId, updates) => handleUpdateTask(taskId, updates)}
              onOpenTask={(task) => setSelectedTaskId(task.id)}
              onOpenProject={(pid) => openProject(pid, 'tasks')}
            />
          )}

          {activeTab === 'activity' && (
            <ActivityView
              projects={authorizedProjects}
              activities={workspace.activities}
              onOpenProject={(pid) => openProject(pid, 'overview')}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              allProfiles={workspace.profiles}
              tasks={workspace.tasks}
              unreadNotifications={unreadCount}
              onSwitchUser={(uid) => {
                setAuthMode('local');
                setCurrentUserId(uid);
                setSelectedProjectId(null);
              }}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onResetWorkspace={handleResetWorkspace}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile / Android Bottom Navigation Bar (5 Primary Tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Task Detail Modal */}
      {selectedTask && selectedTaskProject && (
        <TaskDetailModal
          task={selectedTask}
          phases={workspace.phases.filter((p) => p.projectId === selectedTaskProject.id)}
          members={workspace.profiles.filter((u) =>
            workspace.projectMembers.some(
              (pm) => pm.projectId === selectedTaskProject.id && pm.userId === u.id,
            ),
          )}
          commits={workspace.commits.filter((c) => c.projectId === selectedTaskProject.id)}
          currentUser={currentUser}
          canApproveCompletion={selectedTaskProject.ownerId === currentUser.id}
          onClose={() => setSelectedTaskId(null)}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {/* Notifications Drawer */}
      <NotificationsDrawer
        open={notificationsOpen}
        notifications={userNotifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onOpenProject={(pid) => openProject(pid, 'overview')}
      />
    </div>
  );
}
