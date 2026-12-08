# Build & Run

## Требования

- Современный браузер с WebGL2: Chrome или Edge рекомендуются для первого запуска.
- Windows 10/11, macOS или Linux.
- Python 3 для самого простого локального HTTP-сервера. Node.js для текущей сборки не требуется.
- Внешние библиотеки и CDN не используются.

## Запуск на Windows

1. Распакуйте архив целиком.
2. Откройте корневую папку `SOLAR_EXTINCTION_v0.2`.
3. Запустите `start_windows.bat`.
4. Откройте `http://localhost:8080`.

## Запуск на macOS / Linux

Из корневой папки:

```bash
chmod +x start_macos_linux.sh
./start_macos_linux.sh
```

Либо вручную:

```bash
python3 -m http.server 8080
```

Затем откройте `http://localhost:8080`.

## Проверка WebGL2

В Chrome откройте `chrome://gpu` и найдите WebGL2. Если браузер отключил аппаратное ускорение, попробуйте обновить драйвер графики или другой браузер.

## Офлайн-режим

После первого запуска через `http://localhost:8080` service worker кеширует основные файлы. Офлайн-работа зависит от политики браузера и доступности service worker для localhost. В `exports/SOLAR_EXTINCTION_PLAY.html` находится автономный одностраничный вариант без service worker.

Для более надёжного сохранения используйте HTTP localhost. Поведение `localStorage` для `file://` зависит от браузера.
