import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { GAME_CATALOG } from '@pixel/shared';
import { useAuth } from '../store/auth';
import { useRoom } from '../store/room';
import { useUi } from '../store/ui';
import { useConnection } from '../net/socket';
import { PixelAvatar, PixelBadge, PixelButton, PixelNotifications, PixelSprite } from './pixel';
import { ICONS } from '../pixel/sprites';
import { useLang, useT } from '../i18n';

function InviteToasts() {
  const invites = useUi((s) => s.invites);
  const dismiss = useUi((s) => s.dismissInvite);
  const nav = useNavigate();
  const t = useT();
  if (!invites.length) return null;
  return (
    <div style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 210, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 340 }}>
      {invites.map((i) => (
        <div key={i.id} className="px-frame px-toast info" role="alert">
          <PixelAvatar avatar={i.from.avatar} size={32} />
          <div className="grow">
            {t('{name} invited you to play {game}', { name: i.from.displayName, game: GAME_CATALOG[i.gameId].name })}
            <div className="row" style={{ marginTop: 6 }}>
              <PixelButton
                size="sm"
                variant="green"
                onClick={() => {
                  dismiss(i.id);
                  nav(`/join/${i.code}`);
                }}
              >
                {t('Join')}
              </PixelButton>
              <PixelButton size="sm" variant="cream" onClick={() => dismiss(i.id)}>
                {t('Later')}
              </PixelButton>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ActiveRoomBanner() {
  const room = useRoom((s) => s.room);
  const loc = useLocation();
  const t = useT();
  if (!room || loc.pathname.startsWith('/room/')) return null;
  const playing = room.status === 'PLAYING' || room.status === 'STARTING';
  return (
    <div style={{ background: playing ? 'var(--orange)' : 'var(--blue)', color: 'var(--charcoal)', padding: '6px 16px' }}>
      <div className="row" style={{ maxWidth: 1120, margin: '0 auto' }}>
        <span className="font-pixel tiny grow">
          {playing ? t('Your match is still running') : t('You are in a room')} - {GAME_CATALOG[room.gameId].name} ({room.code})
        </span>
        <Link className="px-btn sm dark" to={`/room/${room.code}`}>
          {t('Return')}
        </Link>
      </div>
    </div>
  );
}

function ConnectionPill() {
  const status = useConnection((s) => s.status);
  const authed = useAuth((s) => s.status === 'authed');
  const t = useT();
  if (!authed || status === 'online') return null;
  return (
    <PixelBadge color={status === 'reconnecting' ? 'red' : 'yellow'} title={t('Realtime connection status')}>
      {status === 'reconnecting' ? t('Reconnecting...') : status === 'connecting' ? t('Connecting...') : t('Offline')}
    </PixelBadge>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { status, me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();
  const inGame = loc.pathname.startsWith('/room/');
  const t = useT();
  const { lang, setLang } = useLang();

  const links =
    status === 'authed'
      ? [
          ['/lobby', 'Lobby'],
          ['/games', 'Games'],
          ['/library', 'Card library'],
          ['/friends', 'Friends'],
          ['/history', 'History'],
          ['/profile', 'Profile'],
          ['/settings', 'Settings'],
        ]
      : [
          ['/games', 'Games'],
          ['/library', 'Card library'],
          ['/login', 'Log in'],
          ['/register', 'Sign up'],
        ];

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link px-btn sm">
        {t('Skip to content')}
      </a>
      <header className="topbar">
        <div className="topbar-inner" style={{ position: 'relative' }}>
          <Link to={status === 'authed' ? '/lobby' : '/'} className="logo" aria-label={t('PIXEL PARTY home')}>
            <PixelSprite sprite={ICONS.star} color="#e8a87c" scale={2} />
            <span>
              <span className="logo-p">PIXEL</span> PARTY
            </span>
          </Link>
          <PixelButton
            size="sm"
            variant="dark"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {t('Menu')}
          </PixelButton>
          <nav id="main-nav" className={`nav ${open ? 'open' : ''}`} aria-label={t('Main navigation')} onClick={() => setOpen(false)}>
            {links.map(([to, label]) => (
              <NavLink key={to} to={to}>
                {t(label)}
              </NavLink>
            ))}
          </nav>
          <div className="grow" />
          <ConnectionPill />
          <PixelButton
            size="sm"
            variant="dark"
            className="lang-toggle"
            aria-label={lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
            title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
            onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
          >
            {lang === 'vi' ? 'EN' : 'VI'}
          </PixelButton>
          {me && (
            <div className="row topbar-user" style={{ gap: 8 }}>
              <Link to="/profile" className="row" style={{ gap: 8, textDecoration: 'none', color: 'var(--cream)' }}>
                <PixelAvatar avatar={me.user.avatar} size={30} />
                <span className="small">{me.user.displayName}</span>
              </Link>
              <PixelButton
                size="sm"
                variant="dark"
                onClick={() => {
                  logout();
                  nav('/');
                }}
              >
                {t('Log out')}
              </PixelButton>
            </div>
          )}
        </div>
      </header>
      <ActiveRoomBanner />
      <main id="main" className={inGame ? '' : 'grow'}>
        {children}
      </main>
      <PixelNotifications />
      <InviteToasts />
    </div>
  );
}
