import Phaser from 'phaser';
import type { CCCard, CCPrivateState, CCPublicState, GameEventView } from '@pixel/shared';
import { CC_HEX, ccKey, drawColorClash } from '../../pixel/cards';
import { COLORS, TableScene } from '../TableScene';

export class ColorClashScene extends TableScene {
  private discardTrail: { card: CCCard; angle: number }[] = [];

  constructor() {
    super('color-clash');
    this.felt = 0x3f5a3c;
  }

  private face(c: CCCard) {
    return this.tex(ccKey(c), (ctx) => drawColorClash(ctx, c));
  }

  get pub() {
    return this.bridge.snapshot.public as CCPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as CCPrivateState;
  }

  private deckPos() {
    return { x: this.W / 2 - this.cardW * 0.85, y: this.H * 0.44 };
  }
  private discardPos() {
    return { x: this.W / 2 + this.cardW * 0.85, y: this.H * 0.44 };
  }

  protected draw() {
    const pub = this.pub;
    const priv = this.priv;
    const { W, H } = this;
    const myTurn = pub.currentPlayerId === this.me && pub.phase === 'playing';
    const lastPlay = this.bridge.snapshot.events.find((e) => e.type === 'play');

    // --- opponents
    const ids = pub.players.map((p) => p.id);
    const seats = this.ring(ids, W / 2, H * 0.5, W * 0.4, H * 0.36, false);
    for (const p of pub.players) {
      if (p.id === this.me) continue;
      const pos = seats.get(p.id)!;
      const badges = [];
      if (p.handCount === 1) badges.push({ text: p.calledLast ? 'LAST!' : '1 LEFT', color: p.calledLast ? COLORS.yellow : COLORS.red });
      this.seat(p.id, pos.x, pos.y, {
        sub: `${p.handCount} card${p.handCount === 1 ? '' : 's'}`,
        active: pub.currentPlayerId === p.id,
        badges,
      });
      const shown = Math.min(p.handCount, 7);
      const xs = this.fan(shown, pos.x, 110, 0.5);
      xs.forEach((x, i) =>
        this.card(`${p.id}-h${i}`, this.backTex(), {
          x,
          y: pos.y + 38 + (this.cardH * 0.5) / 2,
          scale: 0.5,
          depth: 20 + i,
          angle: (i - (shown - 1) / 2) * 4,
          from: this.deckPos(),
        }),
      );
    }

    // --- draw pile
    const dp = this.deckPos();
    const canDraw = myTurn && !pub.hasDrawn;
    const layers = Math.min(4, Math.max(1, Math.ceil(pub.drawPileCount / 15)));
    for (let i = 0; i < layers; i++) {
      this.card(`deck-${i}`, this.backTex(), {
        x: dp.x - i * this.S,
        y: dp.y - i * this.S * 1.5,
        depth: 5 + i,
        interactive: canDraw && i === layers - 1,
        state: canDraw && i === layers - 1 ? 'playable' : null,
      });
    }
    this.text(dp.x, dp.y + this.cardH / 2 + 12, `DRAW ${pub.drawPileCount}`, 8);

    // --- discard pile with a small trail of previous cards
    const top = pub.topCard;
    if (!this.discardTrail.length || this.discardTrail[this.discardTrail.length - 1].card.id !== top.id) {
      this.discardTrail.push({ card: top, angle: this.discardTrail.length ? Math.round((Math.random() - 0.5) * 24) : 0 });
      if (this.discardTrail.length > 4) this.discardTrail.shift();
    }
    const xp = this.discardPos();
    const ring = this.add
      .rectangle(xp.x, xp.y, this.cardW + 16, this.cardH + 16)
      .setStrokeStyle(4, Phaser.Display.Color.HexStringToColor(CC_HEX[pub.activeColor]).color)
      .setDepth(2);
    this.track(ring);
    this.discardTrail.forEach((d, i) => {
      const isTop = i === this.discardTrail.length - 1;
      const from =
        isTop && lastPlay && lastPlay.playerId !== this.me && this.seatPos.get(lastPlay.playerId!)
          ? this.seatPos.get(lastPlay.playerId!)
          : undefined;
      this.card(d.card.id, this.face(d.card), { info: d.card, x: xp.x, y: xp.y, angle: d.angle, depth: 10 + i, from });
    });
    this.banner(
      xp.x,
      xp.y + this.cardH / 2 + 18,
      `${pub.activeColor.toUpperCase()}`,
      Phaser.Display.Color.HexStringToColor(CC_HEX[pub.activeColor]).color,
      '#2b2522',
    );
    this.text(W / 2, H * 0.44 - this.cardH / 2 - 16, pub.direction === 1 ? 'ORDER >>' : '<< ORDER', 8, '#e2cfa9');

    // --- my hand
    const hand = priv.hand;
    const playable = new Set(priv.playableIds);
    const maxW = Math.min(W * 0.92, hand.length * (this.cardW + 6));
    const xs = this.fan(hand.length, W / 2, maxW);
    const y = H - this.cardH / 2 - 12;
    hand.forEach((c, i) => {
      const ok = myTurn && playable.has(c.id);
      const sel = this.bridge.selected.includes(c.id);
      this.card(c.id, this.face(c), {
        info: c,
        x: xs[i],
        y: y - (ok ? 8 : 0) - (sel ? 10 : 0),
        depth: 100 + i,
        interactive: ok,
        state: sel ? 'selected' : ok ? 'playable' : myTurn ? 'dim' : null,
        from: dp,
        flip: false,
      });
    });
    const meP = pub.players.find((p) => p.id === this.me);
    if (meP) {
      const badges = [];
      if (meP.handCount === 1)
        badges.push({ text: meP.calledLast ? 'LAST!' : 'CALL IT!', color: meP.calledLast ? COLORS.yellow : COLORS.red });
      this.seat(this.me, 80, H - this.cardH - 44, { sub: `${meP.handCount} cards`, active: myTurn, compact: true, badges });
    }
  }

