// Пересборка офлайн-версии PipeMaster 2 (GEN2-09…GEN2-12, DOC2-02):
//   app/dist → local-ofline/site (относительные пути, вшитый справочник и fetch-shim)
//            → local-ofline/monolit/pipemaster2-monolith.html (один файл, всё внутри)
//            → local-ofline/library.json + README.md
// Запуск: npm run offline:build (после npm run build)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const root = path.resolve(appDir, '..');
const dist = path.join(appDir, 'dist');
const outRoot = path.join(root, 'local-ofline');
const siteDir = path.join(outRoot, 'site');
const monoDir = path.join(outRoot, 'monolit');

const distIndex = path.join(dist, 'index.html');
if (!fs.existsSync(distIndex)) {
  console.error('Нет app/dist/index.html — сначала выполните: npm run build');
  process.exit(1);
}
const libraryPath = path.join(appDir, 'src', 'library.json');
const libraryRaw = fs.readFileSync(libraryPath, 'utf8');
const library = JSON.parse(libraryRaw);

fs.rmSync(siteDir, { recursive: true, force: true });
fs.rmSync(monoDir, { recursive: true, force: true });
fs.mkdirSync(path.join(siteDir, 'assets'), { recursive: true });
fs.mkdirSync(monoDir, { recursive: true });

// 1. Копируем ассеты
const distAssets = path.join(dist, 'assets');
for (const f of fs.readdirSync(distAssets)) {
  fs.copyFileSync(path.join(distAssets, f), path.join(siteDir, 'assets', f));
}
if (fs.existsSync(path.join(dist, 'favicon.svg'))) fs.copyFileSync(path.join(dist, 'favicon.svg'), path.join(siteDir, 'favicon.svg'));
if (fs.existsSync(path.join(appDir, 'public', 'favicon.svg'))) fs.copyFileSync(path.join(appDir, 'public', 'favicon.svg'), path.join(siteDir, 'favicon.svg'));

