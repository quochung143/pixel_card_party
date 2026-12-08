import { HD_EVENTS, HD_ROLES, type GameEventView, type HDGlassView, type HDPrivateState, type HDPublicState } from '@pixel/shared';
import { HD_LIQUID, drawGlass, drawHellCard } from '../../pixel/cards';
import { COLORS, TableScene } from '../TableScene';
import { t } from '../../i18n';

const TEAM_COLORS = [0xd2463c, 0xecc864];
const hex = (c: string) => parseInt(c.slice(1), 16);

/** Hell's Drink table: opponents on the top arc, the pour in the middle, your hand at the bottom */
export class HellsDrinkScene extends TableScene {
  constructor() {
    super('hells-drink');
    this.felt = 0x2a1d33;
  }
  get pub() {
    return this.bridge.snapshot.public as HDPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as HDPrivateState;
  }
  private get meP() {
    return this.pub.players.find((p) => p.id === this.me);
  }
  /** can I click glasses and cards right now */
  private get myWindow() {
    const { pub } = this;
    const me = this.meP;
    if (!me?.alive) return false;
    if (pub.phase === 'drink') return pub.activeId === this.me;
    if (pub.phase === 'brew') return pub.activeId !== this.me && !me.acted;
    return false;
  }
  private mySeat() {
    return { x: 84, y: this.H - 46 };
  }
  private glassY() {
    return Math.round(this.H * 0.5);
  }

  protected draw() {
    const { pub, W } = this;
    // header: round and event
    const ev = pub.event ? HD_EVENTS[pub.event] : null;
    if (pub.phase !== 'pick') {
      const head = ev ? `ROUND ${pub.round}: ${t(ev.name).toUpperCase()}` : `ROUND ${pub.round}`;
      this.banner(W / 2, 16, head, ev ? 0x5a1f2a : COLORS.charcoal, '#f6ecd9');
      this.text(W - 10, 16, `DECK ${pub.deckCount}`, 8, '#c9a2d6', 1);
      this.text(10, 16, pub.dir === 1 ? 'ORDER >>' : '<< ORDER', 8, '#c9a2d6', 0);
    }
    this.drawSeats();
    if (pub.phase === 'pick') this.drawPick();
    else {
      this.drawGlasses();
      this.drawDuel();
      this.drawHand();
    }
  }

  private seatInfo(id: string) {
    const { pub } = this;
    const p = pub.players.find((x) => x.id === id)!;
    const badges: { text: string; color: number }[] = [];
    if (p.role) badges.push({ text: t(HD_ROLES[p.role].name).toUpperCase(), color: hex(HD_ROLES[p.role].color) });
    if (p.team !== null) badges.push({ text: p.team === 0 ? 'CRIMSON' : 'GOLD', color: TEAM_COLORS[p.team] });
    if (pub.phase === 'pick') badges.push(p.picked ? { text: 'READY', color: COLORS.green } : { text: '...', color: COLORS.cream });
    const st = p.statuses;
    if (st.shield) badges.push({ text: `SHIELD ${st.shield}`, color: COLORS.blue });
    if (st.locked) badges.push({ text: 'LOCKED', color: COLORS.red });
    if (st.forcedNext) badges.push({ text: 'FORCED', color: COLORS.purple });
    if (st.gamble) badges.push({ text: 'BET', color: COLORS.yellow });
    if (st.penalty) badges.push({ text: `+${st.penalty} DMG`, color: COLORS.orange });
    if (pub.winners.includes(id)) badges.push({ text: 'WINNER!', color: COLORS.yellow });
    if (pub.mvpId === id && pub.phase === 'finished') badges.push({ text: 'MVP', color: COLORS.orange });
    const brewing = pub.phase === 'brew' && id !== pub.activeId && p.alive;
    return {
      p,
      info: {
        sub: p.alive ? `${p.hp}/${p.maxHp} HP` : p.left ? 'LEFT' : 'OUT',
        badges: (brewing && p.acted ? [{ text: 'READY', color: COLORS.green }, ...badges] : badges).slice(0, 3),
        active: pub.activeId === id && pub.phase !== 'finished' && pub.phase !== 'pick',
        out: !p.alive && pub.phase !== 'pick',
      },
    };
  }

