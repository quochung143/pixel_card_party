import type { GameEventView, LDCard, LDPrivateState, LDPublicState } from '@pixel/shared';
import { ldWorth } from '@pixel/shared';
import { drawDig } from '../../pixel/cards';
import { caveInChance } from '../controls/luckyDigOdds';
import { COLORS, TableScene } from '../TableScene';

export class LuckyDigScene extends TableScene {
  constructor() {
    super('lucky-dig');
    this.felt = 0x3b3430;
  }
  get pub() {
    return this.bridge.snapshot.public as LDPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as LDPrivateState;
  }
  private face(c: LDCard) {
    return this.tex(`ld-${c.kind}-${c.value}-${this.bridge.lang}`, (ctx) => drawDig(ctx, c.kind, c.value));
  }
  private mySeat() {
    return { x: 80, y: this.H - this.cardH * 0.55 - 44 };
  }

  protected draw() {
    const { pub, priv, W, H } = this;
    const myTurn = pub.currentPlayerId === this.me && pub.phase === 'playing';

    // opponents
    const seats = this.ring(
      pub.players.map((p) => p.id),
      W / 2,
      H * 0.5,
      W * 0.42,
      H * 0.4,
      false,
    );
    for (const p of pub.players) {
      if (p.id === this.me) continue;
      const pos = seats.get(p.id)!;
      this.seat(p.id, pos.x, pos.y, {
        sub: `${p.score} PTS`,
        active: pub.currentPlayerId === p.id,
        out: p.left,
        badges: pub.winnerIds.includes(p.id) ? [{ text: 'WINNER!', color: COLORS.yellow }] : [],
      });
    }

    // deck and discard
    const dy = H * 0.36;
    const deckX = W / 2 - this.cardW * 0.75;
    const discX = W / 2 + this.cardW * 0.75;
    this.pile('deck', deckX, dy, pub.deckCount, `DECK ${pub.deckCount}`);
    if (myTurn && pub.deckCount > 0) {
      this.card('deck-top', this.backTex(), { x: deckX - 4 * this.S, y: dy - 6 * this.S, depth: 9, interactive: true, state: 'playable' });
    }
    const top = pub.discardTop;
    if (top) this.card('discard', this.face(top), { info: top, x: discX, y: dy, depth: 10 });
    else this.slot(discX, dy);
    this.text(discX, dy + this.cardH / 2 + 12, `DISCARD ${pub.discardCount}`, 8);

    // lantern peek (only ever sent to its owner)
    if (priv.peek) {
      const px = deckX - this.cardW * 1.35;
      this.card(`peek-${priv.peek.id}`, this.face(priv.peek), { info: priv.peek, x: px, y: dy, scale: 0.7, depth: 12, flip: true });
      this.text(px, dy + this.cardH * 0.35 + 12, 'NEXT (SECRET)', 8, '#ecc864');
    }

    // the cart
    const cy = H * 0.62;
    const cart = pub.cart;
    const xs = this.fan(cart.length, W / 2, Math.min(W * 0.62, cart.length * this.cardW * 0.85 + 10), 0.8);
    const digger = pub.currentPlayerId;
    const from = { x: deckX, y: dy };
    cart.forEach((c, i) =>
      this.card(`cart-${c.id}`, this.face(c), { info: c, x: xs[i], y: cy, scale: 0.8, depth: 30 + i, from, flip: true }),
    );
    if (!cart.length) this.text(W / 2, cy, pub.phase === 'playing' ? 'EMPTY CART' : '', 8, '#a89a8c');
    if (pub.phase === 'playing') {
      const pts = cart.reduce((n, c) => n + ldWorth(c), 0);
      const who = digger === this.me ? 'YOUR CART' : `${this.player(digger)?.displayName ?? '?'}'S CART`;
      this.banner(W / 2, cy - this.cardH * 0.4 - 18, `${who}: ${pts} PTS`, COLORS.cream, '#2b2522');
      if (cart.length) {
        const odds = caveInChance(pub, digger === this.me ? priv.peek : null);
        const risk = `CAVE-IN ${odds}%`;
        const color = odds >= 50 ? COLORS.red : odds >= 25 ? COLORS.orange : COLORS.green;
        this.banner(W / 2, cy + this.cardH * 0.4 + 16, pub.ropes ? `${risk} - ROPE X${pub.ropes}` : risk, color, '#2b2522');
      }
    }

    // my vault, grouped by kind
    const meP = pub.players.find((p) => p.id === this.me);
    if (meP) {
      const vault = [...meP.vault].sort((a, b) => pub.kinds.indexOf(a.kind) - pub.kinds.indexOf(b.kind) || b.value - a.value);
      const vy = H - this.cardH * 0.28 - 8;
      const vx = this.fan(vault.length, W / 2 + 60, Math.min(W - 200, vault.length * (this.cardW * 0.55 + 4)), 0.55);
      vault.forEach((c, i) => this.card(`vault-${c.id}`, this.face(c), { info: c, x: vx[i], y: vy, scale: 0.55, depth: 100 + i }));
      if (!vault.length) this.text(W / 2 + 60, vy, 'YOUR VAULT IS EMPTY', 8, '#a89a8c');
      const seat = this.mySeat();
      this.seat(this.me, seat.x, seat.y, {
        sub: `${meP.score} PTS`,
        active: myTurn,
        compact: true,
        out: meP.left,
        badges: pub.winnerIds.includes(this.me) ? [{ text: 'WINNER!', color: COLORS.yellow }] : [],
      });
    }
  }

