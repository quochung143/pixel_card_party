import type { FFCard, FFPrivateState, FFPublicState, GameEventView } from '@pixel/shared';
import { drawFuse } from '../../pixel/cards';
import { ICONS, drawSprite } from '../../pixel/sprites';
import { COLORS, TableScene } from '../TableScene';

const LEVEL_COLOR = { calm: 0x8fb573, warm: 0xecc864, hot: 0xe8a87c, critical: 0xd26a5c } as const;

export class FuseFrenzyScene extends TableScene {
  constructor() {
    super('fuse-frenzy');
    this.felt = 0x4a3a33;
  }

  get pub() {
    return this.bridge.snapshot.public as FFPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as FFPrivateState;
  }
  private face(c: FFCard) {
    return this.tex(`ff-${c.kind}-${this.bridge.lang}`, (ctx) => drawFuse(ctx, c.kind));
  }
  /** Time Bombs, kept bombs, jams and blindfolds shown on a seat */
  private statusBadges(p: FFPublicState['players'][number]) {
    const badges = [];
    if (p.timebombs.length) badges.push({ text: `TIME ${Math.min(...p.timebombs)}`, color: COLORS.red });
    if (p.heldBombs) badges.push({ text: `HELD BOMB ${p.heldBombs}`, color: COLORS.orange });
    if (p.jammed) badges.push({ text: 'JAMMED', color: COLORS.yellow });
    if (p.blind) badges.push({ text: 'BLIND', color: COLORS.purple });
    return badges;
  }
  private deckPos() {
    return { x: this.W / 2 - this.cardW * 0.9, y: this.H * 0.46 };
  }