  private hpBar(x: number, y: number, w: number, hp: number, max: number) {
    const g = this.track(this.add.graphics().setDepth(41));
    g.fillStyle(0x1a1018, 1).fillRect(x - w / 2, y, w, 5);
    const pct = Math.max(0, Math.min(1, hp / max));
    g.fillStyle(pct > 0.5 ? 0x8fb573 : pct > 0.25 ? 0xe6c86e : 0xd2463c, 1).fillRect(x - w / 2, y, Math.round(w * pct), 5);
    g.lineStyle(1, 0x000000, 1).strokeRect(x - w / 2, y, w, 5);
  }

  private drawSeats() {
    const { pub, W, H } = this;
    const ids = pub.players.map((p) => p.id);
    const seats = this.ring(ids, W / 2, H * 0.44, W * 0.44, H * 0.34, false);
    for (const id of ids) {
      if (id === this.me) continue;
      const pos = seats.get(id)!;
      const { p, info } = this.seatInfo(id);
      this.seat(id, pos.x, pos.y, info);
      if (p.alive && pub.phase !== 'pick') {
        this.hpBar(pos.x, pos.y + 23, 120, p.hp, p.maxHp);
        this.text(pos.x, pos.y + 36, `${p.handCount} CARDS`, 8, '#a89a8c');
      }
    }
    if (this.meP) {
      const pos = this.mySeat();
      const { p, info } = this.seatInfo(this.me);
      this.seat(this.me, pos.x, pos.y, { ...info, compact: true });
      if (p.alive && pub.phase !== 'pick') this.hpBar(pos.x, pos.y + 20, 104, p.hp, p.maxHp);
      const traps = this.priv.traps;
      const secret = [traps.reflect && t('Reflect'), traps.counter && t('Counter'), traps.lastBreath && t('Last Breath')]
        .filter(Boolean)
        .join(' · ')
        .toUpperCase();
      if (secret) this.text(pos.x - 50, pos.y - 34, secret, 8, '#c9a2d6', 0);
    }
  }

  private drawPick() {
    const { W, H, pub } = this;
    this.banner(W / 2, H * 0.48, 'CHOOSE YOUR ROLE', 0x5a1f2a, '#f6ecd9', 12);
    const waiting = pub.players.filter((p) => !p.picked && !p.left).length;
    this.text(W / 2, H * 0.48 + 30, `${waiting} STILL CHOOSING`, 8, '#c9a2d6');
  }

  private glassTex(value: number | null, empty: boolean, dim: boolean) {
    return this.tex(`hdg-${value ?? 'u'}-${empty ? 1 : 0}-${dim ? 1 : 0}-${this.bridge.lang}`, (ctx) =>
      drawGlass(ctx, value as never, empty, dim),
    );
  }

  private drawGlasses() {
    const { pub, priv, W } = this;
    const y = this.glassY();
    const gs = pub.glasses;
    const scale = gs.length > 5 && this.S === 1 ? 0.85 : 1;
    const xs = this.fan(gs.length, W / 2, Math.min(W - 40, gs.length * (this.cardW * scale + 14)), scale);
    const clickable = this.myWindow;
    const selected = new Set(this.bridge.selected);
    gs.forEach((g, i) => this.drawGlass(g, xs[i], y, scale, clickable, selected.has(g.id), priv));
    const active = pub.activeId;
    const top = y - (this.cardH * scale) / 2 - 30;
    let label = '';
    if (pub.phase === 'brew') {
      const left = pub.players.filter((p) => p.alive && p.id !== active && !p.acted).length;
      label = active === this.me ? `YOUR GLASSES ARE BREWING (${left})` : this.meP?.acted ? `BREWING (${left})` : 'BREWING: MAKE YOUR MOVE';
    } else if (pub.phase === 'drink') label = active === this.me ? 'YOUR TURN: DRINK ONE' : `${this.name(active)} IS CHOOSING`;
    else if (pub.phase === 'react') label = pub.react?.victimId === this.me ? 'BAN IT?' : `${this.name(pub.react?.victimId)} MAY BAN`;
    else if (pub.phase === 'reveal' && pub.lastDrink)
      label = pub.lastDrink.skipped
        ? `${this.name(pub.lastDrink.playerId)} SKIPPED`
        : `${this.name(pub.lastDrink.playerId)}: -${pub.lastDrink.damage} HP`;
    else if (pub.phase === 'finished') label = pub.winners.includes(this.me) ? 'YOU SURVIVED!' : 'LAST CALL';
    if (label) this.banner(W / 2, top, label, pub.phase === 'drink' && active === this.me ? COLORS.orange : COLORS.charcoal, '#f6ecd9');
    if (active && pub.phase !== 'finished') {
      const owner = active === this.me ? t('Your glasses') : t("{name}'s glasses", { name: this.name(active) });
      this.text(W / 2, y + (this.cardH * scale) / 2 + 30, owner, 8, '#e2cfa9', 0.5, 60, true);
    }
  }