  private posOf(id?: string) {
    if (!id) return null;
    return id === this.me ? this.mySeat() : (this.seatPos.get(id) ?? null);
  }

  protected onEvents(events: GameEventView[]) {
    const mid = { x: this.W / 2, y: this.H * 0.5 };
    for (const e of events) {
      const p = this.posOf(e.playerId);
      switch (e.type) {
        case 'bust':
          this.pop(mid.x, mid.y, 'CAVE-IN!', '#d26a5c', 20);
          this.shake(0.01);
          break;
        case 'rope':
          this.pop(mid.x, mid.y, 'SAVED!', '#8fb573', 16);
          break;
        case 'bat':
          this.pop(mid.x, mid.y - 30, 'BAT!', '#c9a2d6', 14);
          break;
        case 'break':
          this.pop(this.W / 2 - this.cardW * 0.75, this.H * 0.28, 'SMASH!', '#e8a87c', 14);
          break;
        case 'magnet':
          this.pop(this.W / 2 + this.cardW * 0.75, this.H * 0.28, 'ZAP!', '#7fb2d9', 14);
          break;
        case 'quake':
          this.pop(mid.x, mid.y - 30, 'QUAKE!', '#e8a87c', 18);
          this.shake(0.012);
          break;
        case 'mirror':
          this.pop(mid.x, mid.y - 30, 'MIRROR!', '#7fb2d9', 14);
          break;
        case 'grapple': {
          const t = this.posOf(e.targetId);
          if (t) this.pop(t.x, t.y - 30, 'GRABBED!', '#d26a5c', 14);
          this.pop(mid.x, mid.y - 30, 'GRAPPLE!', '#e8a87c', 14);
          break;
        }
        case 'chest':
          if (p) this.pop(p.x, p.y - 62, `CHEST +${Number(e.data?.count ?? 0)}`, '#ecc864', 14);
          this.flash(255, 220, 120);
          break;
        case 'totem':
          if (p) this.pop(p.x, p.y - 30, 'SAFE!', '#c9a2d6', 14);
          break;
        case 'clover':
          if (p) this.pop(p.x, p.y - 46, `+${Number(e.data?.bonus ?? 0)} LUCK`, '#8fb573', 14);
          break;
        case 'bank':
          if (p) this.pop(p.x, p.y - 30, `+${Number(e.data?.points ?? 0)}`, '#ecc864', 16);
          break;
        case 'win':
          if (p) this.pop(p.x, p.y - 30, 'STRUCK GOLD!', '#ecc864', 16);
          break;
      }
    }
  }
}
