import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, KeyRound, UserPlus, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, ApiError } from '../services/api';
import { PageTransition } from '../animations/motion';

const loginSchema = z.object({
  email: z.string().trim().email('Valid email required'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name required'),
  email: z.string().trim().email('Valid college email required'),
  password: z.string().min(8, 'Minimum 8 characters'),
  studentId: z.string().trim().min(3, 'Student ID required'),
  department: z.string().trim().min(2, 'Department required'),
  course: z.string().trim().min(2, 'Course required'),
  semester: z.coerce.number().int().min(1).max(12),
  phone: z.string().trim().min(7, 'Phone required'),
});

const bootstrapSchema = z.object({
  name: z.string().trim().min(2, 'Name required'),
  email: z.string().trim().email('Valid email required'),
  password: z.string().min(8, 'Minimum 8 characters'),
  createSampleAccounts: z.boolean(),
});

export function AuthPage({ mode }: { mode: 'login' | 'register' | 'forgot' | 'reset' }) {
  const { login, registerStudent, bootstrapAdmin, needsBootstrap } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const regForm = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { semester: 1 },
  });

  const bootForm = useForm<z.infer<typeof bootstrapSchema>>({
    resolver: zodResolver(bootstrapSchema),
    defaultValues: {
      name: 'Elena Rostova',
      email: 'admin@quadra.edu',
      password: '',
      createSampleAccounts: true,
    },
  });

  const onLogin = async (values: z.infer<typeof loginSchema>) => {
    setSubmitting(true);
    try {
      const user = await login(values.email, values.password);
      showToast(`Signed in as ${user.name}`, 'success');
      navigate(user.role === 'student' ? '/discover' : '/overview');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sign in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const onRegister = async (values: z.infer<typeof registerSchema>) => {
    setSubmitting(true);
    try {
      const user = await registerStudent(values);
      showToast(`Welcome to Quadra, ${user.name}`, 'success');
      navigate('/discover');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const onBootstrap = async (values: z.infer<typeof bootstrapSchema>) => {
    setSubmitting(true);
    try {
      await bootstrapAdmin(values);
      showToast('Admin workspace claimed and initialized', 'success');
      navigate('/overview');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bootstrap failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const onForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
        skipAuthRefresh: true,
      });
      showToast(res.message, 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Request failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const onReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, password: resetPassword }),
        skipAuthRefresh: true,
      });
      showToast(res.message, 'success');
      navigate('/login');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Reset failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <div className="max-w-xl mx-auto py-6 space-y-6">
        {needsBootstrap && mode === 'login' && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  First-Run Super Admin Setup
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  No administrator password has been claimed yet. Choose a password to initialize your
                  Super Admin account and unlock the dashboard.
                </p>
              </div>
            </div>

            <form onSubmit={bootForm.handleSubmit(onBootstrap)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="boot-name" className="block text-xs font-medium mb-1">Admin Name</label>
                  <input
                    id="boot-name"
                    {...bootForm.register('name')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="boot-email" className="block text-xs font-medium mb-1">Admin Email</label>
                  <input
                    id="boot-email"
                    type="email"
                    {...bootForm.register('email')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="boot-password" className="block text-xs font-medium mb-1">Choose Admin Password (min 8 chars)</label>
                <input
                  id="boot-password"
                  type="password"
                  {...bootForm.register('password')}
                  placeholder="Enter a strong password"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                {bootForm.formState.errors.password && (
                  <p className="text-xs text-rose-500 mt-1">{bootForm.formState.errors.password.message}</p>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input type="checkbox" {...bootForm.register('createSampleAccounts')} className="rounded" />
                Also activate sample accounts (organizer@quadra.edu & student@quadra.edu) with this password
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
              >
                {submitting ? 'Initializing Workspace...' : 'Claim Admin Workspace & Sign In'}
              </button>
            </form>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          {mode === 'login' && (
            <>
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <LogIn className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Sign In to Quadra
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Access campus event discovery, registrations, QR passes, or management tools.
                </p>
              </div>
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium mb-1">College Email</label>
                  <input
                    id="login-email"
                    type="email"
                    {...loginForm.register('email')}
                    placeholder="you@quadra.edu"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  {loginForm.formState.errors.email && (
                    <p className="text-xs text-rose-500 mt-1">{loginForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="login-password" className="text-xs font-medium">Password</label>
                    <Link to="/forgot-password" className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                      Forgot password?
                    </Link>
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    {...loginForm.register('password')}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-rose-500 mt-1">{loginForm.formState.errors.password.message}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
                >
                  {submitting ? 'Signing In...' : 'Sign In'}
                </button>
              </form>
              <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                New student?{' '}
                <Link to="/register" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
                  Create a student account
                </Link>
              </p>
            </>
          )}

          {mode === 'register' && (
            <>
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserPlus className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Student Account Registration
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Register with your college credentials to book seats and receive digital QR tickets.
                </p>
              </div>
              <form onSubmit={regForm.handleSubmit(onRegister)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-medium mb-1">Full Name</label>
                    <input
                      id="reg-name"
                      {...regForm.register('name')}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    {regForm.formState.errors.name && (
                      <p className="text-xs text-rose-500 mt-1">{regForm.formState.errors.name.message}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reg-studentId" className="block text-xs font-medium mb-1">Student ID</label>
                    <input
                      id="reg-studentId"
                      {...regForm.register('studentId')}
                      placeholder="STU-2026-2001"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    {regForm.formState.errors.studentId && (
                      <p className="text-xs text-rose-500 mt-1">{regForm.formState.errors.studentId.message}</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium mb-1">College Email</label>
                    <input
                      id="reg-email"
                      type="email"
                      {...regForm.register('email')}
                      placeholder="student@quadra.edu"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    {regForm.formState.errors.email && (
                      <p className="text-xs text-rose-500 mt-1">{regForm.formState.errors.email.message}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-medium mb-1">Phone Number</label>
                    <input
                      id="reg-phone"
                      {...regForm.register('phone')}
                      placeholder="+1 (555) 234-5678"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    {regForm.formState.errors.phone && (
                      <p className="text-xs text-rose-500 mt-1">{regForm.formState.errors.phone.message}</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="reg-dept" className="block text-xs font-medium mb-1">Department</label>
                    <input
                      id="reg-dept"
                      {...regForm.register('department')}
                      placeholder="Computer Science"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-course" className="block text-xs font-medium mb-1">Course</label>
                    <input
                      id="reg-course"
                      {...regForm.register('course')}
                      placeholder="B.Tech CSE"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-semester" className="block text-xs font-medium mb-1">Semester</label>
                    <input
                      id="reg-semester"
                      type="number"
                      min={1}
                      max={12}
                      {...regForm.register('semester')}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-password" className="block text-xs font-medium mb-1">Password (min 8 chars)</label>
                  <input
                    id="reg-password"
                    type="password"
                    {...regForm.register('password')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  {regForm.formState.errors.password && (
                    <p className="text-xs text-rose-500 mt-1">{regForm.formState.errors.password.message}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
                >
                  {submitting ? 'Creating Account...' : 'Create Student Account'}
                </button>
              </form>
              <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                Already registered?{' '}
                <Link to="/login" className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline">
                  Sign in here
                </Link>
              </p>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <div>
                <h1 className="font-display text-xl font-bold flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Forgot Password
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Enter your account email to receive a password reset token.
                </p>
              </div>
              <form onSubmit={onForgot} className="space-y-4">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@quadra.edu"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
                >
                  Send Reset Instructions
                </button>
              </form>
              <div className="flex justify-between text-xs">
                <Link to="/login" className="text-indigo-600 dark:text-indigo-400 hover:underline">
                  Back to Sign In
                </Link>
                <Link to="/reset-password" className="text-indigo-600 dark:text-indigo-400 hover:underline">
                  Have a reset token?
                </Link>
              </div>
            </>
          )}

          {mode === 'reset' && (
            <>
              <div>
                <h1 className="font-display text-xl font-bold flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Reset Password
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Provide your emailed reset token and choose a new password.
                </p>
              </div>
              <form onSubmit={onReset} className="space-y-4">
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
                >
                  Update Password
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
