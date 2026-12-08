import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { CARD_LIBRARY, EXPANSIONS, GAME_CATALOG, GAME_IDS, isGameId, type CardFace, type GameId, type LibraryCard } from '@pixel/shared';
import { PixelPanel } from '../components/pixel';
import { CardTip } from '../components/CardTip';
import { CH, CW, drawColorClash, drawDig, drawFuse, drawHellCard, drawMask, drawNight, drawPunch } from '../pixel/cards';
import { ccInfo, ffInfo, hdInfo, ldInfo, mbInfo, ntInfo, type CardInfo } from '../game/cardInfo';
import { useLang, useT } from '../i18n';
import { PunchlineCollection } from './PunchlineCollection';
import { HellsDrinkGuide } from './HellsDrinkGuide';

const SCALE = 2.5;
const TIP_W = 248;

function drawFace(ctx: CanvasRenderingContext2D, face: CardFace) {
  if (face.game === 'color-clash') drawColorClash(ctx, face.card);
  else if (face.game === 'fuse-frenzy') drawFuse(ctx, face.kind);
  else if (face.game === 'lucky-dig') drawDig(ctx, face.kind, face.value);
  else if (face.game === 'night-thief') drawNight(ctx, face.kind, face.color);
  else if (face.game === 'punchline') drawPunch(ctx, face.kind);
  else if (face.game === 'hells-drink') drawHellCard(ctx, face.kind);
  else drawMask(ctx, face.mask);
}

function CardFaceCanvas({ face, lang }: { face: CardFace; lang: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawFace(ctx, face);
  }, [face, lang]);
  return <canvas ref={ref} width={CW} height={CH} style={{ width: CW * SCALE, height: CH * SCALE }} aria-hidden="true" />;
}

/** name and rules text of a library entry (the card type, not one specific colored copy) */
function entryInfo(card: LibraryCard, t: (k: string) => string): CardInfo {
  const f = card.face;
  if (f.game === 'color-clash') {
    const i = ccInfo({ ...f.card, color: null });
    return card.id === 'number' ? { ...i, name: t('Number 0-9') } : i;
  }
  if (f.game === 'fuse-frenzy') return ffInfo(f.kind);
  if (f.game === 'lucky-dig') return ldInfo(f.kind);
  if (f.game === 'night-thief') return ntInfo(f.kind);
  if (f.game === 'punchline') return { name: t(card.name), text: t(card.text), pack: null };
  if (f.game === 'hells-drink') return hdInfo(f.kind);
  return mbInfo(f.mask);
}

interface Hovered {
  info: CardInfo;
  el: HTMLElement;
}

function FloatingTip({ hovered }: { hovered: Hovered }) {
  const rect = hovered.el.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - TIP_W - 8, rect.left + rect.width / 2 - TIP_W / 2));
  // above the card when there is room, otherwise below it
  const above = rect.top > 190;
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left,
        top: above ? rect.top - 8 : rect.bottom + 8,
        transform: above ? 'translateY(-100%)' : undefined,
        width: TIP_W,
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      <CardTip info={hovered.info} style={{ width: '100%', maxWidth: 'none' }} />
    </div>
  );
}

export function LibraryPage() {
  const { gameId } = useParams();
  const t = useT();
  const lang = useLang((s) => s.lang);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [, setTick] = useState(0);

  // the floating tip is fixed-positioned next to the card: follow it when the page scrolls or resizes
  useEffect(() => {
    const follow = () => setTick((n) => n + 1);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, []);

  if (!gameId) return <Navigate to={`/library/${GAME_IDS[0]}`} replace />;
  if (!isGameId(gameId)) return <Navigate to="/library" replace />;
  const id: GameId = gameId;
  const sections = [
    { id: 'base', title: t('Base set'), description: null as string | null },
    ...EXPANSIONS[id].map((p) => ({ id: p.id, title: t('Expansion: {pack}', { pack: t(p.name) }), description: t(p.description) })),
  ];

  return (
    <div className="page stack" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h1 className="font-pixel">{t('Card library')}</h1>
          <p className="small" style={{ margin: 0 }}>
            {t('Hover over (or focus) a card to read what it does. Expansion packs are switched on by the host in the table rules.')}
          </p>
        </div>
        <nav className="lib-tabs" aria-label={t('Games')}>
          {GAME_IDS.map((g) => (
            <Link
              key={g}
              to={`/library/${g}`}
              className={`px-btn sm ${g === id ? 'green' : 'cream'}`}
              aria-current={g === id ? 'page' : undefined}
            >
              {GAME_CATALOG[g].name}
            </Link>
          ))}
        </nav>
      </div>

      {sections.map((sec) => (
        <PixelPanel key={sec.id} className="lib-section" title={sec.title}>
          {sec.description && (
            <p className="small" style={{ marginTop: 0 }}>
              {sec.description}
            </p>
          )}
          <div className="lib-grid">
            {CARD_LIBRARY[id]
              .filter((c) => c.pack === sec.id)
              .map((c) => {
                const info = entryInfo(c, t);
                const tipId = `tip-${id}-${c.id}`;
                const show = (el: HTMLElement) => setHovered({ info, el });
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="lib-card"
                    aria-describedby={tipId}
                    onMouseEnter={(e) => show(e.currentTarget)}
                    onFocus={(e) => show(e.currentTarget)}
                    onMouseLeave={() => setHovered(null)}
                    onBlur={() => setHovered(null)}
                  >
                    <CardFaceCanvas face={c.face} lang={lang} />
                    <span className="lib-card-name">{info.name}</span>
                    <span className="lib-card-count">{t(c.count)}</span>
                    <span id={tipId} className="sr-only">
                      {info.text}
                    </span>
                  </button>
                );
              })}
          </div>
        </PixelPanel>
      ))}
      {id === 'punchline' && <PunchlineCollection />}
      {id === 'hells-drink' && <HellsDrinkGuide />}
      {hovered && <FloatingTip hovered={hovered} />}
    </div>
  );
}
