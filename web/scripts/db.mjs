// Локальный PostgreSQL 17 без Docker: npm-пакет embedded-postgres.
// Данные лежат в %LOCALAPPDATA%\nuks-digital\pgdata17 (ASCII-путь вне OneDrive).
// Запуск: pnpm db:start (держит процесс; Ctrl+C — остановка).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const base = process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share");
const databaseDir = process.env.NUKS_PGDATA || path.join(base, "nuks-digital", "pgdata17");
const port = Number(process.env.NUKS_PGPORT || 54329);
const databases = ["nuks_dev", "nuks_test", "nuks_e2e"];

const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
});

const initialized = fs.existsSync(path.join(databaseDir, "PG_VERSION"));
if (!initialized) {
  fs.mkdirSync(path.dirname(databaseDir), { recursive: true });
  console.log(`[db] initdb → ${databaseDir}`);
  await pg.initialise();
}

// Остатки после жёсткой остановки
const pidFile = path.join(databaseDir, "postmaster.pid");
if (fs.existsSync(pidFile)) {
  try {
    const pid = Number(fs.readFileSync(pidFile, "utf8").split(/\r?\n/)[0]);
    process.kill(pid, 0);
    console.log(`[db] already running (pid ${pid}) on port ${port}`);
    process.exit(0);
  } catch {
    fs.rmSync(pidFile, { force: true });
  }
}

await pg.start();
for (const name of databases) {
  try {
    await pg.createDatabase(name);
    console.log(`[db] created database ${name}`);
  } catch {
    // уже существует
  }
}
console.log(`[db] PostgreSQL ready on postgresql://postgres:postgres@localhost:${port}/nuks_dev`);

const stop = async () => {
  await pg.stop().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
