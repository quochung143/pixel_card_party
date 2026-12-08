import { describe, expect, it } from 'vitest';
import {
  CARD_LIBRARY,
  GAME_CATALOG,
  HD_ABILITIES,
  HD_CARDS,
  HD_CARD_KINDS,
  HD_DEFAULT_CONFIG,
  HD_EVENT_IDS,
  HD_ROLES,
  HD_ROLE_IDS,
  HD_TIERS,
  hdStep,
  type HDCardKind,
  type HDIntensity,
  type HDRoleId,
} from '@pixel/shared';
import { createHellsDrink, hellsDrink as m, type HDState } from '../src/games/hells-drink/engine';
import { SYSTEM } from '../src/games/types';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

const NO_EVENTS = { mode: 'solo', events: false, startHp: 30, drawChance: 0, brewSeconds: 15, turnSeconds: 45, teamBonus: 'hp' };

/** a started match: everyone picked the given roles (default Alchemist) */
function start(n = 3, roles: HDRoleId[] = [], settings: Record<string, unknown> = {}, seed = 7) {
  let s = m.initialize(P(n), { ...NO_EVENTS, ...settings } as never, seededRng(seed));
  for (let i = 0; i < n; i++) s = act(m, s, `p${i + 1}`, { type: 'pick', role: roles[i] ?? 'alchemist' }, seededRng(seed + i));
  return s;
}
const pl = (s: HDState, id: string) => s.players.find((p) => p.id === id)!;
const others = (s: HDState) => s.players.filter((p) => p.alive && p.id !== s.activeId);
/** every other player passes the brewing */
function passBrew(s: HDState) {
  for (const p of others(s)) s = act(m, s, p.id, { type: 'pass' });
  return s;
}
/** gives a player a specific card */
function give(s: HDState, pid: string, kind: HDCardKind) {
  const id = `t${s.nextCard++}`;
  pl(s, pid).hand.push({ id, kind });
  return id;
}
/** fixes the glass values on the table */
function setGlasses(s: HDState, values: HDIntensity[]) {
  s.glasses = values.map((value, i) => ({
    id: `g${s.turn}-${i + 1}`,
    slot: i + 1,
    value,
    marks: 0,
    mystery: false,
    unstable: false,
    fake: null,
    allowed: true,
    drunk: false,
    turn: s.turn,
    history: [],
  }));
  return s.glasses.map((g) => g.id);
}
const opponentOf = (s: HDState) => others(s)[0].id;

