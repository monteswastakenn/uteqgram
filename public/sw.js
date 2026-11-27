importScripts('/src/js/idb.js');
importScripts('/src/js/utility.js');
importScripts('/src/js/config.js');

var CACHE_STATIC_NAME = 'static-v27';
var CACHE_DYNAMIC_NAME = 'dynamic-v27';
var STATIC_FILES = [
  '/',
  '/index.html',
  '/offline.html',
  '/help/',
  '/manifest.json',
  '/src/css/help.css',
  '/src/images/icons/app-icon-48x48.png',
  '/src/images/icons/app-icon-96x96.png',
  '/src/images/icons/app-icon-144x144.png',
  '/src/images/icons/app-icon-192x192.png',
  '/src/images/icons/apple-icon-180x180.png',
  '/src/js/app.js',
  '/src/js/feed.js',
  '/src/js/idb.js',
  '/src/js/utility.js',
  '/src/js/config.js',
  '/src/images/sf-boat.jpg',
  '/src/js/material.min.js',
  '/src/css/app.css',
  '/src/css/feed.css',
  '/src/images/portada-sm.jpg',
  '/src/images/portada-md.jpg',
  '/src/images/portada.jpg',
  'https://fonts.googleapis.com/css?family=Roboto:400,700',
  'https://fonts.googleapis.com/icon?family=Material+Icons',
  'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.indigo-pink.min.css'
];

self.addEventListener('install', function (event) {
  console.log('[Service Worker] Installing Service Worker ...', event);
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then(function (cache) {
        console.log('[Service Worker] Precaching App Shell');
        // cache: 'reload' evita guardar copias viejas del navegador
        return cache.addAll(STATIC_FILES.map(function (url) {
          return new Request(url, { cache: 'reload' });
        }));
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  console.log('[Service Worker] Activating Service Worker ....', event);
  event.waitUntil(
    caches.keys()
      .then(function (keyList) {
        return Promise.all(keyList.map(function (key) {
          if (key !== CACHE_STATIC_NAME && key !== CACHE_DYNAMIC_NAME) {
            console.log('[Service Worker] Removing old cache.', key);
            return caches.delete(key);
          }
        }));
      })
  );
  return self.clients.claim();
});

function isInArray(string, array) {
  var cachePath;
  if (string.indexOf(self.origin) === 0) {
    console.log('matched ', string);
    cachePath = string.substring(self.origin.length);
  } else {
    cachePath = string;
  }
  return array.indexOf(cachePath) > -1;
}

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') {
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(function (res) {
          var copy = res.clone();
          caches.open(CACHE_STATIC_NAME).then(function (cache) {
            cache.put(event.request, copy);
          });
          return res;
        })
        .catch(function () {
          return caches.match(event.request).then(function (response) {
            return response || caches.match('/offline.html');
          });
        })
    );
    return;
  }

  if (event.request.url.indexOf(POSTS_URL) === 0) {
    event.respondWith(fetch(event.request)
      .then(function (res) {
        var clonedRes = res.clone();
        clearAllData('posts')
          .then(function () {
            return clonedRes.json();
          })
          .then(function (data) {
            console.log('[Service Worker] Saving posts in IndexedDB', data);
            toPostArray(data).forEach(function (post) {
              writeData('posts', post);
            });
          });
        return res;
      })
      .catch(function (err) {
        console.log('[Service Worker] No internet, sending posts from IndexedDB');
        return readAllData('posts')
          .then(function (posts) {
            return new Response(JSON.stringify(posts), {
              headers: {
                'Content-Type': 'application/json',
                'X-Data-Source': 'indexeddb'
              }
            });
          });
      })
    );
  } else if (isInArray(event.request.url, STATIC_FILES)) {
    event.respondWith(
      caches.match(event.request)
        .then(function (response) {
          return response || fetch(event.request);
        })
    );
  } else {
    event.respondWith(
      caches.match(event.request)
        .then(function (response) {
          if (response) {
            return response;
          } else {
            return fetch(event.request)
              .then(function (res) {
                if (event.request.method !== 'GET' || event.request.url.indexOf('http') !== 0) {
                  return res;
                }
                return caches.open(CACHE_DYNAMIC_NAME)
                  .then(function (cache) {
                    cache.put(event.request.url, res.clone());
                    return res;
                  });
              })
              .catch(function (err) {
                return caches.open(CACHE_STATIC_NAME)
                  .then(function (cache) {
                    return cache.match('/offline.html');
                  });
              });
          }
        })
    );
  }
});

self.addEventListener('sync', function (event) {
  console.log('[Service Worker] Background syncing', event);
  if (event.tag === 'sync-new-posts') {
    event.waitUntil(
      syncPendingPosts()
        .then(function (count) {
          return self.clients.matchAll({ type: 'window' }).then(function (clients) {
            clients.forEach(function (client) {
              client.postMessage({ type: 'posts-synced', count: count });
            });
            if (count && self.Notification && Notification.permission === 'granted') {
              return self.registration.showNotification('UTEQGram', {
                body: count + ' post(s) publicados después de recuperar la conexión.',
                icon: '/src/images/icons/app-icon-96x96.png',
                tag: 'sync-done'
              });
            }
          });
        })
    );
  }
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(function (clients) {
      if (clients.length) return clients[0].focus();
      return self.clients.openWindow('/');
    })
  );
});
