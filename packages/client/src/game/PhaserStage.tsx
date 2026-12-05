import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import type { SceneBridge, TableScene } from './TableScene';
import { Loading } from '../components/pixel';
import { t } from '../i18n';

/**
 * Mounts a Phaser game for one table scene and keeps it in sync with React
 * state through a "bridge" object pushed on every change.
 */
let viFontReady = false;
const loadViFont = () =>
  document.fonts
    .load('16px "Pixel VI"', 'Aa Ăă Ơơ Ếế Ộộ Đđ')
    .then(() => {
      viFontReady = true;
    })
    .catch(() => {});

export function PhaserStage({ SceneClass, bridge }: { SceneClass: new () => TableScene; bridge: SceneBridge }) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Phaser.Game | null>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef(bridge);
  latest.current = bridge;

  useEffect(() => {
    let cancelled = false;
    // card labels use canvas fonts: make sure they are loaded first
    Promise.all([
      document.fonts.load('8px "Press Start 2P"'),
      document.fonts.load('16px "Press Start 2P"'),
      // Vietnamese labels use the VT323-based face; only fetched when it is needed
      document.documentElement.lang === 'vi' ? loadViFont() : null,
    ])
      .catch(() => {})
      .then(() => {
        if (cancelled || !host.current) return;
        const g = new Phaser.Game({
          type: Phaser.AUTO,
          parent: host.current,
          pixelArt: true,
          roundPixels: true,
          backgroundColor: '#3f5a3c',
          scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
          audio: { noAudio: true },
          banner: false,
          callbacks: {
            preBoot: (gm) => gm.registry.set('bridge', latest.current),
          },
          scene: [SceneClass],
        });
        game.current = g;
        // Phaser caches the canvas position; layout can still shift after boot (late fonts,
        // banners), so re-measure right before each press reaches Phaser's input handlers.
        host.current.addEventListener('pointerdown', () => g.scale.updateBounds(), true);
        setReady(true);
      });
    return () => {
      cancelled = true;
      game.current?.destroy(true);
      game.current = null;
    };
  }, [SceneClass]);

  useEffect(() => {
    const g = game.current;
    if (!g) return;
    g.registry.set('bridge', bridge);
    g.events.emit('bridge', bridge);
    // switched to Vietnamese mid-game: redraw once the font has arrived
    if (bridge.lang === 'vi' && !viFontReady) void loadViFont().then(() => game.current?.events.emit('bridge', latest.current));
  }, [bridge, ready]);

  return (
    <div ref={host} style={{ position: 'absolute', inset: 0 }} data-testid="game-canvas">
      {!ready && <Loading text={t('Shuffling...')} />}
    </div>
  );
}
