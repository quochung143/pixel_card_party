import Phaser from 'phaser';
import type { GameEventView, GameSnapshot, RoomPlayerView, RoomView } from '@pixel/shared';
import { CH, CW, drawAvatar, drawCardBack } from '../pixel/cards';
import { ct, t } from '../i18n';

export interface SceneBridge {
  snapshot: GameSnapshot;
  room: RoomView;
  meId: string;
  cardBack: string;
  /** UI language; part of the bridge so a language switch redraws the table */
  lang: string;
  reducedMotion: boolean;
  selected: string[];
  /** players that can currently be clicked as a target */
  targetable: string[];
  onCardClick(id: string): void;
  onSeatClick(playerId: string): void;
  /** a face-up card is hovered (null when the pointer leaves it); x/y are canvas pixels */
  onCardHover?(card: unknown | null, x: number, y: number): void;
}

export interface CardOpts {
  x: number;
  y: number;
  angle?: number;
  depth?: number;
  interactive?: boolean;
  state?: 'playable' | 'selected' | 'dim' | null;
  /** spawn position for new cards */
  from?: { x: number; y: number };
  /** animate a flip when the texture changes */
  flip?: boolean;
  scale?: number;
  label?: string;
  /** face-up card data: hovering shows its name and rules text */
  info?: unknown;
}

interface CardObj {
  container: Phaser.GameObjects.Container;
  image: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Rectangle;
  tex: string;
  seen: boolean;
  clickable: boolean;
  label?: string;
  info?: unknown;
}

export interface SeatInfo {
  sub?: string;
  badges?: { text: string; color: number }[];
  active?: boolean;
  out?: boolean;
  compact?: boolean;
}

export const COLORS = {
  ink: 0x2b2522,
  cream: 0xf6ecd9,
  yellow: 0xecc864,
  green: 0x8fb573,
  red: 0xd26a5c,
  blue: 0x7fb2d9,
  orange: 0xe8a87c,
  purple: 0xc9a2d6,
  charcoal: 0x3b332f,
};

/** Press Start 2P has no Vietnamese glyphs, so Vietnamese uses the VT323-based "Pixel VI" face */
const font = () => (document.documentElement.lang === 'vi' ? '"Pixel VI", monospace' : '"Press Start 2P", monospace');

export abstract class TableScene extends Phaser.Scene {
  protected bridge!: SceneBridge;
  protected W = 800;
  protected H = 600;
  /** integer card scale */
  protected S = 2;
  protected seatPos = new Map<string, { x: number; y: number }>();
  protected felt = 0x3f5a3c;
  private cards = new Map<string, CardObj>();
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private lastVersion = -1;
  /** id of the card under the pointer, for the hover tooltip */
  private hovered: string | null = null;
  private bg?: Phaser.GameObjects.TileSprite;

  constructor(key: string) {
    super(key);
  }

  create() {
    this.bridge = this.registry.get('bridge');
    const onBridge = (b: SceneBridge) => {
      this.bridge = b;
      this.renderAll();
    };
    this.game.events.on('bridge', onBridge);
    this.scale.on('resize', () => this.renderAll());
    this.events.once('shutdown', () => this.game.events.off('bridge', onBridge));
    this.input.setTopOnly(true);
    this.renderAll();
  }

  get me() {
    return this.bridge.meId;
  }
  get motion() {
    return !this.bridge.reducedMotion;
  }
  protected dur(ms: number) {
    return this.motion ? ms : 0;
  }

  protected player(id: string): RoomPlayerView | undefined {
    return this.bridge.room.players.find((p) => p.userId === id);
  }

  /** draws the table again from the current snapshot (e.g. once a web font has loaded) */
  protected redraw() {
    this.renderAll();
  }

  private renderAll() {
    if (!this.bridge || !this.sys.isActive()) return;
    this.W = this.scale.width;
    this.H = this.scale.height;
    this.S = this.W < 640 || this.H < 460 ? 1 : this.W > 1500 && this.H > 860 ? 3 : 2;
    this.drawBackground();
    for (const c of this.cards.values()) c.seen = false;
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    this.seatPos.clear();
    const isNew = this.bridge.snapshot.version !== this.lastVersion;
    this.draw();
    if (isNew) {
      this.lastVersion = this.bridge.snapshot.version;
      this.onEvents(this.bridge.snapshot.events);
    }
    for (const [id, c] of this.cards) {
      if (c.seen) continue;
      this.cards.delete(id);
      if (this.hovered === id) {
        this.hovered = null;
        this.bridge.onCardHover?.(null, 0, 0);
      }
      c.container.disableInteractive();
      this.tweens.add({
        targets: c.container,
        alpha: 0,
        y: c.container.y - 12,
        duration: this.dur(220),
        onComplete: () => c.container.destroy(),
      });
    }
  }

