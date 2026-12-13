import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createDatabase, seedIfEmpty } from './db/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const port = Number(process.env.PORT ?? 3001);
const dbPath =
  process.env.DATABASE_PATH ??
  path.resolve(__dirname, '../../data/renewflow.db');
const clientDistPath = path.resolve(__dirname, '../../client/dist');

const db = createDatabase(dbPath);
seedIfEmpty(db);

const { app } = createApp({ db, clientDistPath });

app.listen(port, () => {
  console.log(`RenewFlow server listening on http://localhost:${port}`);
  console.log(`MCP endpoint available at http://localhost:${port}/mcp`);
  console.log(`SQLite database: ${dbPath}`);
});
