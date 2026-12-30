import { useState } from 'react';
import LoadingSpinner from './LoadingSpinner';
import { authAPI, errorMessage } from '../services/api';

const AccountForm = ({ signUp, hasTrialStories }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (signUp && password.length < 8) return setError('Use at least 8 characters for the password.');
    setBusy(true);
    setError('');
    try {
      if (signUp) await authAPI.register({ full_name: name.trim(), email, password });
      else await authAPI.login({ email, password });
      window.location.hash = '/';
    } catch (err) {
      setError(err.response?.status === 422 ? 'Check your name, email and password, then try again.' : errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-5">
      <h1 className="text-3xl font-bold">{signUp ? 'Sign up' : 'Log in'}</h1>
      {hasTrialStories && <p className="text-gray-600">The stories you made will move into your account.</p>}
      {signUp && (
        <div>
          <label htmlFor="name" className="form-label">Your name</label>
          <input id="name" className="input" autoComplete="name" required maxLength={100} pattern=".*\S.*"
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div>
        <label htmlFor="email" className="form-label">Email</label>
        <input id="email" type="email" className="input" autoComplete="email" required
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="password" className="form-label">Password</label>
        <input id="password" type="password" className="input" autoComplete={signUp ? 'new-password' : 'current-password'} required
          aria-describedby={signUp ? 'password-hint' : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
        {signUp && <p id="password-hint" className="mt-1 text-sm text-gray-600">At least 8 characters</p>}
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary h-12 w-full text-base">
        {busy ? <LoadingSpinner text="One moment…" /> : signUp ? 'Sign up' : 'Log in'}
      </button>
      <p className="text-center text-gray-600">
        {signUp ? 'Already have an account? ' : 'New here? '}
        <a href={signUp ? '#/login' : '#/signup'} className="font-medium text-primary-700 underline">
          {signUp ? 'Log in' : 'Sign up'}
        </a>
      </p>
    </form>
  );
};

export default AccountForm;
