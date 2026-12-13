export async function api(path, options = {}) {
    const config = {
        credentials: 'same-origin', ...options, headers: {
            ...(options.body ? {
                'Content-Type': 'application/json'
            } : {}), ...(options.headers || {})
        }
    };
    let response;
    try {
        response = await fetch(path, config);
    }
    catch {
        throw new Error('Không kết nối được máy chủ. Kiểm tra ứng dụng đang chạy.');
    }
    let data;
    try {
        data = await response.json();
    }
    catch {
        throw new Error('Phản hồi từ máy chủ không hợp lệ');
    }
    if (!response.ok)
        throw new Error(data.error || 'Không thể hoàn thành yêu cầu');
    return data;
}
export const post = (path, data) => api(path, {
    method: 'POST', body: JSON.stringify(data)
});
