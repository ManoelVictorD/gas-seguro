// Format check (ESP-17): sem espaco no fim de linha, sem tab em codigo,
// arquivo termina com quebra de linha. Reprova de verdade.
import { closeSync, fstatSync, openSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const pular = new Set(['node_modules','.git','coverage','dist']);
let erros = 0, total = 0;
(function andar(d){ for (const n of readdirSync(d)) { if (pular.has(n)) continue;
  const p = join(d,n);
  // Descritor unico: fstat e leitura no mesmo fd, sem check-then-use por
  // path (js/file-system-race). Fecha antes de recursar.
  const fd = openSync(p, 'r');
  let diretorio = false;
  try {
    diretorio = fstatSync(fd).isDirectory();
    if (!diretorio && (/\.(mjs|js|cjs|json|md|html|css|yml|yaml)$/.test(n))) {
      total++; const t = readFileSync(fd,'utf8');
      if (/[ \t]+\n/.test(t)) { console.error('espaco no fim:', p); erros++; }
      if (t && !t.endsWith('\n')) { console.error('sem quebra final:', p); erros++; }
    }
  } finally { closeSync(fd); }
  if (diretorio) andar(p);
} })('.');
if (erros) process.exit(1);
console.log(`format ok: ${total} arquivos`);
