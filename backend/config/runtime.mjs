export const isProduction = process.env.NODE_ENV === 'production';
export const demoPayments = !isProduction && process.env.ENABLE_DEMO_PAYMENTS !== 'false';
export const demoLogin = false;
export const demoAdminRegistration = false;
export const port = Number(process.env.PORT || 3000);
export const DAY = 86400000;
export const activeStatuses = [
    'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED', 'ACTIVE', 'RETURN_PENDING', 'DISPUTED'
];