  /** draw the full table from this.bridge.snapshot */
  protected abstract draw(): void;
  /** play animations for events of a new snapshot */
  protected onEvents(_events: GameEventView[]) {}

  // ------------------------------------------------------------ textures

  protected tex(key: string, drawFn: (ctx: CanvasRenderingContext2D) => void, w = CW, h = CH): string {
    if (!this.textures.exists(key)) {
      const t = this.textures.createCanvas(key, w, h)!;
      drawFn(t.getContext());
      t.refresh();
    }
    return key;
  }

  protected backTex() {
    const b = this.bridge.cardBack;
    return this.tex(`back-${b}`, (ctx) => drawCardBack(ctx, b));
  }

  private drawBackground() {
    const key = `felt-${this.felt.toString(16)}`;
    this.tex(
      key,
      (ctx) => {
        const base = `#${this.felt.toString(16).padStart(6, '0')}`;
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 32, 32);
        for (let i = 0; i < 70; i++) {
          const x = (i * 37) % 32;
          const y = (i * 53 + Math.floor(i / 3)) % 32;
          ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(x, y, 1, 1);
        }
      },
      32,
      32,
    );
    if (!this.bg) this.bg = this.add.tileSprite(0, 0, this.W, this.H, key).setOrigin(0).setDepth(-100).setTileScale(2);
    this.bg.setSize(this.W, this.H);
    this.bg.setTexture(key);
    // vignette border
    const g = this.add.graphics().setDepth(-99);
    g.lineStyle(8, 0x000000, 0.18);
    g.strokeRect(4, 4, this.W - 8, this.H - 8);
    this.dyn.push(g);
  }

  // --------------------------------------------------------------- cards

  protected card(id: string, texKey: string, o: CardOpts) {
    const s = (o.scale ?? 1) * this.S;
    let c = this.cards.get(id);
    if (!c) {
      const start = o.from ?? { x: o.x, y: o.y };
      const image = this.add.image(0, 0, texKey);
      const glow = this.add
        .rectangle(0, 0, CW + 4, CH + 4)
        .setStrokeStyle(2, COLORS.yellow)
        .setVisible(false);
      const container = this.add
        .container(start.x, start.y, [glow, image])
        .setScale(s)
        .setAngle(o.angle ?? 0);
      container.setSize(CW, CH);
      c = { container, image, glow, tex: texKey, seen: true, clickable: false };
      const obj = c;
      container.on('pointerdown', () => {
        if (obj.clickable) this.bridge.onCardClick(id);
      });
      container.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (obj.clickable) image.y = -4;
        if (obj.info) {
          this.hovered = id;
          this.bridge.onCardHover?.(obj.info, p.x, p.y);
        }
      });
      container.on('pointerout', () => {
        image.y = 0;
        if (this.hovered === id) {
          this.hovered = null;
          this.bridge.onCardHover?.(null, 0, 0);
        }
      });
      this.cards.set(id, c);
      if (o.from && this.motion) container.setAlpha(0.6);
    }
    c.seen = true;
    c.label = o.label;
    const { container, image, glow } = c;
    if (c.tex !== texKey) {
      if (o.flip && this.motion) {
        const target = texKey;
        this.tweens.add({
          targets: image,
          scaleX: 0,
          duration: 110,
          onComplete: () => {
            image.setTexture(target);
            this.tweens.add({ targets: image, scaleX: 1, duration: 110 });
          },
        });
      } else image.setTexture(texKey);
      c.tex = texKey;
    }
    container.setDepth(o.depth ?? 10);
    this.tweens.killTweensOf(container);
    this.tweens.add({
      targets: container,
      x: o.x,
      y: o.y,
      angle: o.angle ?? 0,
      scale: s,
      alpha: 1,
      duration: this.dur(300),
      ease: 'Cubic.easeOut',
    });
    const st = o.state ?? null;
    glow.setVisible(st === 'selected' || st === 'playable');
    glow.setStrokeStyle(2, st === 'selected' ? COLORS.yellow : COLORS.green);
    if (st === 'dim') image.setTint(0x9a9088);
    else image.clearTint();
    c.clickable = !!o.interactive;
    c.info = o.info;
    if (o.interactive || o.info) {
      if (!container.input) container.setInteractive();
      container.input!.enabled = true;
      container.input!.cursor = o.interactive ? 'pointer' : 'help';
    } else if (container.input) container.input.enabled = false;
    return c;
  }

  /** a face-down pile with a count label */
  protected pile(id: string, x: number, y: number, count: number, label?: string) {
    const layers = Math.min(4, Math.ceil(count / 10));
    for (let i = 0; i < layers; i++) {
      this.card(`${id}-layer${i}`, this.backTex(), { x: x - i * this.S, y: y - i * this.S * 1.5, depth: 5 + i });
    }
    if (count === 0) this.slot(x, y);
    this.text(x, y + (CH * this.S) / 2 + 12, label ?? String(count), 8, '#f6ecd9');
  }

  protected slot(x: number, y: number) {
    const g = this.add.graphics().setDepth(1);
    g.lineStyle(2, 0xffffff, 0.25);
    g.strokeRect(x - (CW * this.S) / 2, y - (CH * this.S) / 2, CW * this.S, CH * this.S);
    this.dyn.push(g);
  }

  // ---------------------------------------------------------------- text

  /** draws a label; labels are translated unless `raw` (player names) */
  protected text(x: number, y: number, str: string, size = 8, color = '#f6ecd9', originX = 0.5, depth = 60, raw = false) {
    const label = this.add
      .text(Math.round(x), Math.round(y), raw ? str : ct(str), {
        fontFamily: font(),
        fontSize: `${size}px`,
        color,
        align: 'center',
        resolution: Math.min(2, window.devicePixelRatio || 1),
      })
      .setOrigin(originX, 0.5)
      .setDepth(depth);
    label.setShadow(1, 1, '#2b2522', 0, false, true);
    this.dyn.push(label);
    return label;
  }

  protected banner(x: number, y: number, str: string, bg = COLORS.charcoal, fg = '#f6ecd9', size = 8) {
    const t = this.text(x, y, str, size, fg, 0.5, 71);
    const pad = 6;
    const r = this.add
      .rectangle(x, y, t.width + pad * 2, t.height + pad * 2, bg)
      .setStrokeStyle(2, COLORS.ink)
      .setDepth(70);
    this.dyn.push(r);
    return { t, r };
  }

  /** floating callout that rises and fades (not tied to render cycles) */
  protected pop(x: number, y: number, str: string, color = '#ecc864', size = 14) {
    const t = this.add
      .text(x, y, ct(str), { fontFamily: font(), fontSize: `${size}px`, color, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(200);
    t.setShadow(2, 2, '#2b2522', 0, false, true);
    if (!this.motion) {
      this.time.delayedCall(900, () => t.destroy());
      return;
    }
    t.setScale(0.4);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, delay: 650, duration: 500, onComplete: () => t.destroy() });
  }

  protected shake(intensity = 0.008) {
    if (this.motion) this.cameras.main.shake(320, intensity);
  }

  protected flash(r = 255, g = 210, b = 140) {
    if (this.motion) this.cameras.main.flash(260, r, g, b);
  }

  protected shuffleAnim(x: number, y: number) {
    if (!this.motion) return;
    for (let i = 0; i < 4; i++) {
      const img = this.add.image(x, y, this.backTex()).setScale(this.S).setDepth(150);
      this.tweens.add({
        targets: img,
        x: x + (i % 2 ? 1 : -1) * (18 + i * 6) * this.S * 0.5,
        angle: (i % 2 ? 1 : -1) * 12,
        duration: 140,
        yoyo: true,
        repeat: 1,
        delay: i * 40,
        onComplete: () => img.destroy(),
      });
    }
  }

  // --------------------------------------------------------------- seats

  /**
   * Places players around the table. `me` sits at the bottom when included,
   * otherwise opponents are spread over the top arc.
   */
  protected ring(ids: string[], cx: number, cy: number, rx: number, ry: number, includeMe: boolean) {
    const out = new Map<string, { x: number; y: number }>();
    const myIdx = ids.indexOf(this.me);
    const rotated = myIdx >= 0 ? [...ids.slice(myIdx), ...ids.slice(0, myIdx)] : ids;
    if (includeMe) {
      const n = rotated.length;
      rotated.forEach((id, k) => {
        const a = Math.PI / 2 + (k * 2 * Math.PI) / n;
        out.set(id, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
      });
    } else {
      const others = rotated.filter((id) => id !== this.me);
      const m = others.length;
      others.forEach((id, k) => {
        const a = Math.PI + ((k + 1) * Math.PI) / (m + 1);
        out.set(id, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
      });
    }
    return out;
  }

  protected seat(pid: string, x: number, y: number, info: SeatInfo = {}) {
    this.seatPos.set(pid, { x, y });
    const p = this.player(pid);
    const name = p ? (pid === this.me ? t('You') : p.displayName) : t('Left');
    const w = info.compact ? 108 : this.S >= 3 ? 156 : 128;
    const h = info.compact ? 34 : 40;
    const targetable = this.bridge.targetable.includes(pid);
    const g = this.add.graphics().setDepth(40);
    g.fillStyle(0x000000, 0.3);
    g.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);
    g.fillStyle(info.out ? 0x4d433d : COLORS.charcoal, 1);
    g.fillRect(x - w / 2, y - h / 2, w, h);
    g.lineStyle(3, info.active ? COLORS.yellow : targetable ? COLORS.orange : COLORS.ink, 1);
    g.strokeRect(x - w / 2, y - h / 2, w, h);
    this.dyn.push(g);
    if (info.active && this.motion) {
      const glow = this.add
        .rectangle(x, y, w + 10, h + 10)
        .setStrokeStyle(3, COLORS.yellow)
        .setDepth(39);
      this.tweens.add({ targets: glow, alpha: 0.15, duration: 600, yoyo: true, repeat: -1 });
      this.dyn.push(glow);
    }
    if (p) {
      const key = this.tex(
        `av-${p.avatar.sprite}-${p.avatar.color}`,
        (ctx) => drawAvatar(ctx, p.avatar.sprite, p.avatar.color, 16),
        16,
        16,
      );
      const img = this.add
        .image(x - w / 2 + 6 + 12, y, key)
        .setScale(h > 36 ? 2 : 1.75)
        .setDepth(41);
      if (info.out || !p.connected) img.setAlpha(0.5);
      this.dyn.push(img);
    }
    const tx = x - w / 2 + 38;
    const nm = name.length > 12 ? name.slice(0, 11) + '.' : name;
    this.text(tx, y - (info.sub ? 7 : 0), nm, 8, info.out ? '#a89a8c' : '#f6ecd9', 0, 42, true);
    if (info.sub) this.text(tx, y + 8, info.sub, 8, '#e2cfa9', 0, 42);
    let bx = x - w / 2;
    const badges = [...(info.badges ?? [])];
    if (p && !p.connected) badges.push({ text: 'OFFLINE', color: COLORS.red });
    for (const b of badges) {
      const t = this.text(bx + 4, y - h / 2 - 9, b.text, 8, '#2b2522', 0, 44);
      t.setShadow(0, 0, '#000', 0);
      const r = this.add
        .rectangle(bx, y - h / 2 - 9, t.width + 8, 14, b.color)
        .setOrigin(0, 0.5)
        .setStrokeStyle(2, COLORS.ink)
        .setDepth(43);
      this.dyn.push(r);
      bx += t.width + 12;
    }
    if (targetable) {
      const zone = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true }).setDepth(45);
      zone.on('pointerdown', () => this.bridge.onSeatClick(pid));
      this.dyn.push(zone);
    }
  }

  /** fanned row of cards centered at (cx, y), returns x positions */
  protected fan(n: number, cx: number, maxWidth: number, scale = 1) {
    const cw = CW * this.S * scale;
    const gap = n <= 1 ? 0 : Math.min(cw + 6, (maxWidth - cw) / (n - 1));
    const total = gap * (n - 1);
    return Array.from({ length: n }, (_, i) => cx - total / 2 + i * gap);
  }

  /** registers an object that lives until the next render */
  protected track<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.dyn.push(o);
    return o;
  }

  protected get cardW() {
    return CW * this.S;
  }
  protected get cardH() {
    return CH * this.S;
  }
}
