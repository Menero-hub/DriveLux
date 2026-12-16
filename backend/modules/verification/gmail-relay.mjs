// Sends and verifies real 6-digit Gmail OTP codes through an HTTPS Google Apps Script Web App relay.
// Works identically in both Node.js (server/Docker) and browser SQLite-WASM (GitHub Pages) without exposing Gmail credentials.
const relayUrl = () => String(process.env.GMAIL_VERIFIER_URL || '').trim();

export const relayConfigured = () => Boolean(relayUrl());

async function callRelay(payload) {
    const url = relayUrl();
    if (!url) throw new Error('GMAIL_VERIFIER_URL chưa được cấu hình');
    const response = await globalThis.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
    });
    let data = null;
    try {
        data = await response.json();
    } catch {
        throw new Error('Phản hồi dịch vụ xác minh Gmail không hợp lệ');
    }
    if (!response.ok) throw new Error(data?.error || `HTTP ${response.status}`);
    return data;
}

export async function relaySendOtp({ email, fullName }) {
    const data = await callRelay({ action: 'send', email, fullName });
    if (!data?.ok || !data?.token) throw new Error(data?.error || 'Không gửi được email xác minh');
    return String(data.token);
}

export async function relayVerifyOtp({ email, token, code }) {
    return await callRelay({ action: 'verify', email, token, code });
}
