#!/usr/bin/env node
/**
 * Removes the local SQLite file (and its WAL siblings) and any stored uploads, so the next
 * request recreates and re-seeds a clean demo database.
 *
 * Destructive by design, and deliberately refuses to run if the paths look like real data.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const database = path.resolve(
  process.env.DATABASE_PATH && process.env.DATABASE_PATH.length > 0
    ? path.join(root, process.env.DATABASE_PATH)
    : path.join(root, 'data', 'sapiens-mvp.db'),
);
const uploads = path.resolve(
  process.env.UPLOAD_DIR && process.env.UPLOAD_DIR.length > 0
    ? path.join(root, process.env.UPLOAD_DIR)
    : path.join(root, '.uploads'),
);

function guard(target, label) {
  const insideProject = target === root || target.startsWith(root + path.sep);
  const looksDemo = /sapiens-mvp\.db$/.test(target) || label === 'uploads';
  if (!insideProject || !looksDemo) {
    console.error(`Refusing to touch ${target} — it is outside the project or does not look like demo data.`);
    process.exit(1);
  }
}

guard(database, 'database');
guard(uploads, 'uploads');

let removed = 0;
for (const suffix of ['', '-wal', '-shm', '-journal']) {
  const file = database + suffix;
  if (fs.existsSync(file)) {
    fs.rmSync(file);
    removed += 1;
    console.log(`removed ${path.relative(root, file)}`);
  }
}

if (fs.existsSync(uploads)) {
  const entries = fs.readdirSync(uploads);
  for (const entry of entries) {
    fs.rmSync(path.join(uploads, entry), { force: true, recursive: true });
    removed += 1;
  }
  console.log(`cleared ${entries.length} stored upload(s)`);
}

if (removed === 0) {
  console.log('Nothing to remove — the demo database has not been created yet.');
} else {
  console.log('Done. The next request recreates and re-seeds the database.');
}
