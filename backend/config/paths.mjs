import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const frontendDir = join(projectRoot, 'frontend');
export const htmlEntry = join(frontendDir, 'html/index.html');
export const databasePath = process.env.DB_PATH === ':memory:' ? ':memory:' : process.env.DB_PATH ? resolve(projectRoot, process.env.DB_PATH) : join(projectRoot, 'data/drivelux.sqlite');
