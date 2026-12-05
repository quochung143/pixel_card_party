import type { GameEventView, NTItem, NTPrivateState, NTPublicState } from '@pixel/shared';
import { NT_ROLE_NAMES, NT_THIEVES, ntAttr } from '@pixel/shared';
import { drawNight } from '../../pixel/cards';
import { COLORS, TableScene } from '../TableScene';

const PHASE_LABEL: Record<string, string> = {
  choose: 'THE THIEF IS CHOOSING',
  clue: 'A CLUE IS COMING',
  investigate: 'INVESTIGATE',
  vote: 'VOTE TO ARREST',
  finished: 'DAWN',
};

export class NightThiefScene extends TableScene {
  constructor() {
    super('night-thief');
    this.felt = 0x262c3e;
  }
  get pub() {
    return this.bridge.snapshot.public as NTPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as NTPrivateState;
  }
  private itemTex(i: Pick<NTItem, 'kind' | 'color'>) {
    return this.tex(`nt-${i.kind}-${i.color}-${this.bridge.lang}`, (ctx) => drawNight(ctx, i.kind, i.color));
  }
  private roleTex(kind: string) {
    return this.tex(`nt-${kind}-${this.bridge.lang}`, (ctx) => drawNight(ctx, kind));
  }
  /** phones: opponents sit in one row along the top instead of a ring */
  private get compact() {
    return this.S === 1;
  }
  private mySeat() {
    return this.compact ? { x: 60, y: this.H - 24 } : { x: 80, y: this.H - this.cardH * 0.8 - 40 };
  }

  /** clean (from my findings) items are dimmed, items that match every clue glow */
  private itemState(i: NTItem): 'playable' | 'selected' | 'dim' | null {
    const { pub, priv } = this;
    if (pub.evidenceId === i.id || priv.evidenceId === i.id) return 'selected';
    if (priv.findings.some((f) => f.itemId === i.id)) return 'dim';
    if (pub.clues.length && pub.clues.every((c) => ntAttr(i, c.attr) === c.value)) return 'playable';
    return null;
  }

  protected draw() {
    const { pub, priv, W, H } = this;
    const living = (id: string) => {
      const p = pub.players.find((x) => x.id === id);
      return !!p && !p.arrested && !p.left;
    };

    // other players: seat + their three items
    if (this.compact) this.drawRow(living);
    else this.drawRing(living);

    // center: night, phase and the clues
    const cx = W / 2;
    const cy = this.compact ? 102 : H * 0.4;
    const title = pub.phase === 'finished' ? 'DAWN' : `NIGHT ${pub.round || 1}/${pub.rounds} - ${PHASE_LABEL[pub.phase]}`;
    this.banner(cx, cy - (this.compact ? 30 : 46), title, COLORS.charcoal, '#ecc864', 10);
    const slots: { attr: string; label: string }[] = [
      { attr: 'color', label: 'COLOR' },
      { attr: 'material', label: 'MATERIAL' },
      { attr: 'size', label: 'SIZE' },
    ];
    slots.forEach((sl, i) => {
      const x = cx + (i - 1) * (this.compact ? 84 : 96);
      const clue = pub.clues.find((c) => c.attr === sl.attr);
      const offered = pub.clueOptions.includes(sl.attr as never);
      this.text(x, cy - (this.compact ? 8 : 12), sl.label, 8, '#a89a8c');
      this.banner(
        x,
        cy + (this.compact ? 10 : 8),
        clue ? clue.value.toUpperCase() : offered ? '...' : '?',
        clue ? COLORS.yellow : COLORS.charcoal,
        clue ? '#2b2522' : '#f6ecd9',
        10,
      );
    });
    if (pub.lastVote && pub.phase !== 'finished') {
      const a = pub.lastVote.arrestedId;
      const name = a ? (a === this.me ? 'YOU' : (this.player(a)?.displayName ?? '?')) : '';
      this.text(cx, cy + (this.compact ? 32 : 34), a ? `LAST NIGHT: ${name} ARRESTED` : 'LAST NIGHT: NO ARREST', 8, '#e2cfa9');
    }
    if (pub.phase === 'finished') {
      this.banner(
        cx,
        cy + 40,
        pub.winner === 'village' ? 'THE VILLAGE WINS!' : 'THE THIEVES WIN!',
        pub.winner === 'village' ? COLORS.green : COLORS.red,
        '#2b2522',
        12,
      );
    }

    // me: role card + my items
    const meP = pub.players.find((p) => p.id === this.me);
    if (meP) {
      const y = H - this.cardH * 0.4 - 10;
      if (priv.role)
        this.card('my-role', this.roleTex(priv.role), {
          info: { kind: priv.role },
          x: W / 2 - this.cardW * 1.55,
          y,
          scale: 0.8,
          depth: 100,
        });
      const choosing = pub.phase === 'choose' && priv.role === 'thief';
      meP.items.forEach((it, i) =>
        this.card(`it-${it.id}`, this.itemTex(it), {
          info: it,
          x: W / 2 - this.cardW * 0.45 + i * this.cardW * 0.9,
          y,
          scale: 0.8,
          depth: 101 + i,
          interactive: choosing,
          state: choosing ? 'playable' : this.itemState(it),
        }),
      );
      const seat = this.mySeat();
      const badges = [];
      if (meP.role) badges.push({ text: NT_ROLE_NAMES[meP.role].toUpperCase(), color: COLORS.red });
      if (meP.acted) badges.push({ text: 'READY', color: COLORS.cream });
      this.seat(this.me, seat.x, seat.y, {
        sub: meP.arrested ? 'arrested' : meP.left ? 'left' : priv.role ? NT_ROLE_NAMES[priv.role] : '',
        active: this.bridge.snapshot.activePlayerIds.includes(this.me),
        compact: true,
        out: !living(this.me),
        badges,
      });
    }
  }

