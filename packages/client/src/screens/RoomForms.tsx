import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GAME_CATALOG, GAME_IDS, defaultSettings, isGameId, type GameId } from '@pixel/shared';
import { useRoom } from '../store/room';
import { useConnection } from '../net/socket';
import { GameArt } from '../components/GameArt';
import { SettingsForm } from '../components/SettingsForm';
import { Loading, PixelButton, PixelPanel } from '../components/pixel';
import { t as tr, useT } from '../i18n';

export function CreateRoomPage() {
  const [sp] = useSearchParams();
  const initial = sp.get('game');
  const [gameId, setGameId] = useState<GameId>(isGameId(initial) ? initial : 'color-clash');
  const [isPrivate, setPrivate] = useState(true);
  const [name, setName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(GAME_CATALOG[gameId].maxPlayers);
  const [settings, setSettings] = useState(defaultSettings(gameId));
  const [busy, setBusy] = useState(false);
  const create = useRoom((s) => s.create);
  const conn = useConnection((s) => s.status);
  const nav = useNavigate();
  const meta = GAME_CATALOG[gameId];
  const t = useT();

  function pick(id: GameId) {
    setGameId(id);
    setSettings(defaultSettings(id));
    setMaxPlayers(GAME_CATALOG[id].maxPlayers);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const code = await create({ gameId, isPrivate, name: name.trim() || undefined, maxPlayers, settings });
      nav(`/room/${code}`);
    } catch {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>{t('Create a room')}</h1>
      <form onSubmit={submit} className="stack">
        <PixelPanel title={t('1. Pick a game')}>
          <div
            className="grid"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}
            role="radiogroup"
            aria-label={t('Game')}
          >
            {GAME_IDS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={gameId === id}
                className="px-frame px-tile"
                style={{
                  cursor: 'pointer',
                  border: 'none',
                  outline: gameId === id ? '4px solid var(--orange)' : undefined,
                  outlineOffset: 4,
                }}
                onClick={() => pick(id)}
              >
                <GameArt gameId={id} height={80} scale={0.7} />
                <div className="px-tile-body" style={{ padding: 10 }}>
                  <span className="font-pixel tiny">{GAME_CATALOG[id].name}</span>
                </div>
              </button>
            ))}
          </div>
        </PixelPanel>
        <PixelPanel title={t('2. Room options')}>
          <div className="grid cols-2">
            <div className="field">
              <label htmlFor="room-name">{t('Room name')}</label>
              <input
                id="room-name"
                className="px-input"
                maxLength={32}
                placeholder={t('My {game} table', { game: meta.name })}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="room-max">{t('Max players')}</label>
              <input
                id="room-max"
                className="px-input"
                type="number"
                min={meta.minPlayers}
                max={meta.maxPlayers}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
              />
            </div>
          </div>
          <label className="px-toggle" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={isPrivate} onChange={(e) => setPrivate(e.target.checked)} />
            {t('Private room (only people with the code can join)')}
          </label>
        </PixelPanel>
        <PixelPanel title={t('3. Table rules')}>
          <SettingsForm gameId={gameId} value={settings} onChange={setSettings} />
        </PixelPanel>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <PixelButton type="submit" variant="green" size="lg" loading={busy} disabled={conn !== 'online'}>
            {t('Create room')}
          </PixelButton>
        </div>
      </form>
    </div>
  );
}

export function JoinRoomPage() {
  const params = useParams();
  const [code, setCode] = useState(params.code?.toUpperCase() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const join = useRoom((s) => s.join);
  const conn = useConnection((s) => s.status);
  const nav = useNavigate();
  const autoTried = useRef(false);
  const t = useT();

  async function go(c: string) {
    setBusy(true);
    setError(null);
    try {
      nav(`/room/${await join(c)}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join');
      setBusy(false);
    }
  }

  useEffect(() => {
    if (params.code && conn === 'online' && !autoTried.current) {
      autoTried.current = true;
      void go(params.code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code, conn]);

  if (params.code && busy) return <Loading text={t('Joining {code}...', { code: params.code.toUpperCase() })} />;

  return (
    <div className="page" style={{ maxWidth: 480 }}>
      <PixelPanel title={t('Join a room')}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void go(code);
          }}
        >
          <div className="field">
            <label htmlFor="join-code">{t('Room code')}</label>
            <input
              id="join-code"
              className="px-input font-pixel"
              style={{ fontSize: 22, letterSpacing: 8, textAlign: 'center', textTransform: 'uppercase' }}
              maxLength={5}
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>
          {error && (
            <p className="field-error" role="alert">
              {tr(error)}
            </p>
          )}
          <PixelButton type="submit" variant="green" block loading={busy} disabled={code.length !== 5 || conn !== 'online'}>
            {t('Join')}
          </PixelButton>
          {conn !== 'online' && <p className="small center">{t('Connecting to the server...')}</p>}
        </form>
      </PixelPanel>
    </div>
  );
}
