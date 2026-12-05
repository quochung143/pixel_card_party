import Phaser from 'phaser';
import type { GameEventView, MBCard, MBPrivateState, MBPublicState } from '@pixel/shared';
import { MB_NAMES } from '@pixel/shared';
import { MB_HEX, drawMask } from '../../pixel/cards';
import { COLORS, TableScene } from '../TableScene';

export class MaskBluffScene extends TableScene {
  private revealShownFor = -1;

  constructor() {
    super('mask-and-bluff');
    this.felt = 0x3e3450;
  }
  get pub() {
    return this.bridge.snapshot.public as MBPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as MBPrivateState;
  }
  private face(c: MBCard) {
    return this.tex(`mb-${c.mask}-${this.bridge.lang}`, (ctx) => drawMask(ctx, c.mask));
  }
  private stagePos() {
    return { x: this.W / 2, y: this.H * 0.45 };
  }

  protected draw() {
    const { pub, priv, W, H } = this;
    const myTurn = pub.currentPlayerId === this.me && pub.phase === 'playing';
    const sp = this.stagePos();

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
      if (p.cracks > 0)
        badges.push({ text: `CRACK ${p.cracks}/${pub.maxCracks}`, color: p.cracks >= pub.maxCracks - 1 ? COLORS.red : COLORS.orange });
      if (p.eliminated) badges.push({ text: 'SHATTERED', color: COLORS.charcoal });
      if (pub.leaderId === p.id && !p.eliminated) badges.push({ text: 'LEAD', color: COLORS.purple });
      this.seat(p.id, pos.x, pos.y, {
        sub: p.eliminated ? 'out' : `${p.handCount} cards`,
        active: pub.currentPlayerId === p.id,
        out: p.eliminated,
        badges,
      });
      const shown = p.eliminated ? 0 : Math.min(p.handCount, 7);
      this.fan(shown, pos.x, 100, 0.5).forEach((x, i) =>
        this.card(`${p.id}-h${i}`, this.backTex(), {
          x,
          y: pos.y + 40 + this.cardH * 0.25,
          scale: 0.5,
          depth: 20 + i,
          angle: (i - (shown - 1) / 2) * 4,
        }),
      );
    }

    // stage pile: one back per card (capped), slightly scattered
    const count = pub.stagePileCount;
    const lastPlay = this.bridge.snapshot.events.find((e) => e.type === 'play');
    for (let i = 0; i < Math.min(count, 12); i++) {
      const isNew = lastPlay && i >= Math.min(count, 12) - Number(lastPlay.data?.count ?? 0);
      const from =
        isNew && lastPlay?.playerId && lastPlay.playerId !== this.me
          ? this.seatPos.get(lastPlay.playerId)
          : isNew
            ? { x: W / 2, y: H - 60 }
            : undefined;
      this.card(`stage-${i}`, this.backTex(), {
        x: sp.x + (((i * 37) % 11) - 5) * this.S,
        y: sp.y + (((i * 53) % 9) - 4) * this.S,
        angle: ((i * 29) % 21) - 10,
        depth: 10 + i,
        from,
      });
    }
    if (count === 0) this.slot(sp.x, sp.y);
    this.text(sp.x, sp.y + this.cardH / 2 + 14, `STAGE ${count}`, 8);
    this.text(W - 70, 20, `SET ASIDE ${pub.setAsideCount}`, 8, '#a89a8c');

    // theme banner
    if (pub.theme) {
      const col = Phaser.Display.Color.HexStringToColor(MB_HEX[pub.theme]).color;
      this.banner(sp.x, sp.y - this.cardH / 2 - 22, `THEME: ${MB_NAMES[pub.theme].toUpperCase()}`, col, '#f6ecd9', 10);
    } else if (pub.phase === 'playing') {
      this.banner(
        sp.x,
        sp.y - this.cardH / 2 - 22,
        `${pub.leaderId === this.me ? 'YOU LEAD' : `${this.player(pub.leaderId)?.displayName ?? '?'} LEADS`} - NEW STAGE`,
        COLORS.purple,
        '#2b2522',
      );
    }

