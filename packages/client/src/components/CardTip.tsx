import type { CSSProperties } from 'react';
import type { CardInfo } from '../game/cardInfo';
import { t } from '../i18n';

/** pixel-framed box with a card's name, expansion pack and rules text */
export function CardTip({ info, style, id }: { info: CardInfo; style?: CSSProperties; id?: string }) {
  return (
    <div className="card-tip" role="tooltip" id={id} style={style}>
      <strong className="card-tip-name">{info.name}</strong>
      {info.pack && <span className="card-tip-pack">{t('Expansion: {pack}', { pack: info.pack })}</span>}
      <span className="card-tip-text">{info.text}</span>
    </div>
  );
}
