// Запускает тесты PHP-посредника, если PHP установлен (на GitHub он есть, локально может не быть)
import { spawnSync } from 'node:child_process';
const probe = spawnSync('php', ['-v']);
if (probe.error) { console.log('PHP не найден: тесты посредника пропущены (они выполнятся на GitHub).'); process.exit(0); }
const r = spawnSync('php', ['server/test.php'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
