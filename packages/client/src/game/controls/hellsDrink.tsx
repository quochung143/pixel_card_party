import { useState } from 'react';
import {
  HD_ABILITIES,
  HD_CARDS,
  HD_EVENTS,
  HD_ROLES,
  HD_ROLE_IDS,
  HD_TIERS,
  type HDAbilityId,
  type HDCardKind,
  type HDPrivateState,
  type HDPublicState,
  type HDRoleId,
  type HDTarget,
} from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { HellsDrinkScene } from '../scenes/HellsDrinkScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

type Ctx = ControlsCtx<HDPublicState, HDPrivateState>;
type Pending = { kind: 'card'; id: string; card: HDCardKind; target: HDTarget } | { kind: 'ability'; id: HDAbilityId; target: HDTarget };

const NEEDS: Record<HDTarget, { glasses: number; players: number; value: boolean }> = {
  glass: { glasses: 1, players: 0, value: false },
  glass2: { glasses: 2, players: 0, value: false },
  'glass-value': { glasses: 1, players: 0, value: true },
  player: { glasses: 0, players: 1, value: false },
  player2: { glasses: 0, players: 2, value: false },
  ally: { glasses: 0, players: 1, value: false },
  none: { glasses: 0, players: 0, value: false },
  react: { glasses: 0, players: 0, value: false },
};

const meOf = ({ pub, meId }: Ctx) => pub.players.find((p) => p.id === meId);
const isTeammate = ({ pub, meId }: Ctx, id: string) => {
  const me = pub.players.find((p) => p.id === meId);
  const o = pub.players.find((p) => p.id === id);
  return pub.mode === 'team' && !!me && !!o && me.team === o.team;
};

/** 'own' on my drinking turn, 'others' while another player's glasses brew, else null */
function windowOf(ctx: Ctx): 'own' | 'others' | null {
  const { pub, meId } = ctx;
  const me = meOf(ctx);
  if (!me?.alive) return null;
  if (pub.phase === 'drink' && pub.activeId === meId) return 'own';
  if (pub.phase === 'brew' && pub.activeId !== meId && !me.acted) return 'others';
  return null;
}

const fits = (when: string, win: 'own' | 'others' | null) => !!win && (when === 'any' || when === win);

function pendingOf(ctx: Ctx): Pending | null {
  const v = ctx.ui.target;
  if (!v || !windowOf(ctx)) return null;
  const [kind, id] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
  if (kind === 'card') {
    const c = ctx.priv.hand.find((x) => x.id === id);
    return c ? { kind: 'card', id, card: c.kind, target: HD_CARDS[c.kind].target } : null;
  }
  if (kind === 'ability' && id in HD_ABILITIES)
    return { kind: 'ability', id: id as HDAbilityId, target: HD_ABILITIES[id as HDAbilityId].target };
  return null;
}

const glassSel = (ctx: Ctx) => ctx.ui.selected.filter((id) => ctx.pub.glasses.some((g) => g.id === id && !g.drunk));
const playerSel = (ctx: Ctx) => ctx.ui.selected.filter((id) => ctx.pub.players.some((p) => p.id === id));
const slotOf = (ctx: Ctx, id: string) => ctx.pub.glasses.find((g) => g.id === id)?.slot ?? '?';

/** why an ability cannot be used now (null: usable) */
function abilityBlock(ctx: Ctx, id: HDAbilityId): string | null {
  const def = HD_ABILITIES[id];
  const me = meOf(ctx);
  if (!me) return '';
  const cd = me.cooldowns[id] ?? 0;
  if (cd > 0) return t('Cooldown {n}', { n: cd });
  if (def.perRound && (me.roundUses[id] ?? 0) >= def.perRound) return t('Used this round');
  if (def.perMatch && (me.matchUses[id] ?? 0) >= def.perMatch) return t('Used');
  if (me.statuses.locked) return t('Locked');
  if (ctx.pub.event === 'silent') return t('Silenced');
  if (def.inspect && ctx.pub.event === 'fog') return t('Fog');
  if (!fits(def.when, windowOf(ctx))) return def.when === 'own' ? t('Your turn') : def.when === 'others' ? t('Their turn') : t('Wait');
  return null;
}

function cardUsable(ctx: Ctx, kind: HDCardKind) {
  const def = HD_CARDS[kind];
  if (def.inspect && ctx.pub.event === 'fog') return false;
  return fits(def.when, windowOf(ctx));
}

