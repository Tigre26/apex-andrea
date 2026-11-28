import { useNavigate } from 'react-router-dom';

/**
 * Torna alla pagina precedente dell'app; se la pagina è stata aperta direttamente
 * (link, preferito, app riaperta) va invece alla pagina indicata in `fallback`.
 */
export default function BackButton({ fallback = '/', className = '' }: { fallback?: string; className?: string }) {
  const navigate = useNavigate();
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
  return (
    <button type="button" className={`back-btn ${className}`} onClick={back} aria-label="Indietro" title="Indietro">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Indietro</span>
    </button>
  );
}
