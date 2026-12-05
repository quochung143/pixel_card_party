import { useState } from 'react';
import { FF_CARD_INFO, FF_SCRAP, FF_TARGETED, type FFKind, type FFPrivateState, type FFPublicState } from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { FuseFrenzyScene } from '../scenes/FuseFrenzyScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

const ffName = (k: FFKind) => t(FF_CARD_INFO[k].name);

type Ctx = ControlsCtx<FFPublicState, FFPrivateState>;
const PLAYABLE: FFKind[] = [
  'dodge',
  'hotpotato',
  'shuffle',
  'peek',
  'bottom',
  'coolant',
  'aimedpotato',
  'swapends',
  'pickpocket',
  'scanner',
  'fullstop',
  'turnaround',
  'floodlight',
];
const NAMEABLE = Object.keys(FF_CARD_INFO).filter((k) => k !== 'bomb') as FFKind[];

function selection(ctx: Ctx) {
  const cards = ctx.priv.hand.filter((c) => ctx.ui.selected.includes(c.id));
  const kinds = new Set(cards.map((c) => c.kind));
  const single = cards.length === 1 && PLAYABLE.includes(cards[0].kind) ? cards[0] : null;
  const combo = cards.length >= 2 && cards.length <= 3 && kinds.size === 1 && (FF_SCRAP as readonly string[]).includes(cards[0].kind);
  const aimed = !!single && FF_TARGETED.includes(single.kind);
  return { cards, single, combo, aimed };
}

/** players the current selection can be aimed at */
function targetIds(ctx: Ctx) {
  const { single, combo, aimed } = selection(ctx);
  const needCards = combo || single?.kind === 'pickpocket';
  if (!combo && !aimed) return [];
  return ctx.pub.players.filter((p) => p.id !== ctx.meId && p.alive && (!needCards || p.handCount > 0)).map((p) => p.id);
}

