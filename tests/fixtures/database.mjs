import { createDatabase as createAppDatabase } from '../../backend/database/index.mjs';
import { seedTestData } from './seed.mjs';
export function createDatabase(file) { return createAppDatabase(file, { initialize: seedTestData }); }
export function prepareFixture(file) { createDatabase(file).close(); }
