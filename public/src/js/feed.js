var shareImageButton = document.querySelector('#share-image-button');
var createPostArea = document.querySelector('#create-post');
var closeCreatePostModalButton = document.querySelector('#close-create-post-modal-btn');
var sharedMomentsArea = document.querySelector('#shared-moments');
var feedView = document.querySelector('#feed-view');
var detailView = document.querySelector('#detail-view');
var dataSourceLabel = document.querySelector('#data-source');
var form = document.querySelector('form');
var titleInput = document.querySelector('#title');
var locationInput = document.querySelector('#location');

// Estado en memoria: posts remotos/locales + posts pendientes de sincronizar.
var currentPosts = [];
var pendingPosts = [];

function openCreatePostModal() {
  createPostArea.style.transform = 'translateY(0)';
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function(choiceResult) {
      console.log('Instalación:', choiceResult.outcome);
    });
    deferredPrompt = null;
  }
}

function closeCreatePostModal() {
  createPostArea.style.transform = 'translateY(100vh)';
}

shareImageButton.addEventListener('click', openCreatePostModal);
closeCreatePostModalButton.addEventListener('click', closeCreatePostModal);

// ---------- Vista 1: feed (renderizado del lado del cliente) ----------

function clearCards() {
  while (sharedMomentsArea.hasChildNodes()) {
    sharedMomentsArea.removeChild(sharedMomentsArea.lastChild);
  }
}

function createCard(data, pending) {
  var cardWrapper = document.createElement('a');
  cardWrapper.className = 'shared-moment-card mdl-card mdl-shadow--2dp';
  cardWrapper.href = '#/post/' + encodeURIComponent(data.id);
  var cardTitle = document.createElement('div');
  cardTitle.className = 'mdl-card__title';
  cardTitle.style.backgroundImage = 'url(' + (data.image || DEFAULT_IMAGE) + ')';
  cardWrapper.appendChild(cardTitle);
  var cardTitleTextElement = document.createElement('h2');
  cardTitleTextElement.className = 'mdl-card__title-text';
  cardTitleTextElement.textContent = data.title;
  cardTitle.appendChild(cardTitleTextElement);
  var cardSupportingText = document.createElement('div');
  cardSupportingText.className = 'mdl-card__supporting-text';
  cardSupportingText.textContent = data.location;
  if (pending) {
    var badge = document.createElement('span');
    badge.className = 'pending-badge';
    badge.textContent = 'Pendiente de sincronizar';
    cardSupportingText.appendChild(badge);
  }
  cardWrapper.appendChild(cardSupportingText);
  if (window.componentHandler) componentHandler.upgradeElement(cardWrapper);
  sharedMomentsArea.appendChild(cardWrapper);
}

function updateUI() {
  clearCards();
  pendingPosts.forEach(function(p) { createCard(p, true); });
  currentPosts.forEach(function(p) { createCard(p, false); });
  if (!pendingPosts.length && !currentPosts.length) {
    var empty = document.createElement('p');
    empty.className = 'text-center';
    empty.textContent = 'Aún no hay posts. ¡Publica el primero!';
    sharedMomentsArea.appendChild(empty);
  }
  route();
}

function setSource(text) {
  dataSourceLabel.textContent = text;
}

function loadPending() {
  if (!('indexedDB' in window)) return Promise.resolve();
  return readAllData('sync-posts').then(function(data) {
    pendingPosts = data || [];
  });
}

// Datos remotos (Supabase) con respaldo local (IndexedDB).
var networkDataReceived = false;

function loadFeed() {
  fetch(POSTS_GET_URL, { headers: supabaseHeaders() })
    .then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      // El Service Worker marca la respuesta si salió de IndexedDB.
      var fromIdb = res.headers.get('X-Data-Source') === 'indexeddb';
      return res.json().then(function(data) { return { data: data, fromIdb: fromIdb }; });
    })
    .then(function(result) {
      networkDataReceived = true;
      currentPosts = toPostArray(result.data);
      setSource(result.fromIdb
        ? 'Sin conexión: mostrando datos locales (IndexedDB)'
        : 'Datos remotos en vivo (Supabase)');
      return loadPending().then(updateUI);
    })
    .catch(function(err) {
      console.log('Sin red, se muestran posts guardados', err);
    });

  if ('indexedDB' in window) {
    readAllData('posts').then(function(data) {
      if (!networkDataReceived) {
        currentPosts = data || [];
        setSource('Datos locales (IndexedDB)');
        loadPending().then(updateUI);
      }
    });
  }
}

loadFeed();

// ---------- Vista 2: detalle del post (ruta del lado del cliente) ----------

function findPost(id) {
  var all = pendingPosts.concat(currentPosts);
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) === id) return { post: all[i], pending: i < pendingPosts.length };
  }
  return null;
}

