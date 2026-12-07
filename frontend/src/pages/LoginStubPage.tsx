import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogoMark } from '../assets/LogoMark';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { FormField, INPUT_BASE_CLASS } from '../components/ui/FormField';
import { useAuth } from '../hooks/useAuth';
import { SIMULATED_ADMIN_HINT } from '../services/authService';

/**
 * Minimal Stage 2 simulated sign-in stub to exercise RequireAuth and AppShell.
 * Full Login UI refinement happens in Stage 3.
 */
export function LoginStubPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState<string>(SIMULATED_ADMIN_HINT.username);
  const [password, setPassword] = useState<string>(SIMULATED_ADMIN_HINT.password);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || '/';

  if (session) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ username, password });
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="flex items-center gap-2.5">
          <LogoMark className="h-8 w-8" />
          <div>
            <h1 className="text-base font-bold text-foreground">Mbogo Inventory</h1>
            <p className="text-xs text-muted-foreground">Simulated Admin Sign-In (Stage 2)</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <FormField id="login-username" label="Username" required>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={INPUT_BASE_CLASS}
            />
          </FormField>
          <FormField id="login-password" label="Password" required>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={INPUT_BASE_CLASS}
            />
          </FormField>
          {error ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="accent" className="w-full" isLoading={submitting}>
            {submitting ? 'Signing in…' : 'Sign In (Simulated)'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
