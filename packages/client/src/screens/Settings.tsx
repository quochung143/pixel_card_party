import { useState, type FormEvent } from 'react';
import { AVATAR_COLORS, AVATAR_SPRITES, CARD_BACKS, type AvatarSprite } from '@pixel/shared';
import { api } from '../api';
import { useAuth } from '../store/auth';
import { toast } from '../store/ui';
import { PixelAvatar, PixelButton, PixelPanel, PixelTooltip } from '../components/pixel';
import { CardBackPreview } from '../game/CardBackPreview';
import { LANGS, t as tr, tx, useLang, useT } from '../i18n';

export function SettingsPage() {
  const { me, setMe } = useAuth();
  const [displayName, setDisplayName] = useState(me!.user.displayName);
  const [bio, setBio] = useState(me!.bio);
  const [busy, setBusy] = useState(false);
  const t = useT();
  const { lang, setLang } = useLang();
  if (!me) return null;
  const owns = (kind: string, id: string) => me.cosmetics.some((c) => c.kind === kind && c.itemId === id);

  async function save(patch: Record<string, unknown>, msg = 'Saved!') {
    try {
      setMe(await api.updateMe(patch));
      toast(tr(msg), 'success');
    } catch (e) {
      toast(e instanceof Error ? tx(e.message) : tr('Could not save'), 'error');
    }
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    await save({ displayName, bio }, 'Profile updated');
    setBusy(false);
  }

  return (
    <div className="page">
      <h1>{t('Settings')}</h1>
      <div className="grid cols-2">
        <PixelPanel title={t('Language')}>
          <div className="row" role="radiogroup" aria-label={t('Language')}>
            {LANGS.map((l) => (
              <PixelButton
                key={l.id}
                role="radio"
                aria-checked={lang === l.id}
                variant={lang === l.id ? 'green' : 'cream'}
                onClick={() => setLang(l.id)}
              >
                {l.label}
              </PixelButton>
            ))}
          </div>
          <p className="small" style={{ marginBottom: 0 }}>
            {t('The language is saved on this device.')}
          </p>
        </PixelPanel>

        <PixelPanel title={t('Profile')}>
          <form className="stack" onSubmit={saveProfile}>
            <div className="field">
              <label htmlFor="set-name">{t('Display name')}</label>
              <input
                id="set-name"
                className="px-input"
                maxLength={24}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-bio">{t('Bio')}</label>
              <textarea id="set-bio" className="px-input" rows={3} maxLength={160} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <PixelButton type="submit" variant="green" loading={busy} disabled={!displayName.trim()}>
              {t('Save profile')}
            </PixelButton>
          </form>
        </PixelPanel>

        <PixelPanel title={t('Sound & motion')}>
          <div className="stack">
            <label className="px-toggle">
              <input type="checkbox" checked={me.settings.sound} onChange={(e) => save({ sound: e.target.checked })} />
              {t('Sound effects')}
            </label>
            <label className="px-toggle">
              <input type="checkbox" checked={me.settings.music} onChange={(e) => save({ music: e.target.checked })} />
              {t('Background music')}
            </label>
            <label className="px-toggle">
              <input type="checkbox" checked={me.settings.reducedMotion} onChange={(e) => save({ reducedMotion: e.target.checked })} />
              {t('Reduce motion')}
            </label>
          </div>
        </PixelPanel>

        <PixelPanel title={t('Avatar')}>
          <div className="row" role="radiogroup" aria-label={t('Avatar')}>
            {AVATAR_SPRITES.map((s) => {
              const ok = owns('avatar', s);
              const btn = (
                <button
                  key={s}
                  role="radio"
                  aria-checked={me.user.avatar.sprite === s}
                  aria-label={`${t(s)}${ok ? '' : ` (${t('locked')})`}`}
                  disabled={!ok}
                  onClick={() => save({ avatarSprite: s as AvatarSprite }, 'Avatar changed')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 4,
                    cursor: ok ? 'pointer' : 'not-allowed',
                    opacity: ok ? 1 : 0.35,
                    outline: me.user.avatar.sprite === s ? '3px solid var(--orange)' : undefined,
                  }}
                >
                  <PixelAvatar avatar={{ sprite: s, color: me.user.avatar.color }} size={48} />
                </button>
              );
              return ok ? (
                btn
              ) : (
                <PixelTooltip key={s} text={t('Unlock through achievements')}>
                  {btn}
                </PixelTooltip>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 12 }} role="radiogroup" aria-label={t('Avatar color')}>
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                className="color-swatch"
                role="radio"
                aria-checked={me.user.avatar.color === c}
                aria-label={t('Color {c}', { c })}
                style={{
                  background: c,
                  width: 36,
                  height: 36,
                  outline: me.user.avatar.color === c ? '3px solid var(--charcoal)' : undefined,
                  outlineOffset: 6,
                }}
                onClick={() => save({ avatarColor: c }, 'Color changed')}
              />
            ))}
          </div>
        </PixelPanel>

        <PixelPanel title={t('Card back')}>
          <div className="row" role="radiogroup" aria-label={t('Card back')}>
            {CARD_BACKS.map((b) => {
              const ok = owns('cardBack', b);
              return (
                <button
                  key={b}
                  role="radio"
                  aria-checked={me.settings.cardBack === b}
                  aria-label={`${t('Card back')}: ${t(b)}${ok ? '' : ` (${t('locked')})`}`}
                  disabled={!ok}
                  title={ok ? t(b) : t('Unlock through achievements')}
                  onClick={() => save({ cardBack: b }, 'Card back changed')}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: ok ? 'pointer' : 'not-allowed',
                    opacity: ok ? 1 : 0.35,
                    outline: me.settings.cardBack === b ? '3px solid var(--orange)' : undefined,
                    outlineOffset: 2,
                  }}
                >
                  <CardBackPreview back={b} />
                </button>
              );
            })}
          </div>
        </PixelPanel>
      </div>
    </div>
  );
}
