var dbPromise = idb.open('posts-store ', 1, function(db) {
    if (!db.objectStoreNames.contains('posts')) {
        db.createObjectStore('posts', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('sync-posts')) {
        db.createObjectStore('sync-posts', { keyPath: 'id' });
    }
});

function writeData(st, data) {
    return dbPromise
        .then(function(db) {
            var tx = db.transaction(st, 'readwrite');
            var store = tx.objectStore(st);
            store.put(data);
            return tx.complete;
        });
}

function readAllData(st) {
    return dbPromise
        .then(function(db) {
            var tx = db.transaction(st, 'readonly');
            var store = tx.objectStore(st);
            return store.getAll();
        });
}

function clearAllData(st) {
    return dbPromise
        .then(function(db) {
            var tx = db.transaction(st, 'readwrite');
            var store = tx.objectStore(st);
            store.clear();
            return tx.complete; 
        });
}

function deleteItemFromData(st, id) {
    return dbPromise
    .then(function(db) {
        var tx = db.transaction(st, 'readwrite');
        var store = tx.objectStore(st);
        store.delete(id);
        return tx.complete;
    })
    .then(function() {
        console.log('Item deleted!');
    });
}

// Envía a Supabase los posts guardados sin conexión (store "sync-posts").
// Se usa desde el Service Worker (evento "sync") y desde la página como
// respaldo en navegadores sin Background Sync (Safari / Firefox).
function syncPendingPosts() {
    return readAllData('sync-posts')
        .then(function(data) {
            return Promise.all(data.map(function(dt) {
                return fetch(POSTS_URL, {
                    method: 'POST',
                    headers: supabaseHeaders({ 'Prefer': 'resolution=ignore-duplicates,return=minimal' }),
                    body: JSON.stringify({
                        id: dt.id,
                        title: dt.title,
                        location: dt.location,
                        image: dt.image
                    })
                })
                    .then(function(res) {
                        if (!res.ok) throw new Error('HTTP ' + res.status);
                        return deleteItemFromData('sync-posts', dt.id);
                    });
            })).then(function() {
                return data.length;
            });
        });
}
