/**
 * Translations for the short labels drawn on the Phaser table (mostly UPPERCASE).
 * Exact labels first, then patterns; anything else falls back to the server-text translator.
 */
import { MB_NAME, ccColor } from './server';

export const CANVAS_EXACT: Record<string, string> = {
  // common
  YOU: 'Bạn',
  LEFT: 'Đã rời',
  OFFLINE: 'MẤT KẾT NỐI',
  OUT: 'bị loại',
  SPECTATING: 'đang xem',
  SHATTERED: 'vỡ mặt nạ',
  // Color Clash
  'SKIP!': 'CẤM LƯỢT!',
  'REVERSE!': 'ĐẢO CHIỀU!',
  'CAUGHT!': 'BỊ BẮT!',
  'LAST CARD!': 'LÁ CUỐI!',
  'LAST!': 'LÁ CUỐI!',
  '1 LEFT': 'CÒN 1',
  'CALL IT!': 'HÔ ĐI!',
  'WINNER!': 'CHIẾN THẮNG!',
  'ORDER >>': 'CHIỀU >>',
  '<< ORDER': '<< CHIỀU',
  // Fuse Frenzy
  BOOM: 'BÙM',
  'TOP 3 (SECRET)': '3 LÁ TRÊN CÙNG (BÍ MẬT)',
  'HIDE THE BOMB!': 'GIẤU BOM ĐI!',
  'DEFUSING...': 'ĐANG GỠ BOM...',
  'BOMB!': 'BOM!',
  'BOOM!': 'BÙM!',
  'SAVED!': 'THOÁT NẠN!',
  'FLARE!': 'BÙNG CHÁY!',
  'HOT POTATO!': 'KHOAI NÓNG!',
  'YOINK!': 'CƯỚP!',
  'COOL...': 'MÁT RỒI...',
  'SURVIVOR!': 'SỐNG SÓT!',
  // Mask & Bluff
  LEAD: 'DẪN',
  'TRUE!': 'THẬT!',
  'BLUFF!': 'NÓI DỐI!',
  'HONEST!': 'THẬT THÀ!',
  'CRACK!': 'NỨT!',
  'STAGE CLEARED': 'DỌN SÂN KHẤU',
  'UNMASKED!': 'LỘ MẶT!',
  'HEALED!': 'LÀNH LẠI!',
  'AGAIN!': 'THÊM LƯỢT!',
  'BURST!': 'BÙNG NỔ!',
  'SWAP!': 'HOÁN ĐỔI!',
  'SPIN!': 'XOAY VÒNG!',
  'YOU LEAD - NEW STAGE': 'BẠN DẪN - VÒNG MỚI',
  // Lucky Dig
  'NEXT (SECRET)': 'LÁ KẾ (BÍ MẬT)',
  'EMPTY CART': 'XE TRỐNG',
  'YOUR VAULT IS EMPTY': 'KHO CỦA BẠN CÒN TRỐNG',
  'CAVE-IN!': 'SẬP HẦM!',
  'BAT!': 'DƠI!',
  'SMASH!': 'ĐẬP VỠ!',
  'ZAP!': 'HÚT!',
  'QUAKE!': 'ĐỘNG ĐẤT!',
  'MIRROR!': 'GƯƠNG!',
  'SAFE!': 'AN TOÀN!',
  'STRUCK GOLD!': 'TRÚNG MÁNH!',
};

const FUSE_LEVEL: Record<string, string> = { CALM: 'ÊM', WARM: 'ẤM', HOT: 'NÓNG', CRITICAL: 'NGUY KỊCH' };

type Rule = [RegExp, (m: RegExpExecArray) => string];
const r = (src: string, fn: (m: RegExpExecArray) => string): Rule => [new RegExp(`^${src}$`, 'i'), fn];

const CANVAS_PATTERNS: Rule[] = [
  r('(\\d+) cards?', (m) => `${m[1]} lá`),
  r('DRAW (\\d+)', (m) => `RÚT ${m[1]}`),
  r('DECK (\\d+)', (m) => `BỘ BÀI ${m[1]}`),
  r('BOMBS (\\d+)', (m) => `BOM ${m[1]}`),
  r('DISCARD (\\d+)', (m) => `ĐÃ BỎ ${m[1]}`),
  r('X(\\d+) TURNS', (m) => `X${m[1]} LƯỢT`),
  r('FUSE (\\d+)/(\\d+) - (\\w+)', (m) => `NGÒI NỔ ${m[1]}/${m[2]} - ${FUSE_LEVEL[m[3].toUpperCase()] ?? m[3]}`),
  r('(EMBER|MOSS|TIDE|SUN)', (m) => ccColor(m[1])),
  r('STAGE (\\d+)', (m) => `SÂN KHẤU ${m[1]}`),
  r('SET ASIDE (\\d+)', (m) => `ĐỂ RIÊNG ${m[1]}`),
  r('THEME: (\\w+)', (m) => `CHỦ ĐỀ: ${MB_NAME(m[1])}`),
  r('(.+) LEADS - NEW STAGE', (m) => `${m[1]} DẪN - VÒNG MỚI`),
  r('(.+): "(\\d+) X (\\w+)"', (m) => `${m[1] === 'You' ? 'Bạn' : m[1]}: "${m[2]} x ${MB_NAME(m[3])}"`),
  r('CRACK (\\d+)/(\\d+)', (m) => `NỨT ${m[1]}/${m[2]}`),
  r('(\\d+) PTS', (m) => `${m[1]} ĐIỂM`),
  r('YOUR CART: (\\d+) PTS', (m) => `XE CỦA BẠN: ${m[1]} ĐIỂM`),
  r("(.+)'S CART: (\\d+) PTS", (m) => `XE CỦA ${m[1]}: ${m[2]} ĐIỂM`),
  r('CAVE-IN (\\d+)%', (m) => `SẬP HẦM ${m[1]}%`),
  r('CAVE-IN (\\d+)% - ROPE X(\\d+)', (m) => `SẬP HẦM ${m[1]}% - DÂY X${m[2]}`),
  r('\\+(\\d+) LUCK', (m) => `+${m[1]} MAY MẮN`),
];

/** returns the Vietnamese label, or null if there is no rule for it */
export function canvasVi(str: string): string | null {
  const exact = CANVAS_EXACT[str.toUpperCase()];
  if (exact) return exact;
  for (const [re, fn] of CANVAS_PATTERNS) {
    const m = re.exec(str);
    if (m) return fn(m);
  }
  return null;
}
