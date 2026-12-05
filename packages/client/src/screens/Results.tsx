import { Link, useParams } from 'react-router-dom';
import { GAME_CATALOG, type GameId, type Placement } from '@pixel/shared';
import { useAuth } from '../store/auth';
import { useRoom } from '../store/room';
import { EmptyState, ErrorState, Loading, PixelBadge, PixelPanel, PixelSprite } from '../components/pixel';
import { ICONS } from '../pixel/sprites';
import { placeLabel, useHistory } from './History';
import { formatDateTime, tx, useT } from '../i18n';

export function ResultsTable({ placements, meId }: { placements: Placement[]; meId?: string }) {
  const t = useT();
  return (
    <ol className="px-list" style={{ padding: 0 }}>
      {[...placements]
        .sort((a, b) => a.place - b.place)
        .map((p) => (
          <li key={p.userId} style={{ background: p.userId === meId ? 'rgba(232,168,124,.25)' : undefined }}>
            <span className={`font-pixel small ${p.place === 1 ? 'place-1' : ''}`} style={{ width: 44 }}>
              {placeLabel(p.place)}
            </span>
            {p.place === 1 && <PixelSprite sprite={ICONS.crown} color="#c9a24a" scale={3} title={t('Winner')} />}
            <strong className="grow">
              {p.displayName}
              {p.userId === meId && ` (${t('you')})`}
            </strong>
            <span className="small">{tx(p.detail)}</span>
            <PixelBadge color="blue">{t('{n} pts', { n: p.score })}</PixelBadge>
          </li>
        ))}
    </ol>
  );
}

export function ResultsPage() {
  const { matchId } = useParams();
  const me = useAuth((s) => s.me);
  const latest = useRoom((s) => s.results);
  const { items, error, load } = useHistory();
  const t = useT();

  let gameId: GameId | null = null;
  let placements: Placement[] | null = null;
  let summary = '';
  let when = '';
  if (!matchId && latest) {
    gameId = latest.gameId;
    placements = latest.placements;
    summary = latest.summary;
    when = formatDateTime(latest.endedAt);
  } else if (items) {
    const m = matchId ? items.find((x) => x.matchId === matchId) : items[0];
    if (m) {
      gameId = m.gameId;
      summary = m.summary;
      when = formatDateTime(m.endedAt);
      placements = m.players.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        place: p.place,
        score: p.userId === me?.user.id ? m.score : 0,
        detail: '',
      }));
    }
  }

  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <h1>{t('Game results')}</h1>
      <PixelPanel title={gameId ? GAME_CATALOG[gameId].name : t('Results')}>
        {placements && gameId ? (
          <>
            <p style={{ marginTop: 0 }}>
              <strong>{tx(summary)}</strong>
              <br />
              <span className="small">{when}</span>
            </p>
            <ResultsTable placements={placements} meId={me?.user.id} />
          </>
        ) : error ? (
          <ErrorState message={tx(error)} onRetry={load} />
        ) : !items ? (
          <Loading />
        ) : (
          <EmptyState title={t('No results to show')}>
            <Link to="/lobby" className="px-btn sm green">
              {t('Go play!')}
            </Link>
          </EmptyState>
        )}
      </PixelPanel>
      <div className="row" style={{ marginTop: 12 }}>
        <Link to="/history" className="px-btn cream">
          {t('Match history')}
        </Link>
        <Link to="/lobby" className="px-btn green">
          {t('Back to lobby')}
        </Link>
      </div>
    </div>
  );
}
