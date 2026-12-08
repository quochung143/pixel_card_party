/**
 * Vietnamese renderings of text the server generates in English: game logs, chat system
 * messages, match summaries, placement details, error messages.
 * The server stays language-neutral (English); translation happens only in the browser.
 *
 * Patterns are matched case-insensitively so the same rules also cover the UPPERCASE
 * strings drawn on the Phaser table.
 */

const words = (m: Record<string, string>) => (w: string) => m[w.toLowerCase()] ?? w;

/* ----------------------------------------------------------------- terms */
const CC_COLOR = words({ ember: 'Lửa', moss: 'Rêu', tide: 'Sóng', sun: 'Nắng' });

/** "Ember 5", "Tide Skip", "Sun +2", "Prism", "Prism +4" */
export function ccCard(s: string) {
  return s
    .replace(/^Prism Swap$/i, 'Lăng Kính Hoán Đổi')
    .replace(/^Prism Spin$/i, 'Lăng Kính Xoay Vòng')
    .replace(/^Prism Roulette$/i, 'Lăng Kính Vòng Quay')
    .replace(/\bFlush\b/i, 'Xả Màu')
    .replace(/^Prism\b/i, 'Lăng Kính')
    .replace(/\bEcho\b/i, 'Vọng Âm')
    .replace(/\bBurst\b/i, 'Bùng Nổ')
    .replace(/\bSkip\b/i, 'Cấm Lượt')
    .replace(/\bReverse\b/i, 'Đảo Chiều')
    .replace(/^(Ember|Moss|Tide|Sun)\b/i, (c) => CC_COLOR(c));
}
export const ccColor = CC_COLOR;

export const FF_NAME = words({
  'pixel bomb': 'Bom Pixel',
  extinguisher: 'Bình Cứu Hỏa',
  dodge: 'Né',
  'hot potato': 'Khoai Nóng',
  shuffle: 'Xáo Bài',
  peek: 'Nhìn Trộm',
  'bottom draw': 'Rút Đáy',
  coolant: 'Làm Mát',
  gear: 'Bánh Răng',
  spring: 'Lò Xo',
  wire: 'Dây Điện',
  bolt: 'Bu Lông',
  battery: 'Pin',
  'aimed potato': 'Khoai Ném Trúng',
  'swap ends': 'Đảo Đầu Đuôi',
  pickpocket: 'Móc Túi',
  scanner: 'Máy Dò',
  'full stop': 'Dừng Hẳn',
  turnaround: 'Quay Đầu',
  floodlight: 'Đèn Pha',
  blackout: 'Mất Điện',
  scatter: 'Vung Vãi',
  spotlight: 'Đèn Rọi',
  roundup: 'Gom Bom',
  rewire: 'Nối Lại',
  salvage: 'Lượm Lặt',
  recycle: 'Tái Chế',
  junk: 'Đồ Bỏ',
  'unstable core': 'Lõi Bất Ổn',
  'time bomb': 'Bom Hẹn Giờ',
  'wire cutter': 'Kìm Cắt Dây',
  mimic: 'Bắt Chước',
  jam: 'Kẹt Máy',
  'blast vest': 'Áo Chống Nổ',
  blindfold: 'Bịt Mắt',
  'pile-up': 'Dồn Dập',
  overtime: 'Tăng Ca',
});

/** "Dodge, Peek" */
const ffList = (s: string) =>
  s
    .split(', ')
    .map((x) => FF_NAME(x))
    .join(', ');

export const MB_NAME = words({
  fox: 'Cáo',
  owl: 'Cú',
  bear: 'Gấu',
  frog: 'Ếch',
  cat: 'Mèo',
  jester: 'Hề',
  mime: 'Kịch Câm',
  crown: 'Vương Miện',
  veil: 'Mạng Che',
});
export const LD_NAME = words({
  gold: 'Vàng',
  lantern: 'Đèn Mỏ',
  rope: 'Dây Thừng',
  bat: 'Dơi',
  pickaxe: 'Cuốc Chim',
  magnet: 'Nam Châm',
  crystal: 'Pha Lê',
  quake: 'Động Đất',
  mirror: 'Gương',
  clover: 'Cỏ Bốn Lá',
  totem: 'Bùa Hộ Mệnh',
  grapple: 'Móc Kéo',
  chest: 'Rương Báu',
  key: 'Chìa Khóa',
});

