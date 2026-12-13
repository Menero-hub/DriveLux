export const heroSettings = Object.freeze({
    interval: 5000,
    transitionDuration: 760,
    maxPointerX: 18,
    maxPointerY: 10,
    maxScrollOffset: 78
});
export const heroSlides = [
    {
        id: 'signature',
        theme: 'signature',
        label: 'Trải nghiệm',
        eyebrow: 'KHÁM PHÁ THEO CÁCH CỦA BẠN',
        title: ['Mỗi hành trình,', 'một trải nghiệm', 'đáng nhớ.'],
        description: 'Tìm chiếc xe hoàn hảo cho mọi kế hoạch. Lựa chọn linh hoạt, chi phí rõ ràng, tự do tận hưởng từng cung đường.',
        image: '/picture/branding/hero.webp',
        imageAlt: 'Xe SUV màu trắng trước kiến trúc hiện đại',
        imageWidth: 1728,
        imageHeight: 864,
        cta: 'Khám phá bộ sưu tập',
        href: '/cars',
        caption: 'HÀNH TRÌNH CỦA RIÊNG BẠN'
    },
    {
        id: 'escape',
        theme: 'escape',
        label: 'Khám phá',
        eyebrow: 'THÊM MỘT CUNG ĐƯỜNG, THÊM MỘT CÂU CHUYỆN',
        title: ['Rời phố quen,', 'chạm miền mới.', 'Tự do lên đường.'],
        description: 'Đổi nhịp cuối tuần bằng một hành trình khác biệt. Chọn chiếc xe yêu thích và để những cung đường mới dẫn lối.',
        image: '/picture/cars/bmw-320i/rear.webp',
        imageAlt: 'BMW 320i màu đen trên cung đường giữa núi rừng',
        imageWidth: 1648,
        imageHeight: 928,
        cta: 'Tìm xe cho chuyến đi',
        href: '/cars',
        caption: 'ĐỂ TỰ DO DẪN LỐI'
    },
    {
        id: 'together',
        theme: 'together',
        label: 'Gắn kết',
        eyebrow: 'CHUYẾN ĐI ĐẸP HƠN KHI CÓ NHAU',
        title: ['Đi cùng nhau,', 'lưu giữ những', 'khoảnh khắc.'],
        description: 'Một chiếc xe rộng rãi, một lịch trình thật riêng. Dành thêm không gian cho gia đình và những người thương yêu.',
        image: '/picture/cars/kia-carnival/three-quarter.webp',
        imageAlt: 'Kia Carnival màu trắng nhìn từ góc chéo phía trước',
        imageWidth: 1648,
        imageHeight: 928,
        cta: 'Chọn xe cho gia đình',
        href: '/cars?category=7%20ch%E1%BB%97',
        caption: 'ĐI XA HƠN, GẦN NHAU HƠN'
    }
];
