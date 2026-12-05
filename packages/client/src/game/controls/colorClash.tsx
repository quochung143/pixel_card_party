import {
  CC_COLORS,
  CC_COLOR_NAMES,
  CC_WILD_KINDS,
  type CCCard,
  type CCColor,
  type CCPrivateState,
  type CCPublicState,
} from '@pixel/shared';
import { PixelButton, PixelModal } from '../../components/pixel';
import { CC_HEX } from '../../pixel/cards';
import { ColorClashScene } from '../scenes/ColorClashScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';
import { ccInfo } from '../cardInfo';

type Ctx = ControlsCtx<CCPublicState, CCPrivateState>;

const describe = (c: CCCard) => ccInfo(c).name;

async function play(ctx: Ctx, card: CCCard, color?: string, targetId?: string) {
  const callLast = ctx.priv.hand.length === 2 && ctx.ui.flags.callLast !== false;
  if (await ctx.send({ type: 'play', cardId: card.id, color, callLast, targetId })) sfx('card');
}

/** Prism Swap needs a player to swap with, unless it is the last card (which simply wins) */
const needsTarget = (ctx: Ctx, card: CCCard) => card.kind === 'swap' && ctx.priv.hand.length > 1;

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting, ui } = ctx;
  const myTurn = pub.currentPlayerId === meId && pub.phase === 'playing';
  const me = pub.players.find((p) => p.id === meId);
  const pendingId = ui.pending?.cardId as string | undefined;
  const pendingColor = ui.pending?.color as CCColor | undefined;
  const pendingCard = priv.hand.find((x) => x.id === pendingId);
  const catchable = pub.catchable.filter((id) => id !== meId);
  const playable = priv.hand.filter((c) => priv.playableIds.includes(c.id));
  useT();

  return (
    <div className="row" style={{ gap: 6 }}>
      {myTurn && !pub.hasDrawn && (
        <PixelButton variant="blue" disabled={acting} onClick={async () => (await ctx.send({ type: 'draw' })) && sfx('draw')}>
          {t('Draw')}
        </PixelButton>
      )}
      {myTurn && pub.hasDrawn && (
        <PixelButton variant="cream" disabled={acting} onClick={() => ctx.send({ type: 'pass' })}>
          {t('Keep & pass')}
        </PixelButton>
      )}
      {priv.hand.length === 2 && myTurn && (
        <label className="px-toggle small">
          <input
            type="checkbox"
            checked={ui.flags.callLast !== false}
            onChange={(e) => ctx.setUi({ flags: { ...ui.flags, callLast: e.target.checked } })}
          />
          {t('Call "Last Card!"')}
        </label>
      )}
      {me && me.handCount === 1 && !me.calledLast && (
        <PixelButton variant="red" disabled={acting} onClick={() => ctx.send({ type: 'callLast' })}>
          {t('Last Card!')}
        </PixelButton>
      )}
      {catchable.map((id) => (
        <PixelButton key={id} variant="purple" disabled={acting} onClick={() => ctx.send({ type: 'catch', targetId: id })}>
          {t('Catch {name}!', { name: ctx.name(id) })}
        </PixelButton>
      ))}
      <span className="small grow" style={{ minWidth: 160 }}>
        {pub.phase === 'finished'
          ? t('Game over')
          : myTurn
            ? pub.hasDrawn
              ? t('Play the drawn card or keep it.')
              : playable.length
                ? t('Click a glowing card to play it.')
                : t('No matches - draw a card.')
            : t('Waiting for {name}...', { name: ctx.name(pub.currentPlayerId) })}
      </span>

      {/* keyboard / screen reader access to the hand */}
      <div className="sr-only sr-only-focusable row" style={{ gap: 4 }} aria-label={t('Your playable cards')}>
        {playable.map((c) => (
          <button key={c.id} className="px-btn sm cream" onClick={() => onCardClick(c.id, ctx)}>
            {t('Play {card}', { card: describe(c) })}
          </button>
        ))}
      </div>

      <PixelModal open={!!pendingId && !pendingColor} title={t('Pick a color')} onClose={() => ctx.setUi({ pending: null })}>
        <div className="row" style={{ justifyContent: 'center' }}>
          {CC_COLORS.map((c) => (
            <button
              key={c}
              className="color-swatch"
              style={{ background: CC_HEX[c] }}
              aria-label={t(CC_COLOR_NAMES[c])}
              title={t(CC_COLOR_NAMES[c])}
              onClick={() => {
                if (pendingCard && needsTarget(ctx, pendingCard)) return ctx.setUi({ pending: { cardId: pendingId!, color: c } });
                ctx.setUi({ pending: null });
                if (pendingCard) void play(ctx, pendingCard, c);
              }}
            />
          ))}
        </div>
      </PixelModal>
      <PixelModal open={!!pendingId && !!pendingColor} title={t('Swap hands with...')} onClose={() => ctx.setUi({ pending: null })}>
        <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
          {pub.players
            .filter((p) => p.id !== meId)
            .map((p) => (
              <PixelButton
                key={p.id}
                variant="cream"
                onClick={() => {
                  ctx.setUi({ pending: null });
                  if (pendingCard) void play(ctx, pendingCard, pendingColor, p.id);
                }}
              >
                {t('{name} ({n} cards)', { name: ctx.name(p.id), n: p.handCount })}
              </PixelButton>
            ))}
        </div>
      </PixelModal>
    </div>
  );
}

function onCardClick(id: string, ctx: Ctx) {
  const { pub, priv, meId } = ctx;
  if (pub.currentPlayerId !== meId || pub.phase !== 'playing') return;
  if (id.startsWith('deck-')) {
    if (!pub.hasDrawn) void ctx.send({ type: 'draw' }).then((ok) => ok && sfx('draw'));
    return;
  }
  const card = priv.hand.find((c) => c.id === id);
  if (!card || !priv.playableIds.includes(id)) return;
  if (CC_WILD_KINDS.includes(card.kind)) ctx.setUi({ pending: { cardId: id } });
  else void play(ctx, card);
}

export const colorClashClient: ClientGame<CCPublicState, CCPrivateState> = {
  Scene: ColorClashScene,
  Controls,
  onCardClick,
  status: ({ pub, meId, name }) =>
    pub.phase === 'finished'
      ? t('Game over')
      : pub.currentPlayerId === meId
        ? t('Your turn!')
        : t("{name}'s turn", { name: name(pub.currentPlayerId) }),
};
