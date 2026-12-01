// Сборка отдельного сайта теста «Возраст мозга» для своего домена: node tools/build-brain-site.mjs [папка] [домен]
// Берёт только то, что нужно тесту: страницу (как index.html), свои модули по цепочке импортов, стили, юр. страницу.
// Без домена CNAME не создаётся (предпросмотр); страница остаётся закрытой от поисковиков, пока домен не задан.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] || join(root, 'dist-brain'));
const domain = process.argv[3] || '';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const put = (rel, text) => { const p = join(out, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
const copy = (rel) => { const p = join(out, rel); mkdirSync(dirname(p), { recursive: true }); cpSync(join(root, rel), p, { recursive: true }); };

// Модули: всё, до чего дотягиваются импорты точки входа и юр. страницы
const seen = new Set();
const walk = (file) => {
  const rel = relative(root, file);
  if (seen.has(rel) || !existsSync(file)) return;
  seen.add(rel);
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:from|import\()\s*'(\.{1,2}\/[^'?]+\.js)(?:\?[^']*)?'/g)) walk(resolve(dirname(file), m[1]));
};
walk(join(root, 'js/brain/app.js'));
walk(join(root, 'js/brain/legal.js'));
for (const rel of seen) copy(rel);
for (const f of ['css/app.css', 'css/brain.css', 'legal.css']) copy(f);

let home = readFileSync(join(root, 'brain.html'), 'utf8');
if (domain) home = home.replace(/<meta name="robots"[^>]*>\n?/, `<link rel="canonical" href="https://${domain}/">\n`);
put('index.html', home);
put('brain.html', `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./"><script>location.replace('./' + location.search + location.hash)</script>`);
for (const l of ['en', 'de', 'fr']) put(`legal-brain-${l}.html`, readFileSync(join(root, `legal-brain-${l}.html`), 'utf8').replaceAll('href="brain.html', 'href="./'));
if (domain) put('CNAME', domain + '\n');
put('.nojekyll', '');
put('robots.txt', domain ? `User-agent: *\nAllow: /\n` : `User-agent: *\nDisallow: /\n`);
put('404.html', `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><title>Not found</title><a href="/">Home</a>`);
// Метка версии только в собранном сайте: исходники не трогаем, а браузер после каждой выкладки берёт свежие модули и стили.
// Все файлы сборки получают одну и ту же метку (иначе один модуль загрузился бы дважды под разными адресами).
import { execSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
let rev = 'dev';
try { rev = execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* не репозиторий */ }
const stamp = `${rev}-${Date.now().toString(36)}`;
const files = (dir) => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? files(f) : [f]; });
let stamped = 0;
for (const f of files(out)) {
  if (!/\.(js|html)$/.test(f)) continue;
  const src = readFileSync(f, 'utf8'), next = src.replace(/\?v=[0-9a-z]+-[0-9a-z]+/g, `?v=${stamp}`);
  if (next !== src) { writeFileSync(f, next); stamped++; }
}
console.log(`${out}: ${seen.size} модулей${domain ? ', домен ' + domain : ', без домена (предпросмотр)'}, метка ${stamp} в ${stamped} файлах`);
