import type { GameId } from '@pixel/shared';
import { PixelCard } from './pixel';
import { ICONS } from '../pixel/sprites';

const ART: Record<GameId, { bg: string; cards: { color: string; icon?: keyof typeof ICONS; label?: string }[] }> = {
  'color-clash': {
    bg: '#5c3a26',
    cards: [
      { color: '#d9774f', label: '7' },
      { color: '#6f9a58', icon: 'skip' },
      { color: '#4f86b8', icon: 'star' },
    ],
  },
  'fuse-frenzy': {
    bg: '#4a2f2a',
    cards: [
      { color: '#5c6f84', icon: 'shield' },
      { color: '#3b332f', icon: 'bomb' },
      { color: '#d9774f', icon: 'flame' },
    ],
  },
  'mask-and-bluff': {
    bg: '#4a3a5c',
    cards: [
      { color: '#d9774f', icon: 'fox' },
      { color: '#8a6aa0', icon: 'jester' },
      { color: '#6f9a58', icon: 'frog' },
    ],
  },
  'lucky-dig': {
    bg: '#3b332f',
    cards: [
      { color: '#4f86b8', icon: 'crystal' },
      { color: '#c9a24a', icon: 'gold' },
      { color: '#6a7480', icon: 'pickaxe' },
    ],
  },
  'night-thief': {
    bg: '#232a40',
    cards: [
      { color: '#d9b34a', icon: 'key' },
      { color: '#4d433d', icon: 'mask' },
      { color: '#4f86b8', icon: 'eye' },
    ],
  },
  'hells-drink': {
    bg: '#2a1d33',
    cards: [
      { color: '#7a4a8a', icon: 'hdGoblet' },
      { color: '#d2463c', icon: 'hdSkull' },
      { color: '#b8862e', icon: 'hdDice' },
    ],
  },
  punchline: {
    bg: '#5a3a3a',
    cards: [
      { color: '#3b332f', icon: 'blank' },
      { color: '#e8a87c', icon: 'laugh' },
      { color: '#6f9a58', icon: 'bubble' },
    ],
  },
};

export function GameArt({ gameId, height = 120, scale = 1 }: { gameId: GameId; height?: number; scale?: number }) {
  const art = ART[gameId];
  return (
    <div className="px-tile-art" style={{ background: art.bg, height }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {art.cards.map((c, i) => (
          <div key={i} style={{ marginLeft: i ? -14 * scale : 0, marginTop: i === 1 ? -10 * scale : 0, zIndex: i === 1 ? 2 : 1 }}>
            <PixelCard color={c.color} icon={c.icon ? ICONS[c.icon] : undefined} label={c.label} rotate={(i - 1) * 9} size={scale} />
          </div>
        ))}
      </div>
    </div>
  );
}
