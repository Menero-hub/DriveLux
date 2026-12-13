import { templateManifest } from './template-manifest.js';
const templates = new Map();
export async function loadTemplates() {
    await Promise.all(templateManifest.map(async (name) => {
        const response = await fetch('/html/' + name + '.html', {
            credentials: 'same-origin'
        });
        if (!response.ok)
            throw new Error('Không tải được mẫu giao diện: ' + name);
        templates.set(name, await response.text());
    }));
}
export function renderTemplate(name, values = {}) {
    const html = templates.get(name);
    if (html === undefined)
        throw new Error('Mẫu giao diện chưa được tải: ' + name);
    return html.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (match, key) => {
        if (!Object.hasOwn(values, key))
            throw new Error('Thiếu dữ liệu ' + key + ' trong ' + name);
        return String(values[key] ?? '');
    });
}
