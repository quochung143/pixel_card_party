import { useEffect, useRef } from 'react';
import { CH, CW, drawCardBack } from '../pixel/cards';

export function CardBackPreview({ back, scale = 2 }: { back: string; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawCardBack(ctx, back);
  }, [back]);
  return (
    <canvas ref={ref} width={CW} height={CH} style={{ width: CW * scale, height: CH * scale, imageRendering: 'pixelated' }} aria-hidden />
  );
}