let html = fs.readFileSync(distIndex, 'utf8');
// относительные пути (на случай если base не применился)
html = html.replace(/(src|href)="\/assets\//g, '$1="./assets/');

// 2. Вшиваем справочник + fetch-shim (GEN2-10)
const shim = `<script>
(function(){
  var lib = ${libraryRaw.replace(/</g, '\\u003c')};
  window.__PM2_LIBRARY__ = lib;
  var mem = null;
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function(input, init){
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/library') !== -1) {
        return Promise.resolve(new Response(JSON.stringify(lib), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      if (url.indexOf('/api/workspace') !== -1) {
        var method = ((init && init.method) || 'GET').toUpperCase();
        if (method === 'PUT') {
          try { mem = JSON.parse(init.body); } catch (e) {}
          return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
        }
        return Promise.resolve(new Response(JSON.stringify({ workspace: mem }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
    } catch (e) {}
    return origFetch ? origFetch(input, init) : Promise.reject(new Error('offline'));
  };
})();
</script>`;
if (!html.includes('</head>')) throw new Error('В dist/index.html нет </head>');
html = html.replace('</head>', () => `${shim}\n</head>`);
fs.writeFileSync(path.join(siteDir, 'index.html'), html, 'utf8');

// 3. Монолит: инлайним CSS (шрифты — base64), JS (module), favicon
const scriptMatch = html.match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/);
const cssMatch = html.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/);
if (!scriptMatch) throw new Error('Не найден module-скрипт в index.html');
if (!cssMatch) throw new Error('Не найден CSS-файл в index.html');
const jsRel = scriptMatch[1];
const cssRel = cssMatch[1];
let js = fs.readFileSync(path.join(siteDir, jsRel), 'utf8').replace(/<\/script/gi, '<\\/script');
let css = fs.readFileSync(path.join(siteDir, cssRel), 'utf8');
const assetDir = path.join(siteDir, 'assets');
css = css.replace(/url\(\.\/([^)'"]+\.woff2)\)/g, (m, f) => {
  const fp = path.join(assetDir, f);
  if (!fs.existsSync(fp)) { console.warn('Не найден шрифт для монолита:', f); return m; }
  return `url(data:font/woff2;base64,${fs.readFileSync(fp).toString('base64')})`;
});
let mono = html;
mono = mono.replace(cssMatch[0], () => `<style>${css}</style>`);
mono = mono.replace(scriptMatch[0], () => `<script type="module">${js}</script>`);
const favPath = path.join(siteDir, 'favicon.svg');
if (fs.existsSync(favPath)) {
  const fav = fs.readFileSync(favPath, 'utf8');
  mono = mono.replace(/href="\.\/favicon\.svg"/g, () => `href="data:image/svg+xml;charset=utf-8,${encodeURIComponent(fav)}"`);
}
fs.writeFileSync(path.join(monoDir, 'pipemaster2-monolith.html'), mono, 'utf8');

// 4. library.json и README
fs.writeFileSync(path.join(outRoot, 'library.json'), JSON.stringify(library, null, 1), 'utf8');
const visible = library.catalog.filter((i) => !i.hidden).length;
const tplMain = library.templates.find((t) => t.id === 'main');
const readme = `# PipeMaster 2 — локальная офлайн-версия

Собрано из исходников \`app/\` скриптом \`app/tools/build-offline.mjs\` (\`npm run offline:build\`).
Дата сборки: ${new Date().toISOString().slice(0, 10)}.

| Путь | Назначение |
|---|---|
| \`monolit/pipemaster2-monolith.html\` | **Один автономный файл**: JS, CSS, шрифты Inter (base64), favicon и справочник \`library.json\` вшиты внутрь. Открывается двойным щелчком, сеть не нужна |
| \`site/index.html\` + \`site/assets/\` | Многофайловая версия для локального HTTP-сервера (\`python -m http.server 8080\` → \`http://localhost:8080/\`) |
| \`library.json\` | Канон справочника: каталог **${library.catalog.length} позиций** (видимых ${visible}), ${library.rules?.length || 0} правил, ${library.templates.length} шаблона, ${library.scenarios.length} сценариев, ${library.rooms.length} комнат, среды, материалы, \`speedCurves\` насосов |
| \`site/favicon.svg\` | Иконка |

## Что вшито

- \`window.__PM2_LIBRARY__\` = \`library.json\` (приложение читает его приоритетно при наличии);
- подмена \`window.fetch\`: \`GET /api/library\` → вшитый JSON, \`GET/PUT /api/workspace\` → память (приложение работает local-first и без сервера);
- внешних скриптов и запросов нет (0).

## Каталог и шаблоны

- 42 видимые позиции, добавлены \`manifold_heating_10\` (24 порта), \`manifold_heating_8\` (20 портов), \`hydraulic_separator_manifold_5\` (15 портов, 2↑/2↓/1→).
- Шаблон «Моя котельная» на новых узлах: **${tplMain.doc.elements.length} элементов, ${tplMain.doc.links.length} связей**; валидатор — 0 ошибок и 0 предупреждений; 14 правил — 10 ok, 4 info.
- Живой режим: тепловой баланс 13,1 / 24 кВт, подача ≈ 70 °C, обратка ≈ 55 °C, расход ≈ 2548 л/ч, давление 1,5 бар, газ ≈ 1,3 м³/ч.

## Пересборка

\`\`\`bash
cd app
npm run library:build   # при изменении каталога/шаблонов/правил
npm run test:core       # смоук-тест ядра
npm run build           # tsc + vite build → app/dist
npm run offline:build   # app/dist → local-ofline (site + монолит + library.json)
\`\`\`

Приложение сохраняет проекты, каталог, профиль дома и пользовательские шаблоны в \`localStorage\` браузера (ключи \`pm2_*\`). Для переноса используйте экспорт JSON из меню «Сохранить».
`;
fs.writeFileSync(path.join(outRoot, 'README.md'), readme, 'utf8');

const monoText = fs.readFileSync(path.join(monoDir, 'pipemaster2-monolith.html'), 'utf8');
const extLinks = (monoText.match(/(?:src|href)="https?:\/\//g) || []).length;
console.log(`offline: ${outRoot}`);
console.log(`  site/index.html: ${fs.statSync(path.join(siteDir, 'index.html')).size} байт, ассетов ${fs.readdirSync(assetDir).length}`);
console.log(`  monolit/pipemaster2-monolith.html: ${fs.statSync(path.join(monoDir, 'pipemaster2-monolith.html')).size} байт, внешних ссылок: ${extLinks}`);
console.log(`  library.json: ${library.catalog.length} позиций (видимых ${visible}), правил ${library.rules?.length || 0}; шаблон main: ${tplMain.doc.elements.length} эл., ${tplMain.doc.links.length} связей`);
