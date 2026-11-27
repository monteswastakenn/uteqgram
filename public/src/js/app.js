var deferredPrompt;

if ('serviceWorker' in navigator) {
  // Cuando se instala una versión nueva, recarga una vez para mostrarla.
  var hadController = !!navigator.serviceWorker.controller;
  var reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('/sw.js')
    .then(function(registration) {
      console.log('Service Worker registrado con scope:', registration.scope);
    });
}

// Guardamos el evento para lanzar el banner de instalación en el momento adecuado.
window.addEventListener('beforeinstallprompt', function(event) {
  event.preventDefault();
  deferredPrompt = event;
  return false;
});

// ---------- Indicador de conexión ----------
function updateNetStatus() {
  var el = document.querySelector('#net-status');
  if (!el) return;
  if (navigator.onLine) {
    el.textContent = 'En línea';
    el.className = 'net-status online';
  } else {
    el.textContent = 'Sin conexión';
    el.className = 'net-status offline';
  }
}
window.addEventListener('online', updateNetStatus);
window.addEventListener('offline', updateNetStatus);
document.addEventListener('DOMContentLoaded', updateNetStatus);
updateNetStatus();

// ---------- Notificaciones ----------
var enableNotificationsButtons = document.querySelectorAll('.enable-notifications');

function displayConfirmNotification() {
  var options = {
    body: 'Te avisaremos cuando tus posts pendientes se publiquen.',
    icon: '/src/images/icons/app-icon-96x96.png',
    badge: '/src/images/icons/app-icon-96x96.png',
    lang: 'es-MX',
    tag: 'confirm-notification'
  };
  navigator.serviceWorker.ready.then(function(sw) {
    sw.showNotification('¡Notificaciones activadas!', options);
  });
}

function askForNotificationPermission() {
  Notification.requestPermission(function(result) {
    if (result === 'granted') {
      enableNotificationsButtons.forEach(function(btn) { btn.style.display = 'none'; });
      displayConfirmNotification();
    }
  });
}

if ('Notification' in window && 'serviceWorker' in navigator && Notification.permission !== 'granted') {
  enableNotificationsButtons.forEach(function(btn) {
    btn.style.display = 'inline-block';
    btn.addEventListener('click', askForNotificationPermission);
  });
} else {
  enableNotificationsButtons.forEach(function(btn) { btn.style.display = 'none'; });
}
