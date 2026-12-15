import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  GitCommitHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import type { AppNotification, NotificationType } from '../types';
import { formatRelativeTime } from '../data/store';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onMarkRead: (notificationId: string) => void;
  onMarkAllRead: () => void;
  onOpenProject: (projectId: string) => void;
}

export function NotificationsDrawer({
  open,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onOpenProject,
}: NotificationsDrawerProps) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const renderIcon = (type: NotificationType) => {
    switch (type) {
      case 'overdue_alert':
        return <AlertTriangle className="h-4 w-4 text-red-600" />;
      case 'github_commit':
        return <GitCommitHorizontal className="h-4 w-4 text-blue-600" />;
      case 'task_completed':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case 'task_assigned':
        return <UserCheck className="h-4 w-4 text-indigo-600" />;
      default:
        return <Clock className="h-4 w-4 text-amber-600" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-slate-200 shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Notifications</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {unreadCount} unread · In-app delivery active
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-9 px-3 rounded-lg hover:bg-slate-100 text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" />
                <span>Mark all read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="h-10 w-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="h-8 w-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-800">You&apos;re all caught up</p>
              <p className="mt-1 text-xs text-slate-500">
                Assignments, overdue alerts, GitHub commits, and completion approvals will appear here.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const unread = !item.readAt;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onMarkRead(item.id);
                    onOpenProject(item.projectId);
                    onClose();
                  }}
                  className={`w-full p-4 text-left flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                    unread ? 'bg-blue-50/40' : 'bg-white'
                  }`}
                >
                  <div className="mt-0.5 h-8 w-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                    {renderIcon(item.notificationType)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">{item.title}</p>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.body}</p>
                    {unread && (
                      <p className="mt-1.5 text-[11px] font-semibold text-blue-700">Unread</p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
