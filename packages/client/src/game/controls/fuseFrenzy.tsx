import { useState } from 'react';
import {
  FF_CARD_INFO,
  FF_NEEDS_CARDS,
  FF_NO_ECHO,
  FF_PLAYABLE,
  FF_SCRAP,
  FF_TARGETED,
  type FFCard,
  type FFKind,
  type FFPrivateState,
  type FFPublicState,
} from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { FuseFrenzyScene } from '../scenes/FuseFrenzyScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

const ffName = (k: FFKind) => t(FF_CARD_INFO[k].name);

type Ctx = ControlsCtx<FFPublicState, FFPrivateState>;
const NAMEABLE = Object.keys(FF_CARD_INFO).filter((k) => k !== 'bomb') as FFKind[];

/** what a card does when played: an Echo plays as the last action card */
const effect = (ctx: Ctx, c: FFCard): FFKind | null => (c.kind === 'echo' ? ctx.pub.lastAction : c.kind);

/** why a single card cannot be played right now, or null */
function blocked(ctx: Ctx, c: FFCard): string | null {
  if (!FF_PLAYABLE.includes(c.kind)) return null;
  if (c.id === ctx.priv.jammedId) return t('That card is jammed until the end of your next turn.');
  const kind = effect(ctx, c);
  if (!kind || FF_NO_ECHO.includes(kind)) return t('Mimic: there is nothing to copy yet.');
  if (kind === 'cutter' && !ctx.pub.players.find((p) => p.id === ctx.meId)?.timebombs.length)
    return t('No Time Bomb is ticking in front of you.');
  return null;
}

function selection(ctx: Ctx) {
  const cards = ctx.priv.hand.filter((c) => ctx.ui.selected.includes(c.id));
  // Junk is a wild Scrap: it joins any combo with at least one real Scrap card
  const real = cards.filter((c) => c.kind !== 'junk');
  const kinds = new Set(real.map((c) => c.kind));
  const single = cards.length === 1 && FF_PLAYABLE.includes(cards[0].kind) && !blocked(ctx, cards[0]) ? cards[0] : null;
  const kind = single ? effect(ctx, single) : null;
  const combo =
    cards.length >= 2 &&
    cards.length <= 3 &&
    kinds.size === 1 &&
    (FF_SCRAP as readonly string[]).includes(real[0].kind) &&
    !cards.some((c) => c.id === ctx.priv.jammedId);
  const aimed = !!kind && FF_TARGETED.includes(kind);
  return { cards, single, kind, combo, aimed };
}

