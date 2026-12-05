import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { AvatarSpec } from '@pixel/shared';
import { AVATARS, colorFor, type Sprite } from '../../pixel/sprites';
import { sfx } from '../../audio';
import { useUi } from '../../store/ui';
import { t, useT } from '../../i18n';

type Variant = 'orange' | 'green' | 'blue' | 'red' | 'cream' | 'dark' | 'purple';

/* ----------------------------------------------------------- PixelButton */
export function PixelButton({
  variant = 'orange',
  size,
  block,
  loading,
  className = '',
  children,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: 'sm' | 'lg';
  block?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={`px-btn ${variant === 'orange' ? '' : variant} ${size ?? ''} ${block ? 'block' : ''} ${className}`}
      onClick={(e) => {
        sfx('click');
        onClick?.(e);
      }}
    >
      {loading && <span className="spinner" aria-hidden />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------ PixelPanel */
export function PixelPanel({
  title,
  actions,
  dark,
  className = '',
  children,
  ...rest
}: {
  title?: ReactNode;
  actions?: ReactNode;
  dark?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, 'title'>) {
  return (
    <section className={`px-frame px-panel ${dark ? 'dark' : ''} ${className}`} {...rest}>
      {title && (
        <header className="px-panel-title">
          <span>{title}</span>
          {actions && <span className="row">{actions}</span>}
        </header>
      )}
      {children}
    </section>
  );
}

/* ------------------------------------------------------------ PixelModal */
export function PixelModal({
  open,
  title,
  onClose,
  children,
  dismissable = true,
}: {
  open: boolean;
  title: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  dismissable?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('button, input, select, textarea, [tabindex]');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, dismissable, onClose]);
  if (!open) return null;
  return (
    <div className="px-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && dismissable && onClose?.()}>
      <div className="px-modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} ref={ref}>
        <PixelPanel
          title={title}
          actions={
            dismissable && onClose ? (
              <button className="px-btn sm cream" onClick={onClose} aria-label={t('Close dialog')}>
                X
              </button>
            ) : undefined
          }
        >
          {children}
        </PixelPanel>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ PixelBadge */
export function PixelBadge({ color, children, title }: { color?: Variant | 'yellow'; children: ReactNode; title?: string }) {
  return (
    <span className={`px-badge ${color ?? ''}`} title={title}>
      {children}
    </span>
  );
}

/* ---------------------------------------------------------- PixelTooltip */
export function PixelTooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="px-tooltip-wrap">
      {children}
      <span className="px-tooltip" role="tooltip">
        {text}
      </span>
    </span>
  );
}

/* ------------------------------------------------------ PixelProgressBar */
export function PixelProgressBar({
  value,
  max = 100,
  label,
  tone,
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: 'warn' | 'danger';
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div
      className={`px-progress ${tone ?? ''}`}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <div className="px-progress-fill" style={{ width: `${pct}%` }} />
      {label && <span className="px-progress-label">{label}</span>}
    </div>
  );
}

/* --------------------------------------------------------- PixelSprite */
export function PixelSprite({
  sprite,
  color = '#2b2522',
  scale = 3,
  title,
}: {
  sprite: Sprite;
  color?: string;
  scale?: number;
  title?: string;
}) {
  const h = sprite.length;
  const w = sprite[0].length;
  const rects: ReactNode[] = [];
  sprite.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const fill = colorFor(ch, color);
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }),
  );
  return (
    <svg
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {rects}
    </svg>
  );
}

/* ----------------------------------------------------------- PixelAvatar */
export function PixelAvatar({ avatar, size = 40, online, title }: { avatar: AvatarSpec; size?: number; online?: boolean; title?: string }) {
  const sprite = AVATARS[avatar.sprite] ?? AVATARS.cat;
  const scale = Math.max(1, Math.floor(size / 14));
  return (
    <span
      className="px-avatar"
      style={{ width: size, height: size, background: '#efe0c4', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      title={title}
    >
      <PixelSprite sprite={sprite} color={avatar.color} scale={scale} title={title} />
      {online !== undefined && <span className={`online-dot ${online ? '' : 'off'}`} aria-label={online ? t('online') : t('offline')} />}
    </span>
  );
}

/* ----------------------------------------------------- PixelNotification */
export function PixelNotifications() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismiss);
  return (
    <div className="px-toasts" aria-live="polite" role="status">
      {toasts.map((n) => (
        <div key={n.id} className={`px-frame px-toast ${n.kind}`}>
          <span className="grow">{n.text}</span>
          <button className="px-btn sm cream" onClick={() => dismiss(n.id)} aria-label={t('Dismiss notification')}>
            X
          </button>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- PixelCard */
/** Decorative card used on menus (game cards are rendered by Phaser). */
export function PixelCard({
  color,
  icon,
  label,
  rotate = 0,
  size = 1,
}: {
  color: string;
  icon?: Sprite;
  label?: string;
  rotate?: number;
  size?: number;
}) {
  return (
    <div
      style={{
        width: 54 * size,
        height: 76 * size,
        background: '#f6ecd9',
        transform: `rotate(${rotate}deg)`,
        boxShadow: '0 -3px 0 #2b2522, 0 3px 0 #2b2522, -3px 0 0 #2b2522, 3px 0 0 #2b2522, 0 7px 0 rgba(0,0,0,.3)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        margin: 3,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 5 * size,
          background: color,
          boxShadow: 'inset 0 -4px 0 rgba(0,0,0,.18)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        {icon && <PixelSprite sprite={icon} color="#f6ecd9" scale={Math.round(3 * size)} />}
        {label && (
          <span className="font-pixel" style={{ fontSize: 10 * size, color: '#f6ecd9', textShadow: '2px 2px 0 #2b2522' }}>
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

/* --------------------------------------------------------- state helpers */
export function Loading({ text }: { text?: string }) {
  useT();
  return (
    <div className="state-box" role="status">
      <div className="spinner" aria-hidden />
      <span className="font-pixel tiny">{text ?? t('Loading...')}</span>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state-box">
      <span className="font-pixel small">{title}</span>
      {children}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  useT();
  return (
    <div className="state-box" role="alert">
      <span className="font-pixel small" style={{ color: 'var(--red-dark)' }}>
        {t('Oops!')}
      </span>
      <span>{message}</span>
      {onRetry && (
        <PixelButton variant="cream" size="sm" onClick={onRetry}>
          {t('Try again')}
        </PixelButton>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Confetti */
export function Confetti({ count = 60 }: { count?: number }) {
  const colors = ['#e8a87c', '#8fb573', '#7fb2d9', '#c9a2d6', '#ecc864', '#d26a5c'];
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDuration: `${1.6 + ((i * 13) % 20) / 10}s`,
            animationDelay: `${((i * 7) % 10) / 10}s`,
          }}
        />
      ))}
    </div>
  );
}
