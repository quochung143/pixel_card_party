import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GAME_CATALOG, type MatchHistoryEntry } from '@pixel/shared';
import { api } from '../api';
import { EmptyState, ErrorState, Loading, PixelBadge, PixelPanel } from '../components/pixel';
import { currentLang, formatDateTime, tx, useT } from '../i18n';

export function useHistory() {
  const [items, setItems] = useState<MatchHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    api
      .matches()
      .then(setItems)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  return { items, error, load };
}

export function placeLabel(p: number) {
  if (currentLang() === 'vi') return `Hạng ${p}`;
  return p === 1 ? '1st' : p === 2 ? '2nd' : p === 3 ? '3rd' : `${p}th`;
}

export function HistoryPage() {
  const { items, error, load } = useHistory();
  const t = useT();
  return (
    <div className="page">
      <h1>{t('Match history')}</h1>
      <PixelPanel>
        {error ? (
          <ErrorState message={tx(error)} onRetry={load} />
        ) : !items ? (
          <Loading />
        ) : items.length === 0 ? (
          <EmptyState title={t('No matches yet')}>
            <Link to="/lobby" className="px-btn green sm">
              {t('Play your first game')}
            </Link>
          </EmptyState>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="px-table">
              <thead>
                <tr>
                  <th>{t('When')}</th>
                  <th>{t('Game')}</th>
                  <th>{t('Place')}</th>
                  <th>{t('Players')}</th>
                  <th>{t('Result')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.matchId}>
                    <td className="small">{formatDateTime(m.endedAt)}</td>
                    <td>{GAME_CATALOG[m.gameId].name}</td>
                    <td>
                      <PixelBadge color={m.place === 1 ? 'yellow' : undefined}>
                        {placeLabel(m.place)} / {m.playerCount}
                      </PixelBadge>
                    </td>
                    <td className="small">{m.players.map((p) => p.displayName).join(', ')}</td>
                    <td className="small">{tx(m.summary)}</td>
                    <td>
                      <Link to={`/results/${m.matchId}`} className="px-btn sm cream">
                        {t('View')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PixelPanel>
    </div>
  );
}
