import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useForm } from '../../hooks/useForm.js';
import { I18nProvider } from '../../i18n/I18nContext.jsx';
import { required, email } from '../../utils/validators.js';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';

// Admin login: email + password only. There is no public registration (SRS §9);
// accounts are created by a Super Admin. UI stub: see AuthContext.
function LoginForm() {
  const { admin, login } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useDocumentMeta('Admin sign in');

  const form = useForm({ email: '', password: '' }, { email: [required, email], password: [required] });

  if (admin) return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.validate()) return;
    setBusy(true);
    setFailed(false);
    try {
      await login(form.values.email, form.values.password);
      navigate(location.state?.from || '/admin', { replace: true });
    } catch {
      setFailed(true); // generic message: do not reveal which field was wrong
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (addr) => form.reset({ email: addr, password: 'demo-password' });

  return (
    <div className="login-page">
      <Card className="login-card">
        <img src={settings.logo} alt="" width="52" height="52" />
        <h1 className="login-card__title">Admin sign in</h1>
        <p className="muted">Use the account given to you by the school’s Super Admin.</p>
        <form onSubmit={submit} noValidate>
          <FormField label="Email" type="email" required autoComplete="username" {...form.bind('email')} />
          <FormField label="Password" type="password" required autoComplete="current-password" {...form.bind('password')} />
          {failed && <p className="field__error" role="alert">Email or password is not correct, or the account is inactive.</p>}
          <Button type="submit" icon={LogIn} disabled={busy} className="btn--block">{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>

        <div className="demo-box">
          <p><strong>Demo only</strong> – any password works with these accounts:</p>
          <div className="demo-box__buttons">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => fillDemo('super@sms.edu.bd')}>Super Admin</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => fillDemo('content.a@sms.edu.bd')}>Content Admin</button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function Login() {
  return (
    <I18nProvider fixedLang="en">
      <LoginForm />
    </I18nProvider>
  );
}
