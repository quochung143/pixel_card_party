import { Link } from 'react-router-dom';
import { GAME_CATALOG, GAME_IDS } from '@pixel/shared';
import { useAuth } from '../store/auth';
import { GameArt } from '../components/GameArt';
import { PixelPanel } from '../components/pixel';
import { useT } from '../i18n';
import { gameText, playersLabel } from '../i18n/games';

export function LandingPage() {
  const authed = useAuth((s) => s.status === 'authed');
  const t = useT();
  return (
    <div className="page">
      <section className="hero">
        <div className="float" style={{ display: 'inline-block' }}>
          <GameArt gameId="color-clash" height={140} scale={1.2} />
        </div>
        <h1 style={{ marginTop: 24 }}>PIXEL PARTY</h1>
        <p className="tag">
          {t('Five cozy card games, one table. Grab your friends, share a room code and play online - right in your browser.')}
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          {authed ? (
            <Link to="/lobby" className="px-btn lg green">
              {t('Enter the Lobby')}
            </Link>
          ) : (
            <>
              <Link to="/register" className="px-btn lg green">
                {t('Create account')}
              </Link>
              <Link to="/login" className="px-btn lg cream">
                {t('Log in')}
              </Link>
            </>
          )}
        </div>
      </section>

      <div className="grid cols-3" style={{ marginTop: 32 }}>
        {GAME_IDS.map((id) => {
          const g = GAME_CATALOG[id];
          const gt = gameText(id);
          return (
            <Link key={id} to={`/games/${id}`} className="px-frame px-tile" aria-label={t('{game} details', { game: g.name })}>
              <GameArt gameId={id} />
              <div className="px-tile-body">
                <h3>{g.name}</h3>
                <span className="small">{gt.tagline}</span>
                <span className="tiny muted" style={{ color: 'var(--brown)' }}>
                  {playersLabel(g)} - {t('{n} min', { n: g.minutes })}
                </span>
              </div>
            </Link>
          );
        })}
        <PixelPanel title={t('How it works')}>
          <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
            <li>{t('Make an account (takes 10 seconds).')}</li>
            <li>{t('Create a room and share the 5-letter code.')}</li>
            <li>{t('Ready up and play - the server deals, shuffles and keeps everyone honest.')}</li>
          </ol>
        </PixelPanel>
      </div>
    </div>
  );
}
