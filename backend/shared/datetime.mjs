export const nowISO = () => new Date().toISOString();
export const plusMinutes = n => new Date(Date.now() + n * 60000).toISOString();