describe("Hell's Drink content", () => {
  it('has 10 roles, 24 cards in four rarities, 12 events and a library entry per card', () => {
    expect(HD_ROLE_IDS).toHaveLength(10);
    expect(HD_CARD_KINDS).toHaveLength(24);
    expect(HD_EVENT_IDS).toHaveLength(12);
    expect(new Set(HD_CARD_KINDS.map((k) => HD_CARDS[k].rarity))).toEqual(new Set(['common', 'rare', 'epic', 'legendary']));
    expect(HD_CARD_KINDS.map((k) => HD_CARDS[k].num)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    for (const r of HD_ROLE_IDS) for (const a of HD_ROLES[r].abilities) expect(HD_ABILITIES[a].role).toBe(r);
    expect(CARD_LIBRARY['hells-drink']).toHaveLength(24);
    expect(GAME_CATALOG['hells-drink']).toMatchObject({ minPlayers: 2, maxPlayers: 5 });
  });

  it('steps intensity tiers and clamps at 1 and 10', () => {
    expect(hdStep(1, 1)).toBe(5);
    expect(hdStep(5, 1)).toBe(9);
    expect(hdStep(9, 1)).toBe(10);
    expect(hdStep(10, 1)).toBe(10);
    expect(hdStep(10, -1)).toBe(9);
    expect(hdStep(1, -1)).toBe(1);
  });

  it('legendary cards are the rarest in the deck', () => {
    const s = m.initialize(P(2), NO_EVENTS as never, seededRng(1));
    const count = (k: HDCardKind) => s.deck.filter((c) => c.kind === k).length;
    expect(count('devil')).toBe(1);
    expect(count('inspector')).toBe(4);
    expect(s.deck).toHaveLength(70);
  });
});

describe("Hell's Drink setup", () => {
  it('starts with a role pick, hides roles until everyone picked and allows duplicates', () => {
    let s = m.initialize(P(3), NO_EVENTS as never, seededRng(3));
    expect(s.phase).toBe('pick');
    expect(m.getActivePlayers(s)).toEqual(['p1', 'p2', 'p3']);
    s = act(m, s, 'p1', { type: 'pick', role: 'oracle' });
    expect(m.getPublicState(s).players[0].role).toBeNull();
    expect(m.getPlayerPrivateState(s, 'p1').role).toBe('oracle');
    expect(reason(m, s, 'p1', { type: 'pick', role: 'gambler' })).toBe('You already picked a role');
    s = act(m, s, 'p2', { type: 'pick', role: 'oracle' });
    s = act(m, s, 'p3', { type: 'pick', role: 'gambler' });
    expect(s.phase).toBe('brew');
    expect(m.getPublicState(s).players.map((p) => p.role)).toEqual(['oracle', 'oracle', 'gambler']);
    // the Oracle never gets cards; the others get a starting card and a round card
    expect(pl(s, 'p1').hand).toHaveLength(0);
    expect(pl(s, 'p3').hand).toHaveLength(2);
    expect(s.players.every((p) => p.hp === 30)).toBe(true);
  });

  it('gives a random role to anyone who did not pick in time', () => {
    let s = m.initialize(P(2), NO_EVENTS as never, seededRng(3));
    s = act(m, s, 'p1', { type: 'pick', role: 'bodyguard' });
    s = fireTimer(m, s);
    expect(HD_ROLE_IDS).toContain(pl(s, 'p2').role);
    expect(s.round).toBe(1);
  });

  it('pours 3-6 glasses with valid intensities every turn', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 40; seed++) {
      const s = start(2, [], {}, seed);
      seen.add(s.glasses.length);
      expect(s.glasses.length).toBeGreaterThanOrEqual(3);
      expect(s.glasses.length).toBeLessThanOrEqual(6);
      for (const g of s.glasses) expect(HD_TIERS).toContain(g.value);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('splits Team Battle 2 vs 3 and gives the smaller team bonus HP', () => {
    const s = start(5, [], { mode: 'team' });
    const sizes = [0, 1].map((t) => s.players.filter((p) => p.team === t).length);
    expect(sizes).toEqual([2, 3]);
    for (const p of s.players) expect(p.maxHp).toBe(p.team === 0 ? 35 : 30);
  });
});

describe("Hell's Drink hidden information", () => {
  it('never sends real intensities before the reveal', () => {
    const s = start(3);
    const pub = m.getPublicState(s);
    expect(pub.glasses.every((g) => g.value === null && g.shown === null)).toBe(true);
    for (const p of s.players) expect(m.getPlayerPrivateState(s, p.id).known).toEqual({});
    expect(JSON.stringify(pub)).not.toContain('"history"');
  });

  it('shows an inspected glass only to the inspector', () => {
    let s = start(3);
    const ids = setGlasses(s, [9, 1, 5]);
    const opp = opponentOf(s);
    const card = give(s, opp, 'inspector');
    s = act(m, s, opp, { type: 'play', cardId: card, glassIds: [ids[0]] });
    expect(m.getPlayerPrivateState(s, opp).known[ids[0]]).toEqual({ value: 9, stale: false });
    expect(m.getPlayerPrivateState(s, s.activeId!).known).toEqual({});
    expect(m.getPublicState(s).glasses[0].value).toBeNull();
  });

  it("marks visible changes, keeps Toxic Formula secret and leaves the poisoner's victim fooled", () => {
    let s = start(3, ['poison', 'poison', 'poison']);
    const ids = setGlasses(s, [1, 1, 1]);
    const [p1, p2] = others(s).map((p) => p.id);
    const look = give(s, s.activeId!, 'inspector');
    // the active player cannot act while the glasses brew
    expect(reason(m, s, s.activeId!, { type: 'play', cardId: look, glassIds: [ids[0]] })).toBe('Your glasses are still brewing');
    s = act(m, s, p1, { type: 'ability', abilityId: 'toxic', glassIds: [ids[0]] });
    expect(s.glasses[0].value).toBe(5);
    expect(m.getPublicState(s).glasses[0].marks).toBe(0);
    expect(s.players.find((p) => p.id === p1)!.acted).toBe(true);
    expect(reason(m, s, p1, { type: 'pass' })).toBe('You already made your move this brewing');
    const inj = give(s, p2, 'injection');
    s = act(m, s, p2, { type: 'play', cardId: inj, glassIds: [ids[1]] });
    expect(m.getPublicState(s).glasses[1].marks).toBe(1);
    expect(s.phase).toBe('drink');
  });

  it('Fake Information shows a false label to everyone but its author', () => {
    let s = start(2);
    const ids = setGlasses(s, [10, 1, 1]);
    const opp = opponentOf(s);
    const card = give(s, opp, 'fake-info');
    s = act(m, s, opp, { type: 'play', cardId: card, glassIds: [ids[0]], value: 1 });
    expect(m.getPublicState(s).glasses[0].shown).toBe(1);
    expect(s.glasses[0].value).toBe(10);
    expect(m.getPlayerPrivateState(s, opp).myFakes).toEqual([ids[0]]);
  });

  it('False Identity swaps what the others know about two glasses', () => {
    let s = start(2, ['illusionist', 'illusionist']);
    const ids = setGlasses(s, [1, 10, 5]);
    const active = s.activeId!;
    const opp = opponentOf(s);
    s = passBrew(s);
    const look = give(s, active, 'inspector');
    s = act(m, s, active, { type: 'play', cardId: look, glassIds: [ids[0]] });
    expect(m.getPlayerPrivateState(s, active).known[ids[0]].value).toBe(1);
    // next turn the opponent is active; set up the same trick on their table
    s = act(m, s, active, { type: 'drink', glassId: ids[2] });
    s = fireTimer(m, s);
    expect(s.activeId).toBe(opp);
    const ids2 = setGlasses(s, [1, 10, 5]);
    pl(s, opp).known[ids2[0]] = { value: 1, marks: 0 };
    s = act(m, s, active, { type: 'ability', abilityId: 'false-identity', glassIds: [ids2[0], ids2[1]] });
    const known = m.getPlayerPrivateState(s, opp).known;
    expect(known[ids2[1]]).toEqual({ value: 1, stale: false });
    expect(known[ids2[0]]).toBeUndefined();
    expect(s.glasses[1].value).toBe(10);
  });
});

describe("Hell's Drink turns", () => {
  it('drinks once, deals the damage, reveals every glass, then passes the turn', () => {
    let s = start(3);
    const ids = setGlasses(s, [9, 1, 5]);
    const active = s.activeId!;
    s = passBrew(s);
    s = act(m, s, active, { type: 'drink', glassId: ids[0] });
    expect(pl(s, active).hp).toBe(21);
    expect(s.phase).toBe('reveal');
    expect(m.getPublicState(s).glasses.map((g) => g.value)).toEqual([9, 1, 5]);
    expect(reason(m, s, active, { type: 'drink', glassId: ids[1] })).toBe('It is not your turn to drink');
    s = fireTimer(m, s);
    expect(s.activeId).not.toBe(active);
    expect(pl(s, active).done).toBe(true);
  });

  it('a timeout drinks a random glass for the active player', () => {
    let s = start(2);
    setGlasses(s, [5, 5, 5]);
    s = fireTimer(m, s); // brewing over
    expect(s.phase).toBe('drink');
    const active = s.activeId!;
    s = fireTimer(m, s);
    expect(pl(s, active).hp).toBe(25);
  });

  it('a round ends when everyone had a turn, then the next round deals a card each', () => {
    let s = start(3);
    expect(s.round).toBe(1);
    const firsts: string[] = [];
    for (let i = 0; i < 3; i++) {
      firsts.push(s.activeId!);
      setGlasses(s, [1, 1, 1]);
      s = passBrew(s);
      s = act(m, s, s.activeId!, { type: 'drink', glassId: s.glasses[0].id });
      s = fireTimer(m, s);
    }
    expect(new Set(firsts).size).toBe(3);
    expect(s.round).toBe(2);
  });

  it('Reverse flips the turn order and Swap Fate swaps two seats', () => {
    let s = start(4);
    const active = s.activeId!;
    s = passBrew(s);
    const rev = give(s, active, 'reverse');
    s = act(m, s, active, { type: 'play', cardId: rev });
    expect(s.dir).toBe(-1);
    const swap = give(s, active, 'swap-fate');
    const [a, b] = [s.order[0], s.order[1]];
    s = act(m, s, active, { type: 'play', cardId: swap, targetIds: [a, b] });
    expect(s.order.slice(0, 2)).toEqual([b, a]);
  });

  it('Skip ends the turn without damage', () => {
    let s = start(2);
    const active = s.activeId!;
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'skip') });
    expect(s.phase).toBe('reveal');
    expect(pl(s, active).hp).toBe(30);
    expect(m.getPublicState(s).lastDrink).toMatchObject({ skipped: true });
  });

  it('Forced Selection limits the next turn to two glasses', () => {
    let s = start(2);
    const active = s.activeId!;
    const opp = opponentOf(s);
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'forced'), targetIds: [opp] });
    s = act(m, s, active, { type: 'drink', glassId: s.glasses[0].id });
    s = fireTimer(m, s);
    expect(s.activeId).toBe(opp);
    expect(s.glasses.filter((g) => g.allowed)).toHaveLength(2);
    s = passBrew(s);
    const blocked = s.glasses.find((g) => !g.allowed);
    if (blocked)
      expect(reason(m, s, opp, { type: 'drink', glassId: blocked.id })).toBe('You are forced to pick one of the two marked glasses');
  });
});

