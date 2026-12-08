import { plFill, type PLPrivateState, type PLPublicState } from '@pixel/shared';
import { PixelButton } from '../../components/pixel';
import { PunchlineScene } from '../scenes/PunchlineScene';
import type { ClientGame, ControlsCtx } from '../types';
import { sfx } from '../../audio';
import { t, useT } from '../../i18n';

type Ctx = ControlsCtx<PLPublicState, PLPrivateState>;

const meOf = ({ pub, meId }: Ctx) => pub.players.find((p) => p.id === meId);

async function vote(ctx: Ctx, submissionId: string) {
  if (ctx.acting) return;
  if (await ctx.send({ type: 'vote', submissionId })) sfx('card');
}

function Controls({ ctx }: { ctx: Ctx }) {
  const { pub, priv, acting, ui } = ctx;
  useT();
  const me = meOf(ctx);
  const need = pub.prompt?.blanks ?? 1;
  const picked = ui.selected.map((id) => priv.hand.find((c) => c.id === id)).filter((c) => !!c);
  const out = !me || me.left;

  let status: string;
  if (pub.phase === 'finished') status = t('Game over! Thanks for the laughs.');
  else if (out) status = t('You left this game.');
  else if (pub.phase === 'submit')
    status = priv.submissionId
      ? t('Answer sent. Waiting for the others...')
      : need > 1
        ? t('Pick {n} answer cards, in order, then submit.', { n: need })
        : t('Pick the answer card that fits best, then submit.');
  else if (pub.phase === 'vote')
    status = priv.voteId ? t('Vote cast. Waiting for the others...') : t('Click the funniest answer. You cannot pick your own.');
  else if (pub.cancelled) status = t('Fewer than two answers: this round is cancelled and scores nothing.');
  else status = me?.acted ? t('Waiting for the others...') : t('Every vote is a point for the author. Press Next when you are ready.');

  const ranked = [...pub.players].sort((a, b) => Number(a.left) - Number(b.left) || b.score - a.score);
  const last = pub.history[pub.history.length - 1];

  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {pub.phase === 'submit' && !priv.submissionId && !out && (
          <>
            <PixelButton
              variant="green"
              disabled={acting || picked.length !== need}
              onClick={async () => {
                if (await ctx.send({ type: 'submit', cardIds: picked.map((c) => c.id) })) {
                  sfx('card');
                  ctx.setUi({ selected: [] });
                }
              }}
            >
              {t('Submit')} ({picked.length}/{need})
            </PixelButton>
            {picked.length > 0 && (
              <PixelButton size="sm" variant="cream" onClick={() => ctx.setUi({ selected: [] })}>
                {t('Clear')}
              </PixelButton>
            )}
          </>
        )}
        {pub.phase === 'results' && !out && !me?.acted && (
          <PixelButton variant="blue" disabled={acting} onClick={() => ctx.send({ type: 'next' })}>
            {t('Next round')}
          </PixelButton>
        )}
        <span className="small grow" style={{ minWidth: 160 }} aria-live="polite">
          {status}
        </span>
      </div>
      {pub.phase === 'submit' && picked.length > 0 && pub.prompt && (
        <span className="small">
          <strong>{t('Your answer')}:</strong>{' '}
          {plFill(
            pub.prompt.text,
            picked.map((c) => c.text),
          )}
        </span>
      )}
      {pub.phase === 'results' && last && !last.cancelled && (
        <span className="small">
          {last.best
            ? t('Best answer: "{text}" by {names}', { text: last.best, names: last.winnerIds.map(ctx.name).join(', ') })
            : t('Nobody got a vote this round.')}
        </span>
      )}
      <span className="small">
        {t('Scores')}: {ranked.map((p) => `${ctx.name(p.id)} ${p.score}${p.left ? ` (${t('left')})` : ''}`).join(' · ')}
      </span>
      {/* keyboard and screen reader access to the cards drawn on the table */}
      <div className="sr-only sr-only-focusable row" style={{ gap: 4 }} aria-label={t('Your hand')}>
        {pub.phase === 'submit' &&
          !priv.submissionId &&
          priv.hand.map((c) => (
            <button key={c.id} className="px-btn sm cream" aria-pressed={ui.selected.includes(c.id)} onClick={() => onCardClick(c.id, ctx)}>
              {t('Select {card}', { card: c.text })}
            </button>
          ))}
        {pub.phase === 'vote' &&
          !priv.voteId &&
          pub.submissions
            .filter((x) => x.id !== priv.submissionId)
            .map((x) => (
              <button key={x.id} className="px-btn sm cream" onClick={() => vote(ctx, x.id)}>
                {t('Vote for: {text}', { text: x.answers.map((a) => a.text).join(' / ') })}
              </button>
            ))}
      </div>
    </div>
  );
}

function onCardClick(id: string, ctx: Ctx) {
  const { pub, priv } = ctx;
  if (meOf(ctx)?.left) return;
  if (pub.phase === 'vote') {
    if (!priv.voteId && id !== priv.submissionId) void vote(ctx, id);
    return;
  }
  if (pub.phase !== 'submit' || priv.submissionId) return;
  const need = pub.prompt?.blanks ?? 1;
  const sel = ctx.ui.selected.includes(id)
    ? ctx.ui.selected.filter((x) => x !== id)
    : need === 1
      ? [id]
      : [...ctx.ui.selected, id].slice(-need);
  ctx.setUi({ selected: sel });
  sfx('click');
}

export const punchlineClient: ClientGame<PLPublicState, PLPrivateState> = {
  Scene: PunchlineScene,
  Controls,
  onCardClick,
  status: (ctx) => {
    const { pub, priv } = ctx;
    if (pub.phase === 'finished') return t('Game over');
    const round = t('Round {n}/{total}', { n: pub.round, total: pub.rounds });
    if (pub.phase === 'submit') return `${round}: ${priv.submissionId ? t('Waiting for answers...') : t('Answer now!')}`;
    if (pub.phase === 'vote') return `${round}: ${priv.voteId ? t('Voting...') : t('Vote now!')}`;
    return `${round}: ${t('Results')}`;
  },
};
