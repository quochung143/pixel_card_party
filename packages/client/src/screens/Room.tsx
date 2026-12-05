import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GAME_CATALOG, type FriendView, type SettingValue } from '@pixel/shared';
import { api } from '../api';
import { useAuth } from '../store/auth';
import { useRoom } from '../store/room';
import { useConnection } from '../net/socket';
import { toast } from '../store/ui';
import { sfx } from '../audio';
import { Chat } from '../components/Chat';
import { SettingsForm } from '../components/SettingsForm';
import { GameArt } from '../components/GameArt';
import {
  Confetti,
  ErrorState,
  Loading,
  PixelAvatar,
  PixelBadge,
  PixelButton,
  PixelModal,
  PixelPanel,
  PixelProgressBar,
} from '../components/pixel';
import { PhaserStage } from '../game/PhaserStage';
import { describeCardFor } from '../game/cardInfo';
import { CardTip } from '../components/CardTip';
import { CLIENT_GAMES } from '../game/registry';
import { emptyUi, type ControlsCtx, type GameUiState } from '../game/types';
import type { SceneBridge } from '../game/TableScene';
import { ResultsTable } from './Results';
import { t as tr, tx, useLang, useT } from '../i18n';

/* ------------------------------------------------------------------ room */
export default function RoomPage() {
  const { code = '' } = useParams();
  const room = useRoom((s) => s.room);
  const restoring = useRoom((s) => s.restoring);
  const kicked = useRoom((s) => s.kicked);
  const snapshot = useRoom((s) => s.snapshot);
  const join = useRoom((s) => s.join);
  const conn = useConnection((s) => s.status);
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);
  const nav = useNavigate();
  const upper = code.toUpperCase();
  const t = useT();

  useEffect(() => {
    if (kicked) nav('/lobby', { replace: true });
  }, [kicked, nav]);

  useEffect(() => {
    if (room?.code === upper || restoring || conn !== 'online' || tried.current) return;
    tried.current = true;
    join(upper).catch((e) => setError(e instanceof Error ? e.message : 'Could not join'));
  }, [room, upper, restoring, conn, join]);

  if (error)
    return (
      <div className="page" style={{ maxWidth: 520 }}>
        <PixelPanel title={t('Room {code}', { code: upper })}>
          <ErrorState message={tx(error)} />
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link to="/lobby" className="px-btn">
              {t('Back to lobby')}
            </Link>
          </div>
        </PixelPanel>
      </div>
    );
  if (!room || room.code !== upper)
    return <Loading text={conn === 'online' ? t('Joining {code}...', { code: upper }) : t('Connecting...')} />;

  const inGame = (room.status === 'PLAYING' || room.status === 'FINISHED') && snapshot;
  return inGame ? <GameView /> : <WaitingRoom />;
}

