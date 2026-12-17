export class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, msg) => { throw new HttpError(status, msg); };
export const send = (res, status, data) => {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(data));
    return true;
};
export async function body(req) {
    let chunks = [], size = 0;
    for await (const c of req) {
        size += c.length;
        if (size > 1500000)
            fail(413, 'Dữ liệu quá lớn');
        chunks.push(c);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    }
    catch {
        fail(400, 'JSON không hợp lệ');
    }
}
