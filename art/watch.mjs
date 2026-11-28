import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REQ_DIR = path.resolve('art/requests');
console.log('[Art Watcher] Monitoring art/requests/ every 15s (0 LLM tokens used)...');

function check() {
  try {
    execSync('git pull --rebase origin main', { stdio: 'ignore' });
  } catch (e) {
    console.warn('[Art Watcher] git pull skipped (uncommitted local changes or network hiccup).');
  }

  if (!fs.existsSync(REQ_DIR)) return;
  const pending = fs.readdirSync(REQ_DIR).filter((f) => {
    if (!f.endsWith('.txt')) return false;
    const content = fs.readFileSync(path.join(REQ_DIR, f), 'utf8');
    return /^STATUS:\s*PENDING/m.test(content);
  });

  if (pending.length > 0) {
    console.log(`\n[!] PENDING ART REQUESTS (${pending.length}):${pending.join(', ')}`);
  }
}

check();
setInterval(check, 15000);
