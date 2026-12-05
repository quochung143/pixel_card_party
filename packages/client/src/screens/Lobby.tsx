import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_CATALOG, GAME_IDS, type FriendView, type GameId, type RoomView } from '@pixel/shared';
import { api } from '../api';
import { useAuth } from '../store/auth';
import { useRoom } from '../store/room';
import { useConnection } from '../net/socket';
import { GameArt } from '../components/GameArt';
import { EmptyState, ErrorState, Loading, PixelAvatar, PixelBadge, PixelButton, PixelPanel } from '../components/pixel';
import { t as tr, useT } from '../i18n';
import { playersLabel } from '../i18n/games';

export function RoomList({ gameId }: { gameId?: GameId }) {
  const [rooms, setRooms] = useState<RoomView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const join = useRoom((s) => s.join);
  const nav = useNavigate();
  const t = useT();

  const load = useCallback(() => {
    setError(null);
    api
      .rooms(gameId)
      .then(setRooms)
      .catch((e) => setError(e.message));
  }, [gameId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  if (error) return <ErrorState message={tr(error)} onRetry={load} />;
  if (!rooms) return <Loading text={t('Looking for tables...')} />;
  if (!rooms.length)
    return (
      <EmptyState title={t('No open public rooms')}>
        <span className="small">{t('Be the first - create one!')}</span>
      </EmptyState>
    );
  return (
    <ul className="px-list">
      {rooms.map((r) => (
        <li key={r.code}>
          <div className="grow">
            <strong>{r.name}</strong>
            <div className="row tiny" style={{ gap: 6 }}>
              <PixelBadge>{GAME_CATALOG[r.gameId].name}</PixelBadge>
              <PixelBadge color="blue">
                {r.players.length}/{r.maxPlayers}
              </PixelBadge>
              <span className="font-pixel tiny">{r.code}</span>
            </div>
          </div>
          <PixelButton
            size="sm"
            variant="green"
            onClick={async () => {
              const code = await join(r.code);
              nav(`/room/${code}`);
            }}
          >
            {t('Join')}
          </PixelButton>
        </li>
      ))}
    </ul>
  );
}

function OnlineFriends() {
  const [friends, setFriends] = useState<FriendView[] | null>(null);
  const t = useT();
  useEffect(() => {
    api
      .friends()
      .then(setFriends)
      .catch(() => setFriends([]));
  }, []);
  if (!friends) return <Loading />;
  const accepted = friends.filter((f) => f.status === 'accepted').sort((a, b) => Number(b.online) - Number(a.online));
  if (!accepted.length)
    return (
      <EmptyState title={t('No friends yet')}>
        <Link to="/friends" className="px-btn sm cream">
          {t('Find friends')}
        </Link>
      </EmptyState>
    );
  return (
    <ul className="px-list">
      {accepted.slice(0, 8).map((f) => (
        <li key={f.user.id}>
          <PixelAvatar avatar={f.user.avatar} size={30} online={f.online} />
          <Link to={`/profile/${f.user.id}`} className="grow" style={{ color: 'inherit' }}>
            {f.user.displayName}
          </Link>
          <span className="tiny">{f.online ? t('online') : t('offline')}</span>
        </li>
      ))}
    </ul>
  );
}

export function LobbyPage() {
  const me = useAuth((s) => s.me)!;
  const quickPlay = useRoom((s) => s.quickPlay);
  const conn = useConnection((s) => s.status);
  const nav = useNavigate();
  const [busy, setBusy] = useState<GameId | null>(null);
  const t = useT();

  return (
    <div className="page">
      <div className="row between" style={{ marginBottom: 16 }}>
        <div className="row">
          <PixelAvatar avatar={me.user.avatar} size={52} />
          <div>
            <h1 style={{ margin: 0 }}>{t('Hi, {name}!', { name: me.user.displayName })}</h1>
            <span className="muted small">{t('Pick a game, or join friends with a code.')}</span>
          </div>
        </div>
        <div className="row">
          <Link to="/join" className="px-btn blue">
            {t('Join by code')}
          </Link>
          <Link to="/create" className="px-btn green">
            {t('Create room')}
          </Link>
        </div>
      </div>

      <h2>{t('Quick play')}</h2>
      <div className="grid cols-3" style={{ marginBottom: 24 }}>
        {GAME_IDS.map((id) => {
          const g = GAME_CATALOG[id];
          return (
            <div key={id} className="px-frame px-tile">
              <GameArt gameId={id} height={100} />
              <div className="px-tile-body">
                <h3>{g.name}</h3>
                <span className="tiny" style={{ color: 'var(--brown)' }}>
                  {playersLabel(g)}
                </span>
                <div className="row" style={{ gap: 4 }}>
                  <PixelButton
                    size="sm"
                    variant="green"
                    loading={busy === id}
                    disabled={conn !== 'online'}
                    aria-label={t('Quick play {game}', { game: g.name })}
                    onClick={async () => {
                      setBusy(id);
                      try {
                        nav(`/room/${await quickPlay(id)}`);
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    {t('Play')}
                  </PixelButton>
                  <Link to={`/games/${id}`} className="px-btn sm cream">
                    {t('Rules')}
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid cols-2">
        <PixelPanel title={t('Open rooms')}>
          <RoomList />
        </PixelPanel>
        <PixelPanel title={t('Friends')}>
          <OnlineFriends />
        </PixelPanel>
      </div>
    </div>
  );
}