async function fire(ctx: Ctx, pend: Pending, glassIds: string[], targetIds: string[], value?: number) {
  const base = pend.kind === 'card' ? { type: 'play', cardId: pend.id } : { type: 'ability', abilityId: pend.id };
  ctx.setUi({ target: null, selected: [] });
  if (await ctx.send({ ...base, glassIds, targetIds, ...(value !== undefined ? { value } : {}) }))
    sfx(pend.kind === 'card' ? 'card' : 'chip');
}

/** sends the pending move once every target is picked */
function tryFire(ctx: Ctx, pend: Pending, glasses: string[], players: string[]) {
  const n = NEEDS[pend.target];
  if (n.value || glasses.length < n.glasses || players.length < n.players) return false;
  if (n.glasses === 0 && n.players === 0) return false;
  void fire(ctx, pend, glasses, players);
  return true;
}

function choose(ctx: Ctx, p: Pending | null) {
  if (!p) return ctx.setUi({ target: null, selected: [] });
  ctx.setUi({ target: `${p.kind}:${p.id}`, selected: p.kind === 'card' ? [p.id] : [] });
}

function selectCard(ctx: Ctx, cardId: string) {
  const c = ctx.priv.hand.find((x) => x.id === cardId);
  if (!c) return;
  const cur = pendingOf(ctx);
  if (cur?.kind === 'card' && cur.id === cardId) return choose(ctx, null);
  if (!cardUsable(ctx, c.kind)) return;
  choose(ctx, { kind: 'card', id: cardId, card: c.kind, target: HD_CARDS[c.kind].target });
}

function targetIds(ctx: Ctx): string[] {
  const pend = pendingOf(ctx);
  if (!pend) return [];
  const alive = ctx.pub.players.filter((p) => p.alive);
  const already = new Set(playerSel(ctx));
  const pick = (ids: string[]) => ids.filter((id) => !already.has(id));
  if (pend.target === 'player') return pick(alive.filter((p) => p.id !== ctx.meId && !isTeammate(ctx, p.id)).map((p) => p.id));
  if (pend.target === 'ally') return pick(alive.filter((p) => p.id === ctx.meId || isTeammate(ctx, p.id)).map((p) => p.id));
  if (pend.target === 'player2') return pick(alive.map((p) => p.id));
  return [];
}

function prompt(ctx: Ctx): string {
  const { pub, meId, name } = ctx;
  const me = meOf(ctx);
  if (pub.phase === 'pick') return me?.picked ? t('Waiting for the others to pick...') : t('Pick your role.');
  if (pub.phase === 'finished') return pub.winners.includes(meId) ? t('You survived the night!') : t('Last call. The tavern is closed.');
  if (!me?.alive) return t('You are out. Keep watching!');
  const active = pub.activeId ? name(pub.activeId) : '';
  switch (pub.phase) {
    case 'brew':
      if (pub.activeId === meId) return t('Your glasses are brewing. The others get one move each...');
      return me.acted
        ? t("Waiting for the others to finish their move on {name}'s glasses...", { name: active })
        : t("{name}'s glasses are brewing: play a card, use an ability, or pass.", { name: active });
    case 'drink':
      return pub.activeId === meId
        ? t('Use cards and abilities, then pick a glass and drink it.')
        : t('{name} is choosing a glass...', { name: active });
    case 'react':
      return pub.react?.victimId === meId
        ? t('{name} plays {card} on you. Ban it?', { name: name(pub.react.userId), card: t(HD_CARDS[pub.react.kind].name) })
        : t('{name} may answer with a Ban...', { name: name(pub.react!.victimId) });
    case 'duel':
      return pub.duel && (pub.duel.a === meId || pub.duel.b === meId) && !pub.duel.picked.includes(meId)
        ? t('Duel! Pick one of your three secret glasses on the table.')
        : t('A duel is on...');
    case 'reveal':
      return t('Every glass is revealed.');
  }
  return '';
}