  protected draw() {
    const { pub, priv, W, H } = this;
    const myTurn = pub.currentPlayerId === this.me && pub.phase !== 'finished';

    // opponents
    const seats = this.ring(
      pub.players.map((p) => p.id),
      W / 2,
      H * 0.52,
      W * 0.4,
      H * 0.38,
      false,
    );
    for (const p of pub.players) {
      if (p.id === this.me) continue;
      const pos = seats.get(p.id)!;
      const badges = [];
      if (!p.alive) badges.push({ text: 'BOOM', color: COLORS.red });
      if (p.blackedOut) badges.push({ text: 'BLACKOUT', color: COLORS.purple });
      badges.push(...this.statusBadges(p));
      if (pub.currentPlayerId === p.id && pub.turnsRemaining > 1)
        badges.push({ text: `x${pub.turnsRemaining} TURNS`, color: COLORS.orange });
      this.seat(p.id, pos.x, pos.y, {
        sub: p.alive ? `${p.handCount} cards` : 'out',
        active: pub.currentPlayerId === p.id,
        out: !p.alive,
        badges,
      });
      // Spotlight: cards of this player everyone can see
      p.marked.forEach((c, i) =>
        this.card(`mark-${c.id}`, this.face(c), {
          info: c,
          x: pos.x + 74 + i * 12,
          y: pos.y - 4,
          scale: 0.4,
          depth: 46 + i,
        }),
      );
      const shown = p.alive ? Math.min(p.handCount, 7) : 0;
      this.fan(shown, pos.x, 100, 0.5).forEach((x, i) =>
        this.card(`${p.id}-h${i}`, this.backTex(), {
          x,
          y: pos.y + 40 + this.cardH * 0.25,
          scale: 0.5,
          depth: 20 + i,
          angle: (i - (shown - 1) / 2) * 4,
          from: this.deckPos(),
        }),
      );
    }

    // fuse meter
    const mw = Math.min(W * 0.26, 260);
    const mx = W / 2 - mw / 2;
    const my = H * 0.46 - this.cardH / 2 - 34;
    // phones: seats can crowd the middle, so keep the meter on top of them
    const z = this.S === 1 ? 46 : 30;
    const g = this.track(this.add.graphics().setDepth(z));
    const seg = mw / pub.meterMax;
    g.fillStyle(COLORS.ink, 1).fillRect(mx - 4, my - 4, mw + 8, 20);
    for (let i = 0; i < pub.meterMax; i++) {
      const lit = i < pub.meter;
      const lvl = i >= 9 ? 'critical' : i >= 6 ? 'hot' : i >= 3 ? 'warm' : 'calm';
      g.fillStyle(lit ? LEVEL_COLOR[lvl] : 0x4d433d, 1).fillRect(mx + i * seg + 1, my, seg - 2, 12);
      if (lit) g.fillStyle(0xffffff, 0.25).fillRect(mx + i * seg + 1, my, seg - 2, 3);
    }
    const flameKey = this.tex('icon-flame', (ctx) => drawSprite(ctx, ICONS.flame, 0, 0, 1, '#e8a87c'), 9, 9);
    const flame = this.track(
      this.add
        .image(mx + Math.max(0, pub.meter) * seg, my + 6, flameKey)
        .setScale(3)
        .setDepth(z + 1),
    );
    if (this.motion && pub.meterLevel !== 'calm') this.tweens.add({ targets: flame, scaleY: 3.6, duration: 180, yoyo: true, repeat: -1 });
    const fuseLabel = `FUSE ${pub.meter}/${pub.meterMax} - ${pub.meterLevel.toUpperCase()}`;
    const fuseColor = pub.meterLevel === 'hot' || pub.meterLevel === 'critical' ? '#e8a87c' : '#f6ecd9';
    if (this.S === 1) this.banner(W / 2, my - 16, fuseLabel, COLORS.charcoal, fuseColor, 8);
    else this.text(W / 2, my - 14, fuseLabel, 8, fuseColor);

    // deck
    const dp = this.deckPos();
    const canDraw = myTurn && pub.phase === 'playing';
    const layers = Math.min(4, Math.max(1, Math.ceil(pub.deckCount / 10)));
    for (let i = 0; i < layers; i++) {
      const top = i === layers - 1;
      this.card(`deck-${i}`, this.backTex(), {
        x: dp.x - i * this.S,
        y: dp.y - i * this.S * 1.5,
        depth: 5 + i,
        interactive: canDraw && top,
        state: canDraw && top ? 'playable' : pub.phase === 'defusing' && myTurn && top ? 'selected' : null,
      });
    }
    this.text(dp.x, dp.y + this.cardH / 2 + 12, `DECK ${pub.deckCount}`, 8);
    this.text(dp.x, dp.y + this.cardH / 2 + 26, `BOMBS ${pub.bombsInDeck}`, 8, '#d26a5c');
    if (pub.coreFromTop !== null) this.text(dp.x, dp.y + this.cardH / 2 + 40, `CORE ${pub.coreFromTop}`, 8, '#c9a2d6');

    // discard
    const xp = { x: W / 2 + this.cardW * 0.9, y: dp.y };
    if (pub.discardTop) {
      const lastPlay = this.bridge.snapshot.events.find((e) => e.type === 'play' || e.type === 'explode');
      const from = lastPlay?.playerId && lastPlay.playerId !== this.me ? this.seatPos.get(lastPlay.playerId) : undefined;
      this.card(pub.discardTop.id, this.face(pub.discardTop), { info: pub.discardTop, x: xp.x, y: xp.y, depth: 10, from });
    } else this.slot(xp.x, xp.y);
    this.text(xp.x, xp.y + this.cardH / 2 + 12, `DISCARD ${pub.discardCount}`, 8);
    if (pub.direction === -1) this.text(xp.x, xp.y + this.cardH / 2 + 26, '<< ORDER', 8, '#c9a2d6');

    // Floodlight: the top cards, face up for everyone
    if (pub.revealed && pub.revealed.length) {
      const fx = xp.x + this.cardW * 1.6;
      this.text(fx, dp.y - this.cardH * 0.35 - 14, 'FLOODLIGHT', 8, '#ecc864');
      pub.revealed.forEach((c, i) =>
        this.card(`flood-${i}-${c.id}`, this.face(c), {
          info: c,
          x: fx,
          y: dp.y - this.cardH * 0.2 + i * this.cardH * 0.28,
          scale: 0.5,
          depth: 80 + (3 - i),
        }),
      );
    }

    // private peek
    if (priv.peek && priv.peek.length) {
      const px = dp.x - this.cardW * 1.6;
      this.text(px, dp.y - this.cardH * 0.35 - 14, 'TOP 3 (SECRET)', 8, '#ecc864');
      priv.peek.forEach((c, i) =>
        this.card(`peek-${i}-${c.id}`, this.face(c), {
          info: c,
          x: px,
          y: dp.y - this.cardH * 0.2 + i * this.cardH * 0.28,
          scale: 0.5,
          depth: 80 + (3 - i),
        }),
      );
    }

    // my hand (blindfolded: only the backs)
    const meP = pub.players.find((p) => p.id === this.me);
    if (priv.blind && meP) {
      const n = meP.handCount;
      const bx = this.fan(n, W / 2, Math.min(W * 0.92, n * (this.cardW + 6)));
      bx.forEach((x, i) =>
        this.card(`blind-${i}`, this.backTex(), { x, y: H - this.cardH / 2 - 12, depth: 100 + i, from: this.deckPos() }),
      );
      this.banner(W / 2, H - this.cardH - 30, 'BLINDFOLDED', COLORS.purple, '#f6ecd9', 8);
    }
    const hand = priv.hand;
    const y = H - this.cardH / 2 - 12;
    const xs = this.fan(hand.length, W / 2, Math.min(W * 0.92, hand.length * (this.cardW + 6)));
    const meAlive = pub.players.find((p) => p.id === this.me)?.alive;
    hand.forEach((c, i) => {
      const sel = this.bridge.selected.includes(c.id);
      this.card(c.id, this.face(c), {
        info: c,
        x: xs[i],
        y: y - (sel ? 14 : 0),
        depth: 100 + i,
        interactive: myTurn && pub.phase === 'playing',
        state: sel ? 'selected' : null,
        from: dp,
      });
      if (c.id === priv.jammedId) this.text(xs[i], y - this.cardH / 2 - 8, 'JAMMED', 8, '#ecc864', 0.5, 140);
    });
    if (meP) {
      const badges = [];
      if (!meAlive) badges.push({ text: 'BOOM', color: COLORS.red });
      badges.push(...this.statusBadges({ ...meP, jammed: false, blind: false }));
      if (myTurn && pub.turnsRemaining > 1) badges.push({ text: `x${pub.turnsRemaining} TURNS`, color: COLORS.orange });
      this.seat(this.me, 80, H - this.cardH - 44, {
        sub: meAlive ? `${meP.handCount} cards` : 'spectating',
        active: myTurn,
        compact: true,
        out: !meAlive,
        badges,
      });
    }
    if (pub.phase === 'defusing') {
      this.banner(W / 2, H * 0.46 + this.cardH / 2 + 46, myTurn ? 'HIDE THE BOMB!' : 'DEFUSING...', COLORS.red, '#f6ecd9', 10);
    }
    if (pub.phase === 'choosing') {
      this.banner(W / 2, H * 0.46 + this.cardH / 2 + 46, myTurn ? 'CHOOSE!' : 'WORKING ON THE DECK...', COLORS.purple, '#f6ecd9', 10);
    }
  }