/** players the current selection can be aimed at */
function targetIds(ctx: Ctx) {
  const { kind, combo, aimed } = selection(ctx);
  const needCards = combo || (!!kind && FF_NEEDS_CARDS.includes(kind));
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

/** Rewire: click the cards in their new order (top first); Salvage: take one */
function Choice({ ctx }: { ctx: Ctx }) {
  const ch = ctx.priv.choice!;
  const [order, setOrder] = useState<string[]>([]);
  useT();
  if (ch.kind === 'salvage')
    return (
      <div className="row" style={{ gap: 6 }}>
        <strong>{t('Salvage: take one card')}</strong>
        {ch.cards.map((c) => (
          <PixelButton
            key={c.id}
            size="sm"
            disabled={ctx.acting || c.kind === 'bomb' || c.kind === 'core' || c.kind === 'timebomb'}
            onClick={() => ctx.send({ type: 'pick', cardId: c.id })}
          >
            {ffName(c.kind)}
          </PixelButton>
        ))}
      </div>
    );
  const left = ch.cards.filter((c) => !order.includes(c.id));
  const nameOf = (id: string) => ffName(ch.cards.find((c) => c.id === id)!.kind);
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        <strong>{t('Rewire: click the cards from top to bottom')}</strong>
        {left.map((c) => (
          <PixelButton key={c.id} size="sm" variant="cream" disabled={ctx.acting} onClick={() => setOrder([...order, c.id])}>
            {ffName(c.kind)}
          </PixelButton>
        ))}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <span className="small">
          {t('New order (top first):')} {order.length ? order.map(nameOf).join(' > ') : '-'}
        </span>
        <PixelButton size="sm" variant="cream" disabled={!order.length} onClick={() => setOrder([])}>
          {t('Reset')}
        </PixelButton>
        <PixelButton disabled={ctx.acting || left.length > 0} onClick={() => ctx.send({ type: 'arrange', cardIds: order })}>
          {t('Put them back')}
        </PixelButton>
      </div>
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
  if (priv.choice) return <Choice ctx={ctx} />;
  const blackedOut = myTurn && !!me?.blackedOut;
  const blind = !!priv.blind;
  const echo = priv.hand.some((c) => c.kind === 'echo');
  const spotlit = pub.players.filter((p) => p.marked.length);
  if (me && !me.alive) return <span>{t('You blew up - watch the survivors battle it out!')}</span>;

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        {myTurn && (
          <PixelButton variant="blue" disabled={acting} onClick={async () => (await ctx.send({ type: 'draw' })) && sfx('draw')}>
            {t('Draw & end turn')}
          </PixelButton>
        )}
        {myTurn && blind && !blackedOut && (
          <PixelButton variant="purple" disabled={acting} onClick={async () => (await ctx.send({ type: 'blindplay' })) && sfx('card')}>
            {t('Play a random card')}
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
            : pub.phase === 'choosing'
              ? t('{name} is working on the deck...', { name: ctx.name(pub.currentPlayerId) })
              : blackedOut
                ? t('Blackout! You cannot play cards this turn - draw to end it.')
                : blind
                  ? t('Blindfolded! You cannot see your hand until you draw a safe card.')
                  : myTurn
                    ? cards.length === 0
                      ? pub.turnsRemaining > 1
                        ? t('Select cards to play - {n} turns to go, or draw to end your turn.', { n: pub.turnsRemaining })
                        : t('Select cards to play, or draw to end your turn.')
                      : cards.length === 1
                        ? (blocked(ctx, cards[0]) ?? `${ffName(cards[0].kind)}: ${t(FF_CARD_INFO[cards[0].kind].text)}`)
                        : combo
                          ? t('Combo ready - pick a target (click their seat).')
                          : t('Combos need 2-3 matching Scrap cards.')
                    : t('Waiting for {name}...', { name: ctx.name(pub.currentPlayerId) })}
        </span>
      </div>
      {!!me?.timebombs.length && (
        <span className="small" aria-live="polite">
          {t('Time Bomb: it goes off after {n} more draw(s) unless you hold a Wire Cutter.', { n: Math.min(...me.timebombs) })}
        </span>
      )}
      {!!me?.heldBombs && (
        <span className="small">{t('Blast Vest: you keep {n} bomb(s). Lose the vest and it goes off!', { n: me.heldBombs })}</span>
      )}
      {priv.jammedId && <span className="small">{t('One of your cards is jammed until the end of your next turn.')}</span>}
      {echo && !blind && (
        <span className="small">
          {pub.lastAction && !FF_NO_ECHO.includes(pub.lastAction)
            ? t('Mimic copies: {card}', { card: ffName(pub.lastAction) })
            : t('Mimic: there is nothing to copy yet.')}
        </span>
      )}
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
      {pub.coreFromTop !== null && (
        <span className="small" aria-live="polite">
          {t('The Unstable Core is face up, {n} cards from the top.', { n: pub.coreFromTop })}
        </span>
      )}
      {spotlit.length > 0 && (
        <span className="small">
          {t('Spotlight:')}{' '}
          {spotlit
            // a blindfolded player does not get to see their own spotlit cards
            .filter((p) => !(blind && p.id === meId))
            .map((p) => `${p.id === meId ? t('You') : ctx.name(p.id)}: ${p.marked.map((c) => ffName(c.kind)).join(', ')}`)
            .join(' / ')}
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
          : pub.phase === 'choosing'
            ? t('Choose the cards!')
            : `${t('Your turn!')}${pub.turnsRemaining > 1 ? ` (x${pub.turnsRemaining})` : ''}`
        : t("{name}'s turn", { name: name(pub.currentPlayerId) }),
};
