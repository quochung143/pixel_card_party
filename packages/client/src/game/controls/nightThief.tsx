import { useState } from 'react';
import {
  NT_COLOR_NAMES,
  NT_KIND_NAMES,
  NT_ROLE_NAMES,
  NT_THIEVES,
  ntAttr,
  type NTAttr,
  type NTItem,
  type NTPrivateState,
  type NTPublicState,
} from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { NightThiefScene } from '../scenes/NightThiefScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

type Ctx = ControlsCtx<NTPublicState, NTPrivateState>;

const ATTR_LABEL: Record<NTAttr, string> = { color: 'color', material: 'material', size: 'size' };
export const itemName = (i: Pick<NTItem, 'kind' | 'color'>) =>
  t('{color} {kind}', { color: t(NT_COLOR_NAMES[i.color]), kind: t(NT_KIND_NAMES[i.kind]) });
const living = (pub: NTPublicState) => pub.players.filter((p) => !p.arrested && !p.left);

/** players I can pick in the current phase */
function targetIds({ pub, priv, meId }: Ctx): string[] {
  const me = pub.players.find((p) => p.id === meId);
  if (!me || me.arrested || me.left || me.acted) return [];
  if (pub.phase === 'investigate' && priv.investigateId === null)
    return living(pub)
      .filter((p) => p.id !== meId)
      .map((p) => p.id);
  if (pub.phase === 'vote' && priv.voteId === undefined)
    return living(pub)
      .filter((p) => p.id !== meId)
      .map((p) => p.id);
  return [];
}