  protected onEvents(events: GameEventView[]) {
    const at = (id?: string) =>
      id === this.me ? { x: this.W / 2, y: this.H - this.cardH - 30 } : (this.seatPos.get(id ?? '') ?? { x: this.W / 2, y: this.H / 2 });
    for (const e of events) {
      switch (e.type) {
        case 'bomb': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 20, 'BOMB!', '#d26a5c', 16);
          this.shake(0.01);
          break;
        }
        case 'explode': {
          const p = at(e.playerId);
          this.pop(p.x, p.y, 'BOOM!', '#e8a87c', 22);
          this.flash(255, 120, 80);
          this.shake(0.02);
          break;
        }
        case 'defused': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 40, 'SAVED!', '#7fb2d9', 14);
          break;
        }
        case 'flare':
          this.pop(this.W / 2, this.H * 0.3, 'FLARE!', '#e8a87c', 20);
          this.flash(255, 170, 90);
          this.shuffleAnim(this.deckPos().x, this.deckPos().y);
          break;
        case 'attack': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'HOT POTATO!', '#e8a87c', 12);
          break;
        }
        case 'shuffle':
        case 'deal':
          this.shuffleAnim(this.deckPos().x, this.deckPos().y);
          break;
        case 'steal': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'YOINK!', '#c9a2d6', 12);
          break;
        }
        case 'swapends':
          this.pop(this.deckPos().x, this.deckPos().y - this.cardH / 2 - 10, 'SWAP!', '#c9a2d6', 12);
          break;
        case 'reverse':
          this.pop(this.W / 2, this.H * 0.3, 'TURNAROUND!', '#c9a2d6', 16);
          break;
        case 'fullstop': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'FULL STOP!', '#7fb2d9', 14);
          break;
        }
        case 'floodlight':
          this.pop(this.deckPos().x, this.deckPos().y - this.cardH / 2 - 10, 'LIGHTS ON!', '#ecc864', 14);
          this.flash(255, 240, 180);
          break;
        case 'blackout': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'BLACKOUT!', '#c9a2d6', 14);
          break;
        }
        case 'scatter': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, `-${Number(e.data?.count ?? 0)} CARDS`, '#e8a87c', 14);
          break;
        }
        case 'spotlight': {
          const p = at(e.targetId);
          this.pop(p.x, p.y - 20, 'SPOTTED!', '#ecc864', 14);
          break;
        }
        case 'roundup':
          this.pop(this.deckPos().x, this.deckPos().y - this.cardH / 2 - 10, 'ROUNDUP!', '#d26a5c', 16);
          this.shuffleAnim(this.deckPos().x, this.deckPos().y);
          this.shake(0.008);
          break;
        case 'core': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 20, 'UNSTABLE!', '#c9a2d6', 16);
          this.shake(0.006);
          break;
        }
        case 'timebomb': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 20, 'TICK TOCK!', '#d26a5c', 16);
          this.shake(0.006);
          break;
        }
        case 'tick': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, `TIME ${Number(e.data?.left ?? 0)}`, '#d26a5c', 12);
          break;
        }
        case 'cut': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'CUT!', '#7fb2d9', 16);
          break;
        }
        case 'vest': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 40, 'VEST!', '#8fb573', 14);
          break;
        }
        case 'jam': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'JAMMED!', '#ecc864', 14);
          break;
        }
        case 'blindfold': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'BLINDFOLD!', '#c9a2d6', 14);
          break;
        }
        case 'unblind': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 40, 'I CAN SEE!', '#ecc864', 12);
          break;
        }
        case 'pileup': {
          const p = at(e.targetId);
          this.pop(p.x, p.y, 'PILE-UP!', '#e8a87c', 14);
          break;
        }
        case 'overtime': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'OVERTIME!', '#ecc864', 14);
          break;
        }
        case 'echo': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'MIMIC!', '#c9a2d6', 14);
          break;
        }
        case 'fizzle': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'FIZZLE...', '#a9d1e8', 12);
          break;
        }
        case 'cool':
          this.pop(this.W / 2, this.H * 0.32, 'COOL...', '#a9d1e8', 14);
          break;
        case 'win': {
          const p = at(e.playerId);
          this.pop(p.x, p.y - 30, 'SURVIVOR!', '#ecc864', 16);
          break;
        }
      }
    }
  }
}
