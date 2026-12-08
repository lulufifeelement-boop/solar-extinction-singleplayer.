# Changelog

## 0.5.0 — Cross-platform single-player
- Added touch HUD: virtual joystick, camera drag zone, fire, run, jump and interact.
- Added responsive portrait and landscape layouts for phones and tablets.
- Added coarse-pointer render scaling and compact mobile WebP PBR atlases.
- Added PWA metadata, application icons, install prompt and offline service-worker cache.
- Added autosave when the app is backgrounded.
- Kept desktop keyboard/mouse controls and the local single-player agent.

## 0.4.0 — High-detail art pass
- Added detailed operator, weapon, vehicle, turret and station geometry.
- Added PBR material atlas maps and asset catalogues.

## v0.6.0 — мобильное управление и физика
- Добавлены коллизии с базой, ледяными кристаллами, насосом и сервисным транспортом.
- Увеличен масштаб звезды, добавлены анимированные плазменные выбросы и маяки целей.
- Мобильные подсказки и управление переведены на понятные действия; цели показывают дистанцию до следующей точки.

## v0.6.1 — mobile HUD and collision tuning
- Переупорядочен мобильный HUD: верхние статусы и задача не перекрывают виртуальные стики и кнопки.
- Заменены перекрывающиеся коллайдеры на footprint-коллайдеры объектов, добавлены физические подшаги движения.
- Станция отодвинута от точки старта, чтобы игрок появлялся вне геометрии базы.
- Плазменные выбросы получили горизонтальную дуговую форму и вынесены из оси стартовой камеры.

## v0.6.2 — visible plasma and collision QA
- Плазменные выбросы стали крупнее и заметнее, навигационные лучи укорочены.
- Добавлен регрессионный тест, который проверяет, что оператор не проходит сквозь станцию.

## v0.6.2.1 — cache version correction
- Service Worker получил отдельное имя кэша, чтобы телефоны не продолжали использовать старую версию управления.