function Defuse({ ctx }: { ctx: Ctx }) {
  const r = ctx.priv.defuse!;
  const [pos, setPos] = useState(Math.min(r.maxPosition, 3));
  useT();
  return (
    <div className="row" style={{ gap: 8 }}>
      <strong>{t('Hide the bomb:')}</strong>
      <label htmlFor="defuse-pos" className="small">
        {t('cards above it')}
      </label>
      <input
        id="defuse-pos"
        type="range"
        min={r.minPosition}
        max={r.maxPosition}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        style={{ width: 160 }}
      />
      <span className="font-pixel tiny" aria-live="polite">
        {pos === 0 ? t('TOP') : pos === r.maxPosition ? t('{n} (deepest)', { n: pos }) : pos}
      </span>
      <PixelButton variant="red" disabled={ctx.acting} onClick={() => ctx.send({ type: 'defuse', position: pos })}>
        {t('Hide it')}
      </PixelButton>
      <PixelButton
        size="sm"
        variant="cream"
        disabled={ctx.acting}
        onClick={() =>
          ctx.send({ type: 'defuse', position: r.minPosition + Math.floor(Math.random() * (r.maxPosition - r.minPosition + 1)) })
        }
      >
        {t('Random')}
      </PixelButton>
    </div>
  );
}

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting, ui } = ctx;
  const myTurn = pub.currentPlayerId === meId && pub.phase === 'playing';
  const { cards, single, combo, aimed } = selection(ctx);
  const [named, setNamed] = useState<FFKind>('extinguisher');
  const me = pub.players.find((p) => p.id === meId);
  const targetable = targetIds(ctx);
  const targets = pub.players.filter((p) => targetable.includes(p.id));
  const target = ui.target && targets.some((p) => p.id === ui.target) ? ui.target : null;
  useT();

  if (priv.defuse) return <Defuse ctx={ctx} />;
  if (me && !me.alive) return <span>{t('You blew up - watch the survivors battle it out!')}</span>;

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        {myTurn && (
          <PixelButton variant="blue" disabled={acting} onClick={async () => (await ctx.send({ type: 'draw' })) && sfx('draw')}>
            {t('Draw & end turn')}
          </PixelButton>
        )}
        {myTurn && (combo || aimed) && (
          <>
            <label htmlFor="ff-target" className="small">
              {t('Target')}
            </label>
            <select
              id="ff-target"
              className="px-select"
              value={target ?? ''}
              onChange={(e) => ctx.setUi({ target: e.target.value || null })}
            >
              <option value="">{t('Pick a player')}</option>
              {targets.map((p) => (
                <option key={p.id} value={p.id}>
                  {ctx.name(p.id)} ({p.handCount})
                </option>
              ))}
            </select>
          </>
        )}
        {myTurn && single && (
          <PixelButton
            disabled={acting || (aimed && !target)}
            onClick={async () => {
              if (await ctx.send({ type: 'play', cardId: single.id, targetId: aimed ? target : undefined })) {
                sfx('card');
                ctx.setUi({ selected: [], target: null });
              }
            }}
          >
            {t('Play {card}', { card: ffName(single.kind) })}
          </PixelButton>
        )}
        {myTurn && combo && (
          <>
            {cards.length === 3 && (
              <select
                aria-label={t('Card to ask for')}
                className="px-select"
                value={named}
                onChange={(e) => setNamed(e.target.value as FFKind)}
              >
                {NAMEABLE.map((k) => (
                  <option key={k} value={k}>
                    {ffName(k)}
                  </option>
                ))}
              </select>
            )}
            <PixelButton
              variant="purple"
              disabled={acting || !target}
              onClick={async () => {
                if (
                  await ctx.send({
                    type: 'combo',
                    cardIds: cards.map((c) => c.id),
                    targetId: target,
                    namedKind: cards.length === 3 ? named : undefined,
                  })
                ) {
                  ctx.setUi({ selected: [], target: null });
                }
              }}
            >
              {cards.length === 2 ? t('Steal random') : t('Ask for card')}
            </PixelButton>
          </>
        )}
        <span className="small grow" style={{ minWidth: 160 }}>
          {pub.phase === 'defusing'
            ? t('{name} is hiding a bomb...', { name: ctx.name(pub.currentPlayerId) })
            : myTurn
              ? cards.length === 0
                ? pub.turnsRemaining > 1
                  ? t('Select cards to play - {n} turns to go, or draw to end your turn.', { n: pub.turnsRemaining })
                  : t('Select cards to play, or draw to end your turn.')
                : cards.length === 1
                  ? `${ffName(cards[0].kind)}: ${t(FF_CARD_INFO[cards[0].kind].text)}`
                  : combo
                    ? t('Combo ready - pick a target (click their seat).')
                    : t('Combos need 2-3 matching Scrap cards.')
              : t('Waiting for {name}...', { name: ctx.name(pub.currentPlayerId) })}
        </span>
      </div>
      {priv.scan && (
        <span className="small" aria-live="polite">
          {t('Scanner: {bombs} bomb(s) in the top {n} cards (secret).', { bombs: priv.scan.bombs, n: priv.scan.depth })}
        </span>
      )}
      {pub.revealed && (
        <span className="small" aria-live="polite">
          {t('Floodlight - top of the deck:')} {pub.revealed.map((c) => ffName(c.kind)).join(', ')}
        </span>
      )}
      {priv.peek && (
        <span className="small" aria-live="polite">
          {t('Top of the deck (secret):')} {priv.peek.map((c) => ffName(c.kind)).join(', ')}
        </span>
      )}
      <div className="sr-only sr-only-focusable row" style={{ gap: 4 }} aria-label={t('Your hand')}>
        {priv.hand.map((c) => (
          <button key={c.id} className="px-btn sm cream" aria-pressed={ui.selected.includes(c.id)} onClick={() => onCardClick(c.id, ctx)}>
            {t('Select {card}', { card: ffName(c.kind) })}
          </button>
        ))}
      </div>
    </div>
  );
}

function onCardClick(id: string, ctx: Ctx) {
  const { pub, meId } = ctx;
  if (pub.currentPlayerId !== meId || pub.phase !== 'playing') return;
  if (id.startsWith('deck-')) {
    void ctx.send({ type: 'draw' }).then((ok) => ok && sfx('draw'));
    return;
  }
  const sel = ctx.ui.selected.includes(id) ? ctx.ui.selected.filter((x) => x !== id) : [...ctx.ui.selected, id].slice(-3);
  ctx.setUi({ selected: sel });
  sfx('click');
}

export const fuseFrenzyClient: ClientGame<FFPublicState, FFPrivateState> = {
  Scene: FuseFrenzyScene,
  Controls,
  onCardClick,
  targetable: targetIds,
  onSeatClick: (id, ctx) => ctx.setUi({ target: id }),
  status: ({ pub, meId, name }) =>
    pub.phase === 'finished'
      ? t('Game over')
      : pub.currentPlayerId === meId
        ? pub.phase === 'defusing'
          ? t('Hide the bomb!')
          : `${t('Your turn!')}${pub.turnsRemaining > 1 ? ` (x${pub.turnsRemaining})` : ''}`
        : t("{name}'s turn", { name: name(pub.currentPlayerId) }),
};