  private drawGlass(g: HDGlassView, x: number, y: number, scale: number, clickable: boolean, selected: boolean, priv: HDPrivateState) {
    const known = priv.known[g.id];
    const value = g.value ?? known?.value ?? null;
    const canPick = clickable && !g.drunk;
    this.card(g.id, this.glassTex(value, g.drunk, !g.allowed && !g.drunk), {
      x,
      y,
      scale,
      depth: 20,
      from: { x: this.W / 2, y: y - 80 },
      flip: true,
      interactive: canPick,
      state: selected ? 'selected' : canPick && g.allowed ? 'playable' : null,
    });
    const half = (this.cardH * scale) / 2;
    this.text(x, y - half - 12, `#${g.slot}`, 8, '#f6ecd9');
    const tags: { text: string; color: string }[] = [];
    if (g.value === null && g.shown !== null)
      tags.push({ text: priv.myFakes.includes(g.id) ? `FAKE ${g.shown}` : `LABEL ${g.shown}`, color: '#ecc864' });
    if (known && g.value === null)
      tags.push({ text: known.stale ? `SAW ${known.value}?` : `SAW ${known.value}`, color: known.stale ? '#e8a87c' : '#8fb573' });
    if (g.marks) tags.push({ text: `CHANGED X${g.marks}`, color: '#d26a5c' });
    if (g.mystery) tags.push({ text: 'MYSTERY', color: '#c9a2d6' });
    if (g.unstable && g.value === null) tags.push({ text: 'UNSTABLE', color: '#7fb2d9' });
    if (!g.allowed && !g.drunk) tags.push({ text: 'LOCKED', color: '#a89a8c' });
    tags.slice(0, 3).forEach((tg, i) => this.text(x, y + half + 8 + i * 11, tg.text, 8, tg.color));
  }

  private drawDuel() {
    const { pub, W } = this;
    const d = pub.duel;
    if (pub.phase !== 'duel' || !d) return;
    const y = this.glassY() + this.cardH * 0.9;
    this.banner(W / 2, y - this.cardH * 0.55, `DUEL: ${this.name(d.a)} VS ${this.name(d.b)}`, 0x5a1f2a, '#f6ecd9');
    if ((d.a === this.me || d.b === this.me) && !d.picked.includes(this.me)) {
      const xs = this.fan(d.glasses, W / 2, d.glasses * (this.cardW * 0.7 + 12), 0.7);
      xs.forEach((x, i) =>
        this.card(`duel-${i}`, this.glassTex(null, false, false), { x, y, scale: 0.7, depth: 90, interactive: true, state: 'playable' }),
      );
    } else this.text(W / 2, y, d.picked.includes(this.me) ? 'WAITING FOR YOUR RIVAL' : 'THE DUELISTS ARE CHOOSING', 8, '#c9a2d6');
  }

  private drawHand() {
    const { priv, pub, W, H } = this;
    const hand = priv.hand;
    if (!hand.length) return;
    const scale = 0.8;
    const y = H - (this.cardH * scale) / 2 - 8;
    const xs = this.fan(hand.length, W / 2 + 70, Math.min(W - 240, hand.length * (this.cardW * scale + 8)), scale);
    const react = pub.phase === 'react' && pub.react?.victimId === this.me;
    const selected = new Set(this.bridge.selected);
    hand.forEach((c, i) => {
      const can = this.myWindow || (react && c.kind === 'ban');
      this.card(
        c.id,
        this.tex(`hdc-${c.kind}-${this.bridge.lang}`, (ctx) => drawHellCard(ctx, c.kind)),
        {
          x: xs[i],
          y,
          scale,
          depth: 100 + i,
          from: { x: W - 30, y: 16 },
          interactive: can,
          state: selected.has(c.id) ? 'selected' : can ? 'playable' : 'dim',
          info: c,
        },
      );
    });
  }

  private name(id: string | null | undefined) {
    if (!id) return '?';
    if (id === this.me) return t('You').toUpperCase();
    return (this.player(id)?.displayName ?? '?').toUpperCase();
  }

  private posOf(id?: string) {
    if (!id) return null;
    return id === this.me ? this.mySeat() : (this.seatPos.get(id) ?? null);
  }

