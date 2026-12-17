// Rule-based assistant for common questions. Answers instantly; anything else goes to a staff member.
const normalize = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const STAFF_HANDOFF = 'Mình đã chuyển tin nhắn tới nhân viên chăm sóc khách hàng. Nhân viên sẽ trả lời ngay trong khung chat này (8:00–22:00 hằng ngày).';
export const GUEST_HANDOFF = 'Vui lòng đăng nhập để trò chuyện trực tiếp với nhân viên chăm sóc khách hàng. Bạn vẫn có thể chọn các câu hỏi nhanh bên dưới.';
const answers = [
    { keys: ['nhan vien', 'tu van vien', 'nguoi that', 'ho tro truc tiep'], handoff: true },
    { keys: ['huy', 'hoan tien', 'hoan coc', 'refund'], text: 'Chính sách hủy chuyến: hủy trước giờ nhận xe hơn 72 giờ được hoàn 100% tiền thuê và phí; từ 24 đến 72 giờ hoàn 50%; dưới 24 giờ không hoàn tiền thuê. Tiền cọc luôn được hoàn đầy đủ nếu chuyến bị hủy trước khi nhận xe. Bạn hủy chuyến trong mục Chuyến đi của tôi.' },
    { keys: ['giay to', 'gplx', 'bang lai', 'giay phep', 'cccd', 'can cuoc', 'xac minh'], text: 'Giấy tờ cần chuẩn bị: giấy phép lái xe hạng B còn hạn và CCCD/VNeID của người lái. Tài khoản cần được xác minh giấy phép lái xe trước khi đặt xe; chủ xe sẽ đối chiếu bản gốc khi giao xe.' },
    { keys: ['thanh toan', 'chuyen khoan', 'qr', 'tien mat', 'tra tien', 'coc'], text: 'Bạn có thể thanh toán trước khi nhận xe hoặc khi nhận xe, bằng tiền mặt hoặc chuyển khoản. Khi chọn chuyển khoản, website hiện mã VietQR MBBank: quét mã, nhập đúng số tiền và nội dung là mã chuyến, rồi bấm "Tôi đã chuyển khoản". Chuyến được xác nhận sau khi đối soát.' },
    { keys: ['san bay', 'noi bai', 'tan son nhat', 'giao xe', 'nhan xe o dau', 'dia diem'], text: 'Bạn có thể tự đến nhận xe tại địa điểm của chủ xe, chọn giao tận nơi, hoặc nhận xe tại sân bay Nội Bài, Tân Sơn Nhất, Đà Nẵng (với xe có hỗ trợ). Phí giao xe hiển thị rõ trong báo giá trước khi đặt.' },
    { keys: ['chu xe', 'cho thue xe', 'dang xe', 'ky gui'], text: 'Muốn cho thuê xe, bạn vào mục Dành cho chủ xe, đăng ký hồ sơ rồi đăng xe với giá, tiền cọc, hạn bảo hiểm và đăng kiểm. Xe được quản trị viên duyệt trước khi hiển thị.' },
    { keys: ['gia', 'bao nhieu', 'phi', 'chi phi'], text: 'Giá thuê theo ngày hiển thị trên từng xe (cuối tuần có thể khác). Báo giá khi đặt tách riêng tiền thuê, phí dịch vụ, bảo hiểm, phí giao xe và tiền cọc, nên bạn biết chính xác tổng tiền trước khi gửi yêu cầu.' },
    { keys: ['thue xe', 'dat xe', 'cach thue', 'quy trinh', 'cach dat'], text: 'Thuê xe chỉ với 4 bước: 1) chọn xe và thời gian ở mục Khám phá xe; 2) bấm Đặt xe, hệ thống xác minh giấy phép lái xe và gửi yêu cầu; 3) chủ xe chấp nhận, bạn chọn cách thanh toán; 4) nhận xe, kiểm tra tình trạng và lên đường.' },
    { keys: ['qua thoi gian', 'qua gio', 'tre gio', 'muon gio', 'goi ho tro', 'lien he chu xe', 'nhan xe lai'], text: 'Khách thuê được phép nhận xe trễ tối đa 30 phút sau giờ hẹn mà vẫn thanh toán và xác nhận nhận xe bình thường trên web. Khi quá thời gian nhận xe hơn 30 phút, bạn bấm nút "Gọi hỗ trợ · Chủ xe" trong Chi tiết chuyến thuê để liên lạc trực tiếp chủ xe, sau đó chủ xe có thể tự bấm "Xác nhận nhận xe lại" để kích hoạt chuyến đi.' },
    { keys: ['xin chao', 'chao', 'hello', 'hi', 'alo'], text: 'Xin chào! DriveLux có thể giúp gì cho bạn? Bạn chọn câu hỏi nhanh bên dưới hoặc nhập câu hỏi của mình nhé.' },
    { keys: ['cam on', 'thank'], text: 'Rất vui được hỗ trợ bạn. Chúc bạn có một hành trình thật vui!' }
];
export function botAnswer(text) {
    // Whole-word match on text without accents, so "giá" matches "gia" but "giao xe" does not.
    const value = ` ${normalize(text).replace(/[^a-z0-9]+/g, ' ')} `;
    return answers.find(answer => answer.keys.some(key => value.includes(` ${key} `))) || null;
}
