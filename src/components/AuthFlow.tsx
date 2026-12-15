import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { UserProfile, UserRole } from '../types';
import { Avatar } from './Avatar';

type AuthScreen = 'splash' | 'login' | 'register' | 'forgot';

interface AuthFlowProps {
  profiles: UserProfile[];
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onQuickSignIn: (userId: string) => void;
  onRegister: (input: {
    displayName: string;
    email: string;
    password: string;
    role: UserRole;
    specialty: string;
    githubHandle: string;
  }) => Promise<{ ok: boolean; error?: string; info?: string }>;
  onResetPassword: (email: string, newPassword: string) => Promise<{ ok: boolean; error?: string; info?: string }>;
}

export function AuthFlow({
  profiles,
  onLogin,
  onQuickSignIn,
  onRegister,
  onResetPassword,
}: AuthFlowProps) {
  const [screen, setScreen] = useState<AuthScreen>('splash');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('leader');
  const [specialty, setSpecialty] = useState('Full-Stack Developer');
  const [githubHandle, setGithubHandle] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (screen !== 'splash') return;
    const timer = window.setTimeout(() => setScreen('login'), 1000);
    return () => window.clearTimeout(timer);
  }, [screen]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const result = await onLogin(email, password);
      if (!result.ok) {
        setError(result.error ?? 'Invalid email or password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (displayName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onRegister({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        role,
        specialty: specialty.trim() || 'Team Engineer',
        githubHandle: githubHandle.trim() || email.split('@')[0],
      });
      if (!result.ok) {
        setError(result.error ?? 'Could not create account.');
      } else if (result.info) {
        setSuccessMsg(result.info);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const result = await onResetPassword(email.trim(), newPassword);
      if (!result.ok) {
        setError(result.error ?? 'Could not send password reset instructions.');
        return;
      }
      setSuccessMsg(result.info ?? 'Password reset link sent. Check your email inbox.');
      setNewPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  if (screen === 'splash') {
    return (
      <div className="min-h-screen bg-[#0B132B] text-white flex flex-col items-center justify-center px-6">
        <div className="flex flex-col items-center text-center max-w-md">
          <div className="h-16 w-16 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30 mb-6">
            <Layers className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">TeamFlow AI</h1>
          <p className="mt-2 text-sm text-slate-300">
            AI-Powered Team Project Manager
          </p>
          <div className="mt-8 w-44 h-1 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full w-2/3 bg-blue-500 rounded-full animate-pulse" />
          </div>
          <button
            type="button"
            onClick={() => setScreen('login')}
            className="mt-6 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            Continue to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left Brand Column (Desktop) */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-5 bg-[#0B132B] text-white flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center">
              <Layers className="h-5 w-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">TeamFlow AI</span>
          </div>

          <div className="mt-16 max-w-md">
            <h1 className="text-4xl font-bold tracking-tight leading-tight text-white">
              Turn project ideas into tracked team delivery.
            </h1>
            <p className="mt-4 text-base text-slate-300 leading-relaxed">
              Generate structured roadmaps from a brief or proposal document, assign every task with clear ownership, and track GitHub commits without losing review discipline.
            </p>
          </div>

          <div className="mt-12 space-y-5 max-w-md">
            <div className="flex items-start gap-3.5">
              <Sparkles className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Structured AI Roadmaps</p>
                <p className="text-sm text-slate-400 mt-0.5">
                  Review editable phases, effort hours, and priorities before activating tasks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <GitBranch className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Verified GitHub Commit Tracking</p>
                <p className="text-sm text-slate-400 mt-0.5">
                  Commits tagged with TASK-XX move work to Submitted for Review—never auto-completed.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <ShieldCheck className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Role-Based Team Governance</p>
                <p className="text-sm text-slate-400 mt-0.5">
                  Team Leaders confirm plans and approve completion; Members execute and ship code.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          TeamFlow AI · Built for five-member engineering squads
        </p>
      </div>

      {/* Right Auth Form Column */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-2.5 mb-8">
            <div className="h-9 w-9 rounded-xl bg-[#0B132B] flex items-center justify-center">
              <Layers className="h-5 w-5 text-blue-400" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              TeamFlow AI
            </span>
          </div>

          {/* Auth Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            {screen === 'login' && (
              <>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sign in</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Access your projects, assigned tasks, and live team feed.
                </p>

                {error && (
                  <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </div>
                )}
                {successMsg && (
                  <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-700 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@teamflow.edu"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setScreen('forgot');
                        }}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-[#0B132B] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{submitting ? 'Signing in...' : 'Sign in with Supabase'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <p className="mt-5 text-center text-sm text-slate-600">
                  New to the team?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setEmail('');
                      setPassword('');
                      setScreen('register');
                    }}
                    className="font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Create account
                  </button>
                </p>
              </>
            )}

            {screen === 'register' && (
              <>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Create account</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Join TeamFlow AI as a Team Leader or Team Member.
                </p>

                {error && (
                  <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Full name
                    </label>
                    <div className="relative">
                      <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Elena Vance"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="elena@teamflow.edu"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-role" className="block text-sm font-medium text-slate-700 mb-1.5">
                        Role
                      </label>
                      <select
                        id="reg-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      >
                        <option value="leader">Team Leader</option>
                        <option value="member">Team Member</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reg-gh" className="block text-sm font-medium text-slate-700 mb-1.5">
                        GitHub handle
                      </label>
                      <input
                        id="reg-gh"
                        type="text"
                        value={githubHandle}
                        onChange={(e) => setGithubHandle(e.target.value)}
                        placeholder="username"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-spec" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Specialty
                    </label>
                    <input
                      id="reg-spec"
                      type="text"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      placeholder="e.g. Mobile UI & Navigation"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Password
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {submitting ? 'Creating account...' : 'Create Account'}
                  </button>
                </form>

                <p className="mt-5 text-center text-sm text-slate-600">
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setEmail('');
                      setPassword('');
                      setScreen('login');
                    }}
                    className="font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Sign in
                  </button>
                </p>
              </>
            )}

            {screen === 'forgot' && (
              <>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Reset password</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Enter your account email and choose a new password.
                </p>

                {error && (
                  <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </div>
                )}
                {successMsg && (
                  <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-700">
                    {successMsg}
                  </div>
                )}

                <form onSubmit={handleForgotSubmit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Account email
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@teamflow.edu"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="forgot-new" className="block text-sm font-medium text-slate-700 mb-1.5">
                      New password
                    </label>
                    <input
                      id="forgot-new"
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 rounded-xl bg-[#0B132B] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {submitting ? 'Sending reset link...' : 'Send Reset Link'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setScreen('login');
                  }}
                  className="mt-4 w-full text-center text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Back to sign in
                </button>
              </>
            )}
          </div>

          {/* Quick Role Switcher for Local Preview Mode */}
          {screen === 'login' && (
            <div className="mt-6">
              <p className="text-xs font-medium text-slate-500 mb-3">
                Or open local preview mode as a five-member team persona:
              </p>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                {profiles.slice(0, 5).map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onQuickSignIn(member.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer min-h-[48px]"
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
                    <span className="text-xs font-semibold text-blue-600 shrink-0 whitespace-nowrap">
                      Sign in
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
