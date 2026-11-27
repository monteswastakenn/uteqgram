// Datos del proyecto de Supabase (Project Settings > API).
// La "anon / publishable key" es pública; la seguridad la dan las políticas RLS de la tabla.
var SUPABASE_URL = 'https://imbqkxjqzpmfqvdnvymn.supabase.co';
var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImltYnFreGpxenBtZnF2ZG52eW1uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzNTkzNzYsImV4cCI6MjEwOTkzNTM3Nn0.JExxu95V4j568F0pXIrTqv0xxbiJhBKtJl60nx4GUcs';

var POSTS_URL = SUPABASE_URL + '/rest/v1/posts';
var POSTS_GET_URL = POSTS_URL + '?select=id,title,location,image&order=created_at.desc';
var DEFAULT_IMAGE = '/src/images/sf-boat.jpg';

function supabaseHeaders(extra) {
  var headers = {
    'apikey': SUPABASE_ANON_KEY,
    'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
  for (var key in extra || {}) {
    headers[key] = extra[key];
  }
  return headers;
}

// Supabase regresa un arreglo; Firebase regresaba un objeto. Aceptamos ambos.
function toPostArray(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  var arr = [];
  for (var key in data) arr.push(data[key]);
  return arr;
}
