# Запуск SOLAR EXTINCTION на компьютере (v0.5)

## Windows 10/11

1. Распакуйте ZIP.
2. Откройте папку `SOLAR_EXTINCTION_SINGLEPLAYER_v0.5`.
3. Запустите `start_windows.bat`.
4. Откройте `http://localhost:8080` в Chrome или Edge.

Нужен Python 3. Если BAT-файл не смог найти Python, установите его с https://www.python.org/downloads/ и повторите запуск.

## macOS / Linux

Из каталога проекта выполните:

```sh
python3 -m http.server 8080
```

Откройте `http://localhost:8080`.

## Управление

- WASD: движение; Shift: бег; Space: прыжок.
- Мышь: обзор; левая кнопка: распыление воды.
- E: взаимодействие; B: магазин; V: строительство; M: карта; J: локальная лаборатория AI.
