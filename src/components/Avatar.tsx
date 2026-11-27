import { useState } from 'react';
import type { User } from 'firebase/auth';

/** Foto del profilo Google, o l'iniziale se manca. */
export function Avatar({ user, size = 48 }: { user: User; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initial = (user.displayName ?? user.email ?? '?').trim()[0]?.toUpperCase();
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (user.photoURL && !broken)
    return (
      <img
        className="avatar"
        src={user.photoURL}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    );
  return (
    <div className="avatar avatar-initial" style={style}>
      {initial}
    </div>
  );
}

/** Icona del tipo di attività (bici per tutto ciò che è ciclismo). */
export function SportIcon({ sport }: { sport: string }) {
  if (sport === 'running' || sport === 'walking' || sport === 'hiking')
    return (
      <svg className="sport-icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="14" cy="4" r="2" fill="currentColor" />
        <path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 3 3 3 1M11 15l-1-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg className="sport-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5.5" cy="16.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18.5" cy="16.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M5.5 16.5L9 9h7l2.5 7.5M9 9l3.5 7.5L16 9M8 6h3M15 6.5l1 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
