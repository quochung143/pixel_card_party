/**
 * Localized game catalog text (tagline, description, rules, tutorial). Game names are
 * product names and stay as they are. English comes straight from the shared catalog.
 */
import { GAME_CATALOG, type GameId, type GameMeta } from '@pixel/shared';
import { currentLang, t } from './index';

type Section = { title: string; body: string };
interface GameText {
  tagline: string;
  description: string;
  rules: Section[];
  tutorial?: Section[];
}

const VI_GAMES: Record<GameId, GameText> = {
  'color-clash': {
    tagline: 'Khớp màu, xả hết bài, hô "Lá cuối!"',
    description:
      'Trò chơi xả bài nhịp nhanh. Đánh lá trùng màu hoặc ký hiệu với lá trên cùng, dùng lá chức năng để đảo lượt và trở thành người đầu tiên hết bài.',
    rules: [
      {
        title: 'Bộ bài',
        body: '108 lá với bốn màu (Lửa, Rêu, Sóng, Nắng): mỗi màu có một lá 0, hai lá mỗi số từ 1-9, cùng hai lá Cấm Lượt, hai lá Đảo Chiều và hai lá +2. Thêm bốn lá Lăng Kính (đổi màu) và bốn lá Lăng Kính +4.',
      },
      {
        title: 'Lượt của bạn',
        body: 'Đánh một lá trùng màu, trùng số hoặc trùng ký hiệu với lá trên cùng, hoặc bất kỳ lá Lăng Kính nào. Nếu không thể (hoặc không muốn) đánh, hãy rút một lá. Nếu lá vừa rút đánh được thì bạn có thể đánh luôn, nếu không thì mất lượt.',
      },
      {
        title: 'Lá chức năng',
        body: 'Cấm Lượt: người kế tiếp mất lượt. Đảo Chiều: đổi chiều vòng chơi (khi chỉ có 2 người thì như Cấm Lượt). +2: người kế tiếp rút hai lá và mất lượt. Lăng Kính: chọn màu tiếp theo. Lăng Kính +4: chọn màu, người kế tiếp rút bốn lá và mất lượt.',
      },
      {
        title: 'Lá cuối!',
        body: 'Khi chỉ còn một lá, bạn phải hô "Lá cuối!" (tích vào ô khi đánh lá áp chót, hoặc bấm nút ngay sau đó). Nếu bạn chưa hô, bất kỳ người chơi nào cũng có thể Bắt lỗi: bạn phải rút hai lá phạt.',
      },
      {
        title: 'Chiến thắng',
        body: 'Người đầu tiên hết bài sẽ thắng. Những người còn lại xếp hạng theo số lá còn trên tay. Khi hết chồng rút, chồng bài đã đánh (trừ lá trên cùng) sẽ được xáo lại.',
      },
      {
        title: 'Gói mở rộng',
        body: 'Chủ phòng có thể bật gói mở rộng trong luật bàn chơi. Gói Bão Tố thêm Vọng Âm (được đi thêm một lượt) và Bùng Nổ (mọi người khác rút 1). Gói Hoán Đổi thêm Lăng Kính Hoán Đổi (đổi cả tay bài với một người) và Lăng Kính Xoay Vòng (mọi tay bài chuyền sang người kế tiếp). Sau khi đổi tay bài, ai còn đúng một lá sẽ không bị bắt lỗi. Gói Hỗn Loạn thêm Xả Màu (bỏ luôn mọi lá cùng màu trên tay), Lăng Kính +2 (người kế tiếp rút 2 và mất lượt) và Lăng Kính Vòng Quay (người kế tiếp rút đến khi gặp màu đã chọn, tối đa 10 lá, rồi mất lượt).',
      },
    ],
    tutorial: [
      { title: 'Khớp lá', body: 'Lá to ở giữa là lá trên cùng. Bấm vào lá đang phát sáng trên tay bạn có cùng màu hoặc ký hiệu.' },
      { title: 'Bí bài?', body: 'Bấm RÚT để lấy một lá. Nếu lá đó hợp thì bạn có thể đánh ngay.' },
      { title: 'Lá Lăng Kính', body: 'Lá Lăng Kính đánh được lên mọi lá. Sau khi đánh, hãy chọn màu mà người kế tiếp phải theo.' },
      { title: 'Còn một lá!', body: 'Tích "Lá cuối!" khi đánh xuống còn một lá - nếu không sẽ bị bắt lỗi và rút hai lá.' },
    ],
  },
  'fuse-frenzy': {
    tagline: 'Rút bài cẩn thận. Ngòi nổ đang cháy.',
    description:
      'Trò chơi sinh tồn. Bom ẩn trong chồng bài và Thanh Ngòi Nổ cứ nóng dần. Né, nhìn trộm, xáo bài và đẩy nguy hiểm sang người khác - người sống sót cuối cùng sẽ thắng.',
    rules: [
      {
        title: 'Chuẩn bị',
        body: 'Mỗi người bắt đầu với một Bình Cứu Hỏa và 7 lá ngẫu nhiên. Bộ bài chứa (số người - 1) quả Bom Pixel, vài Bình Cứu Hỏa dự phòng và các lá hành động.',
      },
      {
        title: 'Lượt của bạn',
        body: 'Đánh bao nhiêu lá tùy thích, rồi kết thúc lượt bằng cách rút lá trên cùng. Rút trúng Bom Pixel mà không có Bình Cứu Hỏa là bị loại. Nếu có, bạn dùng nó và bí mật giấu quả bom lại vào bất kỳ vị trí nào trong bộ bài.',
      },
      {
        title: 'Lá hành động',
        body: 'Né: kết thúc lượt mà không rút. Khoai Nóng: kết thúc lượt mà không rút; người kế tiếp phải đi 2 lượt (cộng dồn). Xáo Bài: xáo bộ bài. Nhìn Trộm: bí mật xem 3 lá trên cùng. Rút Đáy: kết thúc lượt bằng cách rút lá dưới đáy. Làm Mát: giảm Thanh Ngòi Nổ đi 3.',
      },
      {
        title: 'Combo phế liệu',
        body: 'Lá Phế Liệu (Bánh Răng, Lò Xo, Dây Điện, Bu Lông, Pin) đánh riêng thì vô dụng. Đánh một đôi giống nhau để cướp ngẫu nhiên một lá của người khác. Đánh bộ ba để gọi tên một lá - nếu người đó có, họ phải đưa cho bạn.',
      },
      {
        title: 'Thanh Ngòi Nổ',
        body: 'Thanh (0-10) tăng 1 mỗi khi có người rút bài và tăng 2 với mỗi lá Khoai Nóng. Ở mức NÓNG (7+), bom gỡ được phải giấu vào nửa trên của bộ bài. Khi đạt 10, ngòi BÙNG CHÁY: mọi quả bom trong bộ bài nhảy lên nửa trên, rồi thanh giảm về 4. Dùng Làm Mát để kiểm soát.',
      },
      { title: 'Chiến thắng', body: 'Người cuối cùng chưa nổ tung sẽ thắng. Người bị loại xếp hạng theo thứ tự bị loại.' },
      {
        title: 'Gói mở rộng',
        body: 'Chủ phòng có thể bật gói mở rộng trong luật bàn chơi. Gói Thùng Thuốc Súng thêm Khoai Ném Trúng (chọn người phải đi 2 lượt) và Đảo Đầu Đuôi (đổi lá trên cùng với lá dưới cùng của bộ bài). Gói Hộp Đồ Nghề thêm Móc Túi (lấy ngẫu nhiên một lá của một người) và Máy Dò (bí mật đếm số bom trong 5 lá trên cùng). Gói Chập Mạch thêm Dừng Hẳn (kết thúc lượt và mọi lượt còn nợ), Quay Đầu (đảo chiều vòng chơi và kết thúc lượt) và Đèn Pha (cả bàn cùng thấy 3 lá trên cùng). Gói Phá Hoại thêm Mất Điện (một người không được đánh bài ở lượt kế tiếp), Vung Vãi (một người bỏ 2 lá ngẫu nhiên), Đèn Rọi (lộ một lá ngẫu nhiên trên tay một người) và Gom Bom (mọi quả bom lên đầu bộ bài, rồi kết thúc lượt). Gói Bãi Phế Liệu thêm Nối Lại (sắp lại 3 lá trên cùng), Lượm Lặt (lấy một lá trong 5 lá trên cùng), Tái Chế (mỗi người trộn một lá ngẫu nhiên vào lại bộ bài), Đồ Bỏ (Phế Liệu đa năng) và Lõi Bất Ổn (rút lúc úp thì đặt lại để ngửa; rút lúc ngửa thì bị loại). Gói Đếm Ngược thêm Bom Hẹn Giờ (đếm ngược trước mặt bạn và nổ sau 3 lần rút tiếp theo, trừ khi bạn có Kìm Cắt Dây), Kìm Cắt Dây (gỡ Bom Hẹn Giờ hoặc cứu bạn khỏi Bom Pixel), Bắt Chước (sao chép lá chức năng vừa được đánh) và Kẹt Máy (một lá ngẫu nhiên của một người không được đánh ra hay dùng gỡ bom đến hết lượt kế tiếp của họ). Gói Liều Mạng thêm Áo Chống Nổ (giữ quả bom vừa rút trước mặt; mất áo thì bom nổ), Bịt Mắt (một người không thấy bài trên tay cho đến khi rút được lá an toàn, chỉ có thể đánh bừa), Dồn Dập (người kế tiếp phải đi số lượt bạn còn nợ + 3) và Tăng Ca (tự đi thêm 2 lượt, ngòi nổ hạ 2).',
      },
    ],
  },
  'mask-and-bluff': {
    tagline: 'Mỗi chiếc mặt nạ giấu một lời nói dối. Hoặc không.',
    description:
      'Trò chơi lừa gạt nguyên bản. Úp mặt nạ xuống và tuyên bố chúng hợp với chủ đề sân khấu. Người kế tiếp có thể tin bạn - hoặc lật tẩy. Lật tẩy sai sẽ làm nứt mặt nạ của chính mình.',
    rules: [
      {
        title: 'Lá bài',
        body: '40 lá: mỗi loại 9 lá mặt nạ Cáo, Cú, Gấu và Ếch, cùng 4 lá Hề được tính là bất kỳ mặt nạ nào. Toàn bộ bài được chia hết; những lá dư được để riêng, úp xuống.',
      },
      {
        title: 'Sân khấu',
        body: 'Người dẫn lượt chọn một chủ đề (Cáo, Cú, Gấu hoặc Ếch) và úp 1-3 lá, tuyên bố tất cả đều hợp chủ đề. Sau đó lượt đi vòng quanh bàn.',
      },
      {
        title: 'Phản hồi',
        body: 'Chỉ người kế tiếp được phản hồi lời tuyên bố: LẬT TẨY, hoặc chấp nhận bằng cách đặt thêm 1-3 lá của mình (cùng chủ đề) hay BỎ LƯỢT.',
      },
      {
        title: 'Lật tẩy',
        body: 'Các lá bị nghi ngờ được lật lên. Nếu bị bắt quả tang nói dối: người nói dối phải nhận cả chồng bài trên sân khấu. Nếu lời tuyên bố là thật: người lật tẩy nhận chồng bài VÀ bị thêm một vết Nứt. Người thắng trong lần lật tẩy sẽ dẫn lượt tiếp theo.',
      },
      {
        title: 'Vết nứt',
        body: 'Người chơi có 3 vết Nứt sẽ bị loại - bài trên tay được để riêng. Hãy nói dối táo bạo, nhưng lật tẩy khôn ngoan.',
      },
      {
        title: 'Dọn sân khấu',
        body: 'Nếu sau một lượt đặt bài mà mọi người khác đều bỏ lượt, chồng bài được để riêng (úp xuống) và người đặt bài cuối cùng dẫn lượt mới.',
      },
      {
        title: 'Chiến thắng',
        body: 'Hết bài trên tay và lời tuyên bố cuối cùng của bạn được chấp nhận (hoặc được chứng minh là thật) thì bạn thắng. Nếu chỉ còn một người chưa bị loại, người đó thắng. Những người khác xếp hạng theo số lá ít nhất, rồi đến số vết nứt ít nhất.',
      },
      {
        title: 'Gói mở rộng',
        body: 'Chủ phòng có thể bật gói mở rộng trong luật bàn chơi. Gói Vũ Hội thêm chủ đề thứ năm là Mèo và lá Kịch Câm: lá đa năng, khi bị lật trong lần lật tẩy thì chủ bài được hàn lại một vết nứt. Gói Tiệm Mặt Nạ thêm Vương Miện: lá đa năng, khiến lần lật tẩy sai mất 2 vết nứt; và Mạng Che: không khớp chủ đề nào, nhưng ai lật được nó cũng bị nứt một vết.',
      },
    ],
  },
  'lucky-dig': {
    tagline: 'Thêm một lá nữa thôi... có sao đâu?',
    description:
      'Trò chơi "liều ăn nhiều" nguyên bản. Đào từng lá kho báu vào xe goòng và cất vào kho bất cứ lúc nào. Nhưng đào trúng loại đã có trên xe thì hầm sập: mất trắng cả xe.',
    rules: [
      {
        title: 'Lá bài',
        body: '42 lá gồm 7 loại, mỗi loại 6 lá: Vàng (3-8 điểm), cùng Đèn Mỏ, Dây Thừng, Dơi, Cuốc Chim, Nam Châm và Pha Lê (1-6 điểm). Phần lớn các loại có hiệu ứng kích hoạt ngay khi bạn đào được.',
      },
      {
        title: 'Lượt của bạn',
        body: 'ĐÀO: lật lá trên cùng của chồng bài vào xe goòng và áp dụng hiệu ứng của nó. Sau đó đào tiếp, hoặc CẤT KHO: chuyển mọi lá trên xe vào kho của bạn, nơi chúng được an toàn.',
      },
      {
        title: 'Sập hầm!',
        body: 'Nếu bạn đào được một lá cùng loại với lá đã có trên xe, hầm sập: mọi lá trên xe bị bỏ đi và lượt của bạn kết thúc. Mỗi Dây Thừng trên xe cứu bạn khỏi một lần sập hầm.',
      },
      {
        title: 'Hiệu ứng',
        body: 'Đèn Mỏ: bí mật xem trước lá kế tiếp. Dây Thừng: chặn một lần sập hầm trong lượt này. Dơi: bạn phải đào thêm một lá ngay lập tức. Cuốc Chim: lá trên cùng của chồng bài bị đập bỏ. Nam Châm: hút ngẫu nhiên một lá từ chồng bài bỏ lên xe (không kích hoạt hiệu ứng, nhưng có thể làm sập hầm). Vàng và Pha Lê không có hiệu ứng.',
      },
      {
        title: 'Tính điểm và kết thúc',
        body: 'Điểm của bạn là tổng giá trị các lá trong kho; Pha Lê được nhân đôi. Khi chồng bài hết, ván kết thúc: xe goòng của lượt đang chơi được cất kho và người nhiều điểm nhất thắng.',
      },
      {
        title: 'Xác suất',
        body: 'Mọi lá ngoài chồng bài đều lật ngửa, nên bàn chơi luôn cho biết còn bao nhiêu lá mỗi loại trong chồng bài và khả năng sập hầm của bạn.',
      },
      {
        title: 'Gói mở rộng',
        body: 'Chủ phòng có thể bật gói mở rộng trong luật bàn chơi. Gói Mạch Sâu thêm Động Đất (mọi người khác mất lá giá trị nhất trong kho) và Gương (sao chép hiệu ứng của lá ngay trước nó). Gói Bùa May Mắn thêm Cỏ Bốn Lá (điểm thưởng khi cất kho) và Bùa Hộ Mệnh (vào thẳng kho, luôn an toàn). Gói Tranh Mỏ thêm Móc Kéo (kéo lá giá trị nhất từ kho của người dẫn đầu vào xe của bạn), Rương Báu và Chìa Khóa (cất cả hai trong cùng một xe để lấy thêm 1 lá ngẫu nhiên từ chồng bỏ cho mỗi lá trên xe).',
      },
    ],
    tutorial: [
      { title: 'Đào', body: 'Bấm ĐÀO (hoặc bấm vào chồng bài) để lật một lá vào xe goòng.' },
      { title: 'Để ý xe goòng', body: 'Mỗi loại chỉ được có một lá trên xe. Lá thứ hai cùng loại làm sập hầm và bạn mất cả xe.' },
      { title: 'Cất kho', body: 'Bấm CẤT KHO để giữ mọi lá trên xe. Bàn chơi hiện khả năng sập hầm nếu bạn đào tiếp.' },
    ],
  },
  'night-thief': {
    tagline: 'Có kẻ đang nói dối ở bàn này. Tìm ra hắn trước bình minh.',
    description:
      'Trò chơi suy luận ẩn vai nguyên bản. Một kẻ trộm trà trộn giữa dân làng và đã dùng một món đồ của chính mình để gây án. Lần theo manh mối, điều tra lẫn nhau, tranh luận trong khung chat và bỏ phiếu bắt thủ phạm trước khi đêm thứ ba kết thúc.',
    rules: [
      {
        title: 'Vai trò và đồ vật',
        body: 'Mỗi người nhận một vai bí mật: một Kẻ Trộm (thêm một Đồng Bọn khi có 7-8 người; hai kẻ này biết nhau), những người còn lại là Dân Làng. Mỗi người cũng có ba món đồ lật ngửa. Mỗi món có một màu (đỏ, xanh dương, xanh lá, vàng), một chất liệu (kim loại, vải, gỗ) và một kích cỡ (nhỏ, lớn).',
      },
      {
        title: 'Vụ trộm',
        body: 'Trước đêm đầu tiên, Kẻ Trộm bí mật chọn một trong ba món đồ của mình làm tang vật. Dân làng thắng khi bắt được mọi kẻ trộm; phe trộm thắng nếu vẫn còn tự do sau ba đêm, hoặc khi số kẻ trộm bằng số dân làng còn lại.',
      },
      {
        title: 'Manh mối',
        body: 'Ở đêm 1 và đêm 2, Kẻ Trộm được đưa ra hai loại manh mối (màu, chất liệu hoặc kích cỡ) và phải công bố một loại, đúng sự thật, về tang vật. Đêm thứ ba không có manh mối.',
      },
      {
        title: 'Điều tra',
        body: 'Mỗi đêm, mỗi người bí mật điều tra một người khác và biết được một món đồ của họ KHÔNG phải tang vật. Chỉ mình bạn thấy kết quả: hãy chia sẻ trong khung chat hoặc giữ kín. Phe trộm cũng điều tra, và có thể nói dối về điều mình tìm thấy.',
      },
      {
        title: 'Bỏ phiếu',
        body: 'Sau đó mọi người bỏ phiếu bắt một người, hoặc không bắt ai. Ai nhận hơn một nửa số phiếu sẽ bị bắt và lộ vai trò; người bị bắt bị loại. Hãy bàn bạc trong khung chat trước khi hết giờ bỏ phiếu.',
      },
      {
        title: 'Gói mở rộng',
        body: 'Gói Canh Đêm thêm Người Gác Đêm: một dân làng, một lần mỗi ván, biết được một người có phải kẻ trộm hay không. Gói Mánh Khóe cho Kẻ Trộm một Bom Khói (hủy manh mối của một đêm) và một lần Giả Dạng (đổi tang vật sang một món đồ khác của mình vẫn khớp mọi manh mối: kết quả điều tra trước đó có thể thành sai).',
      },
    ],
    tutorial: [
      { title: 'Vai của bạn', body: 'Lá vai trò của bạn nằm cạnh các món đồ ở dưới cùng. Giữ bí mật nhé!' },
      { title: 'Manh mối', body: 'Manh mối về tang vật hiện ở giữa bàn. Món đồ nào khớp với tất cả manh mối sẽ phát sáng.' },
      { title: 'Điều tra và bỏ phiếu', body: 'Bấm vào một người để điều tra, rồi bàn bạc trong khung chat và bỏ phiếu bắt kẻ trộm.' },
    ],
  },
  punchline: {
    tagline: 'Điền vào chỗ trống. Làm cả bàn bật cười.',
    description:
      'Trò chơi party điền vào chỗ trống nguyên bản. Mọi người cùng trả lời một thẻ chủ đề bằng thẻ trả lời trên tay, các câu trả lời được hiện ẩn danh và cả bàn bỏ phiếu cho câu hài nhất. Mỗi phiếu là một điểm cho tác giả. Thẻ bài bằng tiếng Việt.',
    rules: [
      {
        title: 'Trả lời chủ đề',
        body: 'Mỗi người cầm 7 thẻ trả lời. Mỗi vòng lật một thẻ chủ đề có chỗ trống (____). Chọn thẻ trả lời hợp nhất và nộp úp. Chủ đề có hai chỗ trống thì nộp hai thẻ, theo thứ tự. Hết mỗi vòng bạn được rút lại cho đủ 7 thẻ.',
      },
      {
        title: 'Bỏ phiếu',
        body: 'Khi mọi người đã trả lời (hoặc hết giờ), các câu trả lời được xáo trộn và hiện ra không kèm tên. Mỗi người bỏ phiếu cho câu mình thích nhất. Bạn không được bầu cho câu của chính mình, và mỗi vòng chỉ được bầu một lần.',
      },
      {
        title: 'Tính điểm',
        body: 'Mỗi phiếu là 1 điểm cho tác giả câu trả lời đó. Khi đóng phiếu, tác giả, số phiếu và bảng điểm mới được công bố. Các câu hòa phiếu giữ nguyên số phiếu thật, không cộng thưởng. Vòng có ít hơn hai câu trả lời sẽ bị hủy và không tính điểm.',
      },
      {
        title: 'Chiến thắng',
        body: 'Sau vòng cuối, người nhiều điểm nhất thắng. Những người bằng điểm thì đồng hạng.',
      },
    ],
    tutorial: [
      {
        title: 'Bài trên tay',
        body: 'Thẻ trả lời của bạn nằm ở dưới cùng. Bấm một thẻ (hoặc hai thẻ nếu chủ đề có hai chỗ trống), rồi nhấn Nộp.',
      },
      { title: 'Bỏ phiếu', body: 'Bấm vào câu trả lời hài nhất ở giữa bàn. Câu của bạn được đánh dấu và không bấm được.' },
    ],
  },
  'hells-drink': {
    tagline: 'Chọn một ly. Cầu cho nó là số 1.',
    description:
      'Trò chơi sinh tồn party nguyên bản trong một quán rượu dưới lòng đất. Mỗi lượt bạn được rót 3-6 ly với độ mạnh ẩn và phải uống một ly: độ mạnh chính là sát thương bạn nhận. Chọn vai trò, dùng lá hành động để soi, đổi, tráo, làm giả và đầu độc các ly, vượt qua sự kiện mỗi vòng, và là người (hoặc đội) trụ lại cuối cùng. Mọi chỉ số đồ uống đều là giả tưởng trong game.',
    rules: [
      {
        title: 'Vai trò',
        body: 'Mọi người bắt đầu với 30 HP và bí mật chọn một trong 10 vai trò (được trùng nhau). Mỗi vai có một nội tại và một hoặc hai kỹ năng kích hoạt, hồi chiêu tính theo lượt của chính bạn. Vai trò được công bố khi trận đấu bắt đầu.',
      },
      {
        title: 'Các ly',
        body: 'Đến lượt bạn, 3-6 ly được rót ra. Mỗi ly có độ mạnh ẩn: 1 (40%), 5 (30%), 9 (20%) hoặc 10 (10%). Uống một ly gây sát thương bằng độ mạnh của nó. Về 0 HP là bị hạ gục.',
      },
      {
        title: 'Lúc pha',
        body: 'Trong lúc ly của bạn đang pha, mỗi người chơi khác được một lượt hành động: một lá bài, một kỹ năng vai trò, hoặc bỏ lượt. Thay đổi họ làm để lại dấu trên ly, trừ khi là bí mật (Công Thức Độc, lần đổi đầu tiên mỗi vòng của Ảo Thuật Gia).',
      },
      {
        title: 'Lượt của bạn',
        body: 'Hết lúc pha, bạn được dùng bao nhiêu bài và kỹ năng tùy thích, rồi uống một ly. Sát thương được tính, sau đó mọi ly của lượt rót được lật ra. Hết giờ thì một ly ngẫu nhiên được uống thay bạn.',
      },
      {
        title: 'Lá hành động',
        body: 'Mỗi người bắt đầu với 1 lá, rút 1 lá đầu mỗi vòng, và có 50% cơ hội rút 1 lá đầu lượt của mình. Bạn giữ tối đa 4 lá (Cao Thủ Bài: 5); Nhà Tiên Tri không bao giờ nhận bài. 24 lá với bốn độ hiếm: thông tin, đổi ly, khống chế người chơi và phòng thủ.',
      },
      {
        title: 'Cấm, bẫy và thách đấu',
        body: 'Khi một lá gây hại nhắm vào bạn hoặc ly của bạn và bạn đang cầm lá Cấm, bạn có vài giây để hủy nó (không thể Cấm một lá Cấm). Phản Chiếu, Phản Đòn và Hơi Thở Cuối là bẫy bí mật. Thách Đấu bắt hai người mỗi người uống một trong 3 ly bí mật; ai chịu nhiều sát thương hơn mất thêm 3 HP.',
      },
      {
        title: 'Vòng và sự kiện',
        body: 'Một vòng kết thúc khi mọi người còn sống đều đã có lượt. Nếu bật sự kiện, mỗi vòng bắt đầu bằng một trong 12 sự kiện: Sương Mù Địa Ngục, Địa Ngục Nhân Đôi, Bàn Được Ban Phước, Khan Hiếm Bài, Vòng Hỗn Loạn, Bàn Bị Nguyền, Lòng Thương Xót, Vòng Im Lặng, Lễ Hội Bài, Ly Bí Ẩn, Bão Ly hoặc Hỗn Hợp Bất Ổn.',
      },
      {
        title: 'Chiến thắng',
        body: 'Sinh tồn cá nhân: người trụ lại cuối cùng thắng. Đấu đội: chia 1v1, 1v2, 2v2 hoặc 2v3; đội ít người được thưởng (5 HP hoặc một lá Khiên). Đồng đội có thể che chắn, hồi máu và đưa bài cho nhau. Đội cuối cùng còn người đứng vững sẽ thắng.',
      },
    ],
    tutorial: [
      { title: 'Chọn vai', body: 'Chọn một trong 10 vai trò khi bắt đầu. Bấm vào từng vai để đọc nội tại và kỹ năng.' },
      {
        title: 'Lúc pha',
        body: 'Ở lượt người khác, bạn có một lượt hành động trong lúc ly của họ đang pha: đánh bài, dùng kỹ năng lên ly của họ, hoặc bỏ lượt.',
      },
      {
        title: 'Uống',
        body: 'Đến lượt bạn, bấm một lá bài hoặc kỹ năng, chọn mục tiêu trên bàn, rồi chọn một ly và bấm UỐNG. Những số bạn đã soi được hiện trên ly.',
      },
    ],
  },
};

export function gameText(id: GameId): GameText {
  if (currentLang() === 'vi') return VI_GAMES[id];
  const g = GAME_CATALOG[id];
  return { tagline: g.tagline, description: g.description, rules: g.rules, tutorial: g.tutorial };
}

/** "2-6 players" */
export function playersLabel(g: GameMeta) {
  const range = g.minPlayers === g.maxPlayers ? String(g.minPlayers) : `${g.minPlayers}-${g.maxPlayers}`;
  return t('{n} players', { n: range });
}