describe("Hell's Drink cards and roles", () => {
  it('Holy Water and Purification lower glasses; the Alchemist sees the result', () => {
    let s = start(2, ['alchemist', 'alchemist']);
    const ids = setGlasses(s, [10, 9, 1]);
    const active = s.activeId!;
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'holy-water'), glassIds: [ids[0]] });
    s = act(m, s, active, { type: 'ability', abilityId: 'transform', glassIds: [ids[1]] });
    expect(s.glasses.map((g) => g.value)).toEqual([1, 5, 1]);
    expect(m.getPlayerPrivateState(s, active).known[ids[1]]).toEqual({ value: 5, stale: false });
    // cooldowns are enforced
    expect(reason(m, s, active, { type: 'ability', abilityId: 'transform', glassIds: [ids[0]] })).toBe('That ability is cooling down');
  });

  it("enforces role ownership, the Oracle's card ban and hand limits", () => {
    const s = start(3, ['oracle', 'shark', 'gambler']);
    expect(reason(m, s, 'p3', { type: 'ability', abilityId: 'theft', targetIds: ['p2'] })).toMatch(/role does not have/);
    // Card Shark holds 5
    const shark = pl(s, 'p2');
    shark.hand = [];
    for (let i = 0; i < 5; i++) give(s, 'p2', 'reverse');
    expect(shark.hand).toHaveLength(5);
    expect(m.getPublicState(s).config.cardSharkHandSize).toBe(5);
    expect(pl(s, 'p1').hand).toHaveLength(0);
  });

  it('a Ban cancels a hostile card aimed at its holder, and cannot be played otherwise', () => {
    let s = start(2);
    const ids = setGlasses(s, [1, 1, 1]);
    const active = s.activeId!;
    const opp = opponentOf(s);
    const ban = give(s, active, 'ban');
    expect(reason(m, s, active, { type: 'play', cardId: ban })).toBe('Ban is played when a card is aimed at you');
    s = act(m, s, opp, { type: 'play', cardId: give(s, opp, 'devil'), glassIds: [ids[0]] });
    expect(s.phase).toBe('react');
    expect(m.getActivePlayers(s)).toEqual([active]);
    expect(m.getPublicState(s).react).toEqual({ userId: opp, victimId: active, kind: 'devil' });
    s = act(m, s, active, { type: 'ban' });
    expect(s.glasses[0].value).toBe(1);
    expect(pl(s, active).hand.some((c) => c.kind === 'ban')).toBe(false);
    expect(s.phase).toBe('drink');
  });

  it('an unanswered react window lets the card through', () => {
    let s = start(2);
    const ids = setGlasses(s, [1, 1, 1]);
    const active = s.activeId!;
    const opp = opponentOf(s);
    give(s, active, 'ban');
    s = act(m, s, opp, { type: 'play', cardId: give(s, opp, 'devil'), glassIds: [ids[0]] });
    s = fireTimer(m, s);
    expect(s.glasses[0].value).toBe(10);
    expect(s.phase).toBe('drink');
  });

  it("Manipulator's Forced Selection cannot be Banned", () => {
    let s = start(2, ['manipulator', 'manipulator']);
    const active = s.activeId!;
    const opp = opponentOf(s);
    give(s, opp, 'ban');
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'forced'), targetIds: [opp] });
    expect(s.phase).toBe('drink');
    expect(pl(s, opp).forcedNext).toBe(true);
  });

  it('Reflection bounces a hostile card back at its user, once', () => {
    let s = start(2);
    const active = s.activeId!;
    const opp = opponentOf(s);
    s = act(m, s, opp, { type: 'play', cardId: give(s, opp, 'reflection') });
    expect(m.getPlayerPrivateState(s, opp).traps.reflect).toBe(true);
    expect(m.getPlayerPrivateState(s, active).traps.reflect).toBe(false);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'lock'), targetIds: [opp] });
    expect(pl(s, active).lockTurns).toBe(2);
    expect(pl(s, opp).lockTurns).toBe(0);
    expect(pl(s, opp).traps.reflect).toBe(false);
  });

  it('Counter Attack hurts the attacker and softens the next drink', () => {
    let s = start(2);
    const active = s.activeId!;
    const opp = opponentOf(s);
    s = act(m, s, opp, { type: 'play', cardId: give(s, opp, 'counter') });
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'lock'), targetIds: [opp] });
    expect(pl(s, active).hp).toBe(27);
    expect(pl(s, opp).guard).toBe(3);
    expect(pl(s, opp).lockTurns).toBe(1);
  });

  it('Shield blocks 5 and Last Breath leaves you at 1 HP once', () => {
    let s = start(2);
    const ids = setGlasses(s, [10, 10, 10]);
    const active = s.activeId!;
    pl(s, active).hp = 4;
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'shield'), targetIds: [active] });
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'last-breath') });
    expect(reason(m, s, active, { type: 'play', cardId: give(s, active, 'last-breath') })).toBe(
      'Last Breath can only be used once per match',
    );
    s = act(m, s, active, { type: 'drink', glassId: ids[0] });
    expect(pl(s, active).hp).toBe(1);
    expect(pl(s, active).alive).toBe(true);
  });

  it('Gambler: Double or Nothing gives 0 or double damage', () => {
    const outcomes = new Set<number>();
    for (let seed = 1; seed < 12; seed++) {
      let s = start(2, ['gambler', 'gambler']);
      const ids = setGlasses(s, [5, 5, 5]);
      const active = s.activeId!;
      s = passBrew(s);
      s = act(m, s, active, { type: 'ability', abilityId: 'double' });
      s = act(m, s, active, { type: 'drink', glassId: ids[0] }, seededRng(seed));
      outcomes.add(30 - pl(s, active).hp);
    }
    expect([...outcomes].sort((a, b) => a - b)).toEqual([0, 10]);
  });

  it('Fortune Teller: a right guess heals, a wrong one adds 2 damage to the next drink', () => {
    let s = start(2, ['fortune', 'fortune']);
    const ids = setGlasses(s, [5, 1, 1]);
    const active = s.activeId!;
    pl(s, active).hp = 20;
    s = passBrew(s);
    s = act(m, s, active, { type: 'ability', abilityId: 'predict', glassIds: [ids[0]], value: 5 });
    expect(pl(s, active).hp).toBe(23);
    expect(reason(m, s, active, { type: 'ability', abilityId: 'predict', glassIds: [ids[1]], value: 9 })).toMatch(/this round/);
    pl(s, active).roundUses = {};
    s = act(m, s, active, { type: 'ability', abilityId: 'predict', glassIds: [ids[1]], value: 9 });
    s = act(m, s, active, { type: 'drink', glassId: ids[1] });
    expect(pl(s, active).hp).toBe(20);
  });

  it('Card Theft steals a random card', () => {
    let s = start(2, ['shark', 'shark']);
    const active = s.activeId!;
    const opp = opponentOf(s);
    pl(s, opp).hand = [];
    pl(s, active).hand = [];
    give(s, opp, 'devil');
    s = passBrew(s);
    s = act(m, s, active, { type: 'ability', abilityId: 'theft', targetIds: [opp] });
    expect(pl(s, active).hand.map((c) => c.kind)).toEqual(['devil']);
    expect(pl(s, opp).hand).toHaveLength(0);
  });

  it('Solo Challenge: both drink a secret duel glass, the bigger loser takes 3 more', () => {
    let s = start(2);
    const active = s.activeId!;
    const opp = opponentOf(s);
    s = passBrew(s);
    s = act(m, s, active, { type: 'play', cardId: give(s, active, 'challenge'), targetIds: [opp] });
    expect(s.phase).toBe('duel');
    s.duel!.glasses[active] = [10, 10, 10];
    s.duel!.glasses[opp] = [1, 1, 1];
    s = act(m, s, active, { type: 'duel', index: 0 });
    expect(reason(m, s, active, { type: 'duel', index: 1 })).toBe('You already picked your glass');
    s = act(m, s, opp, { type: 'duel', index: 2 });
    expect(pl(s, active).hp).toBe(17);
    expect(pl(s, opp).hp).toBe(29);
    expect(s.phase).toBe('drink');
  });

  it("Hell's Fog blocks inspections and Glass Storm pours 6", () => {
    const s = start(2);
    s.event = 'fog';
    const opp = opponentOf(s);
    expect(reason(m, s, opp, { type: 'play', cardId: give(s, opp, 'inspector'), glassIds: [s.glasses[0].id] })).toMatch(/Fog/);
    const only = (id: string) =>
      createHellsDrink({ ...HD_DEFAULT_CONFIG, eventWeights: Object.fromEntries(HD_EVENT_IDS.map((e) => [e, e === id ? 1 : 0])) as never });
    const storm = only('storm');
    let t = storm.initialize(P(2), { ...NO_EVENTS, events: true } as never, seededRng(4));
    t = act(storm, t, 'p1', { type: 'pick', role: 'gambler' });
    t = act(storm, t, 'p2', { type: 'pick', role: 'gambler' });
    expect(t.event).toBe('storm');
    expect(t.glasses).toHaveLength(6);
  });
});