  private drawRing(living: (id: string) => boolean) {
    const { pub, priv, W, H } = this;
    const seats = this.ring(
      pub.players.map((p) => p.id),
      W / 2,
      H * 0.44,
      W * 0.43,
      H * 0.36,
      false,
    );
    for (const p of pub.players) {
      if (p.id === this.me) continue;
      const pos = seats.get(p.id)!;
      const badges = [];
      if (p.role)
        badges.push({ text: NT_ROLE_NAMES[p.role].toUpperCase(), color: NT_THIEVES.includes(p.role) ? COLORS.red : COLORS.green });
      else if (priv.partners.includes(p.id)) badges.push({ text: 'PARTNER', color: COLORS.purple });
      if (p.acted) badges.push({ text: 'READY', color: COLORS.cream });
      this.seat(p.id, pos.x, pos.y, {
        sub: p.arrested ? 'arrested' : p.left ? 'left' : `${p.items.length} items`,
        active: this.bridge.snapshot.activePlayerIds.includes(p.id),
        out: !living(p.id),
        badges,
      });
      const xs = this.fan(3, pos.x, this.cardW * 1.5, 0.42);
      p.items.forEach((it, i) =>
        this.card(`it-${it.id}`, this.itemTex(it), {
          info: it,
          x: xs[i],
          y: pos.y + 26 + this.cardH * 0.21,
          scale: 0.42,
          depth: 20 + i,
          state: this.itemState(it),
        }),
      );
    }
  }

  /** compact row: name, state and three mini items per opponent */
  private drawRow(living: (id: string) => boolean) {
    const { pub, priv, W } = this;
    const others = pub.players.filter((p) => p.id !== this.me);
    if (!others.length) return;
    const slot = W / others.length;
    const active = this.bridge.snapshot.activePlayerIds;
    others.forEach((p, idx) => {
      const x = slot * (idx + 0.5);
      this.seatPos.set(p.id, { x, y: 30 });
      const out = !living(p.id);
      const targetable = this.bridge.targetable.includes(p.id);
      const pl = this.player(p.id);
      const maxCh = Math.max(4, Math.floor((slot - 8) / 6));
      const raw = pl?.displayName ?? '?';
      const name = raw.length > maxCh ? raw.slice(0, maxCh - 1) + '.' : raw;
      const color = out ? '#a89a8c' : active.includes(p.id) ? '#ecc864' : p.acted ? '#8fb573' : '#f6ecd9';
      const g = this.add.graphics().setDepth(15);
      g.fillStyle(out ? 0x4d433d : COLORS.charcoal, 0.85);
      g.fillRect(x - slot / 2 + 2, 1, slot - 4, 58);
      g.lineStyle(2, active.includes(p.id) ? COLORS.yellow : targetable ? COLORS.orange : COLORS.ink, 1);
      g.strokeRect(x - slot / 2 + 2, 1, slot - 4, 58);
      this.track(g);
      this.text(x, 9, name, 8, color, 0.5, 42, true);
      const tag = p.role
        ? NT_ROLE_NAMES[p.role].toUpperCase()
        : p.arrested
          ? 'ARRESTED'
          : priv.partners.includes(p.id)
            ? 'PARTNER'
            : p.acted
              ? 'READY'
              : '';
      if (tag)
        this.text(
          x,
          52,
          tag,
          8,
          p.role && NT_THIEVES.includes(p.role) ? '#d26a5c' : priv.partners.includes(p.id) ? '#c9a2d6' : '#e2cfa9',
          0.5,
          42,
        );
      const xs = this.fan(3, x, Math.min(slot - 10, this.cardW * 2), 0.5);
      p.items.forEach((it, i) =>
        this.card(`it-${it.id}`, this.itemTex(it), {
          info: it,
          x: xs[i],
          y: 31,
          scale: 0.5,
          depth: 20 + i,
          state: this.itemState(it),
        }),
      );
      if (targetable) {
        const zone = this.add
          .zone(x, 30, slot - 4, 58)
          .setInteractive({ useHandCursor: true })
          .setDepth(45);
        zone.on('pointerdown', () => this.bridge.onSeatClick(p.id));
        this.track(zone);
      }
    });
  }

  private posOf(id?: string) {
    if (!id) return null;
    return id === this.me ? this.mySeat() : (this.seatPos.get(id) ?? null);
  }

  protected onEvents(events: GameEventView[]) {
    const mid = { x: this.W / 2, y: this.H * 0.3 };
    for (const e of events) {
      switch (e.type) {
        case 'night':
          this.flash(40, 50, 90);
          this.pop(mid.x, mid.y, `NIGHT ${Number(e.data?.round ?? 1)}`, '#7fb2d9', 18);
          break;
        case 'clue':
          this.pop(mid.x, mid.y, 'CLUE!', '#ecc864', 18);
          break;
        case 'smoke':
          this.pop(mid.x, mid.y, 'SMOKE BOMB!', '#a89a8c', 16);
          break;
        case 'disguise':
          this.pop(mid.x, mid.y, 'DISGUISE!', '#c9a2d6', 16);
          this.shake(0.006);
          break;
        case 'arrest': {
          const p = this.posOf(e.targetId);
          const thief = !!e.data?.thief;
          if (p) this.pop(p.x, p.y - 30, thief ? 'GOTCHA!' : 'INNOCENT!', thief ? '#8fb573' : '#d26a5c', 16);
          this.shake(0.008);
          break;
        }
        case 'win':
          this.pop(mid.x, mid.y + 20, e.data?.winner === 'village' ? 'CASE CLOSED!' : 'THEY GOT AWAY!', '#ecc864', 18);
          break;
      }
    }
  }
}
