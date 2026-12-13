import { all } from '../../database/connection.mjs';
export const settings = () => Object.fromEntries(all('SELECT key,value FROM settings').map(v => [
    v.key, Number(v.value)
]));
