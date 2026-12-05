import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { GAME_CATALOG, type ProfileView } from '@pixel/shared';
import { api } from '../api';
import { useAuth } from '../store/auth';
import { ErrorState, Loading, PixelAvatar, PixelBadge, PixelPanel, PixelProgressBar, PixelSprite } from '../components/pixel';
import { ICONS } from '../pixel/sprites';
import { formatDate, tx, useT } from '../i18n';

export function ProfilePage() {
  const { id } = useParams();
  const me = useAuth((s) => s.me)!;
  const userId = id ?? me.user.id;
  const [data, setData] = useState<ProfileView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  const load = useCallback(() => {
    setError(null);
    setData(null);
    api
      .profile(userId)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [userId]);
  useEffect(load, [load]);

  if (error)
    return (
      <div className="page">
        <ErrorState message={tx(error)} onRetry={load} />
      </div>
    );
  if (!data) return <Loading text={t('Loading profile...')} />;
  const isMe = userId === me.user.id;
  const unlocked = data.achievements.filter((a) => a.unlockedAt).length;

  return (
    <div className="page">
      <PixelPanel>
        <div className="row">
          <PixelAvatar avatar={data.user.avatar} size={88} />
          <div className="grow">
            <h1 style={{ margin: 0 }}>{data.user.displayName}</h1>
            <div className="muted small" style={{ color: 'var(--brown)' }}>
              @{data.user.username} - {t('joined {date}', { date: formatDate(data.createdAt) })}
            </div>
            {data.bio && <p style={{ margin: '6px 0 0' }}>{data.bio}</p>}
          </div>
          <div className="row">
            <PixelBadge color="blue">{t('{n} played', { n: data.totals.played })}</PixelBadge>
            <PixelBadge color="green">{t('{n} wins', { n: data.totals.wins })}</PixelBadge>
            {isMe && (
              <Link to="/settings" className="px-btn sm cream">
                {t('Edit')}
              </Link>
            )}
          </div>
        </div>
      </PixelPanel>
      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <PixelPanel title={t('Game statistics')}>
          <table className="px-table">
            <thead>
              <tr>
                <th>{t('Game')}</th>
                <th>{t('Played')}</th>
                <th>{t('Wins')}</th>
                <th>{t('Best')}</th>
              </tr>
            </thead>
            <tbody>
              {data.stats.map((s) => (
                <tr key={s.gameId}>
                  <td>{GAME_CATALOG[s.gameId].name}</td>
                  <td>{s.played}</td>
                  <td>{s.wins}</td>
                  <td>{s.bestScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </PixelPanel>
        <PixelPanel title={t('Achievements {a}/{b}', { a: unlocked, b: data.achievements.length })}>
          <PixelProgressBar value={unlocked} max={data.achievements.length} label={t('{n} unlocked', { n: unlocked })} />
          <ul className="px-list" style={{ marginTop: 8 }}>
            {data.achievements.map((a) => (
              <li key={a.key} style={{ opacity: a.unlockedAt ? 1 : 0.5 }}>
                <PixelSprite sprite={a.unlockedAt ? ICONS.crown : ICONS.mask} color={a.unlockedAt ? '#c9a24a' : '#8a7a6a'} scale={3} />
                <div className="grow">
                  <strong>{tx(a.name)}</strong>
                  <div className="small">{tx(a.description)}</div>
                </div>
                {a.unlockedAt && <span className="tiny">{formatDate(a.unlockedAt)}</span>}
              </li>
            ))}
          </ul>
        </PixelPanel>
      </div>
    </div>
  );
}
