export const timingLabel = value => ({BEFORE_PICKUP:'Trước khi nhận xe',AT_PICKUP:'Khi nhận xe'}[value] || 'Chưa chọn');
export const methodLabel = value => ({CASH:'Tiền mặt',BANK_TRANSFER:'Chuyển khoản'}[value] || 'Chưa chọn');
export const paymentStatusLabel = value => ({UNPAID:'Chưa thanh toán',AWAITING_CONFIRMATION:'Chờ xác nhận nhận tiền',PAID:'Đã thanh toán'}[value] || 'Chưa thanh toán');
