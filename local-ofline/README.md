# PipeMaster 2 — локальная офлайн-версия

Собрано из исходников `app/` скриптом `app/tools/build-offline.mjs` (`npm run offline:build`).
Дата сборки: 2026-12-26.

| Путь | Назначение |
|---|---|
| `monolit/pipemaster2-monolith.html` | **Один автономный файл**: JS, CSS, шрифты Inter (base64), favicon и справочник `library.json` вшиты внутрь. Открывается двойным щелчком, сеть не нужна |
| `site/index.html` + `site/assets/` | Многофайловая версия для локального HTTP-сервера (`python -m http.server 8080` → `http://localhost:8080/`) |
| `library.json` | Канон справочника: каталог **115 позиций** (видимых 115), 14 правил, 3 шаблона, 8 сценариев, 9 комнат, среды, материалы, `speedCurves` насосов |
| `site/favicon.svg` | Иконка |

## Что вшито

- `window.__PM2_LIBRARY__` = `library.json` (приложение читает его приоритетно при наличии);
- подмена `window.fetch`: `GET /api/library` → вшитый JSON, `GET/PUT /api/workspace` → память (приложение работает local-first и без сервера);
- внешних скриптов и запросов нет (0).

## Каталог и шаблоны

- 42 видимые позиции, добавлены `manifold_heating_10` (24 порта), `manifold_heating_8` (20 портов), `hydraulic_separator_manifold_5` (15 портов, 2↑/2↓/1→).
- Шаблон «Моя котельная» на новых узлах: **104 элементов, 123 связей**; валидатор — 0 ошибок и 0 предупреждений; 14 правил — 10 ok, 4 info.
- Живой режим: тепловой баланс 13,1 / 24 кВт, подача ≈ 70 °C, обратка ≈ 55 °C, расход ≈ 2548 л/ч, давление 1,5 бар, газ ≈ 1,3 м³/ч.

## Пересборка

```bash
cd app
npm run library:build   # при изменении каталога/шаблонов/правил
npm run test:core       # смоук-тест ядра
npm run build           # tsc + vite build → app/dist
npm run offline:build   # app/dist → local-ofline (site + монолит + library.json)
```

Приложение сохраняет проекты, каталог, профиль дома и пользовательские шаблоны в `localStorage` браузера (ключи `pm2_*`). Для переноса используйте экспорт JSON из меню «Сохранить».
