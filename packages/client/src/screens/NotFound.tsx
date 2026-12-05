import { Link } from 'react-router-dom';
import { PixelPanel, PixelSprite } from '../components/pixel';
import { ICONS } from '../pixel/sprites';
import { useT } from '../i18n';

export function NotFoundPage() {
  const t = useT();
  return (
    <div className="page" style={{ maxWidth: 480 }}>
      <PixelPanel title="404">
        <div className="state-box">
          <PixelSprite sprite={ICONS.jester} color="#c9a2d6" scale={6} />
          <p>{t('This card is not in the deck.')}</p>
          <Link to="/" className="px-btn">
            {t('Back home')}
          </Link>
        </div>
      </PixelPanel>
    </div>
  );
}
