/**
 * Punchline: an original fill-in-the-blank party game. Everyone answers the same prompt card with
 * cards from their hand, the answers are shown anonymously and everyone votes for the funniest
 * one (never their own). Every vote is a point for the author.
 *
 * The card texts live in `./punchline-cards` (import '@pixel/shared/punchline-cards'), so the
 * client only loads the full card list on the library page.
 */

/** the blank in a prompt text */
export const PL_BLANK = '____';
export const PL_HAND_SIZE = 7;

/** prompt categories: id, English name, and the Vietnamese name used by the card data */
export const PL_CATEGORIES = [
  { id: 'student', name: 'Student life', vi: 'Đời sống sinh viên' },
  { id: 'office', name: 'Weird office', vi: 'Văn phòng kỳ quặc' },
  { id: 'family', name: 'Family and relatives', vi: 'Gia đình và họ hàng' },
  { id: 'social', name: 'Social media and memes', vi: 'Mạng xã hội và meme' },
  { id: 'food', name: 'Impossible food', vi: 'Ẩm thực không tưởng' },
  { id: 'fantasy', name: 'Fantasy and magic', vi: 'Fantasy và phép thuật' },
  { id: 'scifi', name: 'Science fiction', vi: 'Khoa học viễn tưởng' },
  { id: 'horror', name: 'Comedy horror', vi: 'Kinh dị hài' },
  { id: 'animals', name: 'Animals and pets', vi: 'Động vật và thú cưng' },
  { id: 'travel', name: 'Travel and places', vi: 'Du lịch và địa điểm' },
  { id: 'love', name: 'Love and dating', vi: 'Tình yêu và hẹn hò' },
  { id: 'sports', name: 'Sports and contests', vi: 'Thể thao và thi đấu' },
  { id: 'history', name: 'Made-up history', vi: 'Lịch sử giả tưởng' },
  { id: 'heroes', name: 'Heroes and villains', vi: 'Siêu anh hùng và phản diện' },
  { id: 'tech', name: 'Games and tech', vi: 'Game và công nghệ' },
  { id: 'law', name: 'Law and detectives', vi: 'Pháp luật và điều tra' },
  { id: 'doomsday', name: 'Doomsday', vi: 'Ngày tận thế' },
  { id: 'vietnam', name: 'Vietnamese culture', vi: 'Văn hóa Việt Nam' },
  { id: 'stationery', name: 'Stationery universe', vi: 'Vũ trụ văn phòng phẩm' },
  { id: 'inventions', name: 'Useless inventions', vi: 'Những phát minh vô dụng' },
] as const;
export type PLCategory = (typeof PL_CATEGORIES)[number]['id'];

export interface PLPrompt {
  id: string;
  category: PLCategory;
  text: string;
  /** answer cards a player plays on it */
  blanks: number;
}

export interface PLAnswer {
  id: string;
  text: string;
  rarity: 'common' | 'uncommon';
}

/** the prompt text with the answers in its blanks, in order (missing answers stay blank) */
export function plFill(prompt: string, answers: string[]): string {
  let i = 0;
  return prompt.replace(/_{4}/g, () => (i < answers.length ? answers[i++] : PL_BLANK));
}

export type PLPhase = 'submit' | 'vote' | 'results' | 'finished';

export interface PLPlayerPublic {
  id: string;
  score: number;
  left: boolean;
  /** has submitted (submit phase), voted (vote phase) or pressed Next (results phase) */
  acted: boolean;
}

export interface PLSubmissionView {
  /** anonymous id, not linked to the author until the results */
  id: string;
  answers: PLAnswer[];
  /** revealed in the results */
  ownerId: string | null;
  votes: number | null;
}

export interface PLRoundSummary {
  round: number;
  prompt: string;
  /** authors of the answers with the most votes (empty: no votes, or the round was cancelled) */
  winnerIds: string[];
  /** the winning answer, filled into the prompt */
  best: string | null;
  cancelled: boolean;
}

export interface PLPublicState {
  players: PLPlayerPublic[];
  phase: PLPhase;
  round: number;
  rounds: number;
  prompt: PLPrompt | null;
  /** shuffled and anonymous while voting, with authors and votes in the results */
  submissions: PLSubmissionView[];
  /** the round had fewer than two answers: no vote, no points */
  cancelled: boolean;
  history: PLRoundSummary[];
}

export interface PLPrivateState {
  hand: PLAnswer[];
  /** my submission this round */
  submissionId: string | null;
  /** the submission I voted for */
  voteId: string | null;
}

export type PLAction =
  | { type: 'submit'; cardIds: string[] }
  | { type: 'vote'; submissionId: string }
  /** results phase: ready for the next round */
  | { type: 'next' };