    // open claim
    if (pub.openClaim) {
      const who = pub.openClaim.playerId === this.me ? 'You' : (this.player(pub.openClaim.playerId)?.displayName ?? '?');
      this.banner(
        sp.x + this.cardW * 1.6,
        sp.y,
        `${who}: "${pub.openClaim.count} x ${MB_NAMES[pub.openClaim.theme].toUpperCase()}"`,
        COLORS.cream,
        '#2b2522',
      );
    }

    // last reveal: shown face up beside the stage
    const rev = pub.lastReveal;
    if (rev) {
      const fresh = this.bridge.snapshot.events.some((e) => e.type === 'reveal');
      const rx = sp.x - this.cardW * 2.2;
      const xs = this.fan(rev.cards.length, rx, this.cardW * 1.6, 0.6);
      rev.cards.forEach((c, i) =>
        this.card(`rev-${c.id}`, this.face(c), {
          info: c,
          x: xs[i],
          y: sp.y,
          scale: 0.6,
          depth: 60 + i,
          from: fresh ? sp : undefined,
          flip: true,
        }),
      );
      this.banner(rx, sp.y + this.cardH * 0.3 + 14, rev.truthful ? 'TRUE!' : 'BLUFF!', rev.truthful ? COLORS.green : COLORS.red, '#2b2522');
    }

    // my hand
    const hand = priv.hand;
    const y = H - this.cardH / 2 - 12;
    const xs = this.fan(hand.length, W / 2, Math.min(W * 0.92, hand.length * (this.cardW + 6)));
    const meP = pub.players.find((p) => p.id === this.me);
    hand.forEach((c, i) => {
      const sel = this.bridge.selected.includes(c.id);
      this.card(c.id, this.face(c), {
        info: c,
        x: xs[i],
        y: y - (sel ? 14 : 0),
        depth: 100 + i,
        interactive: myTurn,
        state: sel ? 'selected' : null,
      });
    });
    if (meP) {
      const badges = [];
      if (meP.cracks > 0) badges.push({ text: `CRACK ${meP.cracks}/${pub.maxCracks}`, color: COLORS.orange });
      if (pub.leaderId === this.me && !meP.eliminated) badges.push({ text: 'LEAD', color: COLORS.purple });
      this.seat(this.me, 80, H - this.cardH - 44, {
        sub: meP.eliminated ? 'shattered' : `${hand.length} cards`,
        active: myTurn,
        compact: true,
        out: meP.eliminated,
        badges,
      });
    }
  }

  protected onEvents(events: GameEventView[]) {
    const v = this.bridge.snapshot.version;
    for (const e of events) {
      if (e.type === 'reveal' && this.revealShownFor !== v) {
        this.revealShownFor = v;
        const truthful = !!e.data?.truthful;
        this.pop(this.W / 2, this.H * 0.3, truthful ? 'HONEST!' : 'BLUFF!', truthful ? '#8fb573' : '#d26a5c', 20);
        if (!truthful) this.shake(0.008);
      }
      if (e.type === 'crack' && e.playerId) {
        const p = e.playerId === this.me ? { x: 80, y: this.H - this.cardH - 44 } : this.seatPos.get(e.playerId);
        if (p) this.pop(p.x, p.y - 24, 'CRACK!', '#e8a87c', 14);
      }
      if (e.type === 'heal' && e.playerId) {
        const p = e.playerId === this.me ? { x: 80, y: this.H - this.cardH - 44 } : this.seatPos.get(e.playerId);
        if (p) this.pop(p.x, p.y - 40, 'HEALED!', '#8fb573', 14);
      }
      if (e.type === 'eliminated') this.flash(200, 160, 255);
      if (e.type === 'clear') this.pop(this.W / 2, this.H * 0.32, 'STAGE CLEARED', '#c9a2d6', 12);
      if (e.type === 'win' && e.playerId) {
        const p = e.playerId === this.me ? { x: this.W / 2, y: this.H - 140 } : this.seatPos.get(e.playerId);
        if (p) this.pop(p.x, p.y - 30, 'UNMASKED!', '#ecc864', 16);
      }
    }
  }
}
