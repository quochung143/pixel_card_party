import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { FriendView } from '@pixel/shared';
import { api } from '../api';
import { useRoom } from '../store/room';
import { toast } from '../store/ui';
import { EmptyState, ErrorState, Loading, PixelAvatar, PixelBadge, PixelButton, PixelPanel } from '../components/pixel';
import { t as tr, tx, useT } from '../i18n';

export function FriendsPage() {
  const [friends, setFriends] = useState<FriendView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const room = useRoom((s) => s.room);
  const invite = useRoom((s) => s.invite);
  const t = useT();

  const load = useCallback(() => {
    setError(null);
    api
      .friends()
      .then(setFriends)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.addFriend(username.trim());
      toast(r.status === 'accepted' ? tr('You are now friends!') : tr('Friend request sent'), 'success');
      setUsername('');
      load();
    } catch (err) {
      toast(err instanceof Error ? tx(err.message) : tr('Failed'), 'error');
    } finally {
      setBusy(false);
    }
  }

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast(tr(msg), 'success');
      load();
    } catch (err) {
      toast(err instanceof Error ? tx(err.message) : tr('Failed'), 'error');
    }
  };

  const groups = {
    incoming: friends?.filter((f) => f.status === 'incoming') ?? [],
    accepted: (friends?.filter((f) => f.status === 'accepted') ?? []).sort((a, b) => Number(b.online) - Number(a.online)),
    outgoing: friends?.filter((f) => f.status === 'outgoing') ?? [],
  };

  return (
    <div className="page">
      <h1>{t('Friends')}</h1>
      <div className="grid cols-2">
        <div className="stack">
          <PixelPanel title={t('Add a friend')}>
            <form className="row" onSubmit={add}>
              <label htmlFor="friend-username" className="sr-only">
                {t('Username')}
              </label>
              <input
                id="friend-username"
                className="px-input grow"
                placeholder={t('Their username')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <PixelButton type="submit" variant="green" loading={busy} disabled={username.trim().length < 3}>
                {t('Send')}
              </PixelButton>
            </form>
          </PixelPanel>
          {groups.incoming.length > 0 && (
            <PixelPanel title={t('Requests')}>
              <ul className="px-list">
                {groups.incoming.map((f) => (
                  <li key={f.user.id}>
                    <PixelAvatar avatar={f.user.avatar} size={32} />
                    <span className="grow">{f.user.displayName}</span>
                    <PixelButton size="sm" variant="green" onClick={() => act(() => api.acceptFriend(f.user.id), 'Friend added!')}>
                      {t('Accept')}
                    </PixelButton>
                    <PixelButton size="sm" variant="cream" onClick={() => act(() => api.removeFriend(f.user.id), 'Request declined')}>
                      {t('Decline')}
                    </PixelButton>
                  </li>
                ))}
              </ul>
            </PixelPanel>
          )}
          {groups.outgoing.length > 0 && (
            <PixelPanel title={t('Pending')}>
              <ul className="px-list">
                {groups.outgoing.map((f) => (
                  <li key={f.user.id}>
                    <PixelAvatar avatar={f.user.avatar} size={32} />
                    <span className="grow">{f.user.displayName}</span>
                    <PixelBadge>{t('waiting')}</PixelBadge>
                    <PixelButton size="sm" variant="cream" onClick={() => act(() => api.removeFriend(f.user.id), 'Request cancelled')}>
                      {t('Cancel')}
                    </PixelButton>
                  </li>
                ))}
              </ul>
            </PixelPanel>
          )}
        </div>
        <PixelPanel title={`${t('My friends')}${friends ? ` (${groups.accepted.length})` : ''}`}>
          {error ? (
            <ErrorState message={tx(error)} onRetry={load} />
          ) : !friends ? (
            <Loading />
          ) : groups.accepted.length === 0 ? (
            <EmptyState title={t("It's quiet here")}>
              <span className="small">{t('Add friends by username to invite them to rooms.')}</span>
            </EmptyState>
          ) : (
            <ul className="px-list">
              {groups.accepted.map((f) => (
                <li key={f.user.id}>
                  <PixelAvatar avatar={f.user.avatar} size={32} online={f.online} />
                  <Link to={`/profile/${f.user.id}`} className="grow" style={{ color: 'inherit' }}>
                    {f.user.displayName}
                  </Link>
                  {room && f.online && (
                    <PixelButton size="sm" variant="blue" onClick={() => void invite(f.user.id)}>
                      {t('Invite')}
                    </PixelButton>
                  )}
                  <PixelButton
                    size="sm"
                    variant="cream"
                    aria-label={t('Remove {name}', { name: f.user.displayName })}
                    onClick={() => act(() => api.removeFriend(f.user.id), 'Friend removed')}
                  >
                    {t('Remove')}
                  </PixelButton>
                </li>
              ))}
            </ul>
          )}
        </PixelPanel>
      </div>
    </div>
  );
}