  /** a pixel roulette wheel that spins in the middle of the table when the glasses are poured */
  private spinWheel() {
    if (!this.motion) return;
    const key = this.tex(
      'hd-wheel',
      (ctx) => {
        const r = 24;
        const cols = [HD_LIQUID[1], HD_LIQUID[5], HD_LIQUID[9], HD_LIQUID[10]];
        for (let y = -r; y < r; y++)
          for (let x = -r; x < r; x++) {
            const d = Math.hypot(x + 0.5, y + 0.5);
            if (d > r) continue;
            const a = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2);
            ctx.fillStyle = d > r - 2 ? '#2b2522' : d < 5 ? '#ecc864' : cols[Math.floor(a * 8) % 4];
            ctx.fillRect(x + r, y + r, 1, 1);
          }
      },
      48,
      48,
    );
    const img = this.add
      .image(this.W / 2, this.glassY(), key)
      .setScale(this.S * 1.5)
      .setDepth(150);
    this.tweens.add({ targets: img, angle: 720, duration: 700, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: img, alpha: 0, scale: this.S * 0.5, delay: 600, duration: 250, onComplete: () => img.destroy() });
  }

  protected onEvents(events: GameEventView[]) {
    const mid = { x: this.W / 2, y: this.glassY() };
    for (const e of events) {
      const p = this.posOf(e.playerId);
      const amount = Number(e.data?.amount ?? 0);
      switch (e.type) {
        case 'turn':
          this.spinWheel();
          break;
        case 'round': {
          const ev = e.data?.event as string | null;
          this.pop(
            mid.x,
            mid.y - 90,
            ev ? t(HD_EVENTS[ev as keyof typeof HD_EVENTS].name).toUpperCase() : `ROUND ${Number(e.data?.round)}`,
            '#e8a87c',
            16,
          );
          break;
        }
        case 'drink': {
          const v = Number(e.data?.value);
          this.pop(mid.x, mid.y - 60, `INTENSITY ${v}`, v >= 9 ? '#d26a5c' : v === 5 ? '#ecc864' : '#8fb573', 16);
          if (v >= 9) this.shake(0.01);
          if (Number(e.data?.blocked)) this.pop(mid.x, mid.y - 30, `BLOCKED ${Number(e.data?.blocked)}`, '#7fb2d9', 12);
          break;
        }
        case 'hurt':
          if (p && amount) this.pop(p.x, p.y - 30, `-${amount}`, '#d26a5c', 16);
          break;
        case 'heal':
          if (p && amount) this.pop(p.x, p.y - 30, `+${amount}`, '#8fb573', 16);
          break;
        case 'out':
          if (p) this.pop(p.x, p.y - 46, 'KNOCKED OUT!', '#d26a5c', 14);
          this.flash(180, 40, 40);
          break;
        case 'last-breath':
          if (p) this.pop(p.x, p.y - 46, 'LAST BREATH!', '#c9a2d6', 14);
          break;
        case 'reflect':
          if (p) this.pop(p.x, p.y - 46, 'REFLECTED!', '#7fb2d9', 14);
          break;
        case 'counter':
          if (p) this.pop(p.x, p.y - 46, 'COUNTER!', '#e8a87c', 14);
          break;
        case 'ban':
          if (p) this.pop(p.x, p.y - 46, 'BANNED!', '#d26a5c', 14);
          break;
        case 'react':
          if (p) this.pop(p.x, p.y - 46, 'BAN?', '#ecc864', 12);
          break;
        case 'card':
        case 'ability':
          if (p) this.pop(p.x, p.y - 30, e.type === 'card' ? 'CARD!' : 'SKILL!', '#c9a2d6', 12);
          break;
        case 'glass':
        case 'swap':
          if (e.data?.op !== 'secret' && !e.data?.secret) this.pop(mid.x, mid.y + 10, 'STIR!', '#e8a87c', 12);
          break;
        case 'fake':
          this.pop(mid.x, mid.y + 10, 'LABEL?', '#ecc864', 12);
          break;
        case 'unstable':
          this.pop(mid.x, mid.y, 'BUBBLING...', '#7fb2d9', 14);
          this.shake(0.006);
          break;
        case 'gamble':
          if (p) this.pop(p.x, p.y - 46, e.data?.win ? 'NOTHING!' : 'DOUBLE!', e.data?.win ? '#8fb573' : '#d26a5c', 14);
          break;
        case 'duel':
          this.pop(mid.x, mid.y - 60, 'DUEL!', '#e8a87c', 18);
          break;
        case 'win':
          this.pop(mid.x, mid.y - 60, 'LAST ONE STANDING!', '#ecc864', 16);
          this.flash(255, 200, 120);
          break;
      }
    }
  }
}