export const NT_ROLE = words({ villager: 'Dân Làng', thief: 'Kẻ Trộm', accomplice: 'Đồng Bọn', watchman: 'Người Gác Đêm' });
/** colors, materials, sizes and item kinds of Night Thief */
export const NT_WORD = words({
  red: 'Đỏ',
  blue: 'Xanh Dương',
  green: 'Xanh Lá',
  yellow: 'Vàng',
  metal: 'Kim Loại',
  cloth: 'Vải',
  wood: 'Gỗ',
  small: 'Nhỏ',
  big: 'Lớn',
  key: 'Chìa Khóa',
  lantern: 'Đèn Mỏ',
  glove: 'Găng Tay',
  rope: 'Dây Thừng',
  flute: 'Sáo',
  crate: 'Thùng Gỗ',
});

/** "Gold 5" */
export function ldCard(s: string) {
  return s.replace(/^(\w+)/, (k) => LD_NAME(k));
}

import { hdName } from './hellsDrink';

/* -------------------------------------------------------------- patterns */
type Rule = [RegExp, (m: RegExpExecArray) => string];
const r = (src: string, fn: (m: RegExpExecArray) => string): Rule => [new RegExp(`^${src}$`, 'i'), fn];
const N = '(.+?)'; // a player name

/** "A, B and C" -> "A, B và C" */
const plAnd = (s: string) => s.replace(/ and ([^,]+)$/, ' và $1');

const HD_TEAM = words({ crimson: 'Đỏ Thẫm', gold: 'Vàng Kim' });