async function pick(ctx: Ctx, targetId: string, watch = false) {
  const { pub } = ctx;
  if (pub.phase === 'investigate') {
    if (await ctx.send({ type: watch ? 'watch' : 'investigate', targetId })) sfx('flip');
  } else if (pub.phase === 'vote') {
    if (await ctx.send({ type: 'vote', targetId })) sfx('card');
  }
}

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting } = ctx;
  useT();
  const [watchMode, setWatchMode] = useState(false);
  const me = pub.players.find((p) => p.id === meId);
  const thief = priv.role === 'thief';
  const myItems = me?.items ?? [];
  const evidence = myItems.find((i) => i.id === priv.evidenceId);
  const out = !me || me.arrested || me.left;
  const targets = targetIds(ctx);
  const canDisguise = thief && pub.tricks && !pub.disguiseUsed && !out && pub.phase !== 'choose' && pub.phase !== 'finished';
  const disguises = myItems.filter((i) => i.id !== priv.evidenceId && pub.clues.every((c) => ntAttr(i, c.attr) === c.value));
  const itemOf = (id: string | null) => pub.players.flatMap((p) => p.items).find((i) => i.id === id);

  let prompt: string;
  if (pub.phase === 'finished') prompt = pub.winner === 'village' ? t('The village caught the thief!') : t('The thief got away!');
  else if (out) prompt = t('You are out of the game. Keep watching!');
  else if (pub.phase === 'choose')
    prompt = thief ? t('Click one of your items: that is the one you stole with.') : t('The thief is choosing...');
  else if (pub.phase === 'clue')
    prompt = thief ? t('Pick which clue the village gets tonight.') : t("The thief is picking tonight's clue...");
  else if (pub.phase === 'investigate')
    prompt = priv.investigateId ? t('Waiting for the others to investigate...') : t('Investigate a player: click their seat or a button.');
  else
    prompt =
      priv.voteId !== undefined
        ? t('Waiting for the others to vote...')
        : t('Discuss in the chat, then vote to arrest someone (or nobody).');

  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="small">
        <strong>{priv.role ? t(NT_ROLE_NAMES[priv.role]) : ''}</strong>
        {priv.partners.length > 0 && ` · ${t('Partner: {names}', { names: priv.partners.map(ctx.name).join(', ') })}`}
        {evidence && ` · ${t('Stolen item: {item}', { item: itemName(evidence) })}`}
      </span>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {pub.phase === 'choose' &&
          thief &&
          myItems.map((i) => (
            <PixelButton key={i.id} variant="green" size="sm" disabled={acting} onClick={() => ctx.send({ type: 'choose', itemId: i.id })}>
              {t('Steal with the {item}', { item: itemName(i) })}
            </PixelButton>
          ))}
        {pub.phase === 'clue' &&
          thief &&
          pub.clueOptions.map((a) => (
            <PixelButton key={a} variant="green" size="sm" disabled={acting} onClick={() => ctx.send({ type: 'clue', attr: a })}>
              {t('Reveal its {attr}', { attr: t(ATTR_LABEL[a]) })}
            </PixelButton>
          ))}
        {pub.phase === 'clue' && thief && pub.tricks && !pub.smokeUsed && (
          <PixelButton variant="cream" size="sm" disabled={acting} onClick={() => ctx.send({ type: 'smoke' })}>
            {t('Smoke Bomb')}
          </PixelButton>
        )}
        {pub.phase === 'investigate' && priv.role === 'watchman' && !priv.watchUsed && targets.length > 0 && (
          <label className="small row" style={{ gap: 4 }}>
            <input type="checkbox" checked={watchMode} onChange={(e) => setWatchMode(e.target.checked)} />
            {t('Use the Watchman (once)')}
          </label>
        )}
        {targets.map((id) => (
          <PixelButton
            key={id}
            variant={pub.phase === 'vote' ? 'red' : 'blue'}
            size="sm"
            disabled={acting}
            onClick={() => pick(ctx, id, watchMode)}
          >
            {pub.phase === 'vote'
              ? t('Arrest {name}', { name: ctx.name(id) })
              : watchMode
                ? t('Watch {name}', { name: ctx.name(id) })
                : t('Investigate {name}', { name: ctx.name(id) })}
          </PixelButton>
        ))}
        {pub.phase === 'vote' && targets.length > 0 && (
          <PixelButton variant="cream" size="sm" disabled={acting} onClick={() => ctx.send({ type: 'vote', targetId: null })}>
            {t('Nobody')}
          </PixelButton>
        )}
        {canDisguise &&
          disguises.map((i) => (
            <PixelButton
              key={i.id}
              variant="cream"
              size="sm"
              disabled={acting}
              onClick={() => ctx.send({ type: 'disguise', itemId: i.id })}
            >
              {t('Disguise: switch to {item}', { item: itemName(i) })}
            </PixelButton>
          ))}
        <span className="small grow" style={{ minWidth: 160 }}>
          {prompt}
        </span>
      </div>
      {priv.watchResult && (
        <span className="small">
          {priv.watchResult.thief
            ? t('Watchman: {name} IS a thief!', { name: ctx.name(priv.watchResult.targetId) })
            : t('Watchman: {name} is not a thief.', { name: ctx.name(priv.watchResult.targetId) })}
        </span>
      )}
      {priv.findings.length > 0 && (
        <span className="small">
          {t('Your findings')}:{' '}
          {priv.findings
            .map((f) => {
              const item = itemOf(f.itemId);
              return item
                ? t("{name}'s {item} is clean", { name: ctx.name(f.targetId), item: itemName(item) })
                : t('{name}: nothing new', { name: ctx.name(f.targetId) });
            })
            .join(' · ')}
        </span>
      )}
      {pub.lastVote && (
        <span className="small">
          {t('Last vote')}:{' '}
          {Object.entries(pub.lastVote.votes)
            .map(([v, target]) => `${ctx.name(v)} → ${target ? ctx.name(target) : t('nobody')}`)
            .join(' · ')}
        </span>
      )}
      {pub.phase === 'finished' && (
        <span className="small">
          {pub.players
            .map((p) => `${ctx.name(p.id)}: ${p.role ? t(NT_ROLE_NAMES[p.role]) : '?'}${p.role && NT_THIEVES.includes(p.role) ? ' ★' : ''}`)
            .join(' · ')}
        </span>
      )}
    </div>
  );
}

export const nightThiefClient: ClientGame<NTPublicState, NTPrivateState> = {
  Scene: NightThiefScene,
  Controls,
  onCardClick(id, ctx) {
    if (ctx.pub.phase === 'choose' && ctx.priv.role === 'thief' && !ctx.acting) void ctx.send({ type: 'choose', itemId: id });
  },
  targetable: targetIds,
  onSeatClick: (id, ctx) => void pick(ctx, id),
  status: ({ pub, priv, meId }) => {
    if (pub.phase === 'finished') return t('Game over');
    const me = pub.players.find((p) => p.id === meId);
    const night = t('Night {n}', { n: pub.round || 1 });
    if (pub.phase === 'choose') return priv.role === 'thief' ? t('Choose the stolen item!') : `${night}: ${t('The thief is choosing...')}`;
    if (pub.phase === 'clue') return priv.role === 'thief' ? t('Pick a clue!') : `${night}: ${t('A clue is coming...')}`;
    if (me && !me.arrested && !me.left && !me.acted) return pub.phase === 'vote' ? t('Vote now!') : t('Investigate now!');
    return `${night}: ${pub.phase === 'vote' ? t('Voting...') : t('Investigating...')}`;
  },
};
