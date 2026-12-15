import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  GitBranch,
  Layers,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthFlowProps {
  authNotice?: string | null;
  onDismissNotice?: () => void;
}

type AuthScreen = 'login' | 'register' | 'forgot';

export function AuthFlow({ authNotice, onDismissNotice }: AuthFlowProps) {
  const [screen, setScreen] = useState<AuthScreen>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchScreen = (next: AuthScreen) => {
    setScreen(next);
    setError(null);
    setInfo(null);
    onDismissNotice?.();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    onDismissNotice?.();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (signInError) {
        setError(signInError.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    onDismissNotice?.();

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();
    if (!trimmedName || !trimmedEmail || password.length < 6) {
      setError('Provide your name, a valid email, and a password of at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            display_name: trimmedName,
          },
        },
      });
      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.user && !data.session) {
        setInfo(
          'Account created. Check your email inbox to confirm your address before signing in.',
        );
        setScreen('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    onDismissNotice?.();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter the email address associated with your account.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin,
      });
      if (resetError) {
        setError(resetError.message);
      } else {
        setInfo('Password reset link sent. Check your inbox to choose a new password.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left Brand Column */}
      <div className="bg-[#0B132B] text-white px-6 py-10 lg:w-[44%] lg:min-h-screen lg:px-12 lg:py-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#2563EB] flex items-center justify-center">
              <Layers className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight block leading-none">
                TeamFlow AI
              </span>
              <span className="text-xs text-slate-400">Team Project Manager</span>
            </div>
          </div>

          <div className="mt-10 lg:mt-16 max-w-md">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-[1.15]">
              Plan, assign, and ship student software projects together.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed">
              Generate structured phase-by-phase roadmaps from your project synopsis, review drafts
              before publishing, and track live GitHub commits in one shared workspace.
            </p>
          </div>

          <div className="mt-10 hidden sm:grid grid-cols-1 gap-5 max-w-md border-t border-white/10 pt-8">
            <div className="flex items-start gap-3.5">
              <Sparkles className="h-5 w-5 text-[#60A5FA] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">AI Roadmap Generation</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Draft phases and numbered tasks (`TASK-01`, `TASK-02`) via n8n and review before
                  confirming.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <GitBranch className="h-5 w-5 text-[#60A5FA] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Live GitHub Commit Tracking</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Push commits referencing task codes to move tasks into review and stream live
                  activity updates.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <FolderKanban className="h-5 w-5 text-[#60A5FA] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Role-Based Workspace</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Project owners manage plans, assignments, and completion while members focus on
                  assigned deliverables.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="mt-10 text-xs text-slate-500 hidden lg:block">
          Authenticated via Supabase Auth · Real-time sync enabled
        </p>
      </div>

      {/* Right Auth Form Column */}
      <div className="flex-1 flex items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
        <div className="w-full max-w-md">
          {authNotice && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            {screen === 'login' && (
              <>
                <h2 className="text-xl font-bold text-[#0B132B] tracking-tight">
                  Sign in to TeamFlow AI
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Use your registered team email and password.
                </p>

                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@university.edu"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchScreen('forgot')}
                        className="text-xs font-medium text-[#2563EB] hover:text-blue-700 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      <>
                        Sign In
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-6 text-center text-sm text-slate-500">
                  New to the team?{' '}
                  <button
                    type="button"
                    onClick={() => switchScreen('register')}
                    className="font-semibold text-[#2563EB] hover:text-blue-700 cursor-pointer"
                  >
                    Create an account
                  </button>
                </p>
              </>
            )}

            {screen === 'register' && (
              <>
                <h2 className="text-xl font-bold text-[#0B132B] tracking-tight">
                  Create your account
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Register with your email to join or create team projects.
                </p>

                <form onSubmit={handleRegister} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Display Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Chen"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@university.edu"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating account...
                      </>
                    ) : (
                      <>
                        Create Account
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-6 text-center text-sm text-slate-500">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchScreen('login')}
                    className="font-semibold text-[#2563EB] hover:text-blue-700 cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </>
            )}

            {screen === 'forgot' && (
              <>
                <h2 className="text-xl font-bold text-[#0B132B] tracking-tight">
                  Reset your password
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter your email and we will send a Supabase password recovery link.
                </p>

                <form onSubmit={handleForgot} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="forgot-email"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@university.edu"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending link...
                      </>
                    ) : (
                      'Send Reset Link'
                    )}
                  </button>
                </form>

                <p className="mt-6 text-center text-sm text-slate-500">
                  Remembered it?{' '}
                  <button
                    type="button"
                    onClick={() => switchScreen('login')}
                    className="font-semibold text-[#2563EB] hover:text-blue-700 cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
