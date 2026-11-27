import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { useUser } from '../auth';
import { listActivities } from '../lib/db';
import type { Activity } from '../lib/types';
import { date, duration, km, n0, sportLabel } from '../lib/format';
import { TrackPreview } from '../components/TrackPreview';
import { useSettings } from '../settings';
import { tss } from '../lib/metrics';

const PAGE = 30;

export function ActivitiesPage() {
  const user = useUser();
  const { settings } = useSettings();
  const [items, setItems] = useState<Activity[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | undefined>();
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after?: QueryDocumentSnapshot) => {
      setLoading(true);
      try {
        const r = await listActivities(user.uid, PAGE, after);
        setItems((old) => (after ? [...old, ...r.items] : r.items));
        setCursor(r.last);
        setMore(r.items.length === PAGE);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [user.uid],
  );

  useEffect(() => {
    load();
  }, [load]);

  if (!loading && !error && items.length === 0)
    return (
      <div className="empty-state">
        <h2>Nessuna uscita</h2>
        <p className="muted">Importa i tuoi file FIT o lo ZIP dell'export di Garmin/Strava.</p>
        <Link className="btn primary" to="/importa">
          Importa uscite
        </Link>
      </div>
    );

  return (
    <div className="activities">
      {error && <p className="error">{error}</p>}
      <ul className="activity-list">
        {items.map((a) => {
          const t = tss(a.np ?? NaN, a.movingTime, settings.ftp ?? 0).tss;
          return (
            <li key={a.id}>
              <Link to={`/uscita/${a.id}`} className="activity-row">
                <TrackPreview preview={a.preview} />
                <div className="activity-main">
                  <div className="activity-title">{a.name}</div>
                  <div className="activity-date muted">
                    {date(a.startTime)} · {sportLabel(a.sport)}
                  </div>
                  <div className="activity-stats">
                    <span>
                      <b>{km(a.distance)}</b> km
                    </span>
                    <span>
                      <b>{duration(a.movingTime)}</b>
                    </span>
                    <span>
                      <b>{n0(a.elevGain)}</b> m
                    </span>
                    {a.hasPower && (
                      <span>
                        <b>{n0(a.np ?? a.avgPower)}</b> W{a.np ? ' NP' : ''}
                      </span>
                    )}
                    {a.avgHr && (
                      <span>
                        <b>{n0(a.avgHr)}</b> bpm
                      </span>
                    )}
                    {Number.isFinite(t) && (
                      <span>
                        <b>{n0(t)}</b> TSS
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {loading && <div className="spinner" />}
      {more && !loading && items.length > 0 && (
        <button className="btn wide" onClick={() => load(cursor)}>
          Carica altre
        </button>
      )}
    </div>
  );
}
