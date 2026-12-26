# AGENTS.md — PipeMaster 2 (реализация по ТЗ редакции 2)

Памятка для ИИ-агентов и разработчиков. Актуальное состояние: прототип доработан по ТЗ
(этапы S0–S7) в `app/`; офлайн-сборка — `local-ofline/`; исходные архивы ТЗ и прототипа
лежат в корне (`*.zip`).

## Что это

PipeMaster 2 — офлайн-конструктор котельной: React 19 + TypeScript + Vite 6. Редактор схемы
(SVG, порты, стыки, магнитный снап, группы по стыкам, автотрассировка), каталог 115 позиций (42 базовых + 73 из PipeMaster 1),
полноэкранный редактор каталога, мастер 6 шагов + пользовательские шаблоны, валидатор
(V-01…V-09) и 14 правил, гидравлика с подбором насосов, профиль дома, спецификация,
живой режим (учебная симуляция).

## Команды

```bash
cd app
npm install
npm run dev            # Vite dev
npm run check          # tsc --noEmit
npm run test:core      # смоук-тест ядра (node --import tsx tools/test-core.mjs)
npm run build          # tsc + vite build → app/dist
npm run library:build  # base-library.json + blueprint.js → src/library.json
npm run offline:build  # app/dist + library.json → local-ofline (site + монолит)
```

После изменения каталога/правил/шаблонов: `library:build` → `test:core` → `build` → `offline:build`.

## Карта исходников (`app/src`)

- `types.ts` — типы (`Schema v1`, `Item`, `Part`, `Link`, `Joint`, `RuleDef`, `Issue`, `Route`).
- `model.ts` — `uid`, `getDef`, `makePart`, `validateItem` (+ ED2-01 `outlets`), `validateDoc`,
  `migrateSettings` (убирает `ports` из `hidden`), `download`, `openJson`, `emptyWorkspace`.
- `routing.ts` — `portWorld`, `portsMap`, `compatible`, `occupiedPorts`, `elementRect`,
  `jointGroup`, `findPortSnap` (магнит 18 px/zoom + гистерезис), `joinClose` (≤6 px),
  `createJoint`, `routeAll` (ортогональный роутер с обходом корпусов), `validateScheme` (V-01…V-09).
- `rules.ts` — движок правил `analyzeRules` (presence / count / order / info, граф по `link.dir`
  и стыкам, `allowSkipRoles`, `sequence`).
- `sim.ts` — живой режим: `plant`, `initialSim`, `tick` (dt=1 с), `read`, `toggleScenario`,
  `toggleEquipment`, `setFeed`, `tempColor`.
- `hydraulics.ts` — `computeHydraulics`, `selectPumpCandidates`, `pipeVelocity`, `pipePressureDrop`,
  `pumpHead`; кривые — `pump_circulation.speedCurves` (UPS 25-40/50/60/80).
- `blueprint.js` — сборка схемы «Моя котельная» и параметрических вариантов для мастера
  (`makeBoilerScheme`, `radiatorsFromRooms`, `loopsFromRooms`, `schemeSummary`).
- `library.json` — канон справочника (115 позиций) (генерируется `tools/prepare-library.mjs` из `tools/base-library.json`).
- `state.tsx` — контекст приложения: проекты, история (250), коммиты, local-first сохранение
  (`pm2_workspace`, `pm2_catalog`, `pm2_projects`, `pm2_active`, `pm2_house`, `pm2_templates_v1`),
  каталог и `saveItem` с `remap`, живой режим, камера, выделение, тосты, подсветка, гидравлика.
- `ui.tsx` — градиенты `pm-*`, `Artwork`/`Preview`, `Modal`, `Logo`, `Toasts`, `Switch`.
- `Board.tsx` — канвас: камера, панорама/зум, выделение рамкой, перетаскивание с магнитом и
  группой, порты/подписи, трубы, стыки, подсветка группы, маркеры `!`, живая анимация, миникарта, ПКМ.
- `Chrome.tsx` — шапка, вкладки, панель симуляции, статус-бар, экспорт SVG/PNG/JSON.
- `Sidebar.tsx` — каталог (слева) и инспектор/сводка (справа).
- `Library.tsx` — редактор каталога: превью с перетаскиванием портов, фигуры, порты, параметры,
  масштабирование, валидация, импорт/экспорт/сброс.
- `Dialogs.tsx` — старт/проекты, настройки, справка, тур, журнал, сохранение шаблона, «Проверка»,
  «Гидравлика», «Профиль дома», «Спецификация», «Информация».
- `Wizard.tsx` — мастер 6 шагов с проверкой и сборкой через `blueprint.js`.
- `App.tsx`, `main.tsx` — каркас и горячие клавиши; `index.css` (стили прототипа + токены/шрифты),
  `app.css` (разметка нового интерфейса).

## Инварианты (не ломать)

- `Schema v1`: `{v:1, elements[], links[], joints[], settings}`; изменения только аддитивные.
- ID существующих 39 позиций и id портов не переименовывать; новые позиции — по части 09.
- `compatible`: `any` с любой; одинаковые среды; `supply↔return` и `cold↔hot` — только через
  роли `separator/manifold/tank/mixer`.
- Соединения читаются через `portsMap`/`jointGroup`; стык — `Joint` без трубы.
- Порт, занятый трубой/стыком, не участвует в магните/`joinClose`.
- `settings.hidden` по умолчанию без `ports`; в живом режиме порты скрыты (кроме выбранного).
- Живой режим: топология заблокирована, `dt=1 с`, детерминизм, дисклеймер обязателен.
- `library.json` — единый канон; после правок — `library:build`, `test:core`, `build`, `offline:build`.
- В `local-ofline` не возвращать внешние скрипты/запросы; монолит открывается с `file://`.

## Подводные камни

- `tools/prepare-library.mjs` читает `tools/base-library.json` (снимок прототипа, 39 позиций);
  ручные правки `src/library.json` перезапишутся — правьте скрипт/`blueprint.js`.
- Тройники `fitting_tee` должны иметь все 3 порта занятыми, иначе V-01/V-08.
- `hydraulic_separator_manifold_5`: `dr` — среда `drain` (добавлена в `media`); `av/mag/dr` — `opt`.
- В мастере выбор электрического/твёрдотопливного котла не добавляет газовый ввод (проверка порта `g`).
- `routeAll` чувствителен к пересечениям корпусов: при изменении раскладки шаблона гоняйте `test:core`.

## История AGENTS.md

- 2026-12-26 — редакция 3: реализация по ТЗ S0–S7 перенесена в `app/`, офлайн-сборка в
  `local-ofline/`, описаны модули, команды и инварианты.