function RolePick({ ctx }: { ctx: Ctx }) {
  const me = meOf(ctx);
  const [preview, setPreview] = useState<HDRoleId>(ctx.priv.role ?? 'alchemist');
  if (me?.picked) {
    const r = HD_ROLES[ctx.priv.role!];
    return (
      <span className="small">
        {t('You are the {role}.', { role: t(r.name) })} {t('Waiting for the others to pick...')}
      </span>
    );
  }
  const r = HD_ROLES[preview];
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        {HD_ROLE_IDS.map((id) => (
          <PixelButton
            key={id}
            size="sm"
            variant={id === preview ? 'green' : 'cream'}
            onClick={() => setPreview(id)}
            aria-pressed={id === preview}
          >
            {t(HD_ROLES[id].name)}
          </PixelButton>
        ))}
      </div>
      <div className="small">
        <strong>{t(r.name)}</strong> · {t(r.specialty)}
        <br />
        <em>{t(r.passive.name)}:</em> {t(r.passive.text)}
        {r.abilities.map((a) => (
          <span key={a}>
            <br />
            <em>{t(HD_ABILITIES[a].name)}:</em> {t(HD_ABILITIES[a].text)}
          </span>
        ))}
      </div>
      <div>
        <PixelButton
          variant="green"
          disabled={ctx.acting}
          onClick={async () => (await ctx.send({ type: 'pick', role: preview })) && sfx('chip')}
        >
          {t('Play as {role}', { role: t(r.name) })}
        </PixelButton>
      </div>
    </div>
  );
}

