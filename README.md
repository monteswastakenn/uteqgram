# UTEQGram — Aplicación Web Progresiva

Red social de la comunidad UTEQ para compartir momentos del campus. Funciona sin conexión y se instala como app.

**App publicada:** https://uteqgram-app.web.app

## Funcionalidades

| Requisito | Dónde |
| --- | --- |
| Pantallas y Home | `public/index.html` (Inicio/feed), `public/help/index.html` (Ayuda), `public/offline.html` (sin conexión) |
| Vistas generadas en el cliente | `public/src/js/feed.js`: tarjetas del feed y vista de detalle `#/post/:id` se construyen con DOM |
| Datos remotos | Supabase (PostgreSQL + API REST), tabla `posts` — `supabase/uteqgram.sql` |
| Datos locales | IndexedDB (`posts`, `sync-posts`) + Cache Storage (app shell) |
| Offline | Service Worker `public/sw.js`: cache del app shell, respaldo en IndexedDB, Background Sync |
| Instalable | `public/manifest.json` + íconos en `public/src/images/icons/` |

## Ejecutar en local

```bash
npm install
npm start          # http://localhost:8080
```

## Base de datos

Ejecutar `supabase/uteqgram.sql` en Supabase → SQL Editor. La URL y la *anon key* van en `public/src/js/config.js`
(la llave es pública; la seguridad la dan las políticas RLS).

## Despliegue

```bash
firebase login
firebase deploy --only hosting:uteqgram-app
```

## Pruebas automatizadas

`tests/e2e.mjs` corre 14 pruebas en Chrome real (feed, detalle, ayuda, modo offline, cola de sincronización).
Las escrituras a Supabase se simulan para no ensuciar la base.

```bash
npm i --no-save puppeteer-core
npm start &                       # servidor en :8080
node tests/e2e.mjs http://localhost:8080 ./tests/shots
```