describe("Hell's Drink winning and leaving", () => {
  it('the last player standing wins solo', () => {
    let s = start(2);
    const ids = setGlasses(s, [10, 10, 10]);
    const active = s.activeId!;
    pl(s, active).hp = 3;
    s = passBrew(s);
    s = act(m, s, active, { type: 'drink', glassId: ids[0] });
    expect(m.checkGameOver(s)).toBe(true);
    const r = m.calculateResults(s);
    expect(s.winners).toEqual([s.players.find((p) => p.id !== active)!.id]);
    expect(r.placements[0]).toMatchObject({ playerId: s.winners[0], place: 1 });
    expect(r.placements[1]).toMatchObject({ playerId: active, place: 2 });
    expect(r.summary).toMatch(/last one standing\. MVP: /);
  });

  it('a team wins when every opponent is out', () => {
    let s = start(4, [], { mode: 'team' });
    for (const p of s.players.filter((x) => x.team === 1)) {
      p.alive = false;
      p.hp = 0;
      p.outOrder = 1;
    }
    s = m.removePlayer(s, s.players.find((x) => x.team === 1)!.id, seededRng(1)).state;
    expect(m.checkGameOver(s)).toBe(true);
    expect(s.winnerTeam).toBe(0);
    expect(m.calculateResults(s).placements.filter((p) => p.place === 1)).toHaveLength(2);
  });

  it('the active player leaving ends their turn; the match goes on', () => {
    let s = start(3);
    const active = s.activeId!;
    s = m.removePlayer(s, active, seededRng(1)).state;
    expect(s.phase).toBe('reveal');
    s = fireTimer(m, s);
    expect(s.activeId).not.toBe(active);
    expect(m.checkGameOver(s)).toBe(false);
  });

  it('without time limits only the reveal keeps a timer', () => {
    let s = start(2, [], { timeLimits: false });
    expect(s.phase).toBe('brew');
    expect(m.getTimer(s)).toBeNull();
    s = passBrew(s);
    expect(m.getTimer(s)).toBeNull();
    s = act(m, s, s.activeId!, { type: 'drink', glassId: s.glasses[0].id });
    expect(m.getTimer(s)).not.toBeNull();
    const fresh = m.initialize(P(2), { ...NO_EVENTS, timeLimits: false } as never, seededRng(1));
    expect(m.getTimer(fresh)).toBeNull();
  });

  it('rejects malformed and out-of-turn actions', () => {
    const s = start(2);
    expect(m.parseAction({ type: 'play' })).toBeNull();
    expect(m.parseAction({ type: 'play', cardId: 'x', value: 7 })).toBeNull();
    expect(m.parseAction({ type: 'ability', abilityId: 'fly' })).toBeNull();
    expect(reason(m, s, s.activeId!, { type: 'drink', glassId: s.glasses[0].id })).toBe('It is not your turn to drink');
    expect(m.validateAction(s, 'p1', { type: 'timeout' }).ok).toBe(false);
    expect(m.validateAction(s, SYSTEM, { type: 'timeout' }).ok).toBe(true);
  });
});

