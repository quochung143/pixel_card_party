import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GAME_CATALOG, GAME_IDS, isGameId } from '@pixel/shared';
import { useAuth } from '../store/auth';
import { useRoom } from '../store/room';
import { GameArt } from '../components/GameArt';
import { PixelBadge, PixelButton, PixelPanel } from '../components/pixel';
import { RoomList } from './Lobby';
import { NotFoundPage } from './NotFound';
import { useT } from '../i18n';
import { gameText, playersLabel } from '../i18n/games';

export function GamesPage() {
  const t = useT();
  return (
    <div className="page">
      <h1>{t('Game Collection')}</h1>
      <p className="muted">{t('Every game runs on the same rooms, friends and profiles - and the server deals every card.')}</p>
      <div className="grid cols-2" style={{ marginTop: 16 }}>
        {GAME_IDS.map((id) => {
          const g = GAME_CATALOG[id];
          return (
            <Link key={id} to={`/games/${id}`} className="px-frame px-tile">
              <GameArt gameId={id} height={140} scale={1.2} />
              <div className="px-tile-body">
                <div className="row between">
                  <h2 style={{ margin: 0 }}>{g.name}</h2>
                  <PixelBadge color="green">{playersLabel(g)}</PixelBadge>
                </div>
                <span>{gameText(id).description}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function GameDetailsPage() {
  const { gameId } = useParams();
  const authed = useAuth((s) => s.status === 'authed');
  const quickPlay = useRoom((s) => s.quickPlay);
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const t = useT();
  if (!isGameId(gameId)) return <NotFoundPage />;
  const g = GAME_CATALOG[gameId];
  const gt = gameText(gameId);

  return (
    <div className="page">
      <Link to="/games" className="small">
        &lt; {t('All games')}
      </Link>
      <div className="grid cols-2" style={{ marginTop: 12 }}>
        <div className="stack">
          <div className="px-frame px-tile">
            <GameArt gameId={gameId} height={180} scale={1.5} />
            <div className="px-tile-body">
              <h1 style={{ margin: 0 }}>{g.name}</h1>
              <span>{gt.description}</span>
              <div className="row">
                <PixelBadge color="green">{playersLabel(g)}</PixelBadge>
                <PixelBadge color="blue">{t('{n} min', { n: g.minutes })}</PixelBadge>
              </div>
              <div className="row">
                {authed ? (
                  <>
                    <PixelButton
                      variant="green"
                      loading={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          nav(`/room/${await quickPlay(gameId)}`);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {t('Quick play')}
                    </PixelButton>
                    <Link className="px-btn" to={`/create?game=${gameId}`}>
                      {t('Create room')}
                    </Link>
                  </>
                ) : (
                  <Link className="px-btn green" to={`/login?next=/games/${gameId}`}>
                    {t('Log in to play')}
                  </Link>
                )}
                <Link className="px-btn cream" to={`/library/${gameId}`}>
                  {t('Card library')}
                </Link>
                {gt.tutorial && (
                  <PixelButton variant="purple" onClick={() => setTutorialStep(0)}>
                    {t('Tutorial')}
                  </PixelButton>
                )}
              </div>
            </div>
          </div>
          {tutorialStep !== null && gt.tutorial && (
            <PixelPanel
              title={t('Tutorial {i}/{n}: {title}', { i: tutorialStep + 1, n: gt.tutorial.length, title: gt.tutorial[tutorialStep].title })}
              aria-live="polite"
            >
              <p>{gt.tutorial[tutorialStep].body}</p>
              <div className="row between">
                <PixelButton size="sm" variant="cream" disabled={tutorialStep === 0} onClick={() => setTutorialStep(tutorialStep - 1)}>
                  {t('Back')}
                </PixelButton>
                {tutorialStep < gt.tutorial.length - 1 ? (
                  <PixelButton size="sm" onClick={() => setTutorialStep(tutorialStep + 1)}>
                    {t('Next')}
                  </PixelButton>
                ) : (
                  <PixelButton size="sm" variant="green" onClick={() => setTutorialStep(null)}>
                    {t('Got it!')}
                  </PixelButton>
                )}
              </div>
            </PixelPanel>
          )}
          {authed && (
            <PixelPanel title={t('Open rooms')}>
              <RoomList gameId={gameId} />
            </PixelPanel>
          )}
        </div>
        <PixelPanel title={t('How to play')}>
          {gt.rules.map((r) => (
            <div key={r.title} style={{ marginBottom: 14 }}>
              <h3>{r.title}</h3>
              <p style={{ margin: 0 }}>{r.body}</p>
            </div>
          ))}
          <h3>{t('Table settings')}</h3>
          <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>
            {g.settings.map((s) => (
              <li key={s.key}>
                {t(s.label)}: {t('default')} <strong>{s.type === 'boolean' ? t(s.default ? 'on' : 'off') : String(s.default)}</strong>
              </li>
            ))}
          </ul>
        </PixelPanel>
      </div>
    </div>
  );
}