function formatDate(id) {
  var d = new Date(id);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' });
}

function renderDetail(id) {
  while (detailView.hasChildNodes()) detailView.removeChild(detailView.lastChild);
  var found = findPost(id);
  var wrap = document.createElement('div');
  wrap.className = 'detail-card mdl-card mdl-shadow--2dp';

  if (!found) {
    var msg = document.createElement('p');
    msg.className = 'mdl-card__supporting-text';
    msg.textContent = 'No encontramos este post.';
    wrap.appendChild(msg);
  } else {
    var img = document.createElement('img');
    img.src = found.post.image || DEFAULT_IMAGE;
    img.alt = found.post.title;
    img.className = 'detail-image';
    wrap.appendChild(img);
    var h = document.createElement('h4');
    h.textContent = found.post.title;
    wrap.appendChild(h);
    var loc = document.createElement('p');
    loc.innerHTML = '<i class="material-icons">place</i> ';
    loc.appendChild(document.createTextNode(found.post.location));
    wrap.appendChild(loc);
    var when = formatDate(found.post.id);
    if (when) {
      var dt = document.createElement('p');
      dt.className = 'detail-meta';
      dt.textContent = 'Publicado: ' + when;
      wrap.appendChild(dt);
    }
    var state = document.createElement('p');
    state.className = 'detail-meta';
    state.textContent = found.pending
      ? 'Estado: guardado sin conexión, se enviará al recuperar la red.'
      : 'Estado: sincronizado con el servidor.';
    wrap.appendChild(state);
  }

  var back = document.createElement('a');
  back.href = '#/';
  back.className = 'mdl-button mdl-js-button mdl-button--raised mdl-button--colored';
  back.textContent = 'Volver al inicio';
  wrap.appendChild(back);
  detailView.appendChild(wrap);
}

function route() {
  var match = location.hash.match(/^#\/post\/(.+)$/);
  if (match) {
    renderDetail(decodeURIComponent(match[1]));
    feedView.hidden = true;
    detailView.hidden = false;
  } else {
    feedView.hidden = false;
    detailView.hidden = true;
  }
}

window.addEventListener('hashchange', route);

// ---------- Crear post (online / offline) ----------

function buildPost() {
  return {
    id: new Date().toISOString(),
    title: titleInput.value.trim(),
    location: locationInput.value.trim(),
    image: DEFAULT_IMAGE
  };
}

function showToast(message) {
  var snackbarContainer = document.querySelector('#confirmation-toast');
  snackbarContainer.MaterialSnackbar.showSnackbar({ message: message });
}

function queueOffline(post) {
  return writeData('sync-posts', post).then(function() {
    pendingPosts.unshift(post);
    updateUI();
    showToast('Sin conexión: tu post se enviará al reconectar');
  });
}

function sendData(post) {
  fetch(POSTS_URL, {
    method: 'POST',
    headers: supabaseHeaders({ 'Prefer': 'return=minimal' }),
    body: JSON.stringify(post)
  })
    .then(function(res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      currentPosts.unshift(post);
      updateUI();
      showToast('¡Post publicado!');
    })
    .catch(function(err) {
      console.log('Error al enviar, se guarda para después', err);
      if ('indexedDB' in window) queueOffline(post);
      else showToast('No se pudo publicar el post');
    });
}

form.addEventListener('submit', function(event) {
  event.preventDefault();
  if (titleInput.value.trim() === '' || locationInput.value.trim() === '') {
    showToast('Ingresa un título y una ubicación');
    return;
  }
  var post = buildPost();
  closeCreatePostModal();
  form.reset();

  if ('serviceWorker' in navigator && 'SyncManager' in window) {
    // Background Sync: se guarda en IndexedDB y el SW lo envía cuando haya red.
    navigator.serviceWorker.ready
      .then(function(sw) {
        return writeData('sync-posts', post)
          .then(function() { return sw.sync.register('sync-new-posts'); })
          .then(function() {
            pendingPosts.unshift(post);
            updateUI();
            showToast(navigator.onLine ? 'Publicando…' : 'Sin conexión: se enviará al reconectar');
          });
      })
      .catch(function(err) {
        console.log(err);
        sendData(post);
      });
  } else {
    sendData(post);
  }
});

// Respaldo para navegadores sin Background Sync: al volver la red, se vacía la cola.
window.addEventListener('online', function() {
  if (!('SyncManager' in window) && 'indexedDB' in window) {
    syncPendingPosts().then(function(n) {
      if (n) { showToast(n + ' post(s) sincronizados'); loadFeed(); }
    });
  }
});

// El SW avisa cuando terminó de sincronizar para refrescar el feed.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'posts-synced') {
      loadFeed();
    }
  });
}