function Finished({ ctx }: { ctx: Ctx }) {
  const { pub } = ctx;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="small">
        <strong>{prompt(ctx)}</strong>
        {pub.mvpId && ` · ${t('MVP: {name}', { name: ctx.name(pub.mvpId) })}`}
      </span>
      <table className="small" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {[t('Player'), t('HP'), t('Drinks'), t('Taken'), t('Dealt'), t('Healed'), t('Cards'), t('Abilities')].map((h) => (
              <th key={h} style={{ textAlign: 'left', paddingRight: 8 }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pub.players.map((p) => (
            <tr key={p.id}>
              <td style={{ paddingRight: 8 }}>
                {ctx.name(p.id)}
                {p.role && ` (${t(HD_ROLES[p.role].name)})`}
              </td>
              <td>{p.hp}</td>
              <td>{p.stats.drinks}</td>
              <td>{p.stats.damageTaken}</td>
              <td>{p.stats.damageDealt}</td>
              <td>{p.stats.healed}</td>
              <td>{p.stats.cardsPlayed}</td>
              <td>{p.stats.abilitiesUsed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, meId, acting } = ctx;
  useT();
  if (pub.phase === 'pick') return <RolePick ctx={ctx} />;
  if (pub.phase === 'finished') return <Finished ctx={ctx} />;
  const me = meOf(ctx);
  const win = windowOf(ctx);
  const pend = pendingOf(ctx);
  const role = priv.role ? HD_ROLES[priv.role] : null;
  const glasses = glassSel(ctx);
  const drinkPick = !pend && win === 'own' ? glasses[0] : undefined;
  const reacting = pub.phase === 'react' && pub.react?.victimId === meId;
  const teammates = pub.players.filter((p) => p.alive && p.id !== meId && isTeammate(ctx, p.id) && p.role !== 'oracle');
  const handMax = priv.role === 'shark' ? pub.config.cardSharkHandSize : pub.config.handSize;
  const ev = pub.event ? HD_EVENTS[pub.event] : null;

  let pendingHelp = '';
  if (pend) {
    const n = NEEDS[pend.target];
    if (n.glasses)
      pendingHelp = n.glasses === 1 ? t('Click a glass on the table.') : t('Click two glasses ({n}/2).', { n: glasses.length });
    else if (pend.target === 'player') pendingHelp = t('Click an opponent seat.');
    else if (pend.target === 'ally') pendingHelp = pub.mode === 'team' ? t('Click yourself or a teammate.') : '';
    else if (pend.target === 'player2') pendingHelp = t('Click two players ({n}/2).', { n: playerSel(ctx).length });
  }
  const def = pend ? (pend.kind === 'card' ? HD_CARDS[pend.card] : HD_ABILITIES[pend.id]) : null;

  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="small">
        {ev && (
          <>
            <strong>{t(ev.name)}:</strong> {t(ev.text)} ·{' '}
          </>
        )}
        {prompt(ctx)}
      </span>

      {reacting && (
        <div className="row" style={{ gap: 6 }}>
          <PixelButton variant="red" disabled={acting} onClick={async () => (await ctx.send({ type: 'ban' })) && sfx('card')}>
            {t('Ban it!')}
          </PixelButton>
          <PixelButton variant="cream" disabled={acting} onClick={() => ctx.send({ type: 'allow' })}>
            {t('Let it through')}
          </PixelButton>
        </div>
      )}

      {me?.alive && role && (
        <div className="row" style={{ gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="small" title={t(role.passive.text)}>
            <strong>{t(role.name)}</strong>
          </span>
          {role.abilities.map((id) => {
            const block = abilityBlock(ctx, id);
            const on = pend?.kind === 'ability' && pend.id === id;
            return (
              <PixelButton
                key={id}
                size="sm"
                variant={on ? 'green' : 'blue'}
                disabled={acting || block !== null}
                title={t(HD_ABILITIES[id].text)}
                onClick={() => {
                  if (on) return choose(ctx, null);
                  const p: Pending = { kind: 'ability', id, target: HD_ABILITIES[id].target };
                  if (p.target === 'none') void fire(ctx, p, [], []);
                  else choose(ctx, p);
                }}
              >
                {t(HD_ABILITIES[id].name)}
                {block ? ` (${block})` : ''}
              </PixelButton>
            );
          })}
          {priv.hand.map((c) => {
            const on = pend?.kind === 'card' && pend.id === c.id;
            return (
              <PixelButton
                key={c.id}
                size="sm"
                variant={on ? 'green' : 'cream'}
                disabled={acting || (!cardUsable(ctx, c.kind) && !(reacting && c.kind === 'ban'))}
                title={t(HD_CARDS[c.kind].text)}
                onClick={() => (reacting && c.kind === 'ban' ? void ctx.send({ type: 'ban' }) : selectCard(ctx, c.id))}
              >
                {t(HD_CARDS[c.kind].name)}
              </PixelButton>
            );
          })}
          <span className="small">{t('Hand {n}/{max}', { n: priv.hand.length, max: handMax })}</span>
        </div>
      )}

      {pend && def && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="small grow" style={{ minWidth: 180 }}>
            <strong>{t(def.name)}:</strong> {t(def.text)} {pendingHelp}
          </span>
          {pend.target === 'glass-value' &&
            glasses.length === 1 &&
            HD_TIERS.map((v) => (
              <PixelButton key={v} size="sm" variant="cream" disabled={acting} onClick={() => fire(ctx, pend, glasses, [], v)}>
                {v}
              </PixelButton>
            ))}
          {pend.target === 'none' && (
            <PixelButton size="sm" variant="green" disabled={acting} onClick={() => fire(ctx, pend, [], [])}>
              {t('Play card')}
            </PixelButton>
          )}
          {pend.target === 'ally' && pub.mode === 'solo' && (
            <PixelButton size="sm" variant="green" disabled={acting} onClick={() => fire(ctx, pend, [], [meId])}>
              {t('Play on yourself')}
            </PixelButton>
          )}
          {pend.kind === 'card' &&
            teammates
              .filter((p) => p.handCount < (p.role === 'shark' ? pub.config.cardSharkHandSize : pub.config.handSize))
              .map((p) => (
                <PixelButton
                  key={p.id}
                  size="sm"
                  variant="blue"
                  disabled={acting}
                  onClick={async () => {
                    ctx.setUi({ target: null, selected: [] });
                    if (await ctx.send({ type: 'give', cardId: pend.id, targetId: p.id })) sfx('card');
                  }}
                >
                  {t('Give to {name}', { name: ctx.name(p.id) })}
                </PixelButton>
              ))}
          <PixelButton size="sm" variant="cream" onClick={() => choose(ctx, null)}>
            {t('Cancel')}
          </PixelButton>
        </div>
      )}

      {(win === 'others' || win === 'own') && !pend && (
        <div className="row" style={{ gap: 6 }}>
          {win === 'others' && (
            <PixelButton size="sm" variant="cream" disabled={acting} onClick={() => ctx.send({ type: 'pass' })}>
              {t('Pass')}
            </PixelButton>
          )}
          {win === 'own' && (
            <PixelButton
              variant="red"
              disabled={acting || !drinkPick}
              onClick={async () => {
                ctx.setUi({ selected: [] });
                if (await ctx.send({ type: 'drink', glassId: drinkPick })) sfx('flip');
              }}
            >
              {drinkPick ? t('Drink glass #{n}', { n: slotOf(ctx, drinkPick) }) : t('Click a glass to drink')}
            </PixelButton>
          )}
        </div>
      )}

      {priv.notes.length > 0 && (
        <span className="small" aria-live="polite">
          {t('Secret')}:{' '}
          {priv.notes
            .slice(-3)
            .map((n) => t(n.text, n.vars))
            .join(' · ')}
        </span>
      )}

      {/* keyboard and screen reader access to the glasses and seats drawn on the table */}
      <div className="sr-only sr-only-focusable row" style={{ gap: 4 }} aria-label={t('Table')}>
        {win &&
          pub.glasses
            .filter((g) => !g.drunk)
            .map((g) => {
              const known = priv.known[g.id];
              return (
                <button
                  key={g.id}
                  className="px-btn sm cream"
                  aria-pressed={ctx.ui.selected.includes(g.id)}
                  onClick={() => hellsDrinkClient.onCardClick(g.id, ctx)}
                >
                  {t('Glass #{n}', { n: g.slot })}
                  {known ? ` (${known.value})` : ''}
                </button>
              );
            })}
        {targetIds(ctx).map((id) => (
          <button key={id} className="px-btn sm cream" onClick={() => hellsDrinkClient.onSeatClick?.(id, ctx)}>
            {t('Target {name}', { name: ctx.name(id) })}
          </button>
        ))}
        {pub.phase === 'duel' &&
          pub.duel &&
          (pub.duel.a === meId || pub.duel.b === meId) &&
          !pub.duel.picked.includes(meId) &&
          Array.from({ length: pub.duel.glasses }, (_, i) => (
            <button key={i} className="px-btn sm cream" onClick={() => hellsDrinkClient.onCardClick(`duel-${i}`, ctx)}>
              {t('Duel glass {n}', { n: i + 1 })}
            </button>
          ))}
      </div>
    </div>
  );
}

export const hellsDrinkClient: ClientGame<HDPublicState, HDPrivateState> = {
  Scene: HellsDrinkScene,
  Controls,
  onCardClick(id, ctx) {
    if (ctx.acting) return;
    if (id.startsWith('duel-')) {
      void ctx.send({ type: 'duel', index: Number(id.slice(5)) }).then((ok) => ok && sfx('flip'));
      return;
    }
    if (ctx.priv.hand.some((c) => c.id === id)) {
      if (ctx.pub.phase === 'react' && ctx.pub.react?.victimId === ctx.meId && ctx.priv.hand.find((c) => c.id === id)?.kind === 'ban') {
        void ctx.send({ type: 'ban' });
        return;
      }
      return selectCard(ctx, id);
    }
    const g = ctx.pub.glasses.find((x) => x.id === id);
    if (!g || g.drunk) return;
    const pend = pendingOf(ctx);
    if (!pend) {
      if (windowOf(ctx) === 'own') ctx.setUi({ selected: [id] });
      return;
    }
    const need = NEEDS[pend.target].glasses;
    if (!need) return;
    const cur = glassSel(ctx);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-need);
    const keep = pend.kind === 'card' ? [pend.id] : [];
    if (!tryFire(ctx, pend, next, [])) ctx.setUi({ selected: [...keep, ...next] });
  },
  onSeatClick(playerId, ctx) {
    const pend = pendingOf(ctx);
    if (!pend || ctx.acting) return;
    const need = NEEDS[pend.target].players;
    if (!need) return;
    const cur = playerSel(ctx);
    const next = cur.includes(playerId) ? cur.filter((x) => x !== playerId) : [...cur, playerId].slice(-need);
    const keep = pend.kind === 'card' ? [pend.id] : [];
    if (!tryFire(ctx, pend, [], next)) ctx.setUi({ selected: [...keep, ...next] });
  },
  targetable: (ctx) => targetIds(ctx),
  status(ctx) {
    const { pub, meId, name } = ctx;
    if (pub.phase === 'pick') return t('Choose your role');
    if (pub.phase === 'finished') return t('Game over');
    if (pub.phase === 'react') return pub.react?.victimId === meId ? t('Ban it?') : t('Waiting for a Ban...');
    if (pub.phase === 'duel') return t('Duel!');
    if (!pub.activeId) return '';
    if (pub.activeId === meId) return pub.phase === 'brew' ? t('Your glasses are brewing...') : t('Your turn: drink!');
    if (pub.phase === 'brew' && windowOf(ctx) === 'others') return t('Make your move!');
    return t("{name}'s turn", { name: name(pub.activeId) });
  },
};
