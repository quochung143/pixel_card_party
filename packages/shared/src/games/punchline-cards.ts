/**
 * Punchline card data (Vietnamese content pack), validated when it is loaded.
 * Kept out of the main '@pixel/shared' entry so the client only downloads it where it is needed.
 */
import topicsJson from '../data/punchline/topics.json';
import answersJson from '../data/punchline/answers.json';
import { PL_BLANK, PL_CATEGORIES, type PLAnswer, type PLCategory, type PLPrompt } from './punchline';

interface RawCard {
  id?: unknown;
  category?: unknown;
  text?: unknown;
  blank_count?: unknown;
  rarity?: unknown;
}

const CATEGORY_BY_VI = new Map<string, PLCategory>(PL_CATEGORIES.map((c) => [c.vi, c.id]));

/** checks the content pack and converts it; throws with every problem found */
export function parsePunchlineCards(topics: unknown, answers: unknown): { prompts: PLPrompt[]; answers: PLAnswer[] } {
  const problems: string[] = [];
  const ids = new Set<string>();
  const list = (raw: unknown, name: string): RawCard[] => {
    const cards = (raw as { cards?: unknown })?.cards;
    if (!Array.isArray(cards)) {
      problems.push(`${name}: "cards" must be an array`);
      return [];
    }
    return cards as RawCard[];
  };
  const text = (c: RawCard, i: number, name: string) => {
    if (typeof c.id !== 'string' || !c.id) problems.push(`${name}[${i}]: missing id`);
    else if (ids.has(c.id)) problems.push(`${name}[${i}]: duplicate id ${c.id}`);
    else ids.add(c.id);
    if (typeof c.text !== 'string' || !c.text.trim()) problems.push(`${name}[${i}]: missing text`);
    return String(c.text ?? '').trim();
  };

  const prompts: PLPrompt[] = list(topics, 'topics').map((c, i) => {
    const t = text(c, i, 'topics');
    const blanks = t.split(PL_BLANK).length - 1;
    const category = CATEGORY_BY_VI.get(String(c.category));
    if (!category) problems.push(`topics[${i}]: unknown category ${String(c.category)}`);
    if (blanks < 1 || c.blank_count !== blanks) problems.push(`topics[${i}]: blank_count does not match the ${PL_BLANK} in the text`);
    return { id: String(c.id), category: category ?? 'student', text: t, blanks };
  });
  const answerCards: PLAnswer[] = list(answers, 'answers').map((c, i) => {
    const t = text(c, i, 'answers');
    if (t.includes(PL_BLANK)) problems.push(`answers[${i}]: an answer cannot contain a blank`);
    return { id: String(c.id), text: t, rarity: c.rarity === 'uncommon' ? 'uncommon' : 'common' };
  });
  if (problems.length) throw new Error(`Punchline content pack is invalid:\n${problems.slice(0, 20).join('\n')}`);
  return { prompts, answers: answerCards };
}

const parsed = parsePunchlineCards(topicsJson, answersJson);
export const PL_PROMPTS: readonly PLPrompt[] = parsed.prompts;
export const PL_ANSWERS: readonly PLAnswer[] = parsed.answers;
