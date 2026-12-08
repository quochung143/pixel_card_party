import { useEffect, useRef } from 'react';
import { HD_ABILITIES, HD_DEFAULT_CONFIG, HD_EVENTS, HD_EVENT_IDS, HD_ROLES, HD_ROLE_IDS, type HDRoleId } from '@pixel/shared';
import { PixelPanel } from '../components/pixel';
import { CH, CW, drawHellRole } from '../pixel/cards';
import { useT } from '../i18n';

function RoleTile({ role }: { role: HDRoleId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawHellRole(ctx, role);
  }, [role]);
  return (
    <canvas
      ref={ref}
      width={CW}
      height={CH}
      style={{ width: CW * 1.5, height: CH * 1.5, imageRendering: 'pixelated', flexShrink: 0 }}
      aria-hidden="true"
    />
  );
}

/** Hell's Drink library extras: the 10 roles (Character Selection) and the 12 round events */
export function HellsDrinkGuide() {
  const t = useT();
  const cd = HD_DEFAULT_CONFIG.cooldowns;
  return (
    <>
      <PixelPanel className="lib-section" title={t('Roles')}>
        <div className="stack" style={{ gap: 10 }}>
          {HD_ROLE_IDS.map((id) => {
            const r = HD_ROLES[id];
            return (
              <div key={id} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                <RoleTile role={id} />
                <div className="small">
                  <strong>{t(r.name)}</strong> · {t(r.specialty)}
                  <br />
                  <em>
                    {t('Passive')} - {t(r.passive.name)}:
                  </em>{' '}
                  {t(r.passive.text)}
                  {r.abilities.map((a) => {
                    const def = HD_ABILITIES[a];
                    const limits = [
                      cd[a] ? t('cooldown {n} turns', { n: cd[a] }) : null,
                      def.perRound ? t('{n} per round', { n: def.perRound }) : null,
                      def.perMatch ? t('{n} per match', { n: def.perMatch }) : null,
                    ].filter(Boolean);
                    return (
                      <span key={a}>
                        <br />
                        <em>
                          {t('Active')} - {t(def.name)}
                          {limits.length ? ` (${limits.join(', ')})` : ''}:
                        </em>{' '}
                        {t(def.text)}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PixelPanel>
      <PixelPanel className="lib-section" title={t('Round events')}>
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          {HD_EVENT_IDS.map((id) => (
            <li key={id}>
              <strong>{t(HD_EVENTS[id].name)}:</strong> {t(HD_EVENTS[id].text)}
            </li>
          ))}
        </ul>
      </PixelPanel>
    </>
  );
}
