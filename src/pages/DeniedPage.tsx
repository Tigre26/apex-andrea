import { useState } from 'react';
import type { User } from 'firebase/auth';
import { logout } from '../auth';
import { Logo } from '../components/Logo';

export function DeniedPage({ user }: { user: User }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="center-page">
      <Logo size={48} />
      <h1>Accesso non autorizzato</h1>
      <p>L'account {user.email} non è il proprietario di questa app.</p>
      <div className="card setup">
        <p>
          <b>Primo accesso?</b> Le regole di sicurezza non conoscono ancora il tuo UID. Dalla cartella del progetto:
        </p>
        <pre>
          npm run set-owner -- {user.uid}
          {'\n'}npx firebase deploy --only firestore:rules
        </pre>
        <button
          className="btn"
          onClick={() => {
            navigator.clipboard.writeText(user.uid);
            setCopied(true);
          }}
        >
          {copied ? 'UID copiato' : 'Copia UID'}
        </button>{' '}
        <button className="btn" onClick={() => location.reload()}>
          Riprova
        </button>
      </div>
      <button className="btn ghost" onClick={logout}>
        Esci
      </button>
    </div>
  );
}
