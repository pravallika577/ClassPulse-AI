import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { authApi } from '../services/apiClient.ts';
import type { AuthStatusResponse, AuthUser } from '../types/classpulse.ts';
import { ClassPulseLogo } from './Logo.tsx';

const CAMPUS_IMAGE_URL = '/src/assets/images/login_campus_visual_1798014772505.jpg';

interface LoginViewProps {
  authStatus: AuthStatusResponse | null;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onEnterOfflineMode: () => void;
  serverOffline: boolean;
}

type AuthTab = 'login' | 'setup-admin' | 'register';

export function LoginView({
  authStatus,
  onAuthenticated,
  onEnterOfflineMode,
  serverOffline,
}: LoginViewProps) {
  const needsAdminSetup = Boolean(
    authStatus && !authStatus.hasAdminAccount && !authStatus.envAdminConfigured
  );

  const [tab, setTab] = useState<AuthTab>(() => (needsAdminSetup ? 'setup-admin' : 'login'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const activeTab: AuthTab = tab === 'setup-admin' && !needsAdminSetup ? 'login' : tab;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (activeTab === 'setup-admin') {
        const res = await authApi.setupAdmin({ email, name, password });
        onAuthenticated(res.token, res.user);
      } else if (activeTab === 'register') {
        const res = await authApi.registerTeacher({ email, name, password });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await authApi.login({ email, password });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FB] flex items-stretch">
      {/* Left Brand & Editorial Photography Column */}
      <div className="hidden lg:flex lg:w-[52%] relative overflow-hidden bg-[#0F1B33] flex-col justify-between p-12 text-white">
        {!imgFailed ? (
          <img
            src={CAMPUS_IMAGE_URL}
            alt="Modern sunlit university smart lecture hall"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F1B33] via-[#1B2F59] to-[#4A3B9C]" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0A1324]/95 via-[#0F1B33]/65 to-[#0F1B33]/50"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <ClassPulseLogo size={38} />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            ClassPulse AI
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <p className="text-xs font-medium text-[#D8D1F8] tracking-wide">
            Privacy-Preserving Classroom Intelligence
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white [text-wrap:balance]">
            Smarter attendance and classroom insights, processed locally.
          </h1>
          <p className="text-sm leading-relaxed text-slate-200">
            ClassPulse AI combines consent-first attendance workflows, aggregate audio interaction analytics, local SQLite storage, and explainable teaching recommendations—without storing student images or voice recordings.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15">
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">0 B</p>
              <p className="text-xs text-slate-300 mt-1">Raw media stored</p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">SQLite</p>
              <p className="text-xs text-slate-300 mt-1">Offline-first local DB</p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">RBAC</p>
              <p className="text-xs text-slate-300 mt-1">Teacher &amp; Admin</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-300 flex items-center justify-between">
          <span>Multimodal Attendance &amp; Engagement Platform</span>
          <span>Local-first security</span>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md space-y-7">
          {/* Mobile Brand Mark */}
          <div className="flex lg:hidden items-center gap-3 justify-center">
            <ClassPulseLogo size={36} />
            <span className="font-display text-xl font-bold tracking-tight text-[#0F1B33]">
              ClassPulse AI
            </span>
          </div>

          <div className="space-y-1.5 text-center lg:text-left">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
              {activeTab === 'setup-admin'
                ? 'Initialize Administrator'
                : activeTab === 'register'
                ? 'Create Teacher Account'
                : 'Sign in to ClassPulse AI'}
            </h2>
            <p className="text-sm text-slate-600">
              {activeTab === 'setup-admin'
                ? 'First-run setup: create the primary administrator account stored securely in local SQLite.'
                : activeTab === 'register'
                ? 'Register a faculty teacher account to manage attendance and review classroom reports.'
                : 'Authenticate with your teacher or administrator credentials to access classroom records.'}
            </p>
          </div>

          {/* Mode Switch Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-white text-[#0F1B33] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F1B33]'
              }`}
            >
              Sign In
            </button>
            {needsAdminSetup && (
              <button
                type="button"
                onClick={() => {
                  setTab('setup-admin');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'setup-admin'
                    ? 'bg-white text-[#5B48C4] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F1B33]'
                }`}
              >
                Admin Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white text-[#0F1B33] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F1B33]'
              }`}
            >
              Teacher Sign Up
            </button>
          </div>

          {/* Form Card */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7 space-y-4"
          >
            {(activeTab === 'setup-admin' || activeTab === 'register') && (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Full Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={activeTab === 'setup-admin' ? 'e.g., Dr. R. Verma' : 'e.g., Prof. S. Nair'}
                  required
                  minLength={2}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Institutional Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  activeTab === 'setup-admin'
                    ? 'admin@college.edu'
                    : 'faculty@college.edu'
                }
                autoComplete="email"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Password</span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={activeTab === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={activeTab === 'login' ? 1 : 6}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || serverOffline}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5B48C4] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {activeTab === 'setup-admin' ? (
                <ShieldCheck className="h-4 w-4" />
              ) : activeTab === 'register' ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              {submitting
                ? 'Verifying...'
                : activeTab === 'setup-admin'
                ? 'Create Administrator Account'
                : activeTab === 'register'
                ? 'Register Teacher Account'
                : 'Sign In'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              <p>
                {activeTab === 'setup-admin'
                  ? 'Passcodes are hashed with scrypt and stored in the local SQLite database. This setup tab locks permanently once claimed.'
                  : activeTab === 'register'
                  ? 'Self-registered accounts receive Teacher permissions (attendance, reports, insights). Policy settings require Administrator access.'
                  : 'Role permissions are verified on the server. Session tokens stay in memory only and clear on sign-out or refresh.'}
              </p>
            </div>
          </form>

          {/* Local Offline Mode fallback (only when server is unreachable) */}
          {serverOffline && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-900">
              <p className="font-semibold">Local API Server Unavailable</p>
              <p>
                ClassPulse AI prioritizes offline continuity. You can open the browser-cached workspace while the SQLite backend reconnects.
              </p>
              <button
                type="button"
                onClick={onEnterOfflineMode}
                className="rounded-lg bg-amber-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-900 cursor-pointer"
              >
                Continue in Offline Browser Mode
              </button>
            </div>
          )}

          <p className="text-center text-xs text-slate-500">
            Storage: {authStatus?.dbPath ?? 'data/classpulse.sqlite'} · Zero cloud media uploads
          </p>
        </div>
      </div>
    </div>
  );
}