describe("Hell's Drink full matches", () => {
  /** random bot: tries cards and abilities with random targets, then passes or drinks */
  function bot(s: HDState, pid: string, rng: { int(n: number): number }): unknown[] {
    const me = pl(s, pid);
    const open = s.glasses.filter((g) => !g.drunk);
    const g1 = open[rng.int(Math.max(1, open.length))]?.id;
    const g2 = open[rng.int(Math.max(1, open.length))]?.id;
    const alive = s.players.filter((p) => p.alive).map((p) => p.id);
    const t1 = alive[rng.int(alive.length)];
    const t2 = alive[rng.int(alive.length)];
    const value = HD_TIERS[rng.int(4)];
    const out: unknown[] = [];
    if (s.phase === 'pick') return [{ type: 'pick', role: HD_ROLE_IDS[rng.int(10)] }];
    if (s.phase === 'react') return [{ type: rng.int(2) ? 'ban' : 'allow' }, { type: 'allow' }];
    if (s.phase === 'duel') return [{ type: 'duel', index: rng.int(3) }];
    const tgt = { glassIds: [g1, g2].filter(Boolean).slice(0, 1 + rng.int(2)), targetIds: [t1, t2].slice(0, 1 + rng.int(2)), value };
    if (rng.int(3))
      for (const c of me.hand)
        out.push({ type: 'play', cardId: c.id, ...tgt }, { type: 'play', cardId: c.id, glassIds: [g1], targetIds: [t1], value });
    if (rng.int(2) && me.role)
      for (const a of HD_ROLES[me.role].abilities)
        out.push({ type: 'ability', abilityId: a, ...tgt }, { type: 'ability', abilityId: a, glassIds: [g1], targetIds: [t1], value });
    for (const c of me.hand) out.push({ type: 'give', cardId: c.id, targetId: t1 });
    out.push({ type: 'pass' }, { type: 'drink', glassId: g1 });
    return out;
  }

  function invariant(s: HDState) {
    for (const g of s.glasses) expect(HD_TIERS).toContain(g.value);
    expect(s.glasses.length === 0 || (s.glasses.length >= 3 && s.glasses.length <= 6)).toBe(true);
    for (const p of s.players) {
      expect(p.hp).toBeGreaterThanOrEqual(0);
      expect(p.hp).toBeLessThanOrEqual(p.maxHp);
      expect(p.alive).toBe(p.hp > 0 && !p.left);
      expect(p.hand.length).toBeLessThanOrEqual(p.role === 'shark' ? 5 : 4);
      if (p.role === 'oracle') expect(p.hand).toHaveLength(0);
    }
    // no card is lost or duplicated
    const all = [...s.deck, ...s.discard, ...s.players.flatMap((p) => p.hand)].map((c) => c.id);
    expect(new Set(all).size).toBe(all.length);
    // real values are public only for drunk glasses, or once the turn is over
    if (s.phase !== 'reveal' && s.phase !== 'finished')
      for (const g of m.getPublicState(s).glasses) if (!g.drunk) expect(g.value).toBeNull();
  }

  for (const mode of ['solo', 'team'] as const) {
    for (const n of [2, 3, 4, 5]) {
      it(`plays ${mode} matches with ${n} players to the end`, () => {
        for (let seed = 1; seed <= 6; seed++) {
          const { state, results } = simulate(m, 'hells-drink', n, seed * 31 + n, bot, invariant, { mode, events: true }, 20000);
          expect(state.phase).toBe('finished');
          expect(results.placements).toHaveLength(n);
          expect(results.placements.some((p) => p.place === 1)).toBe(true);
          if (mode === 'team') expect(new Set(state.winners.map((id) => pl(state, id).team)).size).toBeLessThanOrEqual(1);
        }
      });
    }
  }
});
