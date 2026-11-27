import { useState } from 'react';
import { login, loginEmulator } from '../auth';
import { Logo } from '../components/Logo';

export function LoginPage() {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="center-page">
      <Logo size={64} />
      <h1>Apex</h1>
      <p className="muted">Le tue uscite, solo per te.</p>
      <button className="btn primary big" onClick={() => login().catch((e) => setErr(e.message))}>
        Accedi con Google
      </button>
      {import.meta.env.VITE_USE_EMULATORS === 'true' && (
        <button className="btn ghost" onClick={() => loginEmulator().catch((e) => setErr(e.message))}>
          Accesso di prova (emulatore)
        </button>
      )}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
