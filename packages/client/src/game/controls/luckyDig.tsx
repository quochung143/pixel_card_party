import { ldWorth, type LDPrivateState, type LDPublicState } from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { LuckyDigScene } from '../scenes/LuckyDigScene';
import type { ClientGame, ControlsCtx } from '../types';
import { ldInfo } from '../cardInfo';
import { caveInChance } from './luckyDigOdds';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

type Ctx = ControlsCtx<LDPublicState, LDPrivateState>;

async function dig(ctx: Ctx) {
  if (await ctx.send({ type: 'draw' })) sfx('draw');
}

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting } = ctx;
  useT();
  const myTurn = pub.currentPlayerId === meId && pub.phase === 'playing';
  const points = pub.cart.reduce((n, c) => n + ldWorth(c), 0);
  const odds = caveInChance(pub, myTurn ? priv.peek : null);
  const me = pub.players.find((p) => p.id === meId);
  if (me?.left) return <span>{t('You left this match.')}</span>;

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        {myTurn && (
          <PixelButton variant="green" disabled={acting} onClick={() => dig(ctx)}>
            {t('Dig')}
          </PixelButton>
        )}
        {myTurn && (
          <PixelButton
            variant="cream"
            disabled={acting || pub.cart.length === 0}
            onClick={async () => (await ctx.send({ type: 'bank' })) && sfx('chip')}
          >
            {t('Bank {n} points', { n: points })}
          </PixelButton>
        )}
        <span className="small grow" style={{ minWidth: 160 }}>
          {pub.phase === 'finished'
            ? t('The mine is empty.')
            : !myTurn
              ? t('Waiting for {name}...', { name: ctx.name(pub.currentPlayerId) })
              : pub.cart.length === 0
                ? t('Start your turn by digging a card.')
                : t('Dig again or bank your cart.')}
        </span>
      </div>
      {pub.phase === 'playing' && pub.cart.length > 0 && (
        <span className="small">
          {t('Cave-in chance on the next dig: {p}%', { p: odds })}
          {pub.ropes > 0 && ` ${t('A Rope will save the cart.')}`}
        </span>
      )}
      {myTurn && priv.peek && (
        <span className="small">
          {t('Lantern: the next card is {card}.', { card: `${ldInfo(priv.peek.kind).name} ${priv.peek.value}` })}
        </span>
      )}
      <span className="small">
        {t('Scores')}: {pub.players.map((p) => `${ctx.name(p.id)} ${p.score}`).join(' · ')}
      </span>
    </div>
  );
}

export const luckyDigClient: ClientGame<LDPublicState, LDPrivateState> = {
  Scene: LuckyDigScene,
  Controls,
  onCardClick(id, ctx) {
    if (id === 'deck-top' && ctx.pub.currentPlayerId === ctx.meId && !ctx.acting) void dig(ctx);
  },
  status: ({ pub, meId, name }) =>
    pub.phase === 'finished'
      ? t('Game over')
      : pub.currentPlayerId === meId
        ? t('Your turn!')
        : t("{name}'s turn", { name: name(pub.currentPlayerId) }),
};
