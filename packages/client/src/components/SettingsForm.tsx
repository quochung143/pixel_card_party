import type { GameId, SettingValue } from '@pixel/shared';
import { GAME_CATALOG } from '@pixel/shared';
import { useT } from '../i18n';

export function SettingsForm({
  gameId,
  value,
  onChange,
  disabled,
}: {
  gameId: GameId;
  value: Record<string, SettingValue>;
  onChange: (v: Record<string, SettingValue>) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
      {GAME_CATALOG[gameId].settings.map((s) => {
        const id = `setting-${s.key}`;
        const v = value[s.key] ?? s.default;
        if (s.type === 'boolean')
          return (
            <label key={s.key} className="px-toggle small" htmlFor={id}>
              <input
                id={id}
                type="checkbox"
                checked={v === true}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, [s.key]: e.target.checked })}
              />
              {t(s.label)}
            </label>
          );
        if (s.type === 'select')
          return (
            <div key={s.key} className="field">
              <label htmlFor={id}>{t(s.label)}</label>
              <select
                id={id}
                className="px-select"
                value={String(v)}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, [s.key]: e.target.value })}
              >
                {s.options!.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.label)}
                  </option>
                ))}
              </select>
            </div>
          );
        return (
          <div key={s.key} className="field">
            <label htmlFor={id}>{t(s.label)}</label>
            <input
              id={id}
              className="px-input"
              type="number"
              min={s.min}
              max={s.max}
              step={s.step}
              value={Number(v)}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, [s.key]: Number(e.target.value) })}
            />
          </div>
        );
      })}
    </div>
  );
}
