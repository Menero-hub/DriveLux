import { prepareFixture } from './database.mjs';
if (process.env.NODE_ENV !== 'test' || !process.argv[2]) throw new Error('Test-only fixture requires NODE_ENV=test and a temporary DB path');
prepareFixture(process.argv[2]);
