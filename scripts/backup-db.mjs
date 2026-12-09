// Takes a database backup now:  npm run backup
// Uses DB_* from .env; BACKUP_DIR (default ./backups) and BACKUP_KEEP_DAYS (default 14) are optional.
import dotenv from 'dotenv';
dotenv.config();
const { runBackup } = await import('../backup.js');
try {
  const r = await runBackup();
  console.log(`Saved ${r.path} (${(r.bytes / 1024).toFixed(0)} KB, ${Object.keys(r.tables).length} tables, ${r.ms} ms)`);
  if (r.removed.length) console.log(`Removed old backups: ${r.removed.join(', ')}`);
} catch (err) {
  console.error('Backup failed:', err.message);
  process.exit(1);
}
