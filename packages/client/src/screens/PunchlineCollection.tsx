import { useEffect, useMemo, useState } from 'react';
import { PL_CATEGORIES, type PLAnswer, type PLPrompt } from '@pixel/shared';
import { PixelButton, PixelPanel } from '../components/pixel';
import { useT } from '../i18n';

const PAGE = 48;

/** Punchline collection: every prompt and answer card, with a topic filter and search. Loads the cards on demand. */
export function PunchlineCollection() {
  const t = useT();
  const [cards, setCards] = useState<{ prompts: readonly PLPrompt[]; answers: readonly PLAnswer[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<'prompts' | 'answers'>('prompts');
  const [topic, setTopic] = useState('all');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    import('@pixel/shared/punchline-cards')
      .then((m) => live && setCards({ prompts: m.PL_PROMPTS, answers: m.PL_ANSWERS }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => setShown(PAGE), [kind, topic, query]);

  const list = useMemo(() => {
    if (!cards) return [];
    const q = query.trim().toLowerCase();
    const all: { id: string; text: string; category?: string }[] =
      kind === 'prompts' ? cards.prompts.filter((p) => topic === 'all' || p.category === topic) : [...cards.answers];
    return q ? all.filter((c) => c.text.toLowerCase().includes(q)) : all;
  }, [cards, kind, topic, query]);
  const topicName = (id?: string) => t(PL_CATEGORIES.find((c) => c.id === id)?.name ?? '');

  return (
    <PixelPanel className="lib-section" title={t('Collection')}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <div className="row" role="group" aria-label={t('Card type')} style={{ gap: 4 }}>
          <PixelButton
            size="sm"
            variant={kind === 'prompts' ? 'green' : 'cream'}
            aria-pressed={kind === 'prompts'}
            onClick={() => setKind('prompts')}
          >
            {t('Prompts')} ({cards?.prompts.length ?? 200})
          </PixelButton>
          <PixelButton
            size="sm"
            variant={kind === 'answers' ? 'green' : 'cream'}
            aria-pressed={kind === 'answers'}
            onClick={() => setKind('answers')}
          >
            {t('Answers')} ({cards?.answers.length ?? 800})
          </PixelButton>
        </div>
        {kind === 'prompts' && (
          <select aria-label={t('Prompt topic')} className="px-select" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="all">{t('All topics')}</option>
            {PL_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {t(c.name)}
              </option>
            ))}
          </select>
        )}
        <input
          type="search"
          className="px-input"
          placeholder={t('Search cards...')}
          aria-label={t('Search cards...')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ maxWidth: 260 }}
        />
        <span className="small">{t('{n} cards', { n: list.length })}</span>
      </div>
      {failed && <p className="small">{t('Could not load the cards.')}</p>}
      {!cards && !failed && <p className="small">{t('Loading...')}</p>}
      <div className="pl-grid">
        {list.slice(0, shown).map((c) => (
          <div key={c.id} className={`pl-card ${kind === 'prompts' ? 'prompt' : 'answer'}`}>
            {kind === 'prompts' && <span className="pl-card-topic">{topicName(c.category)}</span>}
            <span lang="vi">{c.text}</span>
          </div>
        ))}
      </div>
      {list.length > shown && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
          <PixelButton size="sm" variant="cream" onClick={() => setShown(shown + PAGE)}>
            {t('Show more')}
          </PixelButton>
        </div>
      )}
    </PixelPanel>
  );
}