/* ---------------------------------------------------------- waiting room */
function WaitingRoom() {
  const room = useRoom((s) => s.room)!;
  const me = useAuth((s) => s.me)!;
  const { setReady, start, leave, kick, updateSettings, invite, returnToLobby } = useRoom();
  const results = useRoom((s) => s.results);
  const nav = useNavigate();
  const meta = GAME_CATALOG[room.gameId];
  const isHost = room.hostId === me.user.id;
  const mine = room.players.find((p) => p.userId === me.user.id);
  const [draft, setDraft] = useState<Record<string, SettingValue> | null>(null);
  const [friends, setFriends] = useState<FriendView[]>([]);
  const [busy, setBusy] = useState(false);
  const t = useT();

  useEffect(() => {
    api
      .friends()
      .then(setFriends)
      .catch(() => {});
  }, []);

  const link = `${location.origin}/join/${room.code}`;
  const enough = room.players.length >= room.minPlayers;
  const allReady = room.players.every((p) => p.ready);

  return (
    <div className="page">
      {room.status === 'STARTING' && (
        <div className="px-modal-backdrop" role="status">
          <PixelPanel title={t('Get ready!')}>
            <div className="state-box">
              <GameArt gameId={room.gameId} height={110} />
              <span className="font-pixel small">{t('Shuffling the deck...')}</span>
            </div>
          </PixelPanel>
        </div>
      )}
      <div className="row between" style={{ marginBottom: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>{room.name}</h1>
          <div className="row" style={{ gap: 6 }}>
            <PixelBadge color="orange">{meta.name}</PixelBadge>
            <PixelBadge color={room.isPrivate ? 'purple' : 'green'}>{room.isPrivate ? t('Private') : t('Public')}</PixelBadge>
            <PixelBadge color="blue">{t('{a}/{b} players', { a: room.players.length, b: room.maxPlayers })}</PixelBadge>
            <PixelBadge color={room.status === 'READY' ? 'green' : 'dark'}>{t(room.status)}</PixelBadge>
          </div>
        </div>
        <PixelButton
          variant="red"
          onClick={async () => {
            await leave();
            nav('/lobby');
          }}
        >
          {t('Leave room')}
        </PixelButton>
      </div>

      {results && (
        <PixelPanel title={t('Last match')} style={{ marginBottom: 16 }}>
          <ResultsTable placements={results.placements} meId={me.user.id} />
          {isHost && room.status === 'FINISHED' && (
            <PixelButton variant="green" onClick={() => void returnToLobby()}>
              {t('Set up a rematch')}
            </PixelButton>
          )}
        </PixelPanel>
      )}

      <div className="grid cols-2">
        <div className="stack">
          <PixelPanel title={t('Invite code')}>
            <div className="row between">
              <span className="font-pixel" style={{ fontSize: 28, letterSpacing: 6 }} data-testid="room-code">
                {room.code}
              </span>
              <PixelButton
                size="sm"
                variant="cream"
                onClick={() => {
                  void navigator.clipboard?.writeText(link).then(
                    () => toast('Invite link copied!', 'success'),
                    () => toast(link, 'info'),
                  );
                }}
              >
                {t('Copy link')}
              </PixelButton>
            </div>
            <p className="small" style={{ marginBottom: 0 }}>
              {t('Friends can enter this code on the Join screen, or open the link.')}
            </p>
          </PixelPanel>

          <PixelPanel title={`${t('Players')} (${room.players.length}/${room.maxPlayers})`}>
            <ul className="px-list">
              {room.players.map((p) => (
                <li key={p.userId}>
                  <PixelAvatar avatar={p.avatar} size={36} online={p.connected} />
                  <span className="grow">
                    <strong>{p.displayName}</strong> {p.userId === me.user.id && <span className="small">({t('you')})</span>}
                  </span>
                  {p.isHost && <PixelBadge color="yellow">{t('Host')}</PixelBadge>}
                  <PixelBadge color={p.ready ? 'green' : undefined}>{p.ready ? t('Ready') : t('Not ready')}</PixelBadge>
                  {isHost && p.userId !== me.user.id && (
                    <PixelButton
                      size="sm"
                      variant="cream"
                      aria-label={t('Kick {name}', { name: p.displayName })}
                      onClick={() => void kick(p.userId)}
                    >
                      {t('Kick')}
                    </PixelButton>
                  )}
                </li>
              ))}
              {Array.from({ length: room.maxPlayers - room.players.length }, (_, i) => (
                <li key={`empty-${i}`} className="muted small" style={{ color: 'var(--brown)' }}>
                  {t('Empty seat...')}
                </li>
              ))}
            </ul>
            <div className="row" style={{ marginTop: 12 }}>
              <PixelButton
                variant={mine?.ready ? 'cream' : 'green'}
                onClick={() => void setReady(!mine?.ready)}
                disabled={room.status === 'FINISHED'}
                data-testid="ready-btn"
              >
                {mine?.ready ? t('Not ready') : t("I'm ready!")}
              </PixelButton>
              {isHost && (
                <PixelButton
                  variant="orange"
                  loading={busy}
                  disabled={room.status !== 'READY'}
                  data-testid="start-btn"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await start();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t('Start game')}
                </PixelButton>
              )}
            </div>
            <p className="small" style={{ marginBottom: 0 }}>
              {!enough
                ? t('Waiting for at least {n} players...', { n: room.minPlayers })
                : !allReady
                  ? t('Waiting for everyone to ready up...')
                  : isHost
                    ? t('Everyone is ready - start when you like!')
                    : t('Everyone is ready - waiting for the host to start.')}
            </p>
          </PixelPanel>
        </div>

        <div className="stack">
          <PixelPanel
            title={t('Table rules')}
            actions={
              isHost && draft ? (
                <>
                  <PixelButton size="sm" variant="cream" onClick={() => setDraft(null)}>
                    {t('Cancel')}
                  </PixelButton>
                  <PixelButton
                    size="sm"
                    variant="green"
                    onClick={async () => {
                      await updateSettings({ settings: draft });
                      setDraft(null);
                    }}
                  >
                    {t('Save')}
                  </PixelButton>
                </>
              ) : isHost && room.status !== 'FINISHED' ? (
                <PixelButton size="sm" variant="cream" onClick={() => setDraft(room.settings)}>
                  {t('Edit')}
                </PixelButton>
              ) : undefined
            }
          >
            <SettingsForm gameId={room.gameId} value={draft ?? room.settings} onChange={setDraft} disabled={!draft} />
          </PixelPanel>
          {friends.some((f) => f.status === 'accepted' && f.online) && (
            <PixelPanel title={t('Invite online friends')}>
              <ul className="px-list">
                {friends
                  .filter((f) => f.status === 'accepted' && f.online && !room.players.some((p) => p.userId === f.user.id))
                  .map((f) => (
                    <li key={f.user.id}>
                      <PixelAvatar avatar={f.user.avatar} size={28} online />
                      <span className="grow">{f.user.displayName}</span>
                      <PixelButton size="sm" variant="blue" onClick={() => void invite(f.user.id)}>
                        {t('Invite')}
                      </PixelButton>
                    </li>
                  ))}
              </ul>
            </PixelPanel>
          )}
          <PixelPanel title={t('Chat')}>
            <Chat />
          </PixelPanel>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ turn timer */
function TurnTimer({ deadline, offset, total }: { deadline: number | null; offset: number; total: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  if (!deadline) return null;
  const left = Math.max(0, (deadline - (now + offset)) / 1000);
  const tone = left < 5 ? 'danger' : left < 10 ? 'warn' : undefined;
  return (
    <div style={{ width: 160 }}>
      <PixelProgressBar value={left} max={Math.max(total, left)} tone={tone} label={`${Math.ceil(left)}s`} />
    </div>
  );
}

/* -------------------------------------------------------------- game view */
function GameView() {
  const room = useRoom((s) => s.room)!;
  const snap = useRoom((s) => s.snapshot)!;
  const results = useRoom((s) => s.results);
  const acting = useRoom((s) => s.acting);
  const offset = useRoom((s) => s.clockOffset);
  const { sendAction, leave, returnToLobby } = useRoom();
  const me = useAuth((s) => s.me)!;
  const nav = useNavigate();
  const [ui, setUiState] = useState<GameUiState>(emptyUi);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showResults, setShowResults] = useState(true);
  const client = CLIENT_GAMES[room.gameId];
  const logRef = useRef<HTMLDivElement>(null);
  const meta = GAME_CATALOG[room.gameId];
  const t = useT();
  const lang = useLang((s) => s.lang);

  const [hover, setHover] = useState<{ card: unknown; x: number; y: number } | null>(null);
  const setUi = useCallback((patch: Partial<GameUiState>) => setUiState((u) => ({ ...u, ...patch })), []);
  const name = useCallback(
    (id: string) => (id === me.user.id ? tr('You') : (room.players.find((p) => p.userId === id)?.displayName ?? tr('Someone'))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lang re-creates the name helper so controls re-render
    [room.players, me.user.id, lang],
  );

  // reset transient selections when the game moves on
  useEffect(() => {
    setUiState((u) => ({ ...u, selected: u.selected.filter((id) => JSON.stringify(snap.private).includes(`"${id}"`)), pending: null }));
  }, [snap.version, snap.private]);

  // turn notification sound
  const myTurn = snap.activePlayerIds.includes(me.user.id);
  const prevTurn = useRef(myTurn);
  useEffect(() => {
    if (myTurn && !prevTurn.current) sfx('turn');
    prevTurn.current = myTurn;
  }, [myTurn]);

  useEffect(() => {
    if (results) sfx(results.placements.find((p) => p.userId === me.user.id)?.place === 1 ? 'win' : 'lose');
    setShowResults(true);
  }, [results, me.user.id]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [snap.log.length]);

  const ctx: ControlsCtx = useMemo(
    () => ({
      snap,
      pub: snap.public,
      priv: snap.private,
      room,
      meId: me.user.id,
      acting,
      ui,
      setUi,
      send: sendAction,
      name,
    }),
    [snap, room, me.user.id, acting, ui, setUi, sendAction, name],
  );

  const bridge: SceneBridge = useMemo(
    () => ({
      snapshot: snap,
      room,
      meId: me.user.id,
      cardBack: me.settings.cardBack,
      lang,
      reducedMotion: me.settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      selected: ui.selected,
      targetable: client?.targetable?.(ctx) ?? [],
      onCardClick: (id) => client?.onCardClick(id, ctxRef.current),
      onCardHover: (card, x, y) => setHover(card ? { card, x, y } : null),
      onSeatClick: (id) => client?.onSeatClick?.(id, ctxRef.current),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snap, room, me, ui.selected, ui.pending, ui.target, lang],
  );
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const hoverInfo = hover ? describeCardFor(room.gameId, hover.card) : null;

  if (!client) return <ErrorState message={t('This game cannot be displayed.')} />;
  const turnSeconds = Number(room.settings.turnSeconds ?? 30);
  const myPlace = results?.placements.find((p) => p.userId === me.user.id)?.place;
  const isHost = room.hostId === me.user.id;

  return (
    <div className="game-layout">
      <div className="game-main">
        <div className="hud-bar">
          <PixelBadge color="orange">{meta.name}</PixelBadge>
          <PixelBadge color="dark">{t('Room {code}', { code: room.code })}</PixelBadge>
          <strong className="font-pixel tiny grow" aria-live="polite" data-testid="turn-status">
            {client.status(ctx)}
          </strong>
          <TurnTimer deadline={snap.deadline} offset={offset} total={snap.activePlayerIds.length ? turnSeconds : 6} />
          <PixelButton size="sm" variant="red" onClick={() => (results ? void leave().then(() => nav('/lobby')) : setConfirmLeave(true))}>
            {t('Leave')}
          </PixelButton>
        </div>
        <div className="game-stage">
          <PhaserStage SceneClass={client.Scene} bridge={bridge} />
          {hover && hoverInfo && (
            <CardTip
              info={hoverInfo}
              style={{
                position: 'absolute',
                left: hover.x,
                top: hover.y,
                // keep the box on the stage: flip left / up near the right and bottom edges
                transform: `translate(${hover.x > 420 ? 'calc(-100% - 14px)' : '14px'}, ${hover.y > 260 ? 'calc(-100% - 10px)' : '10px'})`,
                pointerEvents: 'none',
                zIndex: 5,
              }}
            />
          )}
        </div>
        <div className="px-frame game-controls" style={{ background: 'var(--cream)' }}>
          {results ? (
            <div className="row">
              <strong className="grow">{tx(results.summary)}</strong>
              <PixelButton size="sm" variant="cream" onClick={() => setShowResults(true)}>
                {t('Show results')}
              </PixelButton>
            </div>
          ) : (
            <client.Controls ctx={ctx} />
          )}
        </div>
      </div>
      <aside className="game-side">
        <PixelPanel dark title={t('Players')}>
          <ul className="px-list">
            {room.players.map((p) => (
              <li key={p.userId} style={{ padding: '6px 2px' }}>
                <PixelAvatar avatar={p.avatar} size={26} online={p.connected} />
                <span className="grow small">
                  {p.displayName}
                  {p.userId === me.user.id && ` (${t('you')})`}
                </span>
                {snap.activePlayerIds.includes(p.userId) && <PixelBadge color="yellow">{t('Turn')}</PixelBadge>}
                {!p.connected && <PixelBadge color="red">{t('Away')}</PixelBadge>}
              </li>
            ))}
          </ul>
        </PixelPanel>
        <PixelPanel dark title={t('Game log')} style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="log-box" ref={logRef} aria-live="polite" aria-label={t('Game log')} data-testid="game-log">
            {snap.log.map((l) => (
              <p key={l.id}>{tx(l.text)}</p>
            ))}
          </div>
        </PixelPanel>
        <PixelPanel dark title={t('Chat')} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Chat dark />
        </PixelPanel>
      </aside>

      <PixelModal open={confirmLeave} title={t('Leave the match?')} onClose={() => setConfirmLeave(false)}>
        <p>{t('Leaving now forfeits the match. Are you sure?')}</p>
        <div className="row">
          <PixelButton
            variant="red"
            onClick={async () => {
              await leave();
              nav('/lobby');
            }}
          >
            {t('Forfeit & leave')}
          </PixelButton>
          <PixelButton variant="cream" onClick={() => setConfirmLeave(false)}>
            {t('Keep playing')}
          </PixelButton>
        </div>
      </PixelModal>

      {results && showResults && (
        <>
          {myPlace === 1 && <Confetti />}
          <PixelModal open title={myPlace === 1 ? t('Victory!') : t('Game over')} onClose={() => setShowResults(false)}>
            <div className={myPlace === 1 ? '' : 'shake'}>
              <p style={{ marginTop: 0 }}>
                <strong>{tx(results.summary)}</strong>
              </p>
              <ResultsTable placements={results.placements} meId={me.user.id} />
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              {isHost ? (
                <PixelButton variant="green" onClick={() => void returnToLobby()} data-testid="rematch-btn">
                  {t('Rematch')}
                </PixelButton>
              ) : (
                <span className="small">{t('The host can set up a rematch.')}</span>
              )}
              <PixelButton variant="cream" onClick={() => setShowResults(false)}>
                {t('View table')}
              </PixelButton>
              <PixelButton
                variant="red"
                onClick={async () => {
                  await leave();
                  nav('/lobby');
                }}
              >
                {t('Leave')}
              </PixelButton>
            </div>
          </PixelModal>
        </>
      )}
    </div>
  );
}
