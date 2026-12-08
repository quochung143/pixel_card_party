import { plFill, type GameEventView, type PLAnswer, type PLPrivateState, type PLPublicState } from '@pixel/shared';
import { COLORS, TableScene } from '../TableScene';
import { t } from '../../i18n';

/** card texts are long Vietnamese sentences: a readable font with Vietnamese glyphs */
const BODY_FONT = '"Pixel VI", monospace';
const PHASE_LABEL: Record<string, string> = { submit: 'ANSWER', vote: 'VOTE', results: 'RESULTS' };

interface BoxOpts {
  fill: number;
  stroke: number;
  text: string;
  color: string;
  size: number;
  /** clickable: sends this id through onCardClick */
  id?: string;
  /** small tag drawn on the top edge */
  tag?: { text: string; color: number };
  dim?: boolean;
  depth?: number;
}

export class PunchlineScene extends TableScene {
  private fontReady = false;

  constructor() {
    super('punchline');
    this.felt = 0x3e2f3a;
  }
  get pub() {
    return this.bridge.snapshot.public as PLPublicState;
  }
  get priv() {
    return this.bridge.snapshot.private as PLPrivateState;
  }
  /** body text size: about 17px on desktop, smaller on phones (the font is scaled up by its @font-face) */
  private get body() {
    return this.S === 1 ? 7 : this.S === 3 ? 13 : 11;
  }