export const SERVER_PATTERNS: Rule[] = [
  /* ---- Hell's Drink (before the generic "X wins!") */
  r(`Team (Crimson|Gold) wins!?`, (m) => `Đội ${HD_TEAM(m[1])} thắng!`),
  r(`Team (Crimson|Gold) wins\\. MVP: ${N}`, (m) => `Đội ${HD_TEAM(m[1])} thắng. MVP: ${m[2]}`),
  /* ---- room / chat */
  r(`Match started with (\\d+) players?`, (m) => `Ván đấu bắt đầu với ${m[1]} người chơi`),
  r(`${N} joined`, (m) => `${m[1]} đã vào phòng`),
  r(`${N} was removed`, (m) => `${m[1]} đã bị mời ra`),
  r(`${N} lost connection`, (m) => `${m[1]} mất kết nối`),
  r(`${N} left`, (m) => `${m[1]} đã rời phòng`),
  r(`${N} unlocked "(.+)"!`, (m) => `${m[1]} mở khóa thành tích "${m[2]}"!`),
  r(`Need at least (\\d+) players?`, (m) => `Cần ít nhất ${m[1]} người chơi`),
  r(`Cannot go from (\\w+) to (\\w+)`, () => 'Không thể đổi trạng thái phòng lúc này'),

  /* ---- shared */
  r(`${N} left the (game|table)`, (m) => `${m[1]} đã rời bàn`),
  r(`${N} wins!`, (m) => `${m[1]} thắng!`),
  r(`${N} ran out of time and drew a card`, (m) => `${m[1]} hết giờ và phải rút một lá`),
  r(`${N} ran out of time and must draw`, (m) => `${m[1]} hết giờ và phải rút bài`),
  r(`${N} ran out of time`, (m) => `${m[1]} hết giờ`),

  /* ---- Color Clash (the Fuse Frenzy pair rule must win over the generic 'played') */
  r(
    `${N} played a pair of (.+?) and stole a random card from ${N}`,
    (m) => `${m[1]} đánh đôi ${FF_NAME(m[2])} và cướp ngẫu nhiên một lá của ${m[3]}`,
  ),
  r(`${N} drew a card`, (m) => `${m[1]} rút một lá`),
  r(`${N} passed`, (m) => `${m[1]} bỏ lượt`),
  r(`${N} called LAST CARD!`, (m) => `${m[1]} hô "LÁ CUỐI!"`),
  r(`${N} caught ${N}! \\+2 cards`, (m) => `${m[1]} bắt lỗi ${m[2]}! +2 lá`),
  r(`${N} draws (\\d+) and is skipped`, (m) => `${m[1]} rút ${m[2]} lá và mất lượt`),
  r(`${N} flushed (\\d+) more (\\w+) cards?`, (m) => `${m[1]} xả thêm ${m[2]} lá màu ${CC_COLOR(m[3])}`),
  r(`Roulette! ${N} draws (\\d+) cards? and is skipped`, (m) => `Vòng Quay! ${m[1]} rút ${m[2]} lá và mất lượt`),
  r(`${N} played Full Stop and skipped all (\\d+) turns`, (m) => `${m[1]} chơi lá Dừng Hẳn và bỏ qua cả ${m[2]} lượt`),
  r(`${N} played Turnaround: the turn order is reversed`, (m) => `${m[1]} chơi lá Quay Đầu: vòng chơi đảo chiều`),
  r(`${N} lit a Floodlight: everyone sees the top of the deck`, (m) => `${m[1]} bật Đèn Pha: cả bàn thấy đầu bộ bài`),
  r(`${N} blacked out ${N}: no cards on their next turn`, (m) => `${m[1]} làm ${m[2]} Mất Điện: lượt tới không được đánh bài`),
  r(`${N} scattered ${N}'s hand: (.+) discarded`, (m) => `${m[1]} làm bài của ${m[2]} vung vãi: mất ${ffList(m[3])}`),
  r(`${N} put ${N} in the Spotlight: they hold (.+)`, (m) => `${m[1]} rọi đèn vào ${m[2]}: họ đang cầm ${FF_NAME(m[3])}`),
  r(`${N} played Roundup: (\\d+) bombs? on top of the deck`, (m) => `${m[1]} chơi lá Gom Bom: ${m[2]} quả bom lên đầu bộ bài`),
  r(`${N} is rewiring the top of the deck`, (m) => `${m[1]} đang nối lại đầu bộ bài`),
  r(`${N} rewired the top of the deck`, (m) => `${m[1]} đã sắp lại đầu bộ bài`),
  r(`${N} is searching the top of the deck`, (m) => `${m[1]} đang lục tìm đầu bộ bài`),
  r(`${N} salvaged a card and shuffled the deck`, (m) => `${m[1]} lượm được một lá và xáo bộ bài`),
  r(`${N} found nothing to salvage and shuffled the deck`, (m) => `${m[1]} không lượm được gì và xáo bộ bài`),
  r(`${N} played Recycle: (\\d+) cards? went back into the deck`, (m) => `${m[1]} chơi lá Tái Chế: ${m[2]} lá quay lại bộ bài`),
  r(
    `${N} drew the Unstable Core face up\\.\\.\\. BOOM! .+ is out`,
    (m) => `${m[1]} rút trúng Lõi Bất Ổn đang ngửa... BÙM! ${m[1]} bị loại`,
  ),
  r(`${N} drew the Unstable Core and must put it back face up`, (m) => `${m[1]} rút trúng Lõi Bất Ổn và phải đặt lại, để ngửa`),
  r(`${N} put the Unstable Core back, face up, (\\d+) from the top`, (m) => `${m[1]} đặt lại Lõi Bất Ổn, để ngửa, cách đỉnh ${m[2]} lá`),
  r(`${N}'s Time Bomb hit zero - a Wire Cutter disarmed it just in time!`, (m) => `Bom Hẹn Giờ của ${m[1]} về 0 - Kìm Cắt Dây gỡ kịp lúc!`),
  r(`${N}'s Time Bomb went off! .+ is out`, (m) => `Bom Hẹn Giờ của ${m[1]} phát nổ! ${m[1]} bị loại`),
  r(
    `${N} lost the Blast Vest! A (.+) saved them and the bomb went back into the deck`,
    (m) => `${m[1]} mất Áo Chống Nổ! ${FF_NAME(m[2])} đã cứu họ và quả bom quay lại bộ bài`,
  ),
  r(`${N} lost the Blast Vest\\.\\.\\. BOOM! .+ is out`, (m) => `${m[1]} mất Áo Chống Nổ... BÙM! ${m[1]} bị loại`),
  r(`${N} drew a Time Bomb! It goes off after (\\d+) more draws`, (m) => `${m[1]} rút trúng Bom Hẹn Giờ! Nó sẽ nổ sau ${m[2]} lần rút nữa`),
  r(`${N} drew a Pixel Bomb and kept it under the Blast Vest`, (m) => `${m[1]} rút trúng Bom Pixel và giữ nó dưới Áo Chống Nổ`),
  r(`${N} drew a Pixel Bomb and used a Wire Cutter!`, (m) => `${m[1]} rút trúng Bom Pixel và dùng Kìm Cắt Dây!`),
  r(`${N} can see their hand again`, (m) => `${m[1]} đã nhìn thấy bài trở lại`),
  r(`${N} played Mimic, copying (.+)`, (m) => `${m[1]} chơi lá Bắt Chước, sao chép ${FF_NAME(m[2])}`),
  r(
    `${N} cut the wires of a Time Bomb! A Pixel Bomb was hidden in the deck instead`,
    (m) => `${m[1]} cắt dây Bom Hẹn Giờ! Thay vào đó một Bom Pixel được giấu vào bộ bài`,
  ),
  r(`${N} jammed one of ${N}'s cards`, (m) => `${m[1]} làm kẹt một lá của ${m[2]}`),
  r(
    `${N} blindfolded ${N}: they cannot see their hand until they draw a safe card`,
    (m) => `${m[1]} bịt mắt ${m[2]}: họ không thấy bài cho đến khi rút được một lá an toàn`,
  ),
  r(`${N} started a Pile-Up! ${N} must take (\\d+) turns`, (m) => `${m[1]} tạo Dồn Dập! ${m[2]} phải đi ${m[3]} lượt`),
  r(`${N} works Overtime: (\\d+) turns to go`, (m) => `${m[1]} Tăng Ca: còn ${m[2]} lượt`),
  r(`${N} played a card blind: (.+)`, (m) => `${m[1]} đánh bừa một lá: ${FF_NAME(m[2])}`),
  r(`${N}'s (.+) did nothing`, (m) => `Lá ${FF_NAME(m[2])} của ${m[1]} không có tác dụng`),
  r(`${N} played (.+?)( and chose (\\w+))?( - LAST CARD!)?`, (m) =>
    m[2].match(/^(Pixel Bomb|Extinguisher|Dodge|Hot Potato|Shuffle|Peek|Bottom Draw|Coolant|Full Stop)$/i)
      ? `${m[1]} chơi lá ${FF_NAME(m[2])}`
      : `${m[1]} đánh ${ccCard(m[2])}${m[4] ? ` và chọn màu ${CC_COLOR(m[4])}` : ''}${m[5] ? ' - LÁ CUỐI!' : ''}`,
  ),
  r(`${N} takes another turn`, (m) => `${m[1]} được đi thêm một lượt`),
  r(`Everyone else draws 1`, () => 'Mọi người khác rút 1 lá'),
  r(`${N} swapped hands with ${N}`, (m) => `${m[1]} đổi tay bài với ${m[2]}`),
  r(`Every hand moves to the next player`, () => 'Mọi tay bài chuyền sang người kế tiếp'),
  r(`${N} emptied their hand first`, (m) => `${m[1]} hết bài đầu tiên`),
  r(`Emptied hand \\(\\+(\\d+) pts\\)`, (m) => `Hết bài (+${m[1]} điểm)`),
  r(`(\\d+) cards? left`, (m) => `Còn ${m[1]} lá`),

  /* ---- Fuse Frenzy */
  r(
    `The fuse FLARES! (\\d+) bombs? jumped toward the top of the deck`,
    (m) => `Ngòi nổ BÙNG CHÁY! ${m[1]} quả bom nhảy lên nửa trên bộ bài`,
  ),
  r(`${N} drew a Pixel Bomb and used an Extinguisher!`, (m) => `${m[1]} rút trúng Bom Pixel và dùng Bình Cứu Hỏa!`),
  r(`${N} drew a Pixel Bomb\\.\\.\\. BOOM! .+ is out`, (m) => `${m[1]} rút trúng Bom Pixel... BÙM! ${m[1]} bị loại`),
  r(`${N} is the last one standing!`, (m) => `${m[1]} là người sống sót cuối cùng!`),
  r(`${N} hid the bomb somewhere \\(time ran out\\)`, (m) => `${m[1]} giấu bom vào đâu đó (hết giờ)`),
  r(`${N} secretly hid the bomb back in the deck`, (m) => `${m[1]} lén giấu bom lại vào bộ bài`),
  r(`${N} tossed a Hot Potato! ${N} must take (\\d+) turns`, (m) => `${m[1]} ném Khoai Nóng! ${m[2]} phải đi ${m[3]} lượt`),
  r(
    `${N} aimed a Hot Potato at ${N}! They must take (\\d+) turns`,
    (m) => `${m[1]} ném Khoai Nóng trúng ${m[2]}! ${m[2]} phải đi ${m[3]} lượt`,
  ),
  r(`${N} swapped the top and bottom cards of the deck`, (m) => `${m[1]} đổi lá trên cùng với lá dưới cùng của bộ bài`),
  r(`${N} picked ${N}'s pocket`, (m) => `${m[1]} móc túi ${m[2]}`),
  r(`${N} scanned the top of the deck`, (m) => `${m[1]} dò đầu bộ bài`),
  r(`${N} shuffled the deck`, (m) => `${m[1]} xáo bộ bài`),
  r(`${N} peeked at the top of the deck`, (m) => `${m[1]} nhìn trộm đầu bộ bài`),
  r(`${N} cooled the fuse down`, (m) => `${m[1]} làm mát ngòi nổ`),
  r(`${N} drew from the bottom`, (m) => `${m[1]} rút từ đáy bộ bài`),
  r(`${N} asked ${N} for (.+?) - and got it!`, (m) => `${m[1]} đòi ${m[2]} lá ${FF_NAME(m[3])} - và lấy được!`),
  r(`${N} asked ${N} for (.+?) - no luck`, (m) => `${m[1]} đòi ${m[2]} lá ${FF_NAME(m[3])} - không có`),
  r(`${N} survived the frenzy`, (m) => `${m[1]} sống sót qua cơn điên loạn`),
  r(`Last one standing`, () => 'Người sống sót cuối cùng'),
  r(`Blown up #(\\d+)`, (m) => `Nổ tung thứ ${m[1]}`),
  r(`Everyone blew up`, () => 'Tất cả đều nổ tung'),
  r(`(.+) cannot be played on its own`, (m) => `Không thể chơi riêng lá ${FF_NAME(m[1])}`),

  /* ---- Punchline */
  r(`Round (\\d+)/(\\d+): a new prompt`, (m) => `Vòng ${m[1]}/${m[2]}: thẻ chủ đề mới`),
  r(`Not enough answers: the round is cancelled and scores nothing`, () => 'Không đủ câu trả lời: vòng này bị hủy và không tính điểm'),
  r(`Time is up! Vote for the funniest answer`, () => 'Hết giờ! Hãy bầu cho câu trả lời hài nhất'),
  r(`Everyone has answered! Vote for the funniest answer`, () => 'Mọi người đã trả lời! Hãy bầu cho câu trả lời hài nhất'),
  r(`Nobody got a vote this round`, () => 'Vòng này không ai được phiếu nào'),
  r(`${N} takes the round with (\\d+) votes?!`, (m) => `${m[1]} thắng vòng này với ${m[2]} phiếu!`),
  r(`(.+) tie with (\\d+) votes? each`, (m) => `${plAnd(m[1])} hòa nhau, mỗi người ${m[2]} phiếu`),
  r(`(.+) share the win with (\\d+) points?!`, (m) => `${plAnd(m[1])} đồng hạng nhất với ${m[2]} điểm!`),
  r(`${N} wins with (\\d+) points?!`, (m) => `${m[1]} thắng với ${m[2]} điểm!`),
  r(`Not enough players left: the game ends`, () => 'Không còn đủ người chơi: ván đấu kết thúc'),
  r(`(.+) share the crown`, (m) => `${plAnd(m[1])} cùng chia vương miện`),
  r(`${N} was the funniest at the table`, (m) => `${m[1]} là người hài hước nhất bàn`),
  r(`(\\d+) points?( \\(left\\))?`, (m) => `${m[1]} điểm${m[2] ? ' (đã rời)' : ''}`),
  r(`Pick exactly (\\d+) answer cards`, (m) => `Hãy chọn đúng ${m[1]} thẻ trả lời`),

  /* ---- Mask & Bluff */
  r(
    `${N} starts a (\\w+) stage and plays (\\d+) cards? claiming (\\w+)`,
    (m) => `${m[1]} mở màn chủ đề ${MB_NAME(m[2])} và đặt ${m[3]} lá, tuyên bố là ${MB_NAME(m[4])}`,
  ),
  r(`${N} plays (\\d+) cards? claiming (\\w+)`, (m) => `${m[1]} đặt ${m[2]} lá, tuyên bố là ${MB_NAME(m[3])}`),
  r(
    `${N} challenges ${N}\\.\\.\\. the claim was TRUE! ${N} takes (\\d+) cards?`,
    (m) => `${m[1]} lật tẩy ${m[2]}... lời tuyên bố là THẬT! ${m[3]} nhận ${m[4]} lá`,
  ),
  r(
    `${N} challenges ${N}\\.\\.\\. it was a BLUFF! ${N} takes (\\d+) cards?`,
    (m) => `${m[1]} lật tẩy ${m[2]}... đó là NÓI DỐI! ${m[3]} nhận ${m[4]} lá`,
  ),
  r(`${N} passes( \\(time\\))?`, (m) => `${m[1]} bỏ lượt${m[2] ? ' (hết giờ)' : ''}`),
  r(`Everyone passed - the stage is cleared\\. ${N} leads`, (m) => `Mọi người đều bỏ lượt - sân khấu được dọn. ${m[1]} dẫn lượt`),
  r(`${N}'s mask cracks \\((\\d+)/(\\d+)\\)`, (m) => `Mặt nạ của ${m[1]} bị nứt (${m[2]}/${m[3]})`),
  r(`A Mime heals ${N}'s mask \\((\\d+)/(\\d+)\\)`, (m) => `Kịch Câm hàn lại mặt nạ của ${m[1]} (${m[2]}/${m[3]})`),
  r(`The Veil bites back!`, () => 'Mạng Che phản đòn!'),
  r(`${N}'s mask shatters - eliminated!`, (m) => `Mặt nạ của ${m[1]} vỡ tan - bị loại!`),
  r(`${N} leads the next stage`, (m) => `${m[1]} dẫn lượt tiếp theo`),
  r(`${N} out-bluffed the table`, (m) => `${m[1]} lừa được cả bàn`),
  r(`(\\d+) cards?, (\\d+) cracks?`, (m) => `${m[1]} lá, ${m[2]} vết nứt`),
  r(`The stage theme is (\\w+)`, (m) => `Chủ đề sân khấu là ${MB_NAME(m[1])}`),

  /* ---- Lucky Dig */
  r(`${N} digs (.+)`, (m) => `${m[1]} đào được ${ldCard(m[2])}`),
  r(`The Totem goes straight into ${N}'s vault`, (m) => `Bùa Hộ Mệnh vào thẳng kho của ${m[1]}`),
  r(`The Rope holds! The (.+) is thrown away`, (m) => `Dây Thừng giữ được! Lá ${ldCard(m[1])} bị bỏ đi`),
  r(`Cave-in! ${N} loses (\\d+) cards?`, (m) => `Sập hầm! ${m[1]} mất ${m[2]} lá`),
  r(`${N} lights a Lantern`, (m) => `${m[1]} thắp Đèn Mỏ`),
  r(`${N} ties a Rope`, (m) => `${m[1]} buộc Dây Thừng`),
  r(`A Bat! ${N} must dig again`, (m) => `Dơi! ${m[1]} phải đào thêm`),
  r(`${N} breaks the top card: (.+)`, (m) => `${m[1]} đập vỡ lá trên cùng: ${ldCard(m[2])}`),
  r(`${N}'s Magnet pulls (.+) from the discard pile`, (m) => `Nam Châm của ${m[1]} hút ${ldCard(m[2])} từ chồng bài bỏ`),
  r(`The Magnet finds nothing`, () => 'Nam Châm không hút được gì'),
  r(`${N}'s Grapple pulls (.+) from ${N}'s vault`, (m) => `Móc Kéo của ${m[1]} kéo ${ldCard(m[2])} từ kho của ${m[3]}`),
  r(`The Grapple finds nothing to grab`, () => 'Móc Kéo không kéo được gì'),
  r(`The Key opens the Chest! (\\d+) extra cards? from the discard pile`, (m) => `Chìa Khóa mở Rương Báu! Thêm ${m[1]} lá từ chồng bài bỏ`),
  r(`The Key opens the Chest\\.\\.\\. it is empty`, () => 'Chìa Khóa mở Rương Báu... nhưng rương trống rỗng'),
  r(`Quake! ${N} loses (.+)`, (m) => `Động Đất! ${m[1]} mất ${ldCard(m[2])}`),
  r(`The Mirror copies the (\\w+)`, (m) => `Gương sao chép ${LD_NAME(m[1])}`),
  r(`The Mirror reflects nothing`, () => 'Gương không có gì để sao chép'),
  r(`${N} banks (\\d+) cards? for (\\d+) points?`, (m) => `${m[1]} cất kho ${m[2]} lá được ${m[3]} điểm`),
  r(`Clover luck! \\+(\\d+) bonus points`, (m) => `Cỏ Bốn Lá may mắn! +${m[1]} điểm thưởng`),
  r(`The mine is empty`, () => 'Mỏ đã cạn'),
  r(`${N} struck it rich with (\\d+) points?`, (m) => `${m[1]} phát tài với ${m[2]} điểm`),
  r(`(.+) tie with (\\d+) points?`, (m) => `${m[1]} hòa nhau với ${m[2]} điểm`),
  r(`(\\d+) points?`, (m) => `${m[1]} điểm`),

  /* ---- Night Thief */
  r(`Night (\\d+) falls`, (m) => `Đêm ${m[1]} buông xuống`),
  r(`The thief has struck!`, () => 'Kẻ trộm đã ra tay!'),
  r(`Clue: the stolen item is (\\w+)`, (m) => `Manh mối: tang vật là món ${NT_WORD(m[1]).toLowerCase()}`),
  r(`A Smoke Bomb! No clue tonight`, () => 'Bom Khói! Đêm nay không có manh mối'),
  r(`The thief used a Disguise: earlier findings may be wrong!`, () => 'Kẻ trộm đã Giả Dạng: kết quả điều tra trước đó có thể sai!'),
  r(`The village wakes up\\. Time to vote`, () => 'Dân làng thức dậy. Đến giờ bỏ phiếu'),
  r(`${N} is arrested\\.\\.\\. and was (?:a|the) (\\w+)!`, (m) => `${m[1]} bị bắt... và là ${NT_ROLE(m[2])}!`),
  r(`No majority: nobody is arrested`, () => 'Không đủ đa số: không ai bị bắt'),
  r(`The village caught every thief!`, () => 'Dân làng đã bắt được mọi kẻ trộm!'),
  r(`The thieves got away!`, () => 'Phe trộm đã trốn thoát!'),
  r(`The stolen item was ${N}'s (\\w+) (\\w+)`, (m) => `Tang vật là ${NT_WORD(m[3])} ${NT_WORD(m[2]).toLowerCase()} của ${m[1]}`),
  r(`${N} was (?:a|the) (\\w+)`, (m) => `${m[1]} là ${NT_ROLE(m[2])}`),
  r(`The village caught the thief`, () => 'Dân làng đã bắt được kẻ trộm'),
  r(`The thief got away`, () => 'Kẻ trộm đã trốn thoát'),
  r(
    `(Villager|Thief|Accomplice|Watchman)( \\((arrested|left)\\))?`,
    (m) => `${NT_ROLE(m[1])}${m[3] ? (m[3] === 'left' ? ' (đã rời)' : ' (bị bắt)') : ''}`,
  ),
  /* ---- Hell's Drink */
  r(`${N} is the last one standing\\. MVP: ${N}`, (m) => `${m[1]} là người trụ lại cuối cùng. MVP: ${m[2]}`),
  r(`${N} go down together\\. MVP: ${N}`, (m) => `${plAnd(m[1])} cùng gục ngã. MVP: ${m[2]}`),
  r(`Nobody survives(?:\\.\\.\\.)?(?:\\. MVP: ${N})?`, (m) => `Không ai sống sót...${m[1] ? ` MVP: ${m[1]}` : ''}`),
  r(`${N} is the last one standing`, (m) => `${m[1]} là người trụ lại cuối cùng`),
  r(`(\\d+) HP left`, (m) => `Còn ${m[1]} HP`),
  r(`Knocked out #(\\d+)`, (m) => `Bị hạ gục thứ ${m[1]}`),
  r(`Left the game`, () => 'Đã rời ván'),
  r(`The match begins!`, () => 'Trận đấu bắt đầu!'),
  r(`${N} is the (.+)`, (m) => `${m[1]} là ${hdName(m[2])}`),
  r(`Round (\\d+) begins`, (m) => `Vòng ${m[1]} bắt đầu`),
  r(`Round (\\d+): (.+)`, (m) => `Vòng ${m[1]}: ${hdName(m[2])}`),
  r(`Turn of ${N}: (\\d+) glasses are poured`, (m) => `Lượt của ${m[1]}: rót ${m[2]} ly`),
  r(`${N} draws a card`, (m) => `${m[1]} rút một lá bài`),
  r(`${N} must drink glass (\\d+) or (\\d+)`, (m) => `${m[1]} phải uống ly ${m[2]} hoặc ${m[3]}`),
  r(`${N} drinks glass (\\d+): intensity (\\d+), (\\d+) damage`, (m) => `${m[1]} uống ly ${m[2]}: độ mạnh ${m[3]}, ${m[4]} sát thương`),
  r(`Time is up: ${N} drinks a random glass`, (m) => `Hết giờ: ${m[1]} uống một ly ngẫu nhiên`),
  r(`${N}'s Lucky Charm softens the 10`, (m) => `Bùa May của ${m[1]} làm dịu ly 10`),
  r(`Double or Nothing: nothing!`, () => 'Gấp Đôi Hoặc Không: không mất gì!'),
  r(`Double or Nothing: double!`, () => 'Gấp Đôi Hoặc Không: gấp đôi!'),
  r(`${N} is knocked out!`, (m) => `${m[1]} bị hạ gục!`),
  r(`${N} is saved by Last Breath!`, (m) => `${m[1]} được Hơi Thở Cuối cứu!`),
  r(`${N} restores (\\d+) HP`, (m) => `${m[1]} hồi ${m[2]} HP`),
  r(`${N} loses the duel and (\\d+) more HP`, (m) => `${m[1]} thua trận thách đấu và mất thêm ${m[2]} HP`),
  r(`${N} loses (\\d+) HP`, (m) => `${m[1]} mất ${m[2]} HP`),
  r(`The turn order is shuffled`, () => 'Thứ tự lượt bị xáo trộn'),
  r(`The turn order is reversed`, () => 'Thứ tự lượt bị đảo ngược'),
  r(`${N} and ${N} swap places in the turn order`, (m) => `${m[1]} và ${m[2]} đổi chỗ trong thứ tự lượt`),
  r(`The mixture bubbles\\.\\.\\.`, () => 'Hỗn hợp sủi bọt...'),
  r(`The brewing is over`, () => 'Hết thời gian pha'),
  r(`${N}'s Reflection bounces (.+) back at ${N}!`, (m) => `Phản Chiếu của ${m[1]} bật ${hdName(m[2])} ngược về ${m[3]}!`),
  r(`${N}'s Counter Attack hits ${N}!`, (m) => `Phản Đòn của ${m[1]} đánh trúng ${m[2]}!`),
  r(`${N} Bans ${N}'s (.+)!`, (m) => `${m[1]} Cấm ${hdName(m[3])} của ${m[2]}!`),
  r(`${N} steals a card from ${N}`, (m) => `${m[1]} trộm một lá bài của ${m[2]}`),
  r(`${N} gives a card to ${N}`, (m) => `${m[1]} đưa một lá bài cho ${m[2]}`),
  r(`Solo Challenge: ${N} takes (\\d+), ${N} takes (\\d+)`, (m) => `Thách Đấu: ${m[1]} nhận ${m[2]}, ${m[3]} nhận ${m[4]}`),
  r(`The duel is a tie`, () => 'Trận thách đấu hòa'),
  r(`${N}'s prediction is right!`, (m) => `${m[1]} đoán đúng!`),
  r(`${N}'s prediction is wrong`, (m) => `${m[1]} đoán sai`),
  r(`${N} skips the drink`, (m) => `${m[1]} bỏ qua lượt uống`),
  r(`${N} plays a secret card`, (m) => `${m[1]} đánh một lá bài bí mật`),
  r(`${N} made a secret move`, (m) => `${m[1]} đã hành động bí mật`),
  r(`${N} plays (.+) on ${N}`, (m) => `${m[1]} dùng ${hdName(m[2])} lên ${m[3]}`),
  r(`${N} plays (.+)`, (m) => `${m[1]} dùng ${hdName(m[2])}`),
  r(`${N} uses (.+) on ${N}`, (m) => `${m[1]} dùng ${hdName(m[2])} lên ${m[3]}`),
  r(`${N} uses (.+)`, (m) => `${m[1]} dùng ${hdName(m[2])}`),
  r(`(.+) fizzles`, (m) => `${hdName(m[1])} tan biến`),
  r(`${N} left the game`, (m) => `${m[1]} đã rời ván`),
  r(`Nobody survives`, () => 'Không ai sống sót'),
];
