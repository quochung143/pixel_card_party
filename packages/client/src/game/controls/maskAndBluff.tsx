import { useState } from 'react';
import { MB_BASE_THEMES, MB_NAMES, type MBMask, type MBPrivateState, type MBPublicState, type MBTheme } from '@pixel/shared';
import { PixelButton, PixelSprite } from '../../components/pixel';
import { ICONS } from '../../pixel/sprites';
import { MB_HEX } from '../../pixel/cards';
import { MaskBluffScene } from '../scenes/MaskBluffScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

type Ctx = ControlsCtx<MBPublicState, MBPrivateState>;
const mb = (m: MBMask) => t(MB_NAMES[m]);

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting, ui } = ctx;
  const myTurn = pub.currentPlayerId === meId && pub.phase === 'playing';
  const leading = pub.theme === null;
  const [theme, setTheme] = useState<MBTheme>('fox');
  const n = ui.selected.length;
  const me = pub.players.find((p) => p.id === meId);
  const claimTheme = pub.theme ?? theme;
  useT();

  if (me?.eliminated) return <span>{t('Your mask shattered - you are out. Watch who bluffs best!')}</span>;

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6 }}>
        {myTurn && leading && (
          <div className="row" role="radiogroup" aria-label={t('Stage theme')} style={{ gap: 2 }}>
            {(pub.themes ?? MB_BASE_THEMES).map((th) => (
              <button
                key={th}
                role="radio"
                aria-checked={theme === th}
                aria-label={mb(th)}
                title={mb(th)}
                className="px-btn sm"
                style={{ ['--bg' as string]: theme === th ? MB_HEX[th] : '#efe0c4', padding: 6 }}
                onClick={() => setTheme(th)}
              >
                <PixelSprite sprite={ICONS[th]} color={theme === th ? '#f6ecd9' : MB_HEX[th]} scale={2} />
              </button>
            ))}
          </div>
        )}
        {myTurn && (
          <PixelButton
            variant="green"
            disabled={acting || n < 1 || n > 3}
            onClick={async () => {
              if (await ctx.send({ type: 'play', cardIds: ui.selected, theme: leading ? theme : undefined })) {
                sfx('card');
                ctx.setUi({ selected: [] });
              }
            }}
          >
            {n ? t('Play {n} as {theme}', { n, theme: mb(claimTheme) }) : t('Play as {theme}', { theme: mb(claimTheme) })}
          </PixelButton>
        )}
        {myTurn && !leading && (
          <PixelButton variant="cream" disabled={acting} onClick={() => ctx.send({ type: 'pass' })}>
            {t('Pass')}
          </PixelButton>
        )}
        {myTurn && pub.openClaim && pub.openClaim.playerId !== meId && (
          <PixelButton variant="red" disabled={acting} onClick={async () => (await ctx.send({ type: 'challenge' })) && sfx('flip')}>
            {t('Challenge {name}!', { name: ctx.name(pub.openClaim.playerId) })}
          </PixelButton>
        )}
        <span className="small grow" style={{ minWidth: 160 }}>
          {!myTurn
            ? t('Waiting for {name}...', { name: ctx.name(pub.currentPlayerId) })
            : leading
              ? t('You lead: pick a theme and play 1-3 cards face down (truth optional).')
              : pub.openClaim
                ? t('{name} claims {n} x {theme}. Believe it?', {
                    name: ctx.name(pub.openClaim.playerId),
                    n: pub.openClaim.count,
                    theme: mb(pub.openClaim.theme),
                  })
                : t('Play 1-3 cards as {theme} or pass.', { theme: mb(pub.theme!) })}
        </span>
      </div>
      {pub.lastReveal && (
        <span className="small">
          {t('Last challenge: {a} vs {b} - the claim was', {
            a: ctx.name(pub.lastReveal.challengerId),
            b: ctx.name(pub.lastReveal.claimantId),
          })}{' '}
          <strong>{pub.lastReveal.truthful ? t('honest') : t('a bluff')}</strong> ({pub.lastReveal.cards.map((c) => mb(c.mask)).join(', ')}
          ).
        </span>
      )}
      <div className="sr-only sr-only-focusable row" style={{ gap: 4 }} aria-label={t('Your hand')}>
        {priv.hand.map((c) => (
          <button key={c.id} className="px-btn sm cream" aria-pressed={ui.selected.includes(c.id)} onClick={() => onCardClick(c.id, ctx)}>
            {t('Select {card}', { card: mb(c.mask) })}
          </button>
        ))}
      </div>
    </div>
  );
}

function onCardClick(id: string, ctx: Ctx) {
  if (ctx.pub.currentPlayerId !== ctx.meId) return;
  const sel = ctx.ui.selected.includes(id) ? ctx.ui.selected.filter((x) => x !== id) : [...ctx.ui.selected, id].slice(-3);
  ctx.setUi({ selected: sel });
  sfx('click');
}

export const maskAndBluffClient: ClientGame<MBPublicState, MBPrivateState> = {
  Scene: MaskBluffScene,
  Controls,
  onCardClick,
  status: ({ pub, meId, name }) =>
    pub.phase === 'finished'
      ? t('Game over')
      : pub.currentPlayerId === meId
        ? pub.theme
          ? t('Your turn!')
          : t('You lead!')
        : t("{name}'s turn", { name: name(pub.currentPlayerId) }),
};