  /** a card-like box with wrapped text */
  private box(x: number, y: number, w: number, h: number, o: BoxOpts) {
    const d = o.depth ?? 50;
    const g = this.track(this.add.graphics().setDepth(d));
    g.fillStyle(0x000000, 0.3).fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);
    g.fillStyle(o.fill, o.dim ? 0.55 : 1).fillRect(x - w / 2, y - h / 2, w, h);
    g.lineStyle(3, o.stroke, 1).strokeRect(x - w / 2, y - h / 2, w, h);
    const label = this.track(
      this.add
        .text(Math.round(x), Math.round(y), o.text, {
          fontFamily: BODY_FONT,
          fontSize: `${o.size}px`,
          color: o.color,
          align: 'center',
          wordWrap: { width: w - 14, useAdvancedWrap: true },
          resolution: Math.min(2, window.devicePixelRatio || 1),
        })
        .setOrigin(0.5)
        .setDepth(d + 1),
    );
    if (o.dim) label.setAlpha(0.6);
    // long texts shrink until they fit the box
    for (let size = o.size - 1; label.height > h - 10 && size >= 6; size--) label.setFontSize(size);
    if (o.tag) {
      const t = this.text(x - w / 2 + 6, y - h / 2, o.tag.text, 8, '#2b2522', 0, d + 3);
      t.setShadow(0, 0, '#000', 0);
      this.track(
        this.add
          .rectangle(x - w / 2 + 2, y - h / 2, t.width + 8, 14, o.tag.color)
          .setOrigin(0, 0.5)
          .setStrokeStyle(2, COLORS.ink)
          .setDepth(d + 2),
      );
    }
    if (o.id) {
      const id = o.id;
      const zone = this.track(
        this.add
          .zone(x, y, w, h)
          .setInteractive({ useHandCursor: true })
          .setDepth(d + 4),
      );
      zone.on('pointerdown', () => this.bridge.onCardClick(id));
      zone.on('pointerover', () => g.setAlpha(0.85));
      zone.on('pointerout', () => g.setAlpha(1));
    }
  }

  protected draw() {
    const { pub, priv, W } = this;
    if (!this.fontReady) {
      this.fontReady = true;
      // the canvas cannot wait for a web font: draw again once it is there
      void document.fonts?.load(`16px ${BODY_FONT}`).then(() => this.redraw());
    }
    const compact = this.S === 1;

    // seats: everyone else in rows along the top
    const others = pub.players.filter((p) => p.id !== this.me);
    const sw = 116;
    const perRow = Math.max(1, Math.floor((W - 16) / sw));
    const rows = Math.ceil(others.length / perRow);
    others.forEach((p, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, others.length - row * perRow);
      const k = i - row * perRow;
      const x = W / 2 + (k - (inRow - 1) / 2) * sw;
      const y = 30 + row * 50;
      this.seat(p.id, x, y, {
        sub: `${p.score} PTS`,
        compact: true,
        out: p.left,
        active: this.bridge.snapshot.activePlayerIds.includes(p.id),
        badges: this.badges(p.acted),
      });
    });
    let top = 30 + rows * 50 + (compact ? 4 : 14);

    if (pub.phase === 'finished') {
      this.drawFinal(top);
      this.drawMe();
      return;
    }

    // round banner and the prompt card
    this.banner(W / 2, top, `ROUND ${pub.round}/${pub.rounds} - ${PHASE_LABEL[pub.phase]}`, COLORS.charcoal, '#ecc864', 8);
    top += compact ? 14 : 20;
    const pw = Math.min(W * 0.7, 560);
    const ph = compact ? 50 : this.S === 3 ? 96 : 76;
    const picked = priv.hand.filter((c) => this.bridge.selected.includes(c.id));
    const ordered = this.bridge.selected.map((id) => picked.find((c) => c.id === id)).filter((c): c is PLAnswer => !!c);
    // answering: my picks fill the blanks; results: the best answer does
    const best = Math.max(0, ...pub.submissions.map((x) => x.votes ?? 0));
    const winner = pub.phase === 'results' && best > 0 ? pub.submissions.find((x) => x.votes === best) : undefined;
    const fills = pub.phase === 'submit' ? ordered : (winner?.answers ?? []);
    const promptText = pub.prompt
      ? plFill(
          pub.prompt.text,
          fills.map((c) => c.text.toUpperCase()),
        )
      : '';
    this.box(W / 2, top + ph / 2, pw, ph, {
      fill: COLORS.charcoal,
      stroke: COLORS.yellow,
      text: promptText,
      color: '#f6ecd9',
      size: this.body + 1,
    });
    top += ph + (compact ? 10 : 18);

    if (pub.phase === 'submit') this.drawHand(top);
    else this.drawAnswers(top);
    this.drawMe();
  }

  private badges(acted: boolean) {
    const { pub } = this;
    if (!acted) return [];
    const text = pub.phase === 'submit' ? 'ANSWERED' : pub.phase === 'vote' ? 'VOTED' : 'READY';
    return [{ text, color: COLORS.green }];
  }

  /** my seat in the bottom left corner */
  private drawMe() {
    const meP = this.pub.players.find((p) => p.id === this.me);
    if (!meP) return;
    const compact = this.S === 1;
    this.seat(this.me, compact ? 60 : 80, this.H - (compact ? 22 : 30), {
      sub: `${meP.score} PTS`,
      compact: true,
      active: this.bridge.snapshot.activePlayerIds.includes(this.me),
      out: meP.left,
      badges: this.badges(meP.acted),
    });
  }

  private drawHand(top: number) {
    const { pub, priv, W, H } = this;
    const hand = priv.hand;
    if (!hand.length) return;
    const sent = !!priv.submissionId;
    const compact = this.S === 1;
    const bottomGap = compact ? 48 : 70;
    // one row of 7, or two rows when the screen is narrow
    const cols = W / hand.length >= 120 || compact ? hand.length : Math.ceil(hand.length / 2);
    const rows = Math.ceil(hand.length / cols);
    const cw = Math.min(170, (W - 24) / cols - 8);
    const space = H - top - bottomGap;
    const ch = Math.min(compact ? 92 : 130, space / rows - 10);
    const need = pub.prompt?.blanks ?? 1;
    hand.forEach((c, i) => {
      const r = Math.floor(i / cols);
      const k = i - r * cols;
      const inRow = Math.min(cols, hand.length - r * cols);
      const x = W / 2 + (k - (inRow - 1) / 2) * (cw + 8);
      const order = this.bridge.selected.indexOf(c.id);
      const sel = order >= 0;
      const y = top + ch / 2 + r * (ch + 10) - (sel ? 8 : 0);
      this.box(x, y, cw, ch, {
        fill: COLORS.cream,
        stroke: sel ? COLORS.yellow : COLORS.ink,
        text: c.text,
        color: '#2b2522',
        size: this.body,
        id: sent ? undefined : c.id,
        dim: sent,
        tag: sel ? { text: need > 1 ? `#${order + 1}` : 'PICK', color: COLORS.yellow } : undefined,
        depth: 100 + i * 5,
      });
    });
    if (sent) this.banner(W / 2, top + ch / 2, 'ANSWER SENT - WAITING FOR THE OTHERS', COLORS.green, '#2b2522', 8);
  }

  /** the anonymous answers (vote) or the answers with their authors (results) */
  private drawAnswers(top: number) {
    const { pub, priv, W, H } = this;
    const compact = this.S === 1;
    if (pub.cancelled) {
      this.banner(W / 2, top + 30, 'NOT ENOUGH ANSWERS - ROUND CANCELLED', COLORS.red, '#f6ecd9', 8);
      return;
    }
    const subs = pub.submissions;
    const n = subs.length;
    if (!n) return;
    const cols = Math.min(n, Math.max(1, Math.floor((W - 16) / (compact ? 150 : 210))), 5);
    const rows = Math.ceil(n / cols);
    const cw = Math.min(compact ? 150 : 240, (W - 16) / cols - 10);
    const ch = Math.min(compact ? 64 : 110, (H - top - (compact ? 44 : 66)) / rows - 12);
    const best = Math.max(0, ...subs.map((x) => x.votes ?? 0));
    subs.forEach((sub, i) => {
      const r = Math.floor(i / cols);
      const k = i - r * cols;
      const inRow = Math.min(cols, n - r * cols);
      const x = W / 2 + (k - (inRow - 1) / 2) * (cw + 10);
      const y = top + ch / 2 + r * (ch + 12);
      const mine = sub.id === priv.submissionId;
      const voted = sub.id === priv.voteId;
      const text = sub.answers.map((a) => a.text).join(' / ');
      if (pub.phase === 'vote') {
        const canVote = !mine && !priv.voteId && !this.pub.players.find((p) => p.id === this.me)?.left;
        this.box(x, y, cw, ch, {
          fill: COLORS.cream,
          stroke: voted ? COLORS.yellow : COLORS.ink,
          text,
          color: '#2b2522',
          size: this.body,
          id: canVote ? sub.id : undefined,
          dim: mine,
          tag: mine ? { text: 'YOURS', color: COLORS.blue } : voted ? { text: 'YOUR VOTE', color: COLORS.yellow } : undefined,
          depth: 100 + i * 5,
        });
        return;
      }
      const win = (sub.votes ?? 0) > 0 && sub.votes === best;
      const owner = sub.ownerId === this.me ? 'YOU' : (this.player(sub.ownerId ?? '')?.displayName ?? '?');
      this.box(x, y, cw, ch, {
        fill: win ? 0xf3e2a0 : COLORS.cream,
        stroke: win ? COLORS.green : voted ? COLORS.yellow : COLORS.ink,
        text,
        color: '#2b2522',
        size: this.body,
        tag: { text: `+${sub.votes ?? 0}`, color: win ? COLORS.green : COLORS.cream },
        depth: 100 + i * 5,
      });
      this.text(x, y + ch / 2 + 8, owner, 8, win ? '#ecc864' : '#e2cfa9', 0.5, 140, sub.ownerId !== this.me);
    });
  }

  private drawFinal(top: number) {
    const { pub, W } = this;
    this.banner(W / 2, top + 6, 'FINAL SCORES', COLORS.yellow, '#2b2522', 12);
    const ranked = [...pub.players].sort((a, b) => Number(a.left) - Number(b.left) || b.score - a.score);
    const best = ranked[0]?.score ?? 0;
    ranked.forEach((p, i) => {
      const name = p.id === this.me ? t('You') : (this.player(p.id)?.displayName ?? '?');
      const crown = !p.left && p.score === best;
      const line = `${crown ? '* ' : ''}${name}: ${p.score}`;
      this.text(W / 2, top + 40 + i * 20, line, 10, crown ? '#ecc864' : '#f6ecd9', 0.5, 60, true);
    });
  }

  protected onEvents(events: GameEventView[]) {
    const at = (id?: string) => (id ? this.seatPos.get(id) : undefined) ?? { x: this.W / 2, y: this.H / 2 };
    for (const e of events) {
      switch (e.type) {
        case 'round':
          this.pop(this.W / 2, this.H * 0.3, 'NEW PROMPT!', '#ecc864', 16);
          break;
        case 'submit': {
          const p = at(e.playerId);
          this.pop(p.x, p.y + 20, 'SENT!', '#8fb573', 10);
          break;
        }
        case 'locked':
          this.pop(this.W / 2, this.H * 0.45, 'VOTE!', '#ecc864', 20);
          break;
        case 'voted': {
          const p = at(e.playerId);
          this.pop(p.x, p.y + 20, 'VOTED!', '#7fb2d9', 10);
          break;
        }
        case 'reveal': {
          const ids = (e.data?.winnerIds as string[] | undefined) ?? [];
          for (const id of ids) {
            const p = at(id);
            this.pop(p.x, p.y + 20, 'LOL!', '#ecc864', 16);
          }
          if (ids.length) this.flash(255, 230, 160);
          break;
        }
        case 'cancel':
          this.pop(this.W / 2, this.H * 0.45, 'CANCELLED', '#d26a5c', 16);
          break;
        case 'win':
          this.pop(this.W / 2, this.H * 0.3, 'WINNER!', '#ecc864', 22);
          break;
      }
    }
  }
}