  protected onEvents(events: GameEventView[]) {
    for (const e of events) {
      const at = (id?: string) =>
        id === this.me ? { x: this.W / 2, y: this.H - this.cardH - 30 } : (this.seatPos.get(id ?? '') ?? { x: this.W / 2, y: this.H / 2 });
      switch (e.type) {
        case 'skip': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'SKIP!', '#d26a5c');
          break;
        }
        case 'reverse':
          this.pop(this.W / 2, this.H * 0.3, 'REVERSE!', '#ecc864');
          break;
        case 'draw': {
          const n = Number(e.data?.count ?? 0);
          if (n >= 2) {
            const p = at(e.playerId);
            this.pop(p.x, p.y - 20, `+${n}`, '#e8a87c', 16);
          }
          break;
        }
        case 'catch': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'CAUGHT!', '#d26a5c', 16);
          this.shake(0.006);
          break;
        }
        case 'lastcard': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 26, 'LAST CARD!', '#ecc864', 12);
          break;
        }
        case 'echo': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 26, 'AGAIN!', '#ecc864', 14);
          break;
        }
        case 'burst':
          this.pop(this.W / 2, this.H * 0.3, 'BURST!', '#e8a87c', 18);
          this.shake(0.005);
          break;
        case 'swap': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'SWAP!', '#c9a2d6', 16);
          break;
        }
        case 'flush': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 26, `FLUSH +${Number(e.data?.count ?? 0)}`, '#7fb2d9', 14);
          break;
        }
        case 'roulette': {
          const p = at(e.targetId);
          this.pop(p.x, p.y - 26, 'ROULETTE!', '#c9a2d6', 14);
          this.shake(0.005);
          break;
        }
        case 'spin':
          this.pop(this.W / 2, this.H * 0.3, 'SPIN!', '#c9a2d6', 18);
          break;
        case 'reshuffle':
          this.shuffleAnim(this.deckPos().x, this.deckPos().y);
          break;
        case 'deal':
          this.shuffleAnim(this.deckPos().x, this.deckPos().y);
          break;
        case 'win': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'WINNER!', '#ecc864', 18);
          this.flash();
          break;
        }
      }
    }
  }
}
