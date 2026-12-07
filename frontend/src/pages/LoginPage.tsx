import { Eye, EyeSlash, LockKey, SignIn } from '@phosphor-icons/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogoMark } from '../assets/LogoMark';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorSummary, FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import type { ValidationIssue } from '../components/ui/FormField';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { SIMULATED_ADMIN_HINT } from '../services/authService';

export function LoginPage() {
  const { session, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState<string>(SIMULATED_ADMIN_HINT.username);
  const [password, setPassword] = useState<string>(SIMULATED_ADMIN_HINT.password);
  const [showPassword, setShowPassword] = useState(false);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || '/';

  if (session) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const nextIssues: ValidationIssue[] = [];
    if (!username.trim()) {
      nextIssues.push({ fieldId: 'login-username', message: 'Enter the administrator username.' });
    }
    if (!password) {
      nextIssues.push({ fieldId: 'login-password', message: 'Enter your password.' });
    }
    setIssues(nextIssues);
    if (nextIssues.length > 0) return;

    setSubmitting(true);
    try {
      await login({ username, password });
      showToast('Signed in as Store Administrator.', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const usernameError = issues.find((i) => i.fieldId === 'login-username')?.message;
  const passwordError = issues.find((i) => i.fieldId === 'login-password')?.message;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <LogoMark className="h-10 w-10 shrink-0" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                Mbogo Inventory System
              </h1>
              <p className="text-xs text-muted-foreground">
                Single-Administrator Retail POS &amp; Stock Control
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-secondary">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <LockKey size={14} aria-hidden="true" className="text-primary" />
              <span>Simulated Frontend Sign-In</span>
            </div>
            <p className="mt-1 leading-relaxed">
              This stage runs against frontend mock data. Demo credentials:{' '}
              <code className="font-data rounded bg-white px-1 py-0.5 text-foreground">
                {SIMULATED_ADMIN_HINT.username}
              </code>{' '}
              /{' '}
              <code className="font-data rounded bg-white px-1 py-0.5 text-foreground">
                {SIMULATED_ADMIN_HINT.password}
              </code>
              .
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <ErrorSummary issues={issues} />

            {authError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-900"
              >
                {authError}
              </div>
            ) : null}

            <FormField
              id="login-username"
              label="Administrator Username"
              required
              error={usernameError}
            >
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                aria-invalid={Boolean(usernameError)}
                aria-describedby={usernameError ? 'login-username-error' : undefined}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={INPUT_BASE_CLASS}
                placeholder="admin"
              />
            </FormField>

            <FormField id="login-password" label="Password" required error={passwordError}>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? 'login-password-error' : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT_BASE_CLASS} pr-10`}
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeSlash size={17} aria-hidden="true" />
                  ) : (
                    <Eye size={17} aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>

            <Button
              type="submit"
              variant="accent"
              size="lg"
              className="w-full"
              isLoading={submitting}
            >
              <SignIn size={18} aria-hidden="true" />
              <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
