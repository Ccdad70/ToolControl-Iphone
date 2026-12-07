function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

// URLs are treated as data, never interpreted as markup/code.
function validStreamUrl(value, {localDemo=false}={}) {
  if (typeof value !== 'string' || !value.trim() || value.length > 3000) return false;
  const trimmed = value.trim();
  if (localDemo && /^\.\/media\/[\w.\-/]+\.mp4$/i.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch { return false; }
}
function validImageUrl(value, {localDemo=false}={}) {
  if (!value) return true;
  if (localDemo && /^assets\/[\w.\-/]+\.(png|jpe?g|webp)$/i.test(String(value))) return true;
  try { const u = new URL(value); return u.protocol === 'https:'; }
  catch { return false; }
}
function normalizeItem(raw, {allowDemo=false}={}) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = ['live','movie','series'].includes(raw.kind) ? raw.kind : null;
  if (!kind || !validStreamUrl(raw.url, {localDemo: allowDemo})) return null;
  const title = String(raw.title ?? '').trim().slice(0, 100);
  if (!title) return null;
  const safe = {
    id: String(raw.id || `entry-${cryptoRandom()}`).slice(0, 100),
    title,
    kind,
    url: raw.url.trim(),
    category: String(raw.category || (kind === 'live' ? 'General' : 'Entretenimiento')).trim().slice(0, 50),
    description: String(raw.description || '').trim().slice(0, 500),
    year: String(raw.year || '').slice(0, 4),
    image: validImageUrl(raw.image, {localDemo: allowDemo && Boolean(raw.sample)}) ? String(raw.image || '') : '',
    season: Number.isInteger(Number(raw.season)) ? Math.max(0, Math.min(99, Number(raw.season))) : 0,
    episode: Number.isInteger(Number(raw.episode)) ? Math.max(0, Math.min(999, Number(raw.episode))) : 0,
    seriesName: String(raw.seriesName || '').trim().slice(0, 100),
    sample: Boolean(raw.sample && allowDemo),
    source: String(raw.source || 'manual').slice(0, 100)
  };
  return safe;
}
function cryptoRandom() { return Math.random().toString(36).slice(2, 12); }
function parseM3U(text, source='M3U importada') {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new Error('Lista M3U demasiado grande (máximo 2 MB).');
  const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/);
  const result = [];
  let meta = null;
  for (const lineRaw of lines) {
    const line = lineRaw.trim();
    if (/^#EXTINF:/i.test(line)) {
      const fields = line.match(/group-title\s*=\s*["']([^"']*)["']/i);
      const image = line.match(/tvg-logo\s*=\s*["']([^"']*)["']/i);
      const comma = line.indexOf(',');
      meta = {
        title: comma < 0 ? 'Canal' : line.slice(comma+1).trim() || 'Canal',
        category: fields?.[1] || 'General', image: image?.[1] || ''
      };
    } else if (line && !line.startsWith('#')) {
      if (validStreamUrl(line)) {
        const item = normalizeItem({kind:'live', title: meta?.title || `Canal ${result.length+1}`,
          category: meta?.category || 'General', image: meta?.image || '', url:line,
          source}, {allowDemo:false});
        if (item) result.push(item);
      }
      meta = null;
      if (result.length >= 500) break;
    }
  }
  return result;
}
function normalizeCatalogSearch(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();}
function chooseItems(items, {kind, category='Todos', q=''}={}) {
  const query = normalizeCatalogSearch(q);
  return items.filter(item => (!kind || item.kind === kind)
    && (category === 'Todos' || item.category === category)
    && (!query || [item.title,item.category,item.description,item.seriesName]
      .some(part => normalizeCatalogSearch(part).includes(query))));
}
function filterPrivateMovies(items, q){
 const query=normalizeCatalogSearch(q);
 return query?items.filter(it=>normalizeCatalogSearch(it.title).includes(query)):items;
}

const esc=escapeHTML;
const DEMO_IMAGES={};const DEMO_MEDIA={};
const DB='nevix-personal-v1.0'; // Conserva datos V1.0 del usuario
const ICONS={inicio:'⌂',live:'▣',movie:'▤',series:'▦',favorites:'♡',apps:'▦',search:'⌕',admin:'⚙'};
const NAMES={inicio:'Inicio',live:'TV en vivo',movie:'Películas',series:'Series',favorites:'Mi lista',apps:'Apps',search:'Buscar',admin:'Panel privado'};
const nevixAdmin=window.nevixIsAdministrator===true;
if(!nevixAdmin)delete NAMES.admin;
const SAMPLES=[];

// Señales HLS accesibles públicamente desde emisores o proveedores; NÉVIX no reemite ni aloja videos.
// Su reproducción está sujeta al permiso, CORS, región y disponibilidad del emisor.
const OFFICIAL_EMBEDS=[
 {
  "id": "embed-us-cbs",
  "title": "CBS News 24/7 · Canal oficial",
  "short": "CBS News 24/7",
  "flag": "🇺🇸",
  "genre": "Noticias",
  "videoId": "b0ZhJhN_Sn8",
  "website": "https://www.cbsnews.com/live/",
  "description": "Transmisión publicada por CBS News en YouTube. Puede cambiar de enlace o restringir la reproducción integrada.",
  "kind": "live",
  "category": "🇺🇸 Estados Unidos",
  "url": "https://www.youtube.com/watch?v=b0ZhJhN_Sn8",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-us-abc",
  "title": "ABC News Live · Canal oficial",
  "short": "ABC News Live",
  "flag": "🇺🇸",
  "genre": "Noticias",
  "videoId": "KQhNZQ_Uag8",
  "website": "https://abcnews.com/live",
  "description": "Emisión gratuita de ABC News en YouTube, sujeta a permisos de inserción.",
  "kind": "live",
  "category": "🇺🇸 Estados Unidos",
  "url": "https://www.youtube.com/watch?v=KQhNZQ_Uag8",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-us-nbc",
  "title": "NBC News NOW · Canal oficial",
  "short": "NBC News NOW",
  "flag": "🇺🇸",
  "genre": "Noticias",
  "videoId": "65kQUIlyM-4",
  "website": "https://www.nbcnews.com/now",
  "description": "NBC News NOW ofrece programación gratuita en vivo. Esta emisión de YouTube puede cambiar.",
  "kind": "live",
  "category": "🇺🇸 Estados Unidos",
  "url": "https://www.youtube.com/watch?v=65kQUIlyM-4",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-us-nasa",
  "title": "NASA · Estación Espacial en vivo",
  "short": "NASA ISS",
  "flag": "🇺🇸",
  "genre": "Ciencia",
  "videoId": "ROboUHfPUrU",
  "website": "https://www.nasa.gov/live/",
  "description": "Imágenes gratuitas de la Estación Espacial Internacional desde la transmisión oficial de NASA.",
  "kind": "live",
  "category": "🇺🇸 Estados Unidos",
  "url": "https://www.youtube.com/watch?v=ROboUHfPUrU",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-de-dwes",
  "title": "DW Español · En vivo",
  "short": "DW Español",
  "flag": "🇩🇪",
  "genre": "Noticias",
  "videoId": "jRnqxURJ120",
  "website": "https://www.dw.com/es/",
  "description": "Reproductor de la emisión oficial de DW Español publicada en YouTube.",
  "kind": "live",
  "category": "🇩🇪 Alemania",
  "url": "https://www.youtube.com/watch?v=jRnqxURJ120",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-de-dwen",
  "title": "DW News · Live",
  "short": "DW News",
  "flag": "🇩🇪",
  "genre": "Noticias",
  "videoId": "LuKwFajn37U",
  "website": "https://www.dw.com/",
  "description": "Reproductor de DW News en inglés desde YouTube.",
  "kind": "live",
  "category": "🇩🇪 Alemania",
  "url": "https://www.youtube.com/watch?v=LuKwFajn37U",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-fr-francees",
  "title": "France 24 Español · En vivo",
  "short": "France 24 Español",
  "flag": "🇫🇷",
  "genre": "Noticias",
  "videoId": "zTv0hCakAhg",
  "website": "https://www.france24.com/es/en-vivo",
  "description": "Emisión pública de France 24 Español desde su canal oficial.",
  "kind": "live",
  "category": "🇫🇷 Francia",
  "url": "https://www.youtube.com/watch?v=zTv0hCakAhg",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 },
 {
  "id": "embed-fr-franceen",
  "title": "France 24 English · Live",
  "short": "France 24 English",
  "flag": "🇫🇷",
  "genre": "Noticias",
  "videoId": "HvZt-nh9sGg",
  "website": "https://www.france24.com/en/live",
  "description": "Emisión pública de France 24 en inglés desde su canal de YouTube.",
  "kind": "live",
  "category": "🇫🇷 Francia",
  "url": "https://www.youtube.com/watch?v=HvZt-nh9sGg",
  "embedType": "youtube",
  "source": "YouTube oficial del emisor",
  "direct": true,
  "image": ""
 }
];
const LATAM_OFFICIAL_EMBEDS=[
 {
  "id": "embed-co-caracol",
  "title": "Noticias Caracol · Señal digital 24/7",
  "short": "Noticias Caracol",
  "flag": "🇨🇴",
  "category": "🇨🇴 Colombia",
  "kind": "live",
  "genre": "Noticias",
  "embedType": "youtube",
  "videoId": "3XSq72ENrI8",
  "url": "https://www.youtube.com/watch?v=3XSq72ENrI8",
  "website": "https://www.noticiascaracol.com/",
  "description": "Señal digital gratuita publicada por Noticias Caracol en su canal oficial. El directo y la inserción pueden cambiar.",
  "direct": true,
  "source": "Publicación del emisor en YouTube",
  "image": "",
  "verifiedPlayback": false
 },
 {
  "id": "embed-co-rcn",
  "title": "Noticias RCN · Directo oficial",
  "short": "Noticias RCN",
  "flag": "🇨🇴",
  "category": "🇨🇴 Colombia",
  "kind": "live",
  "genre": "Noticias",
  "official": true,
  "embedType": "official-link",
  "url": "https://www.youtube.com/@NoticiasRCN/live",
  "website": "https://www.noticiasrcn.com/",
  "description": "Se retiró el identificador de video antiguo que daba «Video no disponible». Un toque abre el directo vigente publicado por la cuenta oficial en YouTube; la reproducción integrada de esta emisión no está confirmada.",
  "direct": false,
  "unverified": true,
  "source": "Canal oficial de Noticias RCN",
  "image": "",
  "verifiedPlayback": false
 },
 {
  "id": "embed-ar-c5n",
  "title": "C5N · En vivo",
  "short": "C5N",
  "flag": "🇦🇷",
  "category": "🇦🇷 Argentina",
  "kind": "live",
  "genre": "Noticias",
  "embedType": "youtube",
  "videoId": "VWhQ6xspnSc",
  "url": "https://www.youtube.com/watch?v=VWhQ6xspnSc",
  "website": "https://www.c5n.com/vivo",
  "description": "Transmisión gratuita publicada por C5N en su canal verificado de YouTube.",
  "direct": true,
  "source": "Publicación del emisor en YouTube",
  "image": "",
  "verifiedPlayback": false
 },
 {
  "id": "embed-ar-canal26",
  "title": "Canal 26 · En vivo",
  "short": "Canal 26",
  "flag": "🇦🇷",
  "category": "🇦🇷 Argentina",
  "kind": "live",
  "genre": "Noticias",
  "embedType": "youtube",
  "videoId": "Y-SLxh1osvg",
  "url": "https://www.youtube.com/watch?v=Y-SLxh1osvg",
  "website": "https://www.canal26.com/",
  "description": "Emisión gratuita de Canal 26 difundida desde su cuenta oficial de YouTube.",
  "direct": true,
  "source": "Publicación del emisor en YouTube",
  "image": "",
  "verifiedPlayback": false
 },
 {
  "id": "embed-ar-ln",
  "title": "LN+ · En vivo",
  "short": "LN+",
  "flag": "🇦🇷",
  "category": "🇦🇷 Argentina",
  "kind": "live",
  "genre": "Noticias",
  "embedType": "youtube",
  "videoId": "G5pHuBCqgrs",
  "url": "https://www.youtube.com/watch?v=G5pHuBCqgrs",
  "website": "https://www.lanacion.com.ar/lnmas/",
  "description": "Emisión en vivo de LN+ publicada por LA NACION en YouTube.",
  "direct": true,
  "source": "Publicación del emisor en YouTube",
  "image": "",
  "verifiedPlayback": false
 },
 {
  "id": "embed-ar-tvp",
  "title": "Televisión Pública Argentina · En vivo",
  "short": "Televisión Pública",
  "flag": "🇦🇷",
  "category": "🇦🇷 Argentina",
  "kind": "live",
  "genre": "General",
  "embedType": "youtube",
  "videoId": "YCjVyOeej3o",
  "url": "https://www.youtube.com/watch?v=YCjVyOeej3o",
  "website": "https://www.tvpublica.com.ar/",
  "description": "Emisión de Televisión Pública Argentina desde su cuenta verificada en YouTube.",
  "direct": true,
  "source": "Publicación del emisor en YouTube",
  "image": "",
  "verifiedPlayback": false
 }
];
const DIRECT_LIVE_SOURCES=[
  {
    "id": "direct-ve-canali",
    "title": "Canal i · En vivo",
    "category": "🇻🇪 Venezuela",
    "flag": "🇻🇪",
    "short": "Canal i",
    "genre": "Variedades",
    "url": "https://streaming.canal-i.com/canal-i/live/master.m3u8",
    "website": "https://www.canal-i.com/",
    "description": "Señal pública HLS asociada al dominio de Canal i. Reproducción sujeta a disponibilidad y restricciones del emisor.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-ve-aguacate",
    "title": "Aguacate TV · En vivo",
    "category": "🇻🇪 Venezuela",
    "flag": "🇻🇪",
    "short": "Aguacate TV",
    "genre": "Televisión local",
    "url": "https://stream.aguacatetv.com:3949/hybrid/play.m3u8",
    "website": "https://aguacatetv.com/",
    "description": "Señal pública de Aguacate TV. Puede estar fuera de línea según su programación.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-ve-guaro",
    "title": "Guaro TV · En vivo",
    "category": "🇻🇪 Venezuela",
    "flag": "🇻🇪",
    "short": "Guaro TV",
    "genre": "Televisión regional",
    "url": "https://stream.guarotv.net:3592/hybrid/play.m3u8",
    "website": "https://guarotv.net/",
    "description": "Televisión regional venezolana. Disponibilidad y reproducción sujetas al emisor.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-ve-maxima",
    "title": "Máxima TV · En vivo",
    "category": "🇻🇪 Venezuela",
    "flag": "🇻🇪",
    "short": "Máxima TV",
    "genre": "Televisión regional",
    "url": "https://maximatv.net/hls/stream.m3u8",
    "website": "https://maximatv.net/",
    "description": "Transmisión pública desde el dominio del canal, sujeta a disponibilidad.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-us-abc",
    "title": "ABC News Live · Directo",
    "category": "🇺🇸 Estados Unidos",
    "flag": "🇺🇸",
    "short": "ABC News",
    "genre": "Noticias",
    "url": "https://abcnews-streams.akamaized.net/hls/live/2023560/abcnewshudson1/master.m3u8",
    "website": "https://abcnews.com/Live",
    "description": "Señal informativa gratuita distribuida desde la infraestructura de ABC News. Requiere acceso válido según el proveedor.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-us-cbs",
    "title": "CBS News 24/7 · Directo",
    "category": "🇺🇸 Estados Unidos",
    "flag": "🇺🇸",
    "short": "CBS News",
    "genre": "Noticias",
    "url": "https://cbsnews.akamaized.net/hls/live/2020607/cbsnlineup_8/master.m3u8",
    "website": "https://www.cbsnews.com/live/",
    "description": "Canal de noticias gratuito. La reproducción depende de las condiciones del proveedor.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-us-bloomberg",
    "title": "Bloomberg TV US · Directo",
    "category": "🇺🇸 Estados Unidos",
    "flag": "🇺🇸",
    "short": "Bloomberg",
    "genre": "Economía",
    "url": "https://bloomberg.com/media-manifest/streams/us.m3u8",
    "website": "https://www.bloomberg.com/live",
    "description": "Señal informativa de economía del dominio del canal. Puede requerir controles de acceso del proveedor.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-us-qvc",
    "title": "QVC USA · Directo",
    "category": "🇺🇸 Estados Unidos",
    "flag": "🇺🇸",
    "short": "QVC",
    "genre": "Compras y estilo de vida",
    "url": "https://qvc-amd-live.akamaized.net/hls/live/2034113/lsqvc1us/master.m3u8",
    "website": "https://www.qvc.com/",
    "description": "Señal abierta de compras y estilo de vida. Es programación comercial.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-de-dw",
    "title": "DW Español · Directo",
    "category": "🇩🇪 Alemania",
    "flag": "🇩🇪",
    "short": "DW Español",
    "genre": "Noticias internacionales",
    "url": "https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/master.m3u8",
    "website": "https://www.dw.com/es/",
    "description": "Transmisión gratuita informativa en español. Puede haber restricciones de reproducción en aplicaciones de terceros.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  },
  {
    "id": "direct-fr-france24",
    "title": "France 24 Español · Directo",
    "category": "🇫🇷 Francia",
    "flag": "🇫🇷",
    "short": "France 24",
    "genre": "Noticias internacionales",
    "url": "https://live.france24.com/hls/live/2037220-b/F24_ES_HI_HLS/master_2300.m3u8",
    "website": "https://www.france24.com/es/",
    "description": "Transmisión gratuita en español desde infraestructura de France 24. Puede variar por ubicación.",
    "kind": "live",
    "image": "",
    "source": "Señal HLS pública del emisor",
    "direct": true, "unverified": true
  }
];
// Películas y episodios gratuitos bajo licencias abiertas, sin suscripción.
// Atribuciones completas y URLs de origen: https://studio.blender.org/films/
// Fuente de enlaces directos: https://www.thestudio.io/osvideo/
const OPEN_MOVIES=[];

// Selección de títulos con identificadores oficiales de Netflix.
// No conecta ni almacena credenciales; Netflix controla cuenta, perfil y reproducción.
const NETFLIX_CATALOG=[
 {
  "id": "netflix-81330790",
  "kind": "movie",
  "netflix": true,
  "title": "Havoc",
  "short": "Havoc",
  "category": "Acción",
  "year": "2025",
  "genre": "Acción",
  "description": "Un detective se adentra en los bajos fondos criminales de su ciudad.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81330790",
  "titleUrl": "https://www.netflix.com/title/81330790",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81307099",
  "kind": "movie",
  "netflix": true,
  "title": "Back in Action",
  "short": "Back in Action",
  "category": "Acción y comedia",
  "year": "2025",
  "genre": "Acción y comedia",
  "description": "Dos espías retirados deben volver a la acción.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81307099",
  "titleUrl": "https://www.netflix.com/title/81307099",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81498621",
  "kind": "movie",
  "netflix": true,
  "title": "KPop Demon Hunters",
  "short": "KPop Demon Hunters",
  "category": "Animación",
  "year": "2025",
  "genre": "Animación",
  "description": "Un grupo de artistas combate fuerzas sobrenaturales.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81498621",
  "titleUrl": "https://www.netflix.com/title/81498621",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81157729",
  "kind": "movie",
  "netflix": true,
  "title": "Rebel Ridge",
  "short": "Rebel Ridge",
  "category": "Suspenso",
  "year": "2024",
  "genre": "Suspenso",
  "description": "Un antiguo marine se enfrenta a la corrupción de un pueblo.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81157729",
  "titleUrl": "https://www.netflix.com/title/81157729",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81314956",
  "kind": "movie",
  "netflix": true,
  "title": "Leave the World Behind",
  "short": "Leave the World Behind",
  "category": "Suspenso",
  "year": "2023",
  "genre": "Suspenso",
  "description": "Unas vacaciones familiares toman un giro aterrador.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81314956",
  "titleUrl": "https://www.netflix.com/title/81314956",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81309354",
  "kind": "movie",
  "netflix": true,
  "title": "The Adam Project",
  "short": "The Adam Project",
  "category": "Ciencia ficción",
  "year": "2022",
  "genre": "Ciencia ficción",
  "description": "Un piloto espacial busca salvar el futuro junto a su yo más joven.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81309354",
  "titleUrl": "https://www.netflix.com/title/81309354",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81406219",
  "kind": "movie",
  "netflix": true,
  "title": "Enola Holmes 2",
  "short": "Enola Holmes 2",
  "category": "Misterio",
  "year": "2022",
  "genre": "Misterio",
  "description": "La detective Enola Holmes investiga una desaparición.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81406219",
  "titleUrl": "https://www.netflix.com/title/81406219",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81161626",
  "kind": "movie",
  "netflix": true,
  "title": "Red Notice",
  "short": "Red Notice",
  "category": "Acción y comedia",
  "year": "2021",
  "genre": "Acción y comedia",
  "description": "Dos rivales participan en una arriesgada persecución internacional.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81161626",
  "titleUrl": "https://www.netflix.com/title/81161626",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81160697",
  "kind": "movie",
  "netflix": true,
  "title": "The Gray Man",
  "short": "The Gray Man",
  "category": "Acción",
  "year": "2022",
  "genre": "Acción",
  "description": "Un agente perseguido trata de sobrevivir a una conspiración.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81160697",
  "titleUrl": "https://www.netflix.com/title/81160697",
  "free": false,
  "openLicense": false,
  "image": ""
 },
 {
  "id": "netflix-81458416",
  "kind": "movie",
  "netflix": true,
  "title": "Glass Onion: A Knives Out Mystery",
  "short": "Glass Onion: A Knives Out Mystery",
  "category": "Misterio",
  "year": "2022",
  "genre": "Misterio",
  "description": "Benoit Blanc resuelve un enigma en una isla privada.",
  "source": "Netflix · cuenta requerida",
  "url": "https://www.netflix.com/watch/81458416",
  "titleUrl": "https://www.netflix.com/title/81458416",
  "free": false,
  "openLicense": false,
  "image": ""
 }
];
const OPEN_SERIES=[];

// Directorio adicional de acceso oficial para emisoras que no permiten integración directa.
const OFFICIAL_SOURCES=[
 {
  "id": "official-ve-televen",
  "kind": "live",
  "title": "Televen — plan gratuito",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "Televen",
  "genre": "Canal oficial",
  "url": "https://registro.televenmax.com.ve/",
  "image": "",
  "description": "Entretenimiento, noticias y programación nacional. Acceso oficial con registro gratuito; otros canales requieren plan de pago.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-ve-venevision",
  "kind": "live",
  "title": "Venevisión Play",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "Venevisión",
  "genre": "Canal oficial",
  "url": "https://venevisionplay.com/",
  "image": "",
  "description": "Señal y contenido oficial; su disponibilidad puede variar por derechos de transmisión o ubicación.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-ve-vpitv",
  "kind": "live",
  "title": "VPItv en vivo",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "VPItv",
  "genre": "Canal oficial",
  "url": "https://vpitv.com/en-vivo/",
  "image": "",
  "description": "Noticias y programación informativa venezolana en el sitio oficial.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-ve-tves",
  "kind": "live",
  "title": "TVES en vivo",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "TVES",
  "genre": "Canal oficial",
  "url": "https://www.tves.gob.ve/en-vivo/",
  "image": "",
  "description": "Televisión cultural y entretenimiento desde el reproductor oficial de TVES.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-ve-globovision",
  "kind": "live",
  "title": "Globovisión",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "Globovisión",
  "genre": "Canal oficial",
  "url": "https://www.globovision.com/",
  "image": "",
  "description": "Noticias, entrevistas y señal en vivo desde su web oficial.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-ve-telesur",
  "kind": "live",
  "title": "teleSUR",
  "category": "🇻🇪 Venezuela",
  "flag": "🇻🇪",
  "short": "teleSUR",
  "genre": "Canal oficial",
  "url": "https://www.telesurtv.net/",
  "image": "",
  "description": "Noticias internacionales y programación informativa desde la web de teleSUR.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-us-abc",
  "kind": "live",
  "title": "ABC News Live",
  "category": "🇺🇸 Estados Unidos",
  "flag": "🇺🇸",
  "short": "ABC News",
  "genre": "Canal oficial",
  "url": "https://abcnews.com/Live",
  "image": "",
  "description": "Noticias gratuitas las 24 horas, a través del sitio oficial de ABC News.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-us-cbs",
  "kind": "live",
  "title": "CBS News 24/7",
  "category": "🇺🇸 Estados Unidos",
  "flag": "🇺🇸",
  "short": "CBS News",
  "genre": "Canal oficial",
  "url": "https://www.cbsnews.com/live/",
  "image": "",
  "description": "Noticias en directo gratuitas desde CBS News.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-us-nbc",
  "kind": "live",
  "title": "NBC News NOW",
  "category": "🇺🇸 Estados Unidos",
  "flag": "🇺🇸",
  "short": "NBC NOW",
  "genre": "Canal oficial",
  "url": "https://www.nbcnews.com/now",
  "image": "",
  "description": "Noticias gratuitas en directo desde NBC News NOW; no equivale al canal NBC general.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-us-nasa",
  "kind": "live",
  "title": "NASA+",
  "category": "🇺🇸 Estados Unidos",
  "flag": "🇺🇸",
  "short": "NASA+",
  "genre": "Canal oficial",
  "url": "https://plus.nasa.gov/",
  "image": "",
  "description": "Documentales, ciencia y cobertura de misiones. El contenido en directo depende de la programación de NASA.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-us-pbs",
  "kind": "live",
  "title": "PBS — señal local",
  "category": "🇺🇸 Estados Unidos",
  "flag": "🇺🇸",
  "short": "PBS",
  "genre": "Canal oficial",
  "url": "https://www.pbs.org/livestream/",
  "image": "",
  "description": "Señal de la estación pública local; puede requerir estar dentro de su zona geográfica.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-es-rtve",
  "kind": "live",
  "title": "RTVE Canal 24 Horas",
  "category": "🇪🇸 España",
  "flag": "🇪🇸",
  "short": "RTVE 24h",
  "genre": "Canal oficial",
  "url": "https://www.rtve.es/play/videos/directo/canales-lineales/24h/",
  "image": "",
  "description": "Noticias españolas en RTVE Play. Algunos programas pueden estar limitados por país.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-de-dw",
  "kind": "live",
  "title": "DW Español",
  "category": "🇩🇪 Alemania",
  "flag": "🇩🇪",
  "short": "DW Español",
  "genre": "Canal oficial",
  "url": "https://www.dw.com/es/",
  "image": "",
  "description": "Actualidad internacional y documentales de Deutsche Welle en español.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-fr-france24",
  "kind": "live",
  "title": "France 24 Español",
  "category": "🇫🇷 Francia",
  "flag": "🇫🇷",
  "short": "France 24",
  "genre": "Canal oficial",
  "url": "https://www.france24.com/es/",
  "image": "",
  "description": "Noticias internacionales en español desde France 24.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-fr-arte",
  "kind": "live",
  "title": "ARTE",
  "category": "🇫🇷 Francia",
  "flag": "🇫🇷",
  "short": "ARTE",
  "genre": "Canal oficial",
  "url": "https://www.arte.tv/es/",
  "image": "",
  "description": "Canal cultural con documentales, películas y programas. Restricciones regionales según los derechos.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-pt-rtp",
  "kind": "live",
  "title": "RTP Play — directo",
  "category": "🇵🇹 Portugal",
  "flag": "🇵🇹",
  "short": "RTP Play",
  "genre": "Canal oficial",
  "url": "https://www.rtp.pt/play/direto",
  "image": "",
  "description": "Canales públicos portugueses, noticias y entretenimiento; parte de la programación se restringe por territorio.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-mx-once",
  "kind": "live",
  "title": "Canal Once",
  "category": "🇲🇽 México",
  "flag": "🇲🇽",
  "short": "Canal Once",
  "genre": "Canal oficial",
  "url": "https://canalonce.mx/en-vivo",
  "image": "",
  "description": "Cultura, documentales, noticias y señal oficial mexicana; algunas señales restringidas en EE. UU.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-cl-24",
  "kind": "live",
  "title": "24 Horas TVN",
  "category": "🇨🇱 Chile",
  "flag": "🇨🇱",
  "short": "24 Horas",
  "genre": "Canal oficial",
  "url": "https://www.24horas.cl/envivo",
  "image": "",
  "description": "Informativos y señal de noticias chilenas desde el portal oficial de TVN.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-br-tvbrasil",
  "kind": "live",
  "title": "TV Brasil",
  "category": "🇧🇷 Brasil",
  "flag": "🇧🇷",
  "short": "TV Brasil",
  "genre": "Canal oficial",
  "url": "https://tvbrasil.ebc.com.br/webtv/",
  "image": "",
  "description": "Televisión pública brasileña; parte de la programación puede no transmitirse en la web.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-jp-nhk",
  "kind": "live",
  "title": "NHK WORLD-JAPAN",
  "category": "🇯🇵 Japón",
  "flag": "🇯🇵",
  "short": "NHK WORLD",
  "genre": "Canal oficial",
  "url": "https://www3.nhk.or.jp/nhkworld/en/live/",
  "image": "",
  "description": "Noticias y cultura japonesa en inglés en la señal internacional oficial.",
  "source": "Sitio oficial del proveedor",
  "official": true
 },
 {
  "id": "official-qa-alj",
  "kind": "live",
  "title": "Al Jazeera English",
  "category": "🇶🇦 Catar",
  "flag": "🇶🇦",
  "short": "Al Jazeera",
  "genre": "Canal oficial",
  "url": "https://www.aljazeera.com/live/",
  "image": "",
  "description": "Noticias internacionales en inglés desde el sitio oficial.",
  "source": "Sitio oficial del proveedor",
  "official": true
 }
];

// Directorio de señales públicas de terceros. Que una URL sea pública NO prueba licencia ni compatibilidad.
// El usuario decide qué país cargar; no almacenamos ni retransmitimos los videos.
const DOCUMENTARY_EMBEDS=[{"id":"doc-natgeo-youtube-eydd5u7fqxq","title":"NatGeo · YouTube","short":"NatGeo","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y documentales","embedType":"youtube","videoId":"EYDd5U7fQXQ","url":"https://www.youtube.com/watch?v=EYDd5U7fQXQ","source":"Enlace de YouTube proporcionado por el usuario; emisor no verificado","direct":true,"image":"https://i.ytimg.com/vi/EYDd5U7fQXQ/hqdefault.jpg"},{"id":"doc-love-es","title":"Love Nature en Español","short":"Love Nature en Español","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"MswfEoVR-yw","url":"https://www.youtube.com/watch?v=MswfEoVR-yw","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/MswfEoVR-yw/hqdefault.jpg"},{"id":"doc-love-en","title":"Love Nature","short":"Love Nature","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"Zns4k_dICzs","url":"https://www.youtube.com/watch?v=Zns4k_dICzs","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/Zns4k_dICzs/hqdefault.jpg"},{"id":"doc-directo-natura","title":"Directo Natura","short":"Directo Natura","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"JZ2NxbbBpEA","url":"https://www.youtube.com/watch?v=JZ2NxbbBpEA","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/JZ2NxbbBpEA/hqdefault.jpg"},{"id":"doc-africam","title":"Africam","short":"Africam","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"vr4o_AsrU1k","url":"https://www.youtube.com/watch?v=vr4o_AsrU1k","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/vr4o_AsrU1k/hqdefault.jpg"},{"id":"doc-planet-doc","title":"Planet Doc","short":"Planet Doc","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"81YDIGsHyLs","url":"https://www.youtube.com/watch?v=81YDIGsHyLs","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/81YDIGsHyLs/hqdefault.jpg"},{"id":"doc-wildearth","title":"WildEarth","short":"WildEarth","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"UyiIiqQ_SaI","url":"https://www.youtube.com/watch?v=UyiIiqQ_SaI","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/UyiIiqQ_SaI/hqdefault.jpg"},{"id":"doc-explore","title":"Explore.org · Océanos","short":"Explore.org","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Naturaleza y animales","embedType":"youtube","videoId":"og8bbxl0iW8","url":"https://www.youtube.com/watch?v=og8bbxl0iW8","source":"YouTube oficial del emisor","direct":true,"image":"https://i.ytimg.com/vi/og8bbxl0iW8/hqdefault.jpg"}];
const COUNTRIES=[
 ['doc','🌿','Documentales'],
 ['ve','🇻🇪','Venezuela'],['us','🇺🇸','Estados Unidos'],['mx','🇲🇽','México'],['co','🇨🇴','Colombia'],
 ['ar','🇦🇷','Argentina'],['es','🇪🇸','España'],['pe','🇵🇪','Perú'],['cl','🇨🇱','Chile'],
 ['br','🇧🇷','Brasil'],['pt','🇵🇹','Portugal'],['ec','🇪🇨','Ecuador'],['bo','🇧🇴','Bolivia'],
 ['uy','🇺🇾','Uruguay'],['py','🇵🇾','Paraguay'],['cr','🇨🇷','Costa Rica'],['pa','🇵🇦','Panamá'],
 ['do','🇩🇴','República Dominicana'],['cu','🇨🇺','Cuba'],['pr','🇵🇷','Puerto Rico'],['gt','🇬🇹','Guatemala'],
 ['hn','🇭🇳','Honduras'],['sv','🇸🇻','El Salvador'],['ni','🇳🇮','Nicaragua'],['ca','🇨🇦','Canadá'],
 ['fr','🇫🇷','Francia'],['de','🇩🇪','Alemania'],['gb','🇬🇧','Reino Unido'],['it','🇮🇹','Italia'],
 ['ch','🇨🇭','Suiza'],['nl','🇳🇱','Países Bajos'],['be','🇧🇪','Bélgica'],['ie','🇮🇪','Irlanda'],
 ['se','🇸🇪','Suecia'],['no','🇳🇴','Noruega'],['dk','🇩🇰','Dinamarca'],['fi','🇫🇮','Finlandia'],
 ['pl','🇵🇱','Polonia'],['gr','🇬🇷','Grecia'],['tr','🇹🇷','Turquía'],['ro','🇷🇴','Rumanía'],
 ['ru','🇷🇺','Rusia'],['ua','🇺🇦','Ucrania'],['jp','🇯🇵','Japón'],['kr','🇰🇷','Corea del Sur'],
 ['in','🇮🇳','India'],['cn','🇨🇳','China'],['tw','🇹🇼','Taiwán'],['th','🇹🇭','Tailandia'],
 ['ph','🇵🇭','Filipinas'],['id','🇮🇩','Indonesia'],['au','🇦🇺','Australia'],['nz','🇳🇿','Nueva Zelanda'],
 ['za','🇿🇦','Sudáfrica'],['eg','🇪🇬','Egipto'],['ma','🇲🇦','Marruecos'],['il','🇮🇱','Israel'],
 ['int','🌍','Internacionales']
];
function uniqueHash(str){let n=2166136261;for(let i=0;i<str.length;i++){n^=str.charCodeAt(i);n=Math.imul(n,16777619);}return (n>>>0).toString(36);}

function parseCountryPlaylist(text,country){
 // Señales oficiales y comunitarias con estado verified para todos los países; la lista comunitaria blanca se aplica únicamente a Venezuela.
 if(typeof text!=='string'||text.length>3000000)throw Error('Lista demasiado grande');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
 const items=[]; const seen=new Set();
 for(let i=0;i<lines.length-1;i++){
  const meta=lines[i].trim();
  if(!meta.startsWith('#EXTINF:'))continue;
  const community=/x-tier\s*=\s*["']community["']/i.test(meta);
  /* community status verified is allowed for all countries; a browser video probe is still required */
  if(community&&!/x-status\s*=\s*["']verified["']/i.test(meta))continue;
  if(/x-status\s*=\s*["'](?:restricted|unreachable|invalid|intermittent|unknown)["']/i.test(meta))continue;
  const url=String(lines[i+1]||'').trim();
  if(!/^https:\/\//i.test(url)||!/\.m3u8(?:[?#]|$)/i.test(url)||seen.has(url))continue;
  const title=meta.slice(meta.indexOf(',')+1).trim()||'Canal gratuito';
  if(country[0]==='ve'&&REMOVED_VE_CHANNELS.test(title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()))continue;
  if(country[0]==='ve'&&community&&!/^(?:Telesur(?: \(English HD\))?|TVes|PromarTV|ShowVen TV|Televisora de Oriente|Vepaco TV|Catatumbo TV|Grande TV|Isla TV|TVS|Canal C del Zulia|Tu TV|BTA TV)$/i.test(title))continue;
  if(/\b(adult|xxx|porn|casino|gambling)\b/i.test(title))continue;
  if(community&&/^(?:canal 11|sport\s*tv|sky\s*sports|hbo|max premium|disney\s*channel)(?:\b|\s|$)/i.test(title))continue;
  seen.add(url);
  const group=(meta.match(/group-title\s*=\s*["']([^"']+)["']/i)||[])[1]||'TV gratuita';
  const source=(community?'Nexonic comunidad verificada · ':'Nexonic oficial · ')+country[2];
  const description=community?'Emisión gratuita listada como comunidad verificada por Nexonic. NÉVIX comprueba si el manifiesto HLS es accesible desde tu Samsung; la inserción puede depender del emisor.':'Señal publicada gratuitamente por su emisor; NÉVIX comprueba el manifiesto HLS antes de mostrarla.';
  const image=(meta.match(/tvg-logo\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
   const channelId=(meta.match(/tvg-id\s*=\s*["']([^"']+)["']/i)||[])[1]||'';
   const item=normalizeItem({kind:'live',title,short:title,category:country[1]+' '+country[2],url,source,description,image,direct:true,unverified:community});
  if(item)items.push({...item,id:'official-'+country[0]+'-'+uniqueHash(url),flag:country[1],short:title,channelId,genre:group,verifiedManifest:false,source,countryCode:country[0],direct:true,unverified:community});
 }
 // Mostrar primero noticias y canales generales, sin presumir que los otros son de pago.
 items.sort((a,b)=>{const rank=x=>/news|noticias|general|public|cultura|educa/i.test(x.genre||'')?0:1;return rank(a)-rank(b);});
 return items.slice(0,48);
}
async function checkBrowserStream(it, signal){
 // Una comprobación lenta nunca debe bloquear la selección de otro país.
 if(signal?.aborted)return false;
 const ctrl=new AbortController();
 const cancelManifest=()=>ctrl.abort();
 signal?.addEventListener('abort',cancelManifest,{once:true});
 const manifestTimeout=setTimeout(()=>ctrl.abort(),4500);
 try{
  const response=await fetch(it.url,{mode:'cors',credentials:'omit',cache:'no-store',signal:ctrl.signal,redirect:'follow'});
  if(!response.ok)return false;
  const txt=await response.text();
  if(!txt.trimStart().startsWith('#EXTM3U')||txt.length>500000)return false;
 }catch(_){return false;}
 finally{
  clearTimeout(manifestTimeout);
  signal?.removeEventListener('abort',cancelManifest);
 }
 if(signal?.aborted)return false;
 // La reproducción se comprueba sin mostrar controles ni mensajes técnicos.
 return await new Promise(resolve=>{
  const holder=document.createElement('div');
  holder.setAttribute('aria-hidden','true');
  holder.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;overflow:hidden;z-index:-1';
  const video=document.createElement('video');
  video.setAttribute('muted','');video.muted=true;video.defaultMuted=true;
  video.setAttribute('playsinline','');video.playsInline=true;
  video.autoplay=true;video.preload='auto';
  holder.appendChild(video);document.body.appendChild(holder);
  let hls=null,ended=false,confirmedTimer=null;
  const finish=ok=>{
   if(ended)return;
   ended=true;clearTimeout(t);clearTimeout(confirmedTimer);
   signal?.removeEventListener('abort',cancelVideo);
   try{video.pause();}catch(_){}
   try{hls?.destroy();}catch(_){}
   try{video.removeAttribute('src');video.load();}catch(_){}
   holder.remove();resolve(Boolean(ok));
  };
  const cancelVideo=()=>finish(false);
  let firstTime=null;const confirmed=()=>{if(!ended&&!video.paused&&video.readyState>=2&&video.videoWidth>16&&video.videoHeight>16){if(firstTime===null)firstTime=video.currentTime;else if(video.currentTime-firstTime>=0.5)finish(true);}};
  const t=setTimeout(()=>finish(false),8500);
  signal?.addEventListener('abort',cancelVideo,{once:true});
  if(signal?.aborted){finish(false);return;}
  video.addEventListener('playing',()=>{confirmed();if(!ended)confirmedTimer=setTimeout(confirmed,600);});
  video.addEventListener('timeupdate',confirmed);
  video.addEventListener('loadeddata',()=>{if(!ended&&video.readyState>=2&&!video.paused)confirmed();});
  video.addEventListener('error',()=>finish(false));
  video.addEventListener('encrypted',()=>finish(false));
  try{
   const lib=window.Hls;
   if(lib?.isSupported?.()){
    hls=new lib({enableWorker:true,lowLatencyMode:true,maxBufferLength:4,maxMaxBufferLength:6,fragLoadingMaxRetry:1,manifestLoadingMaxRetry:1,levelLoadingMaxRetry:1});
    hls.on(lib.Events.MEDIA_ATTACHED,()=>{if(!ended)hls.loadSource(it.url);});
    hls.on(lib.Events.MANIFEST_PARSED,()=>{if(!ended)video.play().catch(()=>finish(false));});
    hls.on(lib.Events.ERROR,(_event,data)=>{if(data?.fatal)finish(false);});
    hls.attachMedia(video);
   }else if(video.canPlayType('application/vnd.apple.mpegurl')){
    video.src=it.url;video.play().catch(()=>finish(false));
   }else finish(false);
  }catch(_){finish(false);}
 });
}

const VE_PUBLIC_HLS_CANDIDATES=[
 {name:'Globovisión',url:'https://vcp5.myplaytv.com/globovision/globovision/playlist.m3u8'},
 {name:'Globovisión',url:'https://59d39900ebfb8.streamlock.net/globo-720p/globo-720p/playlist.m3u8'}
];
// Las cuatro tarjetas son visibles aun si ningún HLS pasa la prueba.
// La visibilidad no se confunde con reproducción garantizada.
const VE_FEATURED_CHANNELS=[
 {key:'globovision',name:'Globovisión',website:'https://www.globovision.com/'}
];
function venezuelaFeaturedCards(){
 return VE_FEATURED_CHANNELS.map(e=>{
  const ok=state.worldChannels.find(x=>x.countryCode==='ve'&&x.browserPlayable===true&&
   String(x.short||x.title||'').toLocaleLowerCase('es').startsWith(e.name.toLocaleLowerCase('es'))&&
   !state.failedStreams.includes(x.id));
  const candidate=VE_PUBLIC_HLS_CANDIDATES.find(x=>x.name===e.name);
  return {
   id:'featured-ve-'+e.key,title:e.name,short:e.name,kind:'live',
   category:'🇻🇪 Venezuela',flag:'🇻🇪',genre:e.name==='Meridiano TV'?'Deportes':'Televisión',
   url:ok?.url||candidate?.url||e.website,website:e.website,source:ok?.source||'Señal pública por comprobar',
   description:ok?'La reproducción de imagen fue comprobada recientemente desde este navegador. La disponibilidad y el permiso de integración pueden cambiar.':'Canal gratuito con presencia oficial. La fuente HLS pública está pendiente de comprobar. Puedes tocar para probarla dentro de NÉVIX; si falla, usa el acceso al emisor.',
   direct:true,unverified:!ok,verifiedManifest:Boolean(ok),browserPlayable:Boolean(ok),
   featuredVenezuela:true
  };
 });
}

const REMOVED_VE_CHANNELS=/^(?:televen(?:\b|\s|$)|venevision(?:\b|\s|$)|meridiano(?:\b|\s|$))/i;
function isRemovedVeChannel(it){
 if(!it||it.kind!=='live')return false;
 const isVe=it.countryCode==='ve'||/Venezuela/i.test(String(it.category||''))||/^featured-ve-(?:televen|venevision|meridiano)/.test(String(it.id||''));
 if(!isVe)return false;
 const name=String(it.short||it.title||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 return REMOVED_VE_CHANNELS.test(name)||/^featured-ve-(?:televen|venevision|meridiano)/.test(String(it.id||''));
}
function veExperimentalCandidates(country){
 if(country?.[0]!=='ve')return [];
 return VE_PUBLIC_HLS_CANDIDATES.map((x,i)=>({
  id:'official-ve-'+uniqueHash(x.url),
  title:x.name+' · Señal pública en prueba',
  short:x.name,kind:'live',flag:'🇻🇪',genre:x.name==='Meridiano TV'?'Deportes':'General',
  category:'🇻🇪 Venezuela',url:x.url,
  source:'Lista pública experimental · Venezuela',
  countryCode:'ve',direct:true,unverified:true,verifiedManifest:false,
  description:'Fuente HTTPS atribuida al canal en directorios públicos de IPTV. Solo aparece si su manifiesto HLS responde en tu navegador. Su publicación no acredita permiso de integración ni garantiza imagen, sonido o disponibilidad en tu región.'
 }));
}

let activeCountryLoad=null;
let countryLoadSerial=0;
const countryRetryAt=Object.create(null);
async function loadCountry(code,force=false){
 void loadChannelLogos();
 const country=COUNTRIES.find(x=>x[0]===code);
 if(!country)return toast('Selecciona un país válido.');
 const countryName=country[1]+' '+country[2];
 state.category=countryName;
 state.liveShown=100;
 state.liveQuery='';
 // Una selección nueva tiene prioridad absoluta, incluso si hay una prueba en curso.
 if(activeCountryLoad?.code===code&&!force){render();return;}
 if(activeCountryLoad){activeCountryLoad.controller.abort();activeCountryLoad=null;}
 state.loadingCountry=null;
 state.loadProgress='';
 if(code==='doc'){render();return;}
 const cached=!force&&state.loadedCountries.includes(code)&&state.worldChannels.some(x=>x.countryCode===code&&isVerifiedLive(x));
 const recentEmpty=!force&&Date.now()-(countryRetryAt[code]||0)<90000;
 if(cached||recentEmpty){render();return;}
 if(force)state.failedStreams=state.failedStreams.filter(id=>!id.startsWith('official-'+code+'-'));
 const controller=new AbortController();
 const token=++countryLoadSerial;
 activeCountryLoad={code,token,controller};
 const active=()=>activeCountryLoad?.token===token&&!controller.signal.aborted;
 state.loadingCountry=code;
 state.loadProgress='Preparando los canales de '+country[2]+'…';
 render();
 // La búsqueda puede continuar en segundo plano, pero la pantalla deja de esperar.
 const shortWait=setTimeout(()=>{
  if(!active())return;
  state.loadingCountry=null;
  state.loadProgress='';
  if(state.view==='live'&&state.category===countryName)render();
 },6500);
 // Ni la lista ni la comprobación de señales podrán quedar pendientes indefinidamente.
 const totalLimit=setTimeout(()=>controller.abort(),65000);
 let fetchLimit=null;
 try{
  const playlistCode=code==='gb'?'uk':code;
  const url=code==='int'?'https://shahrukhalid.github.io/nexonic-iptv/playlists/categories/news.m3u':'https://shahrukhalid.github.io/nexonic-iptv/playlists/countries/'+playlistCode+'.m3u';
  fetchLimit=setTimeout(()=>controller.abort(),14000);
  let playlist='';
  try{
   const response=await fetch(url,{mode:'cors',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('Lista principal no disponible');
   playlist=await response.text();
  }catch(primaryError){
   if(!active())return;
   // Official fallback from the same open playlist repository.
   const rawUrl=code==='int'
    ?'https://raw.githubusercontent.com/Shahrukhalid/nexonic-iptv/main/playlists/categories/news.m3u'
    :'https://raw.githubusercontent.com/Shahrukhalid/nexonic-iptv/main/playlists/countries/'+playlistCode+'.m3u';
   const response=await fetch(rawUrl,{mode:'cors',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('No se pudo consultar ninguna fuente de canales gratuitos.');
   playlist=await response.text();
  }
  clearTimeout(fetchLimit);fetchLimit=null;
  if(!active())return;
  const candidates=parseCountryPlaylist(playlist,country).concat(veExperimentalCandidates(country));
  const playable=[],checkedPublicNames=new Set();
  state.worldChannels=state.worldChannels.filter(x=>x.countryCode!==code);
  if(state.view==='live'&&state.category===countryName)render();
  for(let i=0;i<candidates.length;i+=4){
   if(!active())return;
   const results=await Promise.all(candidates.slice(i,i+4).map(async item=>({item,ok:await checkBrowserStream(item,controller.signal)})));
   if(!active())return;
   for(const result of results){
    if(!result.ok||state.failedStreams.includes(result.item.id))continue;
    if(result.item.source.startsWith('Lista pública experimental')){
     if(checkedPublicNames.has(result.item.short))continue;
     checkedPublicNames.add(result.item.short);
    }
    playable.push({...result.item,verifiedManifest:true,browserPlayable:true,verifiedPlayback:true,testedAt:Date.now()});
   }
   state.worldChannels=state.worldChannels.filter(x=>x.countryCode!==code).concat(playable);
   if(state.view==='live'&&state.category===countryName)render();
  }
  if(!active())return;
  if(!state.loadedCountries.includes(code))state.loadedCountries.push(code);
  countryRetryAt[code]=Date.now();
  store();
  if(state.view==='live'&&state.category===countryName)render();
  if(!playable.length)toast('No hay señales HLS comprobadas para '+country[2]+' en este momento.');
 }catch(err){
  if(active()){
   countryRetryAt[code]=Date.now();
   if(state.view==='live'&&state.category===countryName)render();
   toast('No fue posible actualizar '+country[2]+'. Intenta de nuevo más tarde.');
  }
 }finally{
  if(fetchLimit!==null)clearTimeout(fetchLimit);
  clearTimeout(shortWait);clearTimeout(totalLimit);
  if(activeCountryLoad?.token===token){
   activeCountryLoad=null;
   state.loadingCountry=null;
   state.loadProgress='';
   if(state.view==='live'&&state.category===countryName)render();
  }
 }
}

const $=sel=>document.querySelector(sel);
const els={nav:$('#nav'),main:$('#main'),crumb:$('#breadcrumb'),modal:$('#modal-root'),player:$('#player-root'),toast:$('#toast')};
let saved=null;
try {saved=JSON.parse(localStorage.getItem(DB)||'null');} catch(_){}
const CATALOG_CACHE_KEY='nevix-catalog-cache-v1';
const catalogSaved=(()=>{try{const x=JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY)||'null');return x&&Number.isFinite(x.savedAt)&&Date.now()-x.savedAt<7*86400000?x:{};}catch(_){return {};}})();
const cachedCatalogList=name=>Array.isArray(catalogSaved[name])?catalogSaved[name].filter(x=>x&&['movie','series'].includes(x.kind)&&x.watchmode===true&&typeof x.title==='string').slice(0,80):[];
const state={
 items:Array.isArray(saved?.items)?saved.items.map(x=>normalizeItem(x,{allowDemo:true})).filter(Boolean).slice(0,2000):structuredClone(SAMPLES),
 favorites:Array.isArray(saved?.favorites)?saved.favorites.map(String):[],
 progress:typeof saved?.progress==='object'&&saved.progress? saved.progress:{},
 pinHash:typeof saved?.pinHash==='string'?saved.pinHash:'',
 unlocked:false,
 sessionItems:[],worldChannels:Array.isArray(saved?.worldChannels)?saved.worldChannels.filter(x=>!isRemovedVeChannel(x)).slice(0,2000).map(x=>{const y=normalizeItem(x);return y&&/^https:\/\//.test(y.url)&&x.browserPlayable===true&&saved?.playbackProbeVersion===3&&Date.now()-Number(x.testedAt||0)<30*60000&&/^(Nexonic|Lista pública experimental)/.test(String(x.source||''))?{...y,id:x.id,flag:String(x.flag||'🌍').slice(0,5),countryCode:x.countryCode,channelId:String(x.channelId||'').slice(0,160),verifiedManifest:true,browserPlayable:true,verifiedPlayback:true,testedAt:x.testedAt,source:x.source,direct:true,unverified:/(comunidad|experimental)/.test(String(x.source||'')),short:y.title}:null;}).filter(Boolean):[],failedStreams:Array.isArray(saved?.failedStreams)?saved.failedStreams.filter(x=>typeof x==='string').slice(0,1000):[],loadedCountries:Array.isArray(saved?.loadedCountries)&&saved?.playbackProbeVersion===3?saved.loadedCountries.filter(c=>COUNTRIES.some(x=>x[0]===c)).slice(0,57):[],loadingCountry:null,loadProgress:'',liveQuery:'',movieQuery:'',movieRecentItems:cachedCatalogList('movieRecentItems'),moviePopularItems:cachedCatalogList('moviePopularItems'),moviePage:{recent:0,popular:0},movieTotalPages:{recent:0,popular:0},movieLoading:{recent:false,popular:false},movieError:'',movieAttempted:false,seriesQuery:'',seriesRecentItems:cachedCatalogList('seriesRecentItems'),seriesPopularItems:cachedCatalogList('seriesPopularItems'),seriesPage:{recent:0,popular:0},seriesTotalPages:{recent:0,popular:0},seriesLoading:{recent:false,popular:false},seriesError:'',seriesAttempted:false,liveShown:100,showOnlyPlayable:true,view:'inicio',category:'Todos',search:'',selectedChannel:'embed-co-caracol',selected:null,
 hls:null,playing:null,lastSave:0
};
const REPLACED_OFFICIAL_IDS=new Set(['official-us-abc','official-us-cbs','official-de-dw','official-fr-france24']);
function directoryOnly(){return OFFICIAL_SOURCES.filter(it=>!REPLACED_OFFICIAL_IDS.has(it.id));}
function saveCatalogSnapshot(){try{localStorage.setItem(CATALOG_CACHE_KEY,JSON.stringify({savedAt:Date.now(),movieRecentItems:state.movieRecentItems.slice(0,80),moviePopularItems:state.moviePopularItems.slice(0,80),seriesRecentItems:state.seriesRecentItems.slice(0,80),seriesPopularItems:state.seriesPopularItems.slice(0,80)}));}catch(_){/* El almacenamiento puede estar lleno o desactivado. */}}
function movieCatalogItems(){const seen=new Set();return [...privateMovies,...state.movieRecentItems,...state.moviePopularItems].filter(it=>{if(seen.has(it.id))return false;seen.add(it.id);return true;});}
function seriesCatalogItems(){const seen=new Set();return [...state.seriesRecentItems,...state.seriesPopularItems].filter(it=>{if(seen.has(it.id))return false;seen.add(it.id);return true;});}
function isRetiredStarterTitle(it){return (it?.kind==='movie'||it?.kind==='series')&&(it?.openLicense===true||it?.free===true||it?.sample===true||String(it?.id||'').startsWith('open-')||String(it?.id||'').startsWith('demo-')||String(it?.id||'').startsWith('official-vod-'));}
const LIVE_PROOF_TTL=30*60*1000;
const YOUTUBE_PROOF_KEY='nevix-youtube-proof-v1';
let youtubeProof={};
try{const v=JSON.parse(localStorage.getItem(YOUTUBE_PROOF_KEY)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))youtubeProof=v;}catch(_){}
function isVerifiedLive(it,now=Date.now()){
 return Boolean(it&&it.kind==='live'&&it.browserPlayable===true&&it.verifiedPlayback===true&&Number.isFinite(it.testedAt)&&it.testedAt<=now&&now-it.testedAt<LIVE_PROOF_TTL);
}
const USER_SUBMITTED_YOUTUBE_EMBEDS=[{"id":"user-live-fewzjxj7m0c","title":"YouTube en vivo · FEWZjXJ7M0c","short":"YouTube en vivo · FEWZjXJ7M0c","kind":"live","category":"🌍 Internacionales","countryCode":"int","genre":"TV en vivo","embedType":"youtube","videoId":"FEWZjXJ7M0c","url":"https://www.youtube.com/watch?v=FEWZjXJ7M0c","source":"Enlace proporcionado por el usuario; emisor no verificado","direct":true,"image":"https://i.ytimg.com/vi/FEWZjXJ7M0c/hqdefault.jpg"},{"id":"user-live-7islc_1wovq","title":"YouTube en vivo · 7iSlC_1wOVQ","short":"YouTube en vivo · 7iSlC_1wOVQ","kind":"live","category":"🌍 Internacionales","countryCode":"int","genre":"TV en vivo","embedType":"youtube","videoId":"7iSlC_1wOVQ","url":"https://www.youtube.com/watch?v=7iSlC_1wOVQ","source":"Enlace proporcionado por el usuario; emisor no verificado","direct":true,"image":"https://i.ytimg.com/vi/7iSlC_1wOVQ/hqdefault.jpg"},{"id":"user-live-dhweejzztai","title":"Alerta Aeropuerto Colombia","short":"Alerta Aeropuerto Colombia","kind":"live","category":"🌿 Documentales","countryCode":"doc","genre":"Documentales","embedType":"youtube","videoId":"DhWEeJzZTaI","url":"https://www.youtube.com/watch?v=DhWEeJzZTaI","source":"Enlace proporcionado por el usuario; emisor no verificado","direct":true,"image":"https://i.ytimg.com/vi/DhWEeJzZTaI/hqdefault.jpg"},{"id":"user-live-iadvle4ihcc","title":"YouTube en vivo · IAdVLe4iHCc","short":"YouTube en vivo · IAdVLe4iHCc","kind":"live","category":"🌍 Internacionales","countryCode":"int","genre":"TV en vivo","embedType":"youtube","videoId":"IAdVLe4iHCc","url":"https://www.youtube.com/watch?v=IAdVLe4iHCc","source":"Enlace proporcionado por el usuario; emisor no verificado","direct":true,"image":"https://i.ytimg.com/vi/IAdVLe4iHCc/hqdefault.jpg"},{"id":"user-live-c660thepeey","title":"Noticias Telemundo AHORA","short":"Noticias Telemundo AHORA","kind":"live","category":"🇺🇸 Estados Unidos","countryCode":"us","genre":"Noticias","embedType":"youtube","videoId":"c660thEPeeY","url":"https://www.youtube.com/watch?v=c660thEPeeY","website":"https://www.telemundo.com/noticias/noticias-telemundo-ahora","source":"Canal de noticias 24/7 de Telemundo; reproducción integrada pendiente de comprobar","direct":true,"image":"https://i.ytimg.com/vi/c660thEPeeY/hqdefault.jpg"}];
function youtubeCandidates(){return [...USER_SUBMITTED_YOUTUBE_EMBEDS,...DOCUMENTARY_EMBEDS,...OFFICIAL_EMBEDS,...LATAM_OFFICIAL_EMBEDS].filter(it=>it.kind==='live'&&it.embedType==='youtube'&&/^[\w-]{11}$/.test(it.videoId||''));}
function verifiedYoutubeItems(){return youtubeCandidates().map(it=>{const p=youtubeProof[it.id];return {...it,browserPlayable:p?.videoId===it.videoId,verifiedPlayback:p?.videoId===it.videoId,testedAt:p?.testedAt};}).filter(it=>isVerifiedLive(it));}
function persistYoutubeProof(){try{localStorage.setItem(YOUTUBE_PROOF_KEY,JSON.stringify(youtubeProof));}catch(_){}}
function invalidateLive(id){if(!id)return;delete youtubeProof[id];persistYoutubeProof();state.worldChannels=state.worldChannels.filter(x=>x.id!==id);store();}
function channelNameKey(name){
 return String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(?:\s*[·-]\s*(?:canal oficial|directo oficial|señal digital 24\/7))$/i,'').replace(/\s*\((?:hd|sd|[0-9]{3,4}p)\)\s*$/i,'').replace(/\s+(?:hd|sd|[0-9]{3,4}p)$/i,'').replace(/[^a-z0-9]/g,'');
}
function dedupeLiveChannels(items){
 const out=[],seen=new Set();
 for(const it of items){
  const name=channelNameKey(it.short||it.title);
  const key=String(it.countryCode||it.category||'')+'|'+name;
  if(name&&seen.has(key))continue;
  if(name)seen.add(key);
  out.push(it);
 }
 return out;
}
function allItems(){return [...dedupeLiveChannels([...verifiedYoutubeItems(),...state.worldChannels.filter(x=>!isRemovedVeChannel(x)&&!state.failedStreams.includes(x.id)&&isVerifiedLive(x))]),...movieCatalogItems(),...seriesCatalogItems(),...state.items.filter(x=>x.kind!=='live'&&!isRetiredStarterTitle(x)),...state.sessionItems.filter(x=>x.kind!=='live'&&!isRetiredStarterTitle(x))];}
let channelLogoDirectory=null,channelLogoRequest=null;
function makeLogoDirectory(channels,logos){
 const ids=new Map(),names=new Map(),byId=new Map();
 for(const c of channels){if(!c?.id||c.is_nsfw||c.closed)continue;ids.set(c.id.toLowerCase(),c.id);for(const n of [c.name,...(Array.isArray(c.alt_names)?c.alt_names:[])]){const key=String(c.country||'').toLowerCase()+'|'+channelNameKey(n);if(key.endsWith('|'))continue;if(names.has(key)&&names.get(key)!==c.id)names.set(key,null);else names.set(key,c.id);}}
 for(const l of logos){if(!l?.in_use||l.feed||!l.channel||!isChannelLogoURL(l.url))continue;const score=Math.min(Number(l.width)||0,2000)*Math.min(Number(l.height)||0,2000)+(l.format==='SVG'?5000000:0);const old=byId.get(l.channel);if(!old||score>old.score)byId.set(l.channel,{url:l.url,score});}
 return {ids,names,byId};
}
function isChannelLogoURL(url){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&String(url).length<=3000;}catch(_){return false;}}
function logoForChannel(it,directory=channelLogoDirectory){
 const explicit=it?.image;
 if(it?.embedType!=='youtube'&&isChannelLogoURL(explicit))return explicit;
 const country=String(it?.countryCode||COUNTRIES.find(c=>it?.category===c[1]+' '+c[2])?.[0]||'').toLowerCase();
 if(directory){
  const rawId=String(it?.channelId||'').toLowerCase();
  const id=directory.ids.get(rawId)||directory.names.get(country+'|'+channelNameKey(it?.short||it?.title));
  const logo=directory.byId.get(id)?.url;if(logo)return logo;
 }
 return '';
}
async function loadChannelLogos(){
 if(channelLogoDirectory||channelLogoRequest)return channelLogoRequest;
 channelLogoRequest=(async()=>{
  try{
   const get=async name=>{const r=await fetch('https://iptv-org.github.io/api/'+name+'.json',{signal:AbortSignal.timeout(12000),credentials:'omit'});if(!r.ok)throw Error('logo directory');const a=await r.json();if(!Array.isArray(a))throw Error('invalid directory');return a;};
   const [channels,logos]=await Promise.all([get('channels'),get('logos')]);channelLogoDirectory=makeLogoDirectory(channels,logos);
   // Replace only the live artwork nodes: do not interrupt playback, admin drafts or verification.
   for(const el of document.querySelectorAll('[data-live-logo-id]')){const id=el.dataset.liveLogoId,it=allItems().find(x=>x.id===id);if(it){const wrapper=document.createElement('div');wrapper.innerHTML=liveArtwork(it);if(wrapper.firstElementChild)el.replaceWith(wrapper.firstElementChild);}}
  }catch(_){}finally{channelLogoRequest=null;}
 })();return channelLogoRequest;
}
function liveArtwork(it){
 const logo=logoForChannel(it),candidate=!logo&&it.embedType==='youtube'&&isChannelLogoURL(it.image)?it.image:'';
 const src=logo||candidate;
 const fallback='<div class="live-logo-fallback"'+(src?' hidden':'')+'><strong>'+esc(it.short||it.title)+'</strong><small>Logo no disponible</small></div>';
 return '<div class="live-logo-art" data-live-logo-id="'+esc(it.id)+'">'+(src?'<img class="channel-logo-image" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(src)+'" alt="'+esc((logo?'Logotipo de ':'Imagen de ')+(it.short||it.title))+'" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'')+fallback+'</div>';
}

const HLS_DIAGNOSTIC_SAMPLE={id:'nevix-hls-test',title:'Prueba del reproductor HLS (no es TV)',short:'Prueba HLS',kind:'live',category:'Diagnóstico',source:'Video público de pruebas de reproducción',url:'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',description:'Video técnico que permite comprobar la compatibilidad del reproductor. No es un canal de televisión.',direct:true,unverified:true};
function itemById(id){return id===HLS_DIAGNOSTIC_SAMPLE.id?HLS_DIAGNOSTIC_SAMPLE:allItems().find(it=>it.id===id);}
function store(){try{localStorage.setItem(DB,JSON.stringify({items:state.items,favorites:state.favorites,progress:state.progress,pinHash:state.pinHash,worldChannels:state.worldChannels.filter(x=>!isRemovedVeChannel(x)&&/^(Nexonic|Lista pública experimental)/.test(String(x.source||''))).slice(0,1000),veExpanded:true,veHlsProbeVersion:1,playbackProbeVersion:3,failedStreams:state.failedStreams.slice(0,1000),loadedCountries:state.loadedCountries}));return true;}catch(err){toast('No hay espacio para guardar datos en este navegador.');return false;}}
function toast(message){els.toast.textContent=message;els.toast.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>els.toast.classList.remove('show'),3500);}
function pageTitle(title,sub){return `<div class="eyebrow">TU ENTRETENIMIENTO</div><h1 class="page-title">${esc(title)}</h1><p class="page-sub">${esc(sub)}</p>`;}
function movieCover(it){
 const title=String(it.title||'Película');
 const isSeries=it.kind==='series';
 const variant=title.split('').reduce((sum,char)=>sum+char.charCodeAt(0),0)%4+1;
 return '<div class="official-art tone-'+variant+'" role="img" aria-label="Portada ilustrativa de '+esc(title)+'" style="position:relative;display:flex;flex-direction:column;justify-content:space-between;height:100%;padding:18px;background:linear-gradient(145deg,#102244,#33233e 58%,#0a152b);border:1px solid #354764"><small style="color:#99e0e8;letter-spacing:.14em;font-size:11px">'+(isSeries?'NÉVIX · SERIES':'NÉVIX · CINE')+'</small><span style="font-size:45px;text-align:center;opacity:.65">'+(isSeries?'📺':'🎬')+'</span><strong style="font-size:18px;line-height:1.25;color:white;text-shadow:0 2px 8px #000">'+esc(title)+'</strong><small style="opacity:.83;color:#dae8fc">'+esc(it.year||'')+' · PORTADA ILUSTRATIVA</small></div>';
}
function artwork(it){
 if(it?.kind==='live')return liveArtwork(it);
 const src=DEMO_IMAGES[it?.image]||it?.image||'';
 const safe=typeof src==='string'&&(/^https:\/\//.test(src)||/^data:image\/jpeg;base64,/.test(src)||/^assets\/[\w.\-/]+\.(png|jpe?g|webp)$/i.test(src));
 if(it?.kind==='movie'||(it?.kind==='series'&&it.watchmode)){
  const cover=movieCover(it);
  if(safe){
   return '<img loading="lazy" decoding="async" src="'+esc(src)+'" alt="Póster de '+esc(it.title)+'" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">'
    +cover.replace('display:flex','display:none');
  }
  return cover;
 }
 if(it?.official||it?.direct||it?.embedType==='youtube')return '<div class="official-art tone-'+(String(it.title||'').length%4+1)+'"><span class="official-flag">'+esc(it.flag||'🌍')+'</span><strong>'+esc(it.short||it.title)+'</strong><small>'+ (it.embedType==='youtube'?'▶ YOUTUBE OFICIAL':it.direct?'▶ VER CANAL':'SITIO OFICIAL ↗')+'</small></div>';
 if(safe)return '<img loading="lazy" decoding="async" src="'+esc(src)+'" alt="'+esc(it?.title||'')+'" onerror="this.style.display=\'none\'">';
 return '<div class="faux-art tone-'+(String(it?.title||'').length%4+1)+'"></div>';
}
function displayTitle(it){return it.kind==='series'?(it.seriesName||it.title):it.title;}
function card(it,portrait=false){
 const fav=state.favorites.includes(it.id),progress=state.progress[it.id];
 const unchecked=Boolean(!it.browserPlayable&&(it.unverified||(it.embedType==="youtube"&&!it.verifiedPlayback)));
 const isNetflix=Boolean(it.netflix);
 const tag=it.watchmode?'button':isNetflix?'a':'button';
 const attrs=it.watchmode?'data-action="play" data-id="'+esc(it.id)+'"':isNetflix?'href="'+esc(it.url)+'" rel="noopener noreferrer"':'data-action="play" data-id="'+esc(it.id)+'"';
 return `<${tag} class="poster-card ${it.kind==='live'?'type-live':it.kind==='series'?'type-series':'type-movie'}" ${attrs} aria-label="${it.watchmode?(it.kind==='series'?'Abrir serie: ':'Abrir película: '):isNetflix?'Abrir película en Netflix: ':'Reproducir '}${esc(displayTitle(it))}">
 <span class="poster-img">${artwork(it)}${it.watchmode?'<span class="playmark">▶ VER '+(it.kind==='series'?'SERIE':'PELÍCULA')+'</span>':isNetflix?'<span class="playmark" style="background:#b71226">▶ VER PELÍCULA</span>':it.openLicense?'<span class="playmark">▶ GRATIS</span>':it.sample?'<span class="playmark">DEMO</span>':it.kind==='live'?`<span class="playmark">${it.browserPlayable?'▶ REPRODUCCIÓN COMPROBADA':it.embedType==='youtube'?'▶ CANAL OFICIAL':it.featuredVenezuela?'▶ TOCA PARA PROBAR':'▶ VER CANAL'}</span>`:''}${fav?'<span class="favorite-mark">♥</span>':''}</span>
 <span class="poster-meta"><span style="min-width:0"><span class="poster-title">${esc(displayTitle(it))}</span><span class="poster-sub">${it.watchmode?'Con suscripción · '+(it.kind==='series'?'Serie':'Película'):isNetflix?'Con suscripción · '+esc(it.genre||'Película'):esc(it.category||'General')}${it.kind==='series'?' · Serie':''}${progress?.time>1?' · En progreso':''}</span></span></span></${tag}>`;
}
function seriesOnce(items){const seen=new Set();return items.filter(it=>{let k=it.seriesName||it.title;if(seen.has(k))return false;seen.add(k);return true;});}
function rail(title,items,route){if(!items.length)return '';return `<section class="catalog-rail" aria-label="${esc(title)}"><div class="section-head"><h2>${esc(title)}</h2><button class="link-button" data-action="nav" data-view="${route}">Ver todo ›</button></div><div class="horizontal-grid">${items.map(it=>card(it)).join('')}</div></section>`;}
function empty(label,addButton=true){return `<div class="empty-state"><div class="empty-icon">◈</div><h3>${esc(label)}</h3><p>Agrega enlaces de tu propia biblioteca o fuentes de streaming autorizadas desde el panel privado.</p>${addButton&&nevixAdmin?'<button class="btn btn-primary" data-action="nav" data-view="admin">⚙ Abrir panel privado</button>':''}</div>`;}
function navHTML(){return Object.entries(NAMES).map(([key,name])=>`<button class="nav-button ${state.view===key?'active':''}" data-action="nav" data-view="${key}" aria-current="${state.view===key?'page':'false'}"><span class="nav-icon">${ICONS[key]}</span><span>${name}</span></button>`).join('');}
function mobileNavHTML(){const tabs=[['inicio','Inicio','⌂'],['live','TV','▣'],['movie','Películas','▤'],['series','Series','▦'],['favorites','Mi lista','♡'],['apps','Apps','▦']];return tabs.map(([key,label,icon])=>`<button class="bottom-tab ${state.view===key?'active':''}" data-action="nav" data-view="${key}" aria-label="${label}" aria-current="${state.view===key?'page':'false'}"><span class="bottom-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`).join('');}
function homePreviewSource(){
 const playable=allItems().filter(it=>it.kind==='live'&&it.browserPlayable===true&&!isRemovedVeChannel(it)&&typeof it.url==='string'&&/^https:\/\//i.test(it.url));
 const approved=verifiedYoutubeItems();
 return [...playable,...approved].find(it=>it.id===homePreviewId)||playable[0]||approved[0]||null;
}
let homePreviewId=null,homePreviewActive=false,homePreviewHls=null;
function stopHomePreview(){
 const expandedPreview=document.querySelector('.cinema-preview.nevix-preview-expanded');
 if(expandedPreview){expandedPreview.classList.remove('nevix-preview-expanded');document.documentElement.classList.remove('nevix-theater-lock');document.body.classList.remove('nevix-theater-lock');}
 if(homePreviewHls){try{homePreviewHls.destroy();}catch(_){ }homePreviewHls=null;}
 const video=document.getElementById('home-mini-video');
 if(video){try{video.pause();video.removeAttribute('src');video.load();}catch(_){}}
 const box=document.getElementById('home-preview-player');if(box)box.innerHTML='';
}
function homePreviewFailure(message){
 const box=document.getElementById('home-preview-player');
 if(box)box.innerHTML='<div class="cinema-preview-error">'+esc(message||'Este canal no está disponible en la vista previa.')+'</div>';
}
function mountHomePreview(){
 if(!homePreviewActive||state.view!=='inicio')return;
 const item=homePreviewSource(),box=document.getElementById('home-preview-player');
 if(!item||!box)return;
 if(item.embedType==='youtube'&&/^[A-Za-z0-9_-]{11}$/.test(item.videoId||'')){
  const origin=location.protocol==='https:'?'&origin='+encodeURIComponent(location.origin):'';
  const src='https://www.youtube.com/embed/'+encodeURIComponent(item.videoId)+'?autoplay=1&mute=1&playsinline=1&rel=0'+origin;
  box.innerHTML='<iframe class="cinema-preview-iframe" title="Vista previa de '+esc(item.short||item.title)+'" src="'+esc(src)+'" loading="eager" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
  return;
 }
 if(!/^https:\/\//i.test(String(item.url||''))||!item.browserPlayable){homePreviewFailure('Este canal aún no tiene una señal compatible.');return;}
 box.innerHTML='<video id="home-mini-video" class="cinema-preview-video" controls controlsList="nofullscreen" muted autoplay playsinline preload="auto"></video>';
 const video=document.getElementById('home-mini-video');
 if(!video)return;
 video.addEventListener('error',()=>homePreviewFailure('No se puede reproducir este canal en la vista previa.'),{once:true});
 const isHLS=/\.m3u8(?:[?#]|$)/i.test(item.url);
 if(isHLS&&window.Hls?.isSupported?.()){
  try{
   const hls=new window.Hls({enableWorker:true,lowLatencyMode:false});
   homePreviewHls=hls;
   hls.on(window.Hls.Events.MANIFEST_PARSED,()=>{if(homePreviewHls===hls)video.play().catch(()=>{});});
   hls.on(window.Hls.Events.ERROR,(_,data)=>{if(data?.fatal&&homePreviewHls===hls){stopHomePreview();homePreviewFailure('La señal no está disponible en la vista previa.');}});
   hls.loadSource(item.url);hls.attachMedia(video);
  }catch(_){homePreviewFailure('El canal no se puede mostrar aquí.');}
 }else if(!isHLS||video.canPlayType('application/vnd.apple.mpegurl')){
  video.src=item.url;video.play().catch(()=>{});
 }else homePreviewFailure('Tu navegador no admite la vista previa de este canal.');
}
function externalAppsHTML(){
 return `<section class="catalog-rail" aria-label="Aplicaciones externas">
 <div class="section-head"><h2>Más entretenimiento</h2></div>
 <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 20px">
 <a class="cinema-cat" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" aria-label="Abrir YouTube en su plataforma oficial (nueva pestaña)" style="background:linear-gradient(135deg,#a80016,#270409);border-color:#f34b56;min-height:116px;gap:8px">
 <svg width="44" height="34" viewBox="0 0 44 34" aria-hidden="true"><rect x="1" y="3" width="42" height="28" rx="8" fill="#ff0033"/><path d="M18 10v14l12-7z" fill="#fff"/></svg><strong>YouTube</strong><span style="font-size:12px">Videos y transmisiones en vivo ↗</span></a>
 <a class="cinema-cat" href="https://open.spotify.com/" target="_blank" rel="noopener noreferrer" aria-label="Abrir Spotify en su plataforma oficial (nueva pestaña)" style="background:linear-gradient(135deg,#075c37,#071b13);border-color:#2a9c60;min-height:116px;gap:8px">
 <svg width="44" height="34" viewBox="0 0 44 34" aria-hidden="true"><circle cx="22" cy="17" r="16" fill="#1ed760"/><path d="M11 13q12-5 23 2M13 18q10-4 19 2M15 23q8-3 15 1" fill="none" stroke="#071b13" stroke-width="2.5" stroke-linecap="round"/></svg><strong>Spotify</strong><span style="font-size:12px">Música y podcasts ↗</span></a>
 </div><p class="text-muted">Se abren en su plataforma oficial. Puedes usar tu propia cuenta y volver a NÉVIX TV cuando quieras.</p></section>`;
}
function renderApps(){return '<div class="cinema-below"><h1>Aplicaciones</h1>'+externalAppsHTML()+'</div>';}
function ensureAppsTopTab(){
 const nav=document.querySelector('.cinema-nav');
 if(!nav||nav.querySelector('[data-view="apps"]'))return;
 const tab=document.createElement('button');tab.type='button';tab.className='cinema-tab';tab.dataset.action='nav';tab.dataset.view='apps';tab.textContent='▦ Apps';nav.append(tab);
}
function renderHome(){
 const items=allItems(),movies=movieCatalogItems(),series=seriesOnce([...seriesCatalogItems(),...items.filter(it=>it.kind==='series'&&!it.watchmode)]);
 const live=items.filter(it=>it.kind==='live'&&(it.browserPlayable===true||it.embedType==='youtube')&&!isRemovedVeChannel(it));
 const continued=items.filter(it=>it.kind!=='live'&&(state.progress[it.id]?.time||0)>1);
 const fav=items.filter(it=>state.favorites.includes(it.id));
 const featured=movies.find(it=>it.image)||series.find(it=>it.image)||movies[0]||series[0]||null;
 const preview=homePreviewSource();
 const action=featured?'data-action="play" data-id="'+esc(featured.id)+'"':'data-action="nav" data-view="movie"';
 const heroTitle=featured?esc(displayTitle(featured)):'Todo tu entretenimiento';
 const heroDesc=featured?esc(featured.description||'Explora esta historia y descubre dónde verla en su plataforma oficial.'):'Descubre películas, series, televisión en vivo y tus canales favoritos en un solo lugar.';
 const categories=netflixCatalogEnabled?[['live','▣','Canales en vivo'],['movie','▤','Películas'],['series','▦','Series'],['movie','♛','Ranking'],['movie','✧','Últimos estrenos'],['favorites','♡','Favoritos']]:[['live','▣','Canales en vivo'],['movie','▤','Películas'],['series','▦','Series'],['favorites','♡','Favoritos']];
 const categoryTiles=categories.map(([view,icon,title])=>'<button class="cinema-cat" data-action="nav" data-view="'+view+'"><span class="cinema-cat-icon" aria-hidden="true">'+icon+'</span><strong>'+title+'</strong></button>').join('');
 const countries=['doc','ve','us','co','ar','pt'].map(code=>COUNTRIES.find(c=>c[0]===code)).filter(Boolean).map(c=>'<button class="cinema-country" data-action="home-country" data-code="'+c[0]+'"><span class="flag" aria-hidden="true">'+c[1]+'</span><span>'+esc(c[2])+'</span></button>').join('');
 const liveCards=live.slice(0,18).map(it=>'<button class="cinema-channel" data-action="home-preview" data-id="'+esc(it.id)+'" aria-label="Vista previa de '+esc(it.title)+'"><span class="channel-image">'+artwork(it)+'</span><span class="channel-caption">'+esc(it.short||it.title)+'</span></button>').join('');
 return '<div class="cinema-start">'
 +'<div class="cinema-spotlight"><section class="cinema-featured" aria-label="Contenido destacado"><div class="cinema-art">'+(featured?artwork(featured):'<div class="faux-art tone-2"></div>')+'</div><div class="cinema-feature-text"><span class="cinema-kicker">✦ CONTENIDO DESTACADO</span><h1>'+heroTitle+'</h1><p>'+heroDesc+'</p><div class="cinema-buttons"><button class="btn cinema-red-btn" '+action+'>▶ '+(featured?'Ver ahora':'Explorar películas')+'</button><button class="btn cinema-outline-btn" '+(featured?'data-action="detail" data-id="'+esc(featured.id)+'"':'data-action="nav" data-view="series"')+'>ⓘ '+(featured?'Más información':'Ver series')+'</button></div></div></section>'
 +'<section class="cinema-preview" id="home-live-preview" aria-label="Vista previa de TV"><div class="cinema-preview-bar"><span><span class="cinema-preview-mark">● TV</span> &nbsp; Vista previa</span><div class="cinema-preview-tools"><button data-action="home-expand" aria-label="Ampliar vista previa" title="Pantalla completa">⛶</button></div></div><div class="cinema-preview-stage">'+(homePreviewActive?'<div id="home-preview-player" style="position:absolute;inset:0;display:flex;width:100%;height:100%"></div>':'<div class="cinema-preview-poster">'+(preview?artwork(preview):'<div class="faux-art tone-3"></div>')+'</div><button class="cinema-preview-play" data-action="home-preview" data-id="'+esc(preview?.id||'')+'" aria-label="Iniciar vista previa" '+(preview?'':'disabled')+'>▶</button>')+'</div><div class="cinema-preview-foot"><span>'+esc(preview?.short||preview?.title||'Selecciona un canal para ver la señal')+'</span><button data-action="nav" data-view="live">Ver TV ›</button></div></section></div>'
 +'<div class="cinema-menu-grid" aria-label="Menú de entretenimiento">'+categoryTiles+'</div>'
 +'<div class="cinema-country-head">Acceso por país</div><div class="cinema-countries">'+countries+'</div>'
 +'</div>'
 +'<div class="cinema-below">'
 +externalAppsHTML()
 +(liveCards?'<section class="catalog-rail"><div class="section-head"><h2>Canales en vivo</h2><button class="link-button" data-action="nav" data-view="live">Ver todos ›</button></div><div class="cinema-channel-grid">'+liveCards+'</div></section>':'')
 +rail('Últimos estrenos',movies.filter(it=>it.section==='recent').slice(0,16),'movie')
 +rail('Ranking · Más populares',movies.filter(it=>it.section==='popular').slice(0,16),'movie')
 +rail('Películas destacadas',movies.slice(0,16),'movie')
 +rail('Series recomendadas',series.slice(0,16),'series')
 +rail('Continuar viendo',continued,'favorites')
 +rail('Mi lista',fav,'favorites')
 +'<p class="hint">Las películas y series se abren en sus proveedores oficiales; algunas requieren una suscripción. Las señales de TV dependen de la disponibilidad y permisos de cada emisor.</p></div>';
}

function filterChips(items){const cats=['Todos',...new Set(items.map(it=>it.category||'General'))];return `<div class="filterbar">${cats.map(cat=>`<button class="chip ${cat===state.category?'on':''}" data-action="filter" data-category="${esc(cat)}">${esc(cat)}</button>`).join('')}</div>`;}


const WATCHMODE_BACKEND='https://nevix-catalog-api.onrender.com';
function mapWatchmodeSeries(row,section){return {id:'wm-series-'+String(row.id),watchmode:true,watchmodeId:String(row.id),kind:'series',netflix:true,title:String(row.title||'Sin título').slice(0,130),short:String(row.title||'Sin título'),seriesName:String(row.title||'Sin título').slice(0,130),category:'Series',year:String(row.year||''),rank:Number(row.rank)||0,image:String(row.image||''),description:String(row.overview||'').slice(0,350),source:'Watchmode',free:false,section};}
function mapMovie(row,section){
 return {id:'wm-'+String(row.id),watchmode:true,watchmodeId:String(row.id),kind:'movie',netflix:true,title:String(row.title||'Sin título').slice(0,130),short:String(row.title||'Sin título'),category:'Película',year:String(row.year||''),rank:Number(row.rank)||0,image:String(row.image||''),description:String(row.overview||'').slice(0,350),source:'Watchmode',free:false,section};
}
async function loadWatchmodeSection(section,next=false){
 if(state.movieLoading[section])return;
 const page=next?state.moviePage[section]+1:1;
 if(next&&page>state.movieTotalPages[section])return;
 state.movieLoading[section]=true;state.movieError='';render();
 try{
  const res=await window.nevixCatalogFetch(WATCHMODE_BACKEND+'/api/movies?section='+section+'&page='+page,{cache:'no-store',signal:AbortSignal.timeout(50000)});
  const data=await res.json();
  if(!netflixCatalogEnabled)return;
  if(!res.ok)throw Error(data.error==='missing_key'?'Es necesario configurar Watchmode en Render.':data.message||'No se pudo consultar el catálogo.');
  const key=section==='recent'?'movieRecentItems':'moviePopularItems';
  const mapped=(Array.isArray(data.titles)?data.titles:[]).map(x=>mapMovie(x,section));
  const seen=new Set(next?state[key].map(x=>x.id):[]);
  state[key]=[...(next?state[key]:[]),...mapped.filter(x=>!seen.has(x.id))];
  state.moviePage[section]=page;
  state.movieTotalPages[section]=Number(data.totalPages)||page;
  saveCatalogSnapshot();
 }catch(e){state.movieError=String(e?.message||'No fue posible actualizar las películas.');}
 finally{state.movieLoading[section]=false;render();}
}
function loadWatchmodeCatalog(){
 if(state.movieAttempted)return;
 state.movieAttempted=true;
 void loadWatchmodeSection('recent');
 void loadWatchmodeSection('popular');
}
async function openWatchmodeTitle(it){
 toast('Abriendo la película con tu sesión…');
 try{
  const res=await window.nevixCatalogFetch(WATCHMODE_BACKEND+'/api/movie/'+encodeURIComponent(it.watchmodeId),{cache:'no-store',signal:AbortSignal.timeout(22000)});
  const data=await res.json();
  if(!res.ok)throw Error(data.message||'No se pudo consultar el enlace.');
  if(!/^https:\/\/([a-z0-9-]+\.)?netflix\.com\//i.test(String(data.webUrl||'')))return toast('No se encontró enlace oficial a Netflix en Estados Unidos o Colombia.');
  location.assign(data.webUrl);
 }catch(e){toast('No pudimos abrir la película: '+String(e.message||'Error de conexión'));}
}
function movieSection(title,description,section,list){
 let filtered=chooseItems(list,{q:state.movieQuery});
 if(section==='popular'&&state.movieRecentItems.length) {
  const seen=new Set(state.movieRecentItems.map(x=>x.id));
  filtered=filtered.filter(x=>!seen.has(x.id));
 }
 return '<section style="margin:24px 0"><div class="section-head"><h2>'+esc(title)+'</h2></div><p class="page-sub">'+esc(description)+'</p>'
  +(filtered.length?'<div class="tile-grid">'+filtered.map(it=>card(it,true)).join('')+'</div>':state.movieLoading[section]?'<div class="message">Cargando portadas y películas…</div>':'<p class="hint">Sin títulos para esta búsqueda.</p>')
  +(state.moviePage[section]<state.movieTotalPages[section]?'<button class="btn" data-action="more-movies" data-section="'+section+'" '+(state.movieLoading[section]?'disabled':'')+'>Cargar más películas ›</button>':'')
  +'</section>';
}

async function loadWatchmodeSeriesSection(section,next=false){
 if(state.seriesLoading[section])return;
 const page=next?state.seriesPage[section]+1:1;
 if(next&&page>state.seriesTotalPages[section])return;
 state.seriesLoading[section]=true;state.seriesError='';render();
 try{
  const res=await window.nevixCatalogFetch(WATCHMODE_BACKEND+'/api/series?section='+section+'&page='+page,{cache:'no-store',signal:AbortSignal.timeout(50000)});
  const data=await res.json();
  if(!netflixCatalogEnabled)return;
  if(!res.ok)throw Error(data.error==='missing_key'?'Es necesario configurar Watchmode en Render.':data.message||'No se pudo consultar el catálogo de series.');
  const key=section==='recent'?'seriesRecentItems':'seriesPopularItems';
  const mapped=(Array.isArray(data.titles)?data.titles:[]).map(x=>mapWatchmodeSeries(x,section));
  const seen=new Set(next?state[key].map(x=>x.id):[]);
  state[key]=[...(next?state[key]:[]),...mapped.filter(x=>!seen.has(x.id))];
  state.seriesPage[section]=page;
  state.seriesTotalPages[section]=Number(data.totalPages)||page;
  saveCatalogSnapshot();
 }catch(e){state.seriesError=String(e?.message||'No fue posible actualizar las series.');}
 finally{state.seriesLoading[section]=false;render();}
}
function loadWatchmodeSeries(){
 if(state.seriesAttempted)return;
 state.seriesAttempted=true;
 void loadWatchmodeSeriesSection('recent');
 void loadWatchmodeSeriesSection('popular');
}
function renderSeriesSection(title,description,section,list){
 let filtered=chooseItems(list,{q:state.seriesQuery});
 if(section==='popular'&&state.seriesRecentItems.length){
  const recent=new Set(state.seriesRecentItems.map(it=>it.id));
  filtered=filtered.filter(it=>!recent.has(it.id));
 }
 return '<section style="margin:24px 0"><div class="section-head"><h2>'+esc(title)+'</h2></div><p class="page-sub">'+esc(description)+'</p>'
  +(filtered.length?'<div class="tile-grid">'+filtered.map(it=>card(it,true)).join('')+'</div>':state.seriesLoading[section]?'<div class="message">Cargando series y portadas…</div>':'<p class="hint">No hay títulos para esta búsqueda.</p>')
  +(state.seriesPage[section]<state.seriesTotalPages[section]?'<button class="btn" data-action="more-series" data-section="'+section+'" '+(state.seriesLoading[section]?'disabled':'')+'>Cargar más series ›</button>':'')
  +'</section>';
}

function renderCatalog(kind){
 const title=kind==='movie'?'Películas':'Series';
 if(kind==='movie'){
  const loading=state.movieLoading.recent||state.movieLoading.popular;
  return pageTitle('Películas','Un solo catálogo de Estados Unidos y Colombia, sin duplicados entre países.')
   +'<div class="live-tools"><label class="live-search-label">⌕ <input id="movie-search" type="search" value="'+esc(state.movieQuery)+'" placeholder="Buscar películas cargadas…" autocomplete="off"></label><span class="live-count">'+movieCatalogItems().length+' películas cargadas</span></div>'
   +'<div class="live-control-panel"><div class="live-control-title">🇺🇸 + 🇨🇴 CATÁLOGO UNIFICADO</div><p>Estrenos y películas populares de Netflix disponibles en Estados Unidos o Colombia, según Watchmode. Toca una portada para abrir el proveedor oficial.</p><button class="btn" data-action="refresh-movies" '+(loading?'disabled':'')+'>↻ Actualizar catálogo</button></div>'
   +(state.movieError?'<p class="message">'+esc(state.movieError)+'</p>':'')
   +privateFilmRail()
   +movieSection('Estrenos recientes','Películas ordenadas por su fecha original de estreno; no significa que se hayan agregado recientemente a Netflix.','recent',state.movieRecentItems)
   +movieSection('Más populares últimamente','Ranking de popularidad de Watchmode; no representa un conteo de espectadores de Netflix.','popular',state.moviePopularItems)
   +'<p class="hint">Datos y disponibilidad cortesía de <a href="https://www.watchmode.com/" rel="noopener noreferrer">Watchmode</a>. Las imágenes oficiales se muestran cuando existe una fuente con permiso de uso; cuando falta, aparecerá una portada ilustrativa de NÉVIX. Los títulos se cargan por páginas; no representa el catálogo completo hasta recorrerlas todas.</p>' + '<div class="hint" style="margin-top:12px"><a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg" alt="TMDB" loading="lazy" style="height:26px;vertical-align:middle;margin-right:8px" onerror="this.hidden=true"></a>This product uses the TMDB API but is not endorsed or certified by TMDB. Las portadas de TMDB se usan únicamente cuando su API está configurada.</div>';
 }
 const loading=state.seriesLoading.recent||state.seriesLoading.popular;
 return pageTitle('Series','Series disponibles en Estados Unidos y Colombia, reunidas en un solo catálogo.')
  +'<div class="live-tools"><label class="live-search-label">⌕ <input id="series-search" type="search" value="'+esc(state.seriesQuery)+'" placeholder="Buscar series cargadas…" autocomplete="off"></label><span class="live-count">'+seriesCatalogItems().length+' series cargadas</span></div>'
  +'<div class="live-control-panel"><div class="live-control-title">🇺🇸 + 🇨🇴 SERIES</div><p>Descubre series disponibles en Netflix. Al tocar una portada se abre el enlace oficial con tu cuenta, cuando esté disponible.</p><button class="btn" data-action="refresh-series" '+(loading?'disabled':'')+'>↻ Actualizar series</button></div>'
  +(state.seriesError?'<p class="message">'+esc(state.seriesError)+'</p>':'')
  +renderSeriesSection('Estrenos de series','Series por su año original de estreno, no por su fecha de incorporación a Netflix.','recent',state.seriesRecentItems)
  +renderSeriesSection('Series más populares','Popularidad según Watchmode; no equivale al número real de espectadores.','popular',state.seriesPopularItems)

  +'<p class="hint">Disponibilidad y datos cortesía de <a href="https://www.watchmode.com/" target="_blank" rel="noopener noreferrer">Watchmode</a>. Las portadas oficiales requieren una fuente autorizada de imágenes. Las series se muestran por páginas.</p>'
  +'<p class="hint">This product uses the TMDB API but is not endorsed or certified by TMDB. Portadas de TMDB cuando la clave esté configurada.</p>';
}


const COUNTRY_OFFICIAL_PORTALS={
 pt:[['RTP1','https://www.rtp.pt/play/direto/rtp1'],['RTP2','https://www.rtp.pt/play/direto/rtp2'],['RTP Notícias','https://www.rtp.pt/rtpnoticias'],['RTP Memória','https://www.rtp.pt/play/direto/rtpmemoria'],['RTP Mundo','https://www.rtp.pt/play/direto/rtpmundo'],['RTP Madeira','https://www.rtp.pt/play/direto/rtpmadeira'],['RTP Açores','https://www.rtp.pt/play/direto/rtpacores'],['RTP Play','https://www.rtp.pt/play/direto']],
 gb:[['ITVX (requiere cuenta gratis)','https://www.itv.com/watch']],
 cu:[['Teveo — TV cubana','https://teveo.cu/'],['Portal Televisión Cubana','https://www.tvcubana.icrt.cu/']],
 ie:[['Virgin Media Play (requiere registro)','https://www.virginmediatelevision.ie/'],['RTÉ Player','https://www.rte.ie/player/']]
};
function renderCountryOfficialAccess(country){
 if(!country)return '';
 const links=(COUNTRY_OFFICIAL_PORTALS[country[0]]||[]).map(x=>({title:x[0],url:x[1]}));
 for(const x of directoryOnly().filter(x=>x.category===country[1]+' '+country[2]&&!isRemovedVeChannel(x))){if(!links.some(y=>y.url===x.url))links.push({title:x.short||x.title,url:x.url});}
 const seen=new Set();
 const cards=links.filter(x=>{if(!/^https:\/\//.test(x.url)||seen.has(x.url))return false;seen.add(x.url);return true;}).slice(0,15)
 .map(x=>'<a style="display:block;padding:13px;background:#16213c;border:1px solid #425382;border-radius:12px;color:white" href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer"><b>📺 '+esc(x.title)+'</b><small style="display:block;color:#aebee4">Abrir canal en su web oficial ↗</small></a>').join('');
 const guide='<a style="display:block;padding:13px;background:#16213c;border:1px solid #425382;border-radius:12px;color:white" href="https://shahrukhalid.github.io/nexonic-iptv/" target="_blank" rel="noopener noreferrer"><b>🌍 Explorar directorio gratuito</b><small style="display:block;color:#aebee4">Ver otras fuentes por país ↗</small></a>';
 return '<section style="margin:20px 0"><h2>Canales y accesos de '+esc(country[1]+' '+country[2])+'</h2><p style="color:#b6c3dd;font-size:13px">Si una señal no puede reproducirse dentro de NÉVIX, puedes abrir la web oficial del canal. Algunas emisiones dependen de tu región o de una cuenta gratuita.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">'+cards+guide+'</div></section>';
}
function renderLive(){
 const list=allItems().filter(it=>it.kind==='live');
 const chosen=COUNTRIES.find(c=>state.category===c[1]+' '+c[2]);
 const available=chooseItems(list,{category:state.category,q:state.liveQuery}).filter(it=>isVerifiedLive(it));
 const shown=available.slice(0,state.liveShown);
 const options=COUNTRIES.map(c=>'<option value="'+esc(c[0])+'" '+(chosen?.[0]===c[0]?'selected':'')+'>'+esc(c[1]+' '+c[2])+(state.loadedCountries.includes(c[0])?' ✓':'')+'</option>').join('');
 const selectedName=chosen?' · '+chosen[1]+' '+chosen[2]:'';
 return pageTitle('TV en vivo',chosen?'Canales gratuitos de '+chosen[2]:'Explora televisión gratuita por país')
 +'<div class="live-control-panel"><div class="live-control-title">📺 TELEVISIÓN GRATIS</div>'
 +'<p>Solo se muestran señales gratuitas cuya reproducción se ha comprobado recientemente en este dispositivo.</p>'
 +'<div class="live-controls"><label class="country-picker"><span>País</span><select id="country-select" aria-label="Seleccionar país">'+options+'</select></label>'
 +'<button class="btn btn-primary" data-action="load-country">'+(state.loadingCountry?'⌛ Preparando canales…':'↻ Actualizar canales')+'</button>'
 +'<button class="btn btn-sm" data-action="reset-country-filter">🌐 Países consultados</button></div>'
 +'<div class="live-shortcuts">'+COUNTRIES.slice(0,10).map(c=>'<button class="country-chip '+(state.category===c[1]+' '+c[2]?'on':'')+'" data-action="quick-country" data-code="'+c[0]+'">'+c[1]+' '+esc(c[2])+(state.loadedCountries.includes(c[0])?' ✓':'')+'</button>').join('')+'</div></div>'
 +'<div class="actions"><button class="btn" data-action="live-check-youtube">Comprobar señales YouTube</button></div><div id="live-youtube-check" aria-live="polite"></div>'
 +'<div class="live-tools"><label class="live-search-label">⌕ <input id="live-search" type="search" value="'+esc(state.liveQuery)+'" placeholder="Buscar canal…" autocomplete="off"></label><span class="live-count">'+available.length+' canales con reproducción comprobada'+selectedName+'</span></div>'
 +(state.loadingCountry?'<div class="message" role="status">Preparando canales gratuitos… Puedes cambiar de país cuando quieras.</div>':'')
 +(shown.length?'<div class="tile-grid">'+shown.map(it=>card(it,true)).join('')+'</div>':
  '<div class="empty-state"><div class="empty-icon">📺</div><h3>'+(state.loadingCountry?'Preparando canales…':'No hay canales disponibles por ahora')+'</h3><p>Actualiza los canales o comprueba las señales de YouTube. Las señales sin comprobar no se muestran.</p></div>')
 +(available.length>shown.length?'<button class="btn" data-action="show-more-live">Ver más canales</button>':'')
 +'';
}

function renderFavorites(){let fav=allItems().filter(it=>state.favorites.includes(it.id));let continued=allItems().filter(it=>it.kind!=='live'&&(state.progress[it.id]?.time||0)>1);
 return pageTitle('Mi lista','Accede rápidamente a tus favoritos y continúa la reproducción.')+(fav.length?rail('Favoritos',fav,'favorites'):empty('Aún no tienes favoritos',false))+(continued.length?rail('Continuar viendo',continued,'favorites'):'');}
function renderSearch(){const query=state.search;let result=chooseItems(allItems(),{q:query});return pageTitle('Buscar','Encuentra canales, películas, series y episodios.')+`<label class="searchbox"><span class="sr-only">Buscar contenido</span><input id="global-search" placeholder="Buscar por nombre o categoría…" autocomplete="off" value="${esc(query)}" /></label><div class="section-head"><h2>${query?`${result.length} resultado(s)`:'Todo el contenido'}</h2></div>`+(result.length?`<div class="tile-grid">${seriesOnce(result.filter(it=>it.kind==='series')).concat(result.filter(it=>it.kind!=='series')).map(it=>card(it,true)).join('')}</div>`:empty('No encontramos coincidencias',false));}
function renderAdminLocked(){return pageTitle('Panel privado','Gestiona tus fuentes de contenido.')+`<div class="panel-card" style="max-width:500px"><h2>🔒 Acceso protegido</h2><p>Escribe el PIN que configuraste en este dispositivo para abrir el panel.</p><form id="unlock-form"><label class="field">PIN<input name="pin" type="password" inputmode="numeric" minlength="4" maxlength="12" required autocomplete="off" /></label><div class="actions"><button class="btn btn-primary" type="submit">Desbloquear</button></div></form><p class="hint">El PIN protege la interfaz de forma local; no equivale a una cuenta con autenticación de servidor.</p></div>`;}
function renderAdmin(){if(!nevixAdmin)return '';if(state.pinHash&&!state.unlocked)return renderAdminLocked();let items=[...state.items,...state.sessionItems].filter(it=>!isRetiredStarterTitle(it));let live=allItems().filter(it=>it.kind==='live').length;let movies=ownerInventory===null?'—':ownerInventory.length;let series=seriesOnce(allItems().filter(it=>it.kind==='series')).length;
 return pageTitle('Panel privado','Agrega y organiza contenido que tengas derecho a reproducir.')+`<section class="panel-card" style="margin:18px 0"><h2>Centro de control</h2><p>Consulta tus usuarios, planes Free y Premium, y revisa los derechos comerciales de las películas.</p><a class="btn btn-primary" href="./admin-dashboard.html">Abrir usuarios y derechos comerciales →</a></section><div class="stat-row"><div class="stat"><b>${live}</b><small>Canales</small></div><div class="stat"><b id="owner-r2-movie-count">${movies}</b><small>Películas subidas a R2</small></div><div class="stat"><b>${series}</b><small>Series</small></div></div><div class="message">☁ Las películas subidas se guardan en Cloudflare R2. Los enlaces agregados manualmente y los favoritos se guardan en este dispositivo. Utiliza contenido propio o autorizado.</div><section class="panel-card" style="margin:18px 0"><div class="section-head"><h2>Películas subidas</h2><button type="button" class="btn btn-sm" data-action="private-refresh-owner-library">↻ Actualizar</button></div><div id="owner-r2-inventory" aria-live="polite">${ownerInventoryMarkup()}</div></section>
 <div class="admin-columns"><div><div class="panel-card"><h2>+ Agregar contenido</h2><p>Para videos MP4 o enlaces HLS (.m3u8). En una web HTTPS, usa enlaces HTTPS compatibles con CORS cuando sea necesario.</p><form id="add-form"><div class="form-grid"><label class="field">Tipo<select name="kind"><option value="live">TV en vivo</option><option value="movie">Película / video</option><option value="series">Episodio de serie</option></select></label><label class="field">Nombre<input name="title" placeholder="Ej.: Mi canal de noticias" maxlength="100" required/></label><label class="field full">Enlace del video o canal<input name="url" type="url" placeholder="https://servidor/autorizado.m3u8" required/></label><label class="field">Categoría<input name="category" maxlength="50" placeholder="Ej.: Noticias" /></label><label class="field">Año (opcional)<input name="year" type="number" min="1900" max="2099" placeholder="2026"/></label><label class="field">Serie (solo episodios)<input name="seriesName" maxlength="100" placeholder="Nombre de la serie"/></label><label class="field">Temporada / episodio<input name="episodeCode" placeholder="Ej.: 1 / 3" /></label><label class="field full">Portada HTTPS (opcional)<input name="image" type="url" placeholder="https://servidor/portada.jpg" /></label><label class="field full">Descripción<textarea name="description" placeholder="Descripción opcional" maxlength="500"></textarea></label></div><div class="actions"><button class="btn btn-primary" type="submit">+ Guardar contenido</button></div></form></div>
 <div class="panel-card"><h2>Importar canales M3U</h2><p>Pega el contenido de una lista M3U que puedas usar legalmente, o selecciona el archivo desde tu Samsung (máximo 500 entradas, 2 MB).</p><label class="field">Contenido M3U<textarea id="m3u-text" rows="6" placeholder="#EXTM3U\n#EXTINF:-1 group-title=\"Noticias\",Canal autorizado\nhttps://.../stream.m3u8"></textarea></label><div class="actions"><button class="btn btn-primary btn-sm" data-action="import-m3u" type="button">Importar texto</button><label class="btn btn-sm" for="m3u-file" style="cursor:pointer">📂 Elegir archivo .m3u</label><input class="sr-only" type="file" id="m3u-file" accept=".m3u,.m3u8,text/plain,application/x-mpegURL"/></div></div>
 </div><div><div class="panel-card"><h2>Tu biblioteca editable</h2><p>${items.length} entradas propias y de demostración; los canales abiertos y películas incluidas son referencias de solo lectura; puedes guardarlos como favoritos.</p><div class="source-list">${items.map(it=>`<div class="source-row"><span style="min-width:0"><b>${esc(it.kind==='series'?`${it.seriesName||'Serie'} · ${it.title}`:it.title)} ${it.sample?'<span class="tiny-tag">DEMO</span>':''}</b><small>${esc(it.kind)} · ${esc(it.category)}</small></span><button class="mini-remove" data-action="delete" data-id="${esc(it.id)}" aria-label="Eliminar ${esc(it.title)}">Eliminar</button></div>`).join('')||'<p class="list-empty">No hay contenido.</p>'}</div></div>
 <div class="panel-card"><h2>Respaldo y privacidad</h2><p>Exporta o restaura tus fuentes, favoritos y progreso mediante un archivo JSON. No incluye los videos, solo sus enlaces.</p><div class="actions"><button class="btn btn-sm" data-action="export-json">↓ Exportar</button><label class="btn btn-sm" for="json-file">↑ Importar</label><input class="sr-only" type="file" id="json-file" accept=".json,application/json" /></div><hr style="border:0;border-top:1px solid #2e3857;margin:22px 0"><h2>Protección local</h2><p>${state.pinHash?'PIN configurado. Puedes cambiarlo o quitarlo.':'Puedes crear un PIN para restringir el acceso a este panel en este dispositivo.'}</p><div class="actions"><button class="btn btn-sm" data-action="set-pin">${state.pinHash?'Cambiar PIN':'Crear PIN'}</button>${state.pinHash?'<button class="btn btn-sm" data-action="remove-pin">Quitar PIN</button><button class="btn btn-sm" data-action="lock">Bloquear</button>':''}</div><p class="hint">Si borras los datos del navegador se pierde el PIN y el catálogo local.</p></div><div class="panel-card"><h2>Datos de demostración</h2><p>Puedes restaurar el catálogo de muestra; se reemplazará tu catálogo actual.</p><button class="btn btn-danger btn-sm" data-action="reset">Restablecer NÉVIX TV</button></div></div></div>`;
}

/* NÉVIX private Cloudflare R2 Storage: no credentials in published HTML */
let privateMovies=[],subscriberLibraryLoaded=false;
let ownerInventory=null,ownerInventoryError='',ownerInventoryLoading=false;
let privateCatalogError='';
let privateFamilyCode='';
let privateStorageReady=false;
let privateLoadPending=false;
let privateBatchUploads=[];
let privateUploadDrafts=[];
let privateBatchRunning=false;
let privateUploadAuthPending=false;
let privateAdminKeyMemory='';
let privateBatchRenderAt=0;
try{privateFamilyCode=sessionStorage.getItem('nevix-family-access')||'';}catch(_){}
function privateFilmRail(){
 if(!privateMovies.length)return '<section class="catalog-rail"><div class="section-head"><h2>Películas de NÉVIX</h2></div>'
  +'<p class="hint">'+esc(privateCatalogError||(subscriberLibraryLoaded?'Todavía no hay películas disponibles en este catálogo.':'Consultando películas…'))+'</p>'
  +'<button class="btn btn-sm" type="button" data-action="private-retry-catalog">↻ Volver a cargar películas</button></section>';
 const matches=filterPrivateMovies(privateMovies,state.movieQuery);
 return '<section class="catalog-rail"><div class="section-head"><h2>Películas disponibles para reproducir</h2></div>'
 +(privateCatalogError?'<p class="hint">'+esc(privateCatalogError)+'</p>':'')
 +(matches.length?'<div class="tile-grid">'+matches.map(it=>card(it,true)).join('')+'</div>':'<p class="hint" role="status">No se encontraron películas para esta búsqueda.</p>')+'</section>';
}
async function privateRequest(route,code,adminAccess=false,method='GET',payload=null){
 const headers={};
 if(code)headers[adminAccess?'X-Nevix-Admin-Key':'X-Nevix-Access-Code']=code;
 if(adminAccess)headers.Authorization='Bearer '+await window.nevixAdminToken();
 if(payload)headers['Content-Type']='application/json';
 const timeout=route.includes('/sync')||route.includes('/admin/catalog')?90000:45000;
 const attempts=method==='GET'?2:1;
 for(let attempt=0;attempt<attempts;attempt++){
  try{
   const response=await fetch(WATCHMODE_BACKEND+route,{method,headers,cache:'no-store',signal:AbortSignal.timeout(timeout),...(payload?{body:JSON.stringify(payload)}:{})});
   let result={};
   try{result=await response.json();}catch(_){}
   if(!response.ok){
    const error=new Error(result.message||((response.status===401||response.status===403)?'Código de acceso incorrecto o sin permisos.':'El servidor privado respondió con HTTP '+response.status+'.'));
    error.status=response.status;error.code=String(result.error||'');
    throw error;
   }
   return result;
  }catch(error){
   const networkError=['TypeError','TimeoutError','AbortError'].includes(String(error?.name||''));
   if(networkError&&attempt+1<attempts){
    await new Promise(resolve=>setTimeout(resolve,1800));
    continue;
   }
   if(networkError)throw new Error((navigator.onLine?'No se pudo establecer conexión con la API privada de NÉVIX TV.':'Tu dispositivo parece estar sin conexión a internet.')+' Comprueba que el servidor Render esté disponible y vuelve a intentarlo. La película original permanece intacta.');
   throw error;
  }
 }
}
async function privateCheckStatus(){
 try{
  const data=await privateRequest('/api/private/status','');
  privateStorageReady=Boolean(data.configured&&data.uploadReady);
 }catch(_){privateStorageReady=false;}
 if(state.view==='admin')render();
}
async function loadPrivateMovies(showErrors=false){
 if(privateLoadPending)return;
 privateLoadPending=true;
 try{
  const response=nevixAdmin?await privateRequest('/api/private/catalog','',true):await subscriberRequest('/catalog');
  subscriberLibraryLoaded=true;
  privateMovies=(Array.isArray(response.movies)?response.movies:[]).filter(x=>x&&x.privateMovie===true&&x.kind==='movie'&&typeof x.id==='string'&&typeof x.title==='string');
  privateCatalogError='';
  if(state.view==='inicio'||state.view==='movie'||state.view==='search'||state.view==='favorites')render();
 }catch(e){
  const expired=/Código de acceso|incorrecto|401/i.test(String(e.message||''));
  if(expired){
   privateFamilyCode='';privateMovies=[];
   try{sessionStorage.removeItem('nevix-family-access');}catch(_){}
  }
  privateCatalogError=expired?'No se pudo verificar tu sesión. Vuelve a iniciar sesión.':'La biblioteca está guardada en R2, pero no se pudo consultar el catálogo. Intenta recargarlo; no vuelvas a subir archivos que ya terminaste.';
  if(state.view==='inicio'||state.view==='movie'||state.view==='search'||state.view==='favorites')render();
  if(showErrors)toast(String(e.message||'No se pudo consultar el servidor privado.'));
 }finally{privateLoadPending=false;}
}
async function privateFamilyLogin(){
 if(!nevixAdmin)return;
 if(!privateStorageReady){
  await privateCheckStatus();
  if(!privateStorageReady){toast('Primero debes configurar Cloudflare R2 Storage en Render.');return;}
 }
 const code=prompt('Acceso familiar NÉVIX TV. Introduce el código privado:','');
 if(code===null)return;
 if(!code.trim()){privateFamilyCode='';privateMovies=[];try{sessionStorage.removeItem('nevix-family-access');}catch(_){}render();toast('Acceso familiar cerrado.');return;}
 try{
  const result=await privateRequest('/api/private/catalog',code.trim());
  privateFamilyCode=code.trim();
  try{sessionStorage.setItem('nevix-family-access',privateFamilyCode);}catch(_){}
  privateMovies=(result.movies||[]).filter(x=>x?.privateMovie===true&&x.kind==='movie');
  privateCatalogError='';
  render();
  toast('Acceso familiar activado. Las películas disponibles aparecen en Películas.');
 }catch(e){toast(e.message||'No pudimos activar el acceso familiar.');}
}
async function subscriberRequest(route){
 const response=await window.nevixCatalogFetch(WATCHMODE_BACKEND+'/api/subscriber'+route,{cache:'no-store',signal:AbortSignal.timeout(20000)});
 const result=await response.json();
 if(!response.ok)throw Error(result.message||'No se pudo acceder al catálogo (HTTP '+response.status+').');
 return result;
}
async function playPrivateFilm(item){
 try{
  const result=nevixAdmin?await privateRequest('/api/private/stream?id='+encodeURIComponent(item.id),'',true):await subscriberRequest('/stream?id='+encodeURIComponent(item.id));
  if(!/^https:\/\//i.test(String(result.url||'')))throw Error('El servidor no devolvió un enlace de reproducción válido.');
  item.privateFallbackUrl=typeof result.fallbackPath==='string'&&/^\/api\/private\/video\?/.test(result.fallbackPath)?WATCHMODE_BACKEND+result.fallbackPath:'';
  item.privateFallbackExpiresIn=Math.max(60,Number(result.fallbackExpiresIn)||900);
  item.privateStandardMp4=Boolean(result.standardMp4);
  const proxyPreferred=Boolean(result.preferProxy||item.privateForceProxy)&&Boolean(item.privateFallbackUrl);
  item.privateProxyActive=proxyPreferred;
  item.url=proxyPreferred?item.privateFallbackUrl:result.url;
  item.privateUrlExpires=Date.now()+Math.max(60,proxyPreferred?item.privateFallbackExpiresIn:(Number(result.expiresIn)||240))*1000;
  play(item.id);
 }catch(e){toast('No se pudo reproducir: '+String(e.message||'Error del servidor.'));}
}
function privateAdminSection(){
 return '<section class="panel-card" style="margin-top:24px"><h2>☁ Servidor privado de películas</h2>'
 +'<p>Las películas subidas aparecerán automáticamente en Películas para todos los suscriptores, Free y Premium, cuando estén listas. Sube únicamente archivos autorizados para su distribución.</p>'
 +'<p class="hint" id="private-storage-readiness">'+(privateStorageReady?'Cloudflare R2 está conectado y permite subir MP4.':'Para activarlo configura R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y los códigos NEVIX_FAMILY_ACCESS_CODE y NEVIX_PRIVATE_ADMIN_KEY en Render.')+'</p>'
 +'<label class="field">Código de administración del servidor<input type="password" id="private-admin-key" placeholder="Código privado configurado en Render" autocomplete="off" value="'+esc(privateAdminKeyMemory)+'"></label>'
 +'<p class="hint">Para subir películas utiliza el código de <b>administración</b> configurado en Render, distinto del acceso familiar. NÉVIX comprobará el código antes de iniciar cualquier subida.</p>'
 +'<div class="nevix-netflix-panel"><div class="nevix-netflix-panel-head"><div><strong>Mostrar catálogo de Netflix</strong><p class="hint">Interruptor general para todos los dispositivos. No afecta las películas propias ni la TV en vivo.</p></div><label class="nevix-netflix-toggle"><input type="checkbox" id="netflix-catalog-switch" role="switch" aria-label="Activar o desactivar Netflix" '+(netflixCatalogEnabled?'checked ':'')+(!netflixSettingsLoaded||netflixSettingsSaving?'disabled':'')+'><span class="nevix-netflix-track"></span></label></div><p id="netflix-catalog-state" class="hint" aria-live="polite">'+(!netflixSettingsLoaded?'Consultando configuración…':netflixCatalogEnabled?'Netflix activado.':'Netflix desactivado.')+'</p></div>'
 +'<div class="nevix-netflix-panel"><div class="nevix-netflix-panel-head"><div><strong>Publicidad · Plan Free</strong><p class="hint">Cada 25 minutos de reproducción efectiva; duración prevista de 15–30 segundos. Premium sin publicidad.</p></div><label class="nevix-netflix-toggle"><input type="checkbox" id="nevix-ad-switch" role="switch" aria-label="Activar publicidad" disabled><span class="nevix-netflix-track"></span></label></div><p id="nevix-ad-state" class="hint" aria-live="polite">Consultando configuración de publicidad…</p></div>'
 +'<label class="field">Selecciona varias películas (MP4, MKV, AVI, MOV, M4V, WEBM, WMV, MPEG, TS o M2TS; hasta 5 GiB por archivo)<input type="file" id="private-film-file" multiple accept=".mp4,.m4v,.mkv,.avi,.mov,.webm,.wmv,.mpeg,.mpg,.ts,.m2ts,video/*" '+''+'></label>'
 +'<div id="private-upload-drafts" style="margin:12px 0" aria-live="polite">'+privateUploadDraftMarkup()+'</div>'
 +'<p class="hint">Antes de subir, escribe el título de cada película y el año si lo sabes. Puedes buscar su portada en TMDB. Si se corta internet, utiliza Continuar subida; si cierras esta página, vuelve a seleccionar el mismo archivo para recuperar los bloques confirmados mientras la sesión siga activa.</p>'
 +'<div class="actions"><button class="btn btn-primary" type="button" data-action="private-upload" '+''+'>☁ Añadir películas a la cola</button><button class="btn" type="button" data-action="private-sync">↻ Revisar nuevas películas</button><button class="btn" type="button" data-action="private-review">✎ Revisar pendientes</button></div>'
 +'<div class="actions" style="margin-top:14px"><button class="btn" type="button" data-action="private-remux-r2">♻ Revisar o preparar video (manual)</button></div>'
 +'<p class="hint">Cada video se revisa automáticamente. NÉVIX conserva el original en R2 y publica un MP4 H.264/AAC compatible: copia sin modificar el video si es posible, o convierte lo necesario. Para AC3/DTS 5.1 prepara audio estéreo y AAC 5.1. Las conversiones grandes dependen de los recursos de Render.</p>'
 +'<p id="private-remux-status" class="hint" role="status" aria-live="polite"></p>'
 +'<div class="actions" style="margin-top:14px"><button class="btn" type="button" data-action="private-library">🎞 Gestionar títulos, portadas y películas</button></div>'
 +'<p class="hint">Doblaje español con IA: selecciona una película en la lista de R2 y autoriza el uso de créditos de ElevenLabs. También funciona para películas ya subidas; nunca elimina ni modifica los MP4 originales. Se requiere ELEVENLABS_API_KEY configurada en Render y derechos sobre el contenido.</p>'
 +'<div id="private-library-list" style="margin-top:12px" aria-live="polite"></div>'
 +'<div id="private-pending-review" style="margin-top:12px"></div>'
 +'<p id="private-upload-status" class="hint" role="status" aria-live="polite">Selecciona varias películas: NÉVIX transfiere 2 simultáneamente, deja las demás en cola y las prepara después. Mantén esta pestaña abierta durante las subidas.</p>'
  +'<div id="private-upload-batch" style="margin-top:12px" aria-live="polite" aria-label="Progreso individual de películas">'+privateUploadBatchMarkup()+'</div>'
 +'</section>';
}
const originalRenderAdminForPrivateStorage=renderAdmin;
renderAdmin=function(){
 if(!nevixAdmin)return '';
 const value=originalRenderAdminForPrivateStorage();
 return state.pinHash&&!state.unlocked?value:value+privateAdminSection();
};
async function privateSyncAdmin(){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key){toast('Introduce tu código de administración del servidor.');return;}
 const status=document.getElementById('private-upload-status');
 const button=document.querySelector('[data-action="private-sync"]');
 if(button?.disabled)return;
 if(button)button.disabled=true;
 const update=txt=>{if(status)status.textContent=txt;};
 update('Buscando los videos guardados en Cloudflare R2 y sus portadas…');
 try{
  const result=await privateRequest('/api/private/sync',key,true,'POST');
  const ready=Number(result.ready)||0,pending=Number(result.pending)||0;
  update('Revisión terminada: '+ready+' película(s) disponible(s) y '+pending+' pendiente(s) de identificar.'+(pending?' Revisa los títulos y coloca su portada abajo.':(ready&&!privateFamilyCode?' Para verlas en Películas, entra con el acceso familiar.':'')));
  if(pending)await privateReviewAdmin();
  else{
   const panel=document.getElementById('private-pending-review');
   if(panel)panel.textContent='No hay películas pendientes de identificar.';
  }
  if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
 }catch(e){update('No se pudo revisar la biblioteca: '+String(e?.message||'Error de sincronización.'));}
 finally{if(button)button.disabled=false;}
}


function privateLibraryPoster(it){
 const src=typeof it?.image==='string'?it.image:'';
 const valid=/^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[A-Za-z0-9_.-]+\.(?:jpg|png|webp)$/i.test(src)||src.length<=130000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src);
 const fallback='<span class="r2-poster-fallback"'+(valid?' hidden':'')+'><span aria-hidden="true">🎬</span><span>'+(valid?'No disponible':'Sin portada')+'</span></span>';
 return '<span class="r2-library-poster">'+(valid?'<img loading="lazy" decoding="async" src="'+esc(src)+'" alt="Portada de '+esc(it.title||'película')+'" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'')+fallback+'</span>';
}
function ownerInventoryMarkup(){
 if(ownerInventory===null)return '<p class="hint">'+esc(ownerInventoryError||'Consultando películas guardadas en Cloudflare R2…')+'</p>';
 const rows=ownerInventory;
 const labels={ready:'Disponible',review:'Pendiente de identificar',processing:'Preparando video',processing_failed:'Preparación incompleta',new:'Pendiente',unsupported:'Formato no compatible'};
 const available=rows.filter(x=>x.status==='ready').length;
 const published=rows.filter(x=>x.publishedToSubscribers&&x.status==='ready').length;
 return '<p class="hint">'+available+' disponibles · '+(rows.length-available)+' pendientes · '+published+' publicadas para Free y Premium. Los respaldos originales se gestionan por separado.</p><p class="hint">Las películas listas se incorporan automáticamente al mismo catálogo para Free y Premium. Sube únicamente contenido con autorización de distribución.</p>'
 +(ownerInventoryError?'<p class="hint">'+esc(ownerInventoryError)+'</p>':'')
 +(rows.length?'<div class="source-list">'+rows.map(it=>{
 const playable=it.status==='ready'&&privateMovies.some(x=>x.id===it.id);
 return '<div class="source-row" style="gap:12px;align-items:center">'+privateLibraryPoster(it)+'<span style="flex:1;min-width:0;overflow-wrap:anywhere"><b>'+esc(it.title||'Película pendiente')+'</b><small>'+esc(labels[it.status]||it.status||'Pendiente')+'</small></span>'+(playable?'<button class="btn btn-sm" data-action="play" data-id="'+esc(it.id)+'">▶ Ver</button>':'')+(it.status==='ready'?'<button class="btn btn-sm" data-action="private-publish-subscriber" data-id="'+esc(it.id)+'">'+(it.publishedToSubscribers?'Ocultar película':'Volver a mostrar')+'</button>':'')+'</div>';
 }).join('')+'</div>':'<p class="hint">No hay películas en el catálogo de R2.</p>');
}
function updateOwnerInventory(){
 const area=document.getElementById('owner-r2-inventory'),count=document.getElementById('owner-r2-movie-count');
 if(area)area.innerHTML=ownerInventoryMarkup();
 if(count)count.textContent=ownerInventory===null?'—':String(ownerInventory.length);
}
async function loadOwnerInventory(){
 if(!nevixAdmin||ownerInventoryLoading)return;
 ownerInventoryLoading=true;ownerInventoryError='';
 try{
  const data=await privateRequest('/api/private/admin/catalog','',true);
  if(!Array.isArray(data.items))throw Error('Catálogo no disponible');
  ownerInventory=data.items.filter(x=>x&&/^priv-[a-f0-9]{24}$/.test(x.id)&&x.status!=='backup');
  await loadPrivateMovies();
 }catch(e){ownerInventoryError='No se pudo consultar R2: '+String(e?.message||'Error de conexión');}
 finally{ownerInventoryLoading=false;updateOwnerInventory();}
}
async function publishSubscriberMovie(id){
 if(!nevixAdmin)return;
 const item=ownerInventory?.find(x=>x.id===id);
 if(!item||item.status!=='ready')return;
 const published=!item.publishedToSubscribers;
 if(published&&!confirm('¿Confirmas que tienes autorización para distribuir esta película a todos los suscriptores Free y Premium, incluida su distribución con publicidad cuando esté disponible?'))return;
 if(!published&&!confirm('¿Retirar del catálogo de suscriptores? El archivo permanecerá en R2.'))return;
 const input=document.getElementById('private-admin-key'),key=input?.value?.trim()||'';
 if(!key){toast('Introduce el código de administración del servidor y vuelve a pulsar Publicar.');input?.scrollIntoView({block:'center'});input?.focus();return;}
 try{
  const result=await privateRequest('/api/private/admin/publish',key,true,'POST',{id,published,rightsConfirmed:published});
  if(result?.ok!==true||result.published!==published)throw Error('No se confirmó el cambio.');
  item.publishedToSubscribers=published;updateOwnerInventory();toast(published?'Película publicada para Free y Premium.':'Película retirada del catálogo. El archivo sigue guardado.');
  void loadOwnerInventory();
 }catch(e){toast(String(e?.message||'No se pudo guardar la publicación.'));}
}
async function privateManageR2(){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const area=document.getElementById('private-library-list');
 const button=document.querySelector('[data-action="private-library"]');
 if(!key){toast('Introduce el código de administración para gestionar los archivos de R2.');return;}
 if(!area)return;
 if(button)button.disabled=true;
 area.textContent='Consultando películas y respaldos almacenados en Cloudflare R2…';
 try{
  const data=await privateRequest('/api/private/admin/library',key,true);
  const files=Array.isArray(data.files)?data.files:[];
  if(!files.length){area.textContent='No hay archivos de películas en Cloudflare R2.';return;}
  const names={ready:'Disponible',backup:'Respaldo original',review:'Pendiente de identificar',processing:'Convirtiendo/validando formato',processing_failed:'Preparación incompleta',new:'Pendiente',unsupported:'Archivo no compatible'};
  const total=files.reduce((x,it)=>x+Math.max(0,Number(it.size)||0),0);
  area.innerHTML='<h3>Archivos en Cloudflare R2 ('+files.length+')</h3>'
   +'<p class="hint">Espacio ocupado por estos Video: '+(total/1073741824).toFixed(2)+' GiB. Cada botón elimina solamente el archivo seleccionado, no los otros respaldos. No se puede deshacer.</p>'
   +files.map(it=>{
     const id=String(it.id||'');
     if(!/^priv-[a-f0-9]{24}$/.test(id))return '';
     const size=(Math.max(0,Number(it.size)||0)/1048576).toFixed(1);
     const job=it.job,phase=job?.phase||'';
     const state=names[it.status]||it.status||'Desconocido';
     const extra=it.status==='backup'?' · Respaldo, no aparece a los espectadores':it.status==='processing'?' · '+(phase?'Etapa: '+phase+' ('+(Number(job.percent)||0)+' %)':'Preparando en servidor'):it.status==='processing_failed'?' · '+String(it.validationError||'Revisa el archivo'):'';
     const title=esc(it.title||'Película sin título');
     return '<div class="source-row r2-library-row"><div class="r2-library-heading">'+privateLibraryPoster(it)+'<span class="r2-library-info"><b>'+title+'</b><small>'+esc(state+extra)+' · '+size+' MiB</small></span></div>'
       +'<div class="actions r2-library-actions">'
       +(it.status==='ready'||it.status==='review'?'<button class="btn btn-sm" type="button" data-action="private-r2-edit" data-id="'+id+'">✎ Editar título y portada</button>':'')
       +(it.status==='ready'?'<button class="btn btn-sm" type="button" data-action="private-dubbing-start" data-id="'+id+'">🌐 Crear doblaje español (IA)</button>':'')
       +'<button class="btn btn-danger btn-sm" type="button" data-action="private-r2-delete" data-id="'+id+'" '+(it.status==='processing'||job?'disabled title="Espera a que termine la preparación"':'')+'>Eliminar</button></div></div>';
   }).join('');
 }catch(error){area.textContent='No se pudo consultar Cloudflare R2: '+String(error?.message||'Error.');}
 finally{if(button)button.disabled=false;}
}
async function privateEditR2(id){
 if(!/^priv-[a-f0-9]{24}$/.test(String(id||'')))return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key){toast('Introduce el código de administración.');return;}
 const list=document.getElementById('private-library-list');
 if(!list)return;
 const old=document.getElementById('private-edit-'+id);
 if(old){old.remove();return;}
 for(const box of list.querySelectorAll('[id^="private-edit-"]'))box.remove();
 let item;
 try{
  const data=await privateRequest('/api/private/admin/library',key,true);
  item=(data.files||[]).find(x=>x.id===id);
 }catch(error){toast('No se pudo consultar la película: '+String(error?.message||'Error.'));return;}
 if(!item||!['ready','review'].includes(item.status)){toast('Esta película todavía no está disponible para editar. Verifica la conversión primero.');return;}
 const trigger=list.querySelector('[data-action="private-r2-edit"][data-id="'+id+'"]');
 const row=trigger?.closest('.source-row');
 if(!row)return;
 const panel=document.createElement('section');
 panel.id='private-edit-'+id;
 panel.className='panel-card';
 panel.style.cssText='margin:10px 0 18px;padding:14px;border-color:#5a6390';
 panel.innerHTML='<h3 style="margin-bottom:9px">✎ Corregir título y portada</h3>'
  +'<p class="hint">Esta operación solo modifica el nombre, el año y la portada del catálogo. No borra ni vuelve a subir el MP4.</p>'
  +'<label class="field">Título verdadero de la película<input id="private-edit-title-'+id+'" maxlength="130" value="'+esc(item.title||'')+'" autocomplete="off"></label>'
  +'<label class="field">Año de estreno (recomendado)<input id="private-edit-year-'+id+'" maxlength="4" inputmode="numeric" value="'+esc(item.year||'')+'" placeholder="Ej.: 2024"></label>'
  +'<div class="actions"><button class="btn btn-primary btn-sm" type="button" data-action="private-r2-poster-preview" data-id="'+id+'">Buscar portada correcta</button><button class="btn btn-sm" type="button" data-action="private-r2-edit-cancel" data-id="'+id+'">Cancelar</button></div>'
  +'<p id="private-edit-status-'+id+'" class="hint" role="status" aria-live="polite"></p>'
  +'<div id="private-edit-preview-'+id+'"></div>'
  +'<hr style="border:0;border-top:1px solid #ffffff25;margin:18px 0">'
  +'<label class="field">O subir una portada desde tu galería (opcional)<input type="file" accept="image/jpeg,image/png,image/webp" id="private-edit-manual-'+id+'"></label>'
  +'<p class="hint">Puedes guardar una imagen propia aunque TMDB no encuentre la película. Formatos JPG, PNG o WebP.</p>'
  +'<div id="private-edit-manual-preview-'+id+'"></div>';
 row.insertAdjacentElement('afterend',panel);
 const manualInput=panel.querySelector('#private-edit-manual-'+id);
 const manualPreview=panel.querySelector('#private-edit-manual-preview-'+id);
 let selectionVersion=0;
 manualInput.addEventListener('change',async()=>{
  const version=++selectionVersion;
  manualPreview.replaceChildren();
  const file=manualInput.files?.[0];
  if(!file)return;
  const status=document.getElementById('private-edit-status-'+id);
  try{
   if(status)status.textContent='Preparando tu portada…';
   const image=await preparePrivateManualPoster(file);
   if(version!==selectionVersion||!panel.isConnected)return;
   const img=document.createElement('img');img.src=image;img.alt='Vista previa de tu portada';img.style.cssText='width:150px;max-width:100%;border-radius:10px;display:block;margin:12px 0';
   const save=document.createElement('button');save.className='btn btn-primary';save.type='button';save.textContent='✓ Guardar portada manual';
   save.addEventListener('click',()=>{
    save.dataset.title=document.getElementById('private-edit-title-'+id)?.value?.trim()||'';
    save.dataset.year=document.getElementById('private-edit-year-'+id)?.value?.trim()||'';
    void privateSaveR2Metadata(id,save,image);
   });
   manualPreview.append(img,save);
   if(status)status.textContent='Revisa tu portada y pulsa Guardar portada manual.';
  }catch(error){if(version===selectionVersion&&status)status.textContent=String(error.message||'No se pudo preparar la imagen.');}
 });
 panel.scrollIntoView({block:'nearest',behavior:'smooth'});
}
async function preparePrivateManualPoster(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024)throw Error('Selecciona una imagen JPG, PNG o WebP de hasta 15 MB.');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw Error('La imagen es demasiado grande o no es válida.');
  const canvas=document.createElement('canvas');
  let scale=Math.min(1,600/img.naturalWidth,900/img.naturalHeight);
  for(let attempt=0;attempt<6;attempt++){
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la portada.');
   ctx.fillStyle='#111111';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const jpeg=canvas.toDataURL('image/jpeg',0.82);
   if(jpeg.startsWith('data:image/jpeg;base64,')&&jpeg.length<=130000)return jpeg;
   scale*=0.75;
  }
  throw Error('No se pudo reducir el tamaño de la portada. Prueba con otra imagen.');
 }finally{URL.revokeObjectURL(url);}
}
async function privatePreviewR2Poster(id){
 if(!/^priv-[a-f0-9]{24}$/.test(String(id||'')))return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const title=document.getElementById('private-edit-title-'+id)?.value?.trim()||'';
 const year=document.getElementById('private-edit-year-'+id)?.value?.trim()||'';
 const preview=document.getElementById('private-edit-preview-'+id);
 const status=document.getElementById('private-edit-status-'+id);
 const button=document.querySelector('[data-action="private-r2-poster-preview"][data-id="'+id+'"]');
 if(!key||title.length<2||year&&!/^(19|20)\d{2}$/.test(year)){if(status)status.textContent='Escribe el título verdadero y, si colocas el año, que tenga cuatro cifras.';return;}
 if(!preview)return;
 preview.replaceChildren();
 if(button)button.disabled=true;
 if(status)status.textContent='Buscando una portada que coincida con el título y año en TMDB…';
 try{
  const match=await privateRequest('/api/private/metadata-preview',key,true,'POST',{id,title,year});
  if(!match?.image||!/^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/i.test(match.image))throw Error('TMDB no devolvió una portada válida.');
  const img=document.createElement('img');
  img.src=match.image;
  img.alt='Portada encontrada en TMDB para '+title;
  img.loading='lazy';
  img.style.cssText='width:135px;max-width:100%;border-radius:10px;display:block;margin:12px 0;box-shadow:0 8px 24px #0009';
  preview.appendChild(img);
  const info=document.createElement('p');info.textContent='Coincidencia encontrada en TMDB: '+String(match.matchedTitle||title)+(match.matchedYear?' ('+String(match.matchedYear)+')':'')+'. Confirma visualmente que la portada sea la correcta.';preview.appendChild(info);
  const save=document.createElement('button');save.className='btn btn-primary';save.type='button';save.dataset.action='private-r2-edit-save';save.dataset.id=id;save.dataset.title=title;save.dataset.year=year;save.textContent='✓ Guardar título y portada';preview.appendChild(save);
  if(status)status.textContent='Vista previa encontrada. Revisa la portada antes de guardar.';
 }catch(error){
  if(status)status.textContent='No se encontró una coincidencia exacta: '+String(error?.message||'Error.'); 
 }finally{if(button)button.disabled=false;}
}
async function privateSaveR2Metadata(id,button,manualPoster=''){
 if(!/^priv-[a-f0-9]{24}$/.test(String(id||'')))return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const title=document.getElementById('private-edit-title-'+id)?.value?.trim()||'';
 const year=document.getElementById('private-edit-year-'+id)?.value?.trim()||'';
 const status=document.getElementById('private-edit-status-'+id);
 if(!key){toast('Introduce el código de administración.');return;}
 if(title.length<2||title.length>130||year&&!/^(19|20)\d{2}$/.test(year)){if(status)status.textContent='Escribe un título válido y, opcionalmente, un año de cuatro cifras.';return;}
 if(title!==button?.dataset.title||year!==button?.dataset.year){
  if(status)status.textContent='Modificaste el título o año. Pulsa nuevamente «Buscar portada correcta» antes de guardar.';
  return;
 }
 if(button)button.disabled=true;
 if(status)status.textContent='Guardando título, año y portada en NÉVIX…';
 try{
  const answer=await privateRequest('/api/private/approve',key,true,'POST',{id,title,year,...(manualPoster?{manualPoster}:{})});
  if(!answer?.ok)throw Error('Render no confirmó la actualización.');
  if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
  await privateManageR2();
  toast('Título y portada corregidos. El MP4 original no se modificó.');
 }catch(error){
  if(status)status.textContent='No se guardaron los cambios: '+String(error?.message||'Error.');
 }finally{if(button&&button.isConnected)button.disabled=false;}
}
async function privateDeleteR2(id){
 if(!/^priv-[a-f0-9]{24}$/.test(String(id||'')))return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key){toast('Introduce el código de administración.');return;}
 const button=document.querySelector('[data-action="private-r2-delete"][data-id="'+id+'"]');
 if(button?.disabled)return;
 let item;
 try{
  const data=await privateRequest('/api/private/admin/library',key,true);
  item=(data.files||[]).find(x=>x.id===id);
 }catch(error){toast('No se pudo verificar la película: '+String(error.message||'Error.'));return;}
 if(!item){toast('El archivo ya no aparece en R2. Actualiza la lista.');await privateManageR2();return;}
 if(item.status==='processing'||item.job){toast('Esta película se está preparando; espera a que termine.');return;}
 const original=item.status==='backup'?'respaldo original':'película';
 const approval=prompt('Eliminar definitivamente este archivo de Cloudflare R2:\n\n'+String(item.title||'Película sin título')+' ('+(Number(item.size||0)/1048576).toFixed(1)+' MiB)\nTipo: '+original+'\n\nEsta acción NO se puede deshacer. Para confirmar, escribe ELIMINAR:','');
 if(approval===null)return;
 if(approval.trim()!=='ELIMINAR'){toast('Eliminación cancelada. Debes escribir ELIMINAR exactamente.');return;}
 if(button)button.disabled=true;
 try{
  const result=await privateRequest('/api/private/admin/delete',key,true,'POST',{id,title:String(item.title||''),confirm:'ELIMINAR'});
  if(!result.deleted)throw Error('R2 no confirmó que se haya eliminado el archivo.');
  toast('Archivo eliminado de Cloudflare R2. Espacio liberado: '+(Number(result.bytes||0)/1048576).toFixed(1)+' MiB.');
  state.sessionItems=state.sessionItems.filter(x=>x.id!==id);
  delete state.progress[id];
  if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
  await privateManageR2();
 }catch(error){toast('No se pudo eliminar: '+String(error?.message||'Error.'));}
 finally{if(button&&button.isConnected)button.disabled=false;}
}
async function privateReviewAdmin(){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const section=document.getElementById('private-pending-review');
 if(!key){toast('Introduce el código de administración.');return;}
 if(section)section.textContent='Consultando películas pendientes…';
 try{
  const data=await privateRequest('/api/private/admin/catalog',key,true);
  const items=(data.items||[]).filter(it=>['review','new','unsupported'].includes(it.status));
  if(!section)return;
  if(!items.length){section.textContent='No hay títulos pendientes de identificar. Los MP4 en verificación se consultan en «Administrar y eliminar películas de R2».';return;}
  section.innerHTML='<h3>Pendientes de identificación</h3>'+items.map(it=>{
   const id=String(it.id||'');
   if(!/^priv-[a-f0-9]{24}$/.test(id))return '';
   return '<div class="panel-card" style="margin:9px 0;padding:12px"><p>'+esc(it.title||'Película sin título')+' · '+esc(it.status||'pendiente')+'</p>'
    +(it.status==='unsupported'?'<p class="hint">Archivo incompatible. Convierte a MP4 H.264 y vuelve a subirlo.</p>':
     '<label class="field">Título real<input id="private-title-'+id+'" value="'+esc(it.title||'')+'" maxlength="130"></label>'+
     '<label class="field">Año<input id="private-year-'+id+'" value="'+esc(it.year||'')+'" maxlength="4" inputmode="numeric"></label>'+
     '<button class="btn btn-primary" data-action="private-approve" data-id="'+id+'">Buscar portada y aprobar</button>')
    +'</div>';
  }).join('');
 }catch(e){if(section)section.textContent='No se pudo consultar la lista: '+e.message;}
}
async function privateApproveAdmin(id){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const title=document.getElementById('private-title-'+id)?.value?.trim()||'';
 const year=document.getElementById('private-year-'+id)?.value?.trim()||'';
 if(!key||!title){toast('Necesitas el código de administración y el título.');return;}
 try{
  await privateRequest('/api/private/approve',key,true,'POST',{id,title,year});
  toast('Película identificada y aprobada correctamente.');
  await privateReviewAdmin();
  if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
 }catch(e){toast('No se pudo aprobar: '+e.message);}
}


function privateFilmNameHint(filename){
 // File objects must be read through .name; String(file) becomes "[object File]".
 const name=typeof filename==='string'?filename:String(filename?.name||'');
 const base=name.replace(/\.(mp4|m4v|mkv|avi|mov|webm|wmv|mpeg|mpg|ts|m2ts)$/i,'')
  .replace(/[._]+/g,' ').replace(/\b(?:1080p|2160p|720p|480p|web[- ]?dl|bluray|brrip|x264|x265|hevc|h264|aac|dts)\b/ig,' ')
  .replace(/\s+/g,' ').trim();
 const year=(base.match(/\b(?:19|20)\d{2}\b/)||[])[0]||'';
 const title=base.replace(/\b(?:19|20)\d{2}\b.*$/,'').replace(/[-\s]+$/,'').trim();
 // Numeric camera filenames do not identify a movie; require the real title.
 if(/^\d{6,}$/.test(title))return {title:'',year:''};
 return {title:(title||base||'').slice(0,130),year};
}
function privateUploadDraftMarkup(){
 if(!privateUploadDrafts.length)return '';
 return '<div class="panel-card" style="padding:12px"><h3 style="margin:0 0 6px">Títulos y portadas antes de subir</h3>'
 +'<p class="hint">Revisa cada título. NÉVIX buscará la portada automáticamente si no eliges una imagen propia.</p>'
 +privateUploadDrafts.map((d,i)=>{
   return '<div style="border-top:1px solid #414963;padding:12px 0">'
   +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">'
   +'<b style="min-width:0;overflow-wrap:anywhere">'+esc(d.file.name)+'</b>'
   +'<button class="btn btn-danger btn-sm" type="button" data-action="private-upload-draft-remove" data-id="'+i+'" aria-label="Quitar '+esc(d.file.name)+' de los archivos seleccionados" '+''+'>✕ Quitar archivo</button></div>'
   +'<label class="field">Título real<input type="text" data-upload-draft="title" data-index="'+i+'" maxlength="130" value="'+esc(d.title)+'" placeholder="Nombre de la película"></label>'
   +'<label class="field">Año (opcional)<input type="text" inputmode="numeric" data-upload-draft="year" data-index="'+i+'" maxlength="4" value="'+esc(d.year)+'" placeholder="Ej.: 2024"></label>'
   +'<button type="button" class="btn btn-sm" data-action="private-upload-poster" data-id="'+i+'">🎞 Buscar portada</button>'
   +'<label class="field" style="margin-top:12px">Portada personalizada (opcional)<input type="file" accept="image/jpeg,image/png,image/webp" data-upload-manual-poster="'+i+'" style="max-width:100%"></label>'
   +(d.manualPoster||d.posterPending?'<button class="btn btn-sm" type="button" data-action="private-upload-clear-poster" data-id="'+i+'">Quitar portada personalizada</button>':'')
   +'<div id="private-upload-draft-poster-'+i+'" class="hint" style="margin-top:8px">'
   +privateUploadPosterPreview(d)+'</div></div>';
 }).join('')+'</div>';
}
function privateUploadPosterPreview(d){
 const goodPoster=/^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[A-Za-z0-9_.-]+\.(?:jpg|png|webp)$/i.test(String(d.image||''));
 const image=d.manualPoster||(goodPoster?d.image:'');
 return (image?'<img src="'+esc(image)+'" alt="Vista previa de portada" style="width:120px;max-width:100%;border-radius:9px;display:block;margin:5px 0">':'')
  +esc(d.posterPending?'Preparando portada personalizada…':d.manualPoster?'Portada personalizada seleccionada. Se guardará con el video.':d.posterMessage||(goodPoster?'Portada encontrada; confirma que corresponda a la película.':'La portada también se buscará automáticamente al finalizar.'));
}
function privateRefreshDraftPoster(d){
 const i=privateUploadDrafts.indexOf(d);
 if(i<0)return;
 const area=document.getElementById('private-upload-drafts');
 if(area)area.innerHTML=privateUploadDraftMarkup();
}
async function privateSelectUploadPoster(index,file){
 privateReadUploadDraftValues();
 const d=privateUploadDrafts[Number(index)];if(!d||!file)return;
 const version=d.posterVersion=(d.posterVersion||0)+1;
 d.posterPending=true;d.posterMessage='';privateRefreshDraftPoster(d);
 try{
  const image=await preparePrivateManualPoster(file);
  if(d.posterVersion!==version||!privateUploadDrafts.includes(d))return;
  d.manualPoster=image;d.image='';
 }catch(error){
  if(d.posterVersion===version){d.posterMessage=String(error.message||'No se pudo preparar la imagen.');toast(d.posterMessage);}
 }finally{
  if(d.posterVersion===version){d.posterPending=false;privateReadUploadDraftValues();privateRefreshDraftPoster(d);}
 }
}
function privateClearDraftPoster(index){
 privateReadUploadDraftValues();
 const d=privateUploadDrafts[Number(index)];if(!d)return;
 d.posterVersion=(d.posterVersion||0)+1;d.posterPending=false;d.manualPoster='';d.image='';
 d.posterMessage='Se buscará la portada automáticamente al finalizar.';privateRefreshDraftPoster(d);
}
function privatePrepareUploadDrafts(){
 const input=document.getElementById('private-film-file');
 const picked=Array.from(input?.files||[]);
 // Remove the stale FileList so a deleted selection can never be uploaded.
 if(input)input.value='';
 privateReadUploadDraftValues();
 const current=new Map(privateUploadDrafts.map(x=>[privateFileToken(x.file),x]));
 for(const file of picked){
  const token=privateFileToken(file);
  const previous=current.get(token);
  if(previous){previous.file=file;current.set(token,previous);}else current.set(token,{file,...privateFilmNameHint(file),image:'',posterMessage:'',manualPoster:''});
 }
 privateUploadDrafts=Array.from(current.values());
 const node=document.getElementById('private-upload-drafts');
 if(node)node.innerHTML=privateUploadDraftMarkup();
}
function privateRemoveUploadDraft(index){
 const i=Number(index);
 if(!Number.isSafeInteger(i)||i<0||i>=privateUploadDrafts.length)return;
 privateReadUploadDraftValues();
 const removed=privateUploadDrafts.splice(i,1)[0];
 const input=document.getElementById('private-film-file');
 if(input)input.value='';
 const node=document.getElementById('private-upload-drafts');
 if(node)node.innerHTML=privateUploadDraftMarkup();
 toast('Archivo quitado de la selección: '+removed.file.name+'. Los demás archivos siguen seleccionados.');
}
function privateReadUploadDraftValues(){
 for(let i=0;i<privateUploadDrafts.length;i++){
  const d=privateUploadDrafts[i];
  const title=document.querySelector('[data-upload-draft="title"][data-index="'+i+'"]');
  const year=document.querySelector('[data-upload-draft="year"][data-index="'+i+'"]');
  if(title)d.title=title.value.trim();
  if(year)d.year=year.value.trim();
 }
}
async function privateFindUploadPoster(index){
 privateReadUploadDraftValues();
 const d=privateUploadDrafts[Number(index)];
 if(!d)return;
 if(d.posterPending||d.manualPoster){toast('Quita la portada personalizada si deseas buscar otra automáticamente.');return;}
 const version=d.posterVersion=(d.posterVersion||0)+1;
 const titleAtSearch=d.title,yearAtSearch=d.year;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const node=document.getElementById('private-upload-draft-poster-'+index);
 if(!key){toast('Introduce el código de administración antes de buscar la portada.');return;}
 if(d.title.length<2||d.title.length>130||d.year&&!/^(19|20)\d{2}$/.test(d.year)){
  if(node)node.textContent='Introduce un título correcto y, si lo sabes, el año de estreno.';
  return;
 }
 if(node)node.textContent='Buscando portada en TMDB…';
 try{
  const res=await privateRequest('/api/private/upload/metadata-preview',key,true,'POST',{title:d.title,year:d.year});
  if(d.posterVersion!==version||d.title!==titleAtSearch||d.year!==yearAtSearch||!privateUploadDrafts.includes(d))return;
  if(res.found&&/^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[A-Za-z0-9_.-]+\.(?:jpg|png|webp)$/i.test(String(res.image||''))){
   d.image=res.image;d.posterMessage='Coincidencia: '+String(res.matchedTitle||d.title)+(res.matchedYear?' ('+res.matchedYear+')':'')+'. Confirma que sea la portada correcta.';
  }else{d.image='';d.posterMessage='No hay portada exacta. La película se guardará para revisarla desde Administración.';}
 }catch(e){if(d.posterVersion!==version||d.title!==titleAtSearch||d.year!==yearAtSearch)return;d.image='';d.posterMessage='No se pudo buscar la portada: '+String(e.message||'error')+'. La película se podrá subir igualmente.';}
 const activeIndex=privateUploadDrafts.indexOf(d);if(activeIndex>=0){const preview=document.getElementById('private-upload-draft-poster-'+activeIndex);if(preview)preview.innerHTML=privateUploadPosterPreview(d);}
}
const NEVIX_UPLOAD_SESSION_KEY='nevix-r2-mp4-session-v2'; // Sesiones anteriores compatibles
const NEVIX_MULTI_UPLOAD_SESSION_KEY='nevix-r2-multi-sessions-v1';
function privateFileToken(file){return [file.name,file.size,Number(file.lastModified)||0].join('::');}
function privateUploadSessions(){
 try{
  const obj=JSON.parse(sessionStorage.getItem(NEVIX_MULTI_UPLOAD_SESSION_KEY)||localStorage.getItem(NEVIX_MULTI_UPLOAD_SESSION_KEY)||'{}');
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return {};
  return Object.fromEntries(Object.entries(obj).filter(([k,x])=>k.length<300&&x&&/^[a-f0-9-]{36}$/i.test(String(x.id||''))&&Date.now()-Number(x.at)<12600000).slice(-80));
 }catch(_){return {};}
}
function privateStoredUpload(file,legacy=false){
 const entry=privateUploadSessions()[privateFileToken(file)];
 if(entry&&entry.fileName===file.name&&Number(entry.fileSize)===file.size)return entry;
 if(!legacy)return null;
 try{
  const old=JSON.parse(sessionStorage.getItem(NEVIX_UPLOAD_SESSION_KEY)||'null');
  if(old&&old.fileName===file.name&&Number(old.fileSize)===file.size&&/^[a-f0-9-]{36}$/i.test(old.id)&&Date.now()-Number(old.at)<12600000)return old;
 }catch(_){}
 return null;
}
function privateSaveUpload(file,id){
 const obj=privateUploadSessions();
 obj[privateFileToken(file)]={id,fileName:file.name,fileSize:file.size,at:Date.now()};
 try{sessionStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(obj));localStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(obj));}catch(_){}
 try{const old=JSON.parse(sessionStorage.getItem(NEVIX_UPLOAD_SESSION_KEY)||'null');if(old?.id===id)sessionStorage.removeItem(NEVIX_UPLOAD_SESSION_KEY);}catch(_){}
}
function privateClearUpload(file){
 const obj=privateUploadSessions();delete obj[privateFileToken(file)];
 try{sessionStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(obj));localStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(obj));}catch(_){}
 try{const old=JSON.parse(sessionStorage.getItem(NEVIX_UPLOAD_SESSION_KEY)||'null');if(old?.fileName===file.name&&Number(old?.fileSize)===file.size)sessionStorage.removeItem(NEVIX_UPLOAD_SESSION_KEY);}catch(_){}
}

function privateUploadBatchMarkup(){
 if(!privateBatchUploads.length)return '';
 const labels={queued:'En espera',uploading:'Subiendo',cancelling:'Cancelando',cancelPending:'Cancelación no confirmada',cancelled:'Cancelada',finalizing:'Confirmando en R2',processing:'Convirtiendo o verificando',prepared:'Preparación terminada',stored:'Guardada en R2',review:'Pendiente de revisión',failed:'Interrumpida'};
 return '<div class="panel-card" style="padding:13px"><h3 style="margin:0 0 10px">Estado de las películas</h3><p class="hint" style="margin:0 0 8px">Cancelar detiene solamente la película seleccionada. Eliminar de la lista no borra videos ya guardados en R2.</p>'+
  privateBatchUploads.map(row=>{
   const pct=Math.max(0,Math.min(100,Math.round(Number(row.percent)||0)));
   const id=esc(row.id);
   const cancellable=['queued','uploading','failed','cancelPending'].includes(row.phase);
   const waiting=row.phase==='cancelling';
   const removable=['cancelled','failed','cancelPending','prepared','stored','review','processing','queued','uploading'].includes(row.phase);
   let controls='';
   if(cancellable&&!row.cancelRequested)
    controls+='<button class="btn btn-sm" type="button" data-action="private-cancel-upload" data-id="'+id+'">✕ Cancelar subida</button>';
   if((waiting||row.phase==='cancelPending')&&row.cancelRequested)
    controls+='<button class="btn btn-sm" type="button" data-action="private-cancel-upload" data-id="'+id+'" '+(waiting?'disabled':'')+'>'+(waiting?'Cancelando…':'↻ Reintentar cancelación')+'</button>';
   if(row.phase==='failed')controls+='<button class="btn btn-sm btn-primary" type="button" data-action="private-retry-upload" data-id="'+id+'" '+(row.retrying?'disabled':'')+'>↻ Continuar subida</button>';
   if(removable)
    controls+='<button class="btn btn-sm" type="button" data-action="private-remove-upload" data-id="'+id+'">'+(row.phase==='uploading'||row.phase==='queued'||row.phase==='cancelPending'||row.phase==='failed'&&Boolean(row.sessionId)?'✕ Cancelar y quitar':'Eliminar de la lista')+'</button>';
   return '<div style="padding:10px 0;border-bottom:1px solid #50313b"><div style="display:flex;justify-content:space-between;gap:8px"><b style="overflow-wrap:anywhere">'+esc(row.title||row.name)+'</b><b>'+pct+' %</b></div>'
    +(row.title?'<div class="hint">'+esc(row.name)+'</div>':'')
    +'<div class="hint" style="margin:4px 0">'+esc(labels[row.phase]||'Pendiente')+' · '+(Number(row.size)/1048576).toFixed(1)+' MiB</div>'
    +'<progress value="'+pct+'" max="100" style="width:100%;height:10px;accent-color:'+(row.phase==='cancelled'?'#879397':'#ef1d3c')+'"></progress>'
    +'<div class="hint" style="overflow-wrap:anywhere">'+esc(row.detail||'Esperando turno')+'</div>'
    +(controls?'<div class="actions" style="margin-top:9px;gap:8px;flex-wrap:wrap">'+controls+'</div>':'')
    +'</div>';
  }).join('')+'</div>';
}
function privateRenderUploadBatch(force=false){
 if(!force&&Date.now()-privateBatchRenderAt<180)return;
 privateBatchRenderAt=Date.now();
 const area=document.getElementById('private-upload-batch');
 if(area)area.innerHTML=privateUploadBatchMarkup();
 const info=document.getElementById('private-upload-status');
 if(info&&privateBatchUploads.length){
  const n=privateBatchUploads.reduce((t,x)=>(t[x.phase]=(t[x.phase]||0)+1,t),{});
  info.textContent='Subiendo: '+(n.uploading||0)+' · En cola: '+(n.queued||0)+' · Cancelando: '+((n.cancelling||0)+(n.cancelPending||0))+' · Canceladas: '+(n.cancelled||0)+' · Verificando: '+(n.processing||0)+' · Completadas: '+((n.prepared||0)+(n.stored||0))+' · Revisar: '+(n.review||0)+' · Interrumpidas: '+(n.failed||0)+'.';
 }
}
function privateUpdateUploadRow(row,detail,pct,phase){
 if(row.removed||row.cancelRequested&&phase&&!['cancelling','cancelPending','cancelled'].includes(phase))return;
 if(typeof detail==='string')row.detail=detail;
 if(Number.isFinite(pct))row.percent=Math.max(0,Math.min(100,pct));
 const changed=phase&&row.phase!==phase;
 if(phase)row.phase=phase;
 privateRenderUploadBatch(Boolean(changed));
}

async function privateSendMp4Part({sessionId,part,piece,key,onProgress,row}){
 if(row?.cancelRequested)throw Error('Se solicitó cancelar la subida.');
 const adminToken=await window.nevixAdminToken();
 return await new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();
  if(row)row.xhr=xhr;
  const release=()=>{if(row?.xhr===xhr)row.xhr=null;};
  xhr.open('POST',WATCHMODE_BACKEND+'/api/private/upload/part?id='+encodeURIComponent(sessionId)+'&part='+part,true);
  xhr.setRequestHeader('X-Nevix-Admin-Key',key);
  xhr.setRequestHeader('Authorization','Bearer '+adminToken);
  xhr.setRequestHeader('Content-Type','application/octet-stream');
  xhr.timeout=180000;
  xhr.upload.onprogress=event=>{if(!row?.cancelRequested&&event.lengthComputable&&typeof onProgress==='function')onProgress(event.loaded);};
  xhr.onload=()=>{
   release();
   let result={};try{result=JSON.parse(xhr.responseText||'{}');}catch(_){}
   if(row?.cancelRequested)return reject(Error('Subida cancelada por administración.'));
   if(xhr.status>=200&&xhr.status<300&&result.ok&&Number(result.part)===part)return resolve(result);
   const error=Error(result.message||'El servidor rechazó el bloque '+part+' (HTTP '+xhr.status+').');
   error.status=xhr.status;
   error.code=String(result.error||'');
   // A busy part may still be finishing after the browser lost the connection.
   // Do not treat R2 part_busy (409) as a permanent failure.
   error.permanent=[400,401,403,404,413,422].includes(xhr.status)
    ||(xhr.status===409&&error.code!=='part_busy');
   reject(error);
  };
  xhr.onerror=()=>{release();reject(Error('Falló la conexión al enviar el bloque '+part+'. Comprueba Wi-Fi o datos móviles.'));};
  xhr.ontimeout=()=>{release();reject(Error('El bloque '+part+' superó el tiempo de conexión.'));};
  xhr.onabort=()=>{release();reject(Error('La transferencia del bloque '+part+' fue detenida.'));};
  xhr.send(piece);
  if(row?.cancelRequested)try{xhr.abort();}catch(_){}
 });
}
async function privateWatchAutomaticMovie(key,started,onUpdate){
 let jobId=String(started.jobId||''),movieId=String(started.movieId||''),errors=0;
 const update=msg=>{onUpdate(msg);};
 const phases={queued:'Preparación en cola',downloading:'Analizando video en R2',remuxing:'Verificando o reparando el MP4',uploading:'Guardando copia compatible',indexing:'Publicando película',completed:'Verificación completa',failed:'Verificación fallida'};
 for(let n=0;n<240;n++){
  let result=null;
  try{
   result=await privateRequest('/api/private/remux/status?jobId='+encodeURIComponent(jobId),key,true);
   errors=0;
  }catch(error){
   errors++;
   try{
    const library=await privateRequest('/api/private/admin/library',key,true);
    const original=(library.files||[]).find(x=>x.id===movieId);
    if(original?.status==='processing_failed'){
     update('Verificación incompleta: '+String(original.validationError||'El MP4 necesita revisión.')+'. El archivo original se conserva.');return false;
    }
    if(original?.status==='backup'||(original?.verified&&original?.status!=='processing')){
     update('La película ya fue verificada y preparada en Cloudflare R2.');return true;
    }
    if(original?.job?.jobId){jobId=original.job.jobId;errors=0;}
   }catch(_){}
   if(errors>=12){
    update('No se pudo consultar el estado en Render. El archivo MP4 está guardado; abre «Administrar y eliminar películas de R2» para comprobar su verificación. No necesitas volver a subirlo.');
    return false;
   }
   update('Película guardada en R2. Recuperando el estado de verificación ('+errors+'/12)…');
   await new Promise(resolve=>setTimeout(resolve,5000));
   continue;
  }
  const phase=phases[result.phase]||'Preparando película';
  update(phase+' · '+(Math.max(0,Math.min(100,Number(result.percent)||0)))+' % · '+String(result.message||''));
  if(result.completed){
   try{
    const data=await privateRequest('/api/private/admin/catalog',key,true);
    const pending=(data.items||[]).filter(x=>['review','new'].includes(x.status));
    if(pending.length){
     update('Video preparado en MP4 compatible. Falta identificar el título y la portada.');
     await privateReviewAdmin();
    }else{
     update('Video verificado en formato MP4 compatible. Ya puedes probarlo en NÉVIX TV.');
    }
   }catch(_){update('Video preparado y verificado. Actualiza el catálogo de Películas.');}
   if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
   return true;
  }
  if(result.failed){
   update('La verificación no pudo completarse: '+String(result.message||'Comprueba el MP4.')+'. El original sigue almacenado y no se publicará hasta corregirlo.');
   return false;
  }
  await new Promise(resolve=>setTimeout(resolve,5000));
 }
 update('El MP4 sigue pendiente de confirmación. Su archivo está guardado; revisa su estado desde Administración.');
 return false;
}

function privateForgetUploadRow(row){
 const sessions=privateUploadSessions();
 if(row.token)delete sessions[row.token];
 try{sessionStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(sessions));localStorage.setItem(NEVIX_MULTI_UPLOAD_SESSION_KEY,JSON.stringify(sessions));}catch(_){}
 try{
  const legacy=JSON.parse(sessionStorage.getItem(NEVIX_UPLOAD_SESSION_KEY)||'null');
  if(legacy?.fileName===row.name&&Number(legacy?.fileSize)===Number(row.size))
   sessionStorage.removeItem(NEVIX_UPLOAD_SESSION_KEY);
 }catch(_){}
}
function privateDropUploadRow(row){
 if(!row)return;
 row.removed=true;
 privateBatchUploads=privateBatchUploads.filter(x=>x!==row);
 privateRenderUploadBatch(true);
}
async function privateFinalizeCancelledUpload(row){
 if(row.cancelPromise)return row.cancelPromise;
 row.cancelPromise=(async()=>{
  if(row.removed)return;
  const id=String(row.sessionId||'');
  if(!id){
   // A cancelled queued movie has no server-side multipart data to release.
   if(row.waitingStart)return;
  }else{
   let completed=false;
   for(let attempt=0;attempt<14;attempt++){
    try{
     const result=await privateRequest('/api/private/upload/abort',row.uploadKey,true,'POST',{uploadId:id});
     if(result.cancelled){completed=true;break;}
     if(!result.cancelPending)throw Error('R2 no confirmó la cancelación.');
    }catch(e){
     if(attempt>=13)throw e;
     if(/finaliz|ya no está activa|no está activa/i.test(String(e?.message||'')))throw e;
    }
    await new Promise(resolve=>setTimeout(resolve,1200));
   }
   if(!completed)throw Error('R2 no confirmó que la sesión se haya eliminado.');
  }
  privateForgetUploadRow(row);
  row.sessionId='';row.waitingStart=false;row.file=null;row.xhr=null;
  row.cancelRequested=true;
  privateUpdateUploadRow(row,'Subida cancelada y bloques incompletos liberados de Cloudflare R2.',row.percent,'cancelled');
  if(row.removeAfterCancel)privateDropUploadRow(row);
 })().catch(e=>{
  row.phase='cancelPending';
  row.detail='Cancelación aún sin confirmar: '+String(e?.message||'Intenta nuevamente.')+'. No se enviarán más bloques de esta película.';
  privateRenderUploadBatch(true);
 }).finally(()=>{row.cancelPromise=null;});
 return row.cancelPromise;
}
async function privateCancelUploadRow(id,removeAfter=false){
 const row=privateBatchUploads.find(x=>x.id===String(id||''));
 if(!row||row.removed)return;
 if(['stored','prepared','review','processing'].includes(row.phase)){
  if(removeAfter&&!confirm('¿Quitar esta película de la lista de subidas? No se eliminará de Cloudflare R2.'))return;
  if(removeAfter)row.removeAfterCancel=true;
  if(!removeAfter){toast('Este archivo ya está en Cloudflare R2. Para eliminarlo, utiliza Gestionar títulos, portadas y películas.');return;}
  privateDropUploadRow(row); // Only remove the status card, never the stored movie.
  return;
 }
 if(row.phase==='finalizing'){
  toast('La película se está confirmando en R2. Comprueba primero si terminó; no se borrará una película ya guardada.');
  return;
 }
 if(row.phase==='cancelled'){
  if(removeAfter)privateDropUploadRow(row);
  return;
 }
 if(row.phase==='failed'&&!row.sessionId&&!row.waitingStart){
  if(removeAfter)row.removeAfterCancel=true;
  privateForgetUploadRow(row);
  row.cancelRequested=true;row.file=null;
  privateUpdateUploadRow(row,'Subida retirada. No queda una sesión activa en esta página.',row.percent,'cancelled');
  if(removeAfter)privateDropUploadRow(row);
  return;
 }
 if(!row.cancelRequested&&!confirm('¿Cancelar la subida de «'+row.name+'»? Solo se detendrá este archivo; las otras películas seguirán subiendo.'))return;
 if(removeAfter)row.removeAfterCancel=true;
 row.cancelRequested=true;
 if(row.phase==='queued'){
  privateForgetUploadRow(row);
  row.file=null;
  privateUpdateUploadRow(row,'Cancelada antes de comenzar; no se subió ningún archivo.',0,'cancelled');
  if(removeAfter)privateDropUploadRow(row);
  return;
 }
 privateUpdateUploadRow(row,'Cancelando la transferencia y liberando los bloques en R2…',row.percent,'cancelling');
 if(row.xhr)try{row.xhr.abort();}catch(_){}
 if(row.sessionId)await privateFinalizeCancelledUpload(row);
 // If start is still in flight, privateUploadOneFilm will cancel as soon as the session ID arrives.
}
async function privateUploadOneFilm(file,key,row,allowLegacy=false){
 let sessionId='';
 row.uploadKey=key;row.waitingStart=true;
 try{
  if(row.cancelRequested)throw Error('Cancelación solicitada.');
  privateUpdateUploadRow(row,'Conectando con Cloudflare R2…',0,'uploading');
  let upload=null,received=new Set();
  const previous=privateStoredUpload(file,allowLegacy);
  if(previous){
   try{
    const progress=await privateRequest('/api/private/upload/progress?id='+encodeURIComponent(previous.id),key,true);
    if(progress?.uploadId===previous.id&&progress.name===file.name&&Number(progress.size)===file.size){
     upload={uploadId:progress.uploadId,chunkSize:progress.chunkSize,chunks:progress.chunks};
     if(progress.title)row.title=progress.title;
     if(progress.year)row.year=progress.year;
     received=new Set((progress.receivedParts||[]).map(Number).filter(Number.isSafeInteger));
     privateUpdateUploadRow(row,'Se recuperaron '+received.size+' bloques de esta subida.',Math.min(99,Math.floor(received.size*Number(upload.chunkSize)/file.size*100)),'uploading');
    }else{
     if(progress?.uploadId===previous.id&&Number(progress.size)===file.size){
      // The object name may be sanitized by the backend; size and exact
      // stored session token are sufficient to resume the same file.
      upload={uploadId:progress.uploadId,chunkSize:progress.chunkSize,chunks:progress.chunks};
      if(progress.title)row.title=progress.title;
      if(progress.year)row.year=progress.year;
      received=new Set((progress.receivedParts||[]).map(Number).filter(Number.isSafeInteger));
      privateUpdateUploadRow(row,'Recuperados '+received.size+' bloques confirmados en Cloudflare R2.',Math.min(99,Math.floor(received.size*Number(upload.chunkSize)/file.size*100)),'uploading');
     }else{
      privateClearUpload(file);
      privateUpdateUploadRow(row,'La sesión anterior no coincide con el archivo. Se iniciará desde cero.',0,'uploading');
     }
    }
   }catch(error){
    if(error?.status===401||error?.status===403)throw error;
    if(error?.status===404){
     privateClearUpload(file);
     privateUpdateUploadRow(row,'La sesión anterior fue cancelada o caducó en R2. El archivo se reiniciará desde 0 % porque esos bloques ya no existen.',0,'uploading');
    }else{
     // A temporary failure checking progress is not proof that the
     // multipart session has disappeared. Keep the session for retry.
     throw new Error('No se pudo consultar el progreso guardado en R2. Reintenta Continuar subida cuando vuelva la conexión. '+String(error?.message||''));
    }
   }
  }
  if(row.cancelRequested)throw Error('Cancelación solicitada.');
  if(!upload){
   privateUpdateUploadRow(row,'Iniciando una nueva subida desde cero…',0,'uploading');
   // An older upload may still be occupying an R2 slot. 429 is temporary:
   // wait for a free slot instead of marking the movie interrupted at 0%.
   for(let attempt=1;attempt<=12;attempt++){
    if(row.cancelRequested)throw Error('Cancelación solicitada.');
    try{
     upload=await privateRequest('/api/private/upload/start',key,true,'POST',{name:file.name,size:file.size,title:row.title||'',year:row.year||'',...(row.manualPoster?{manualPoster:row.manualPoster}:{})});
     break;
    }catch(error){
     if(error?.status!==429||attempt===12)throw error;
     privateUpdateUploadRow(row,'Esperando un espacio de subida disponible en R2 ('+attempt+'/12). No se ha perdido ningún archivo.',0,'uploading');
     await new Promise(resolve=>setTimeout(resolve,Math.min(15000,2500*attempt)));
    }
   }
  }
  sessionId=String(upload.uploadId||'');row.sessionId=sessionId;row.waitingStart=false;
  if(row.cancelRequested)throw Error('Cancelación solicitada.');
  const size=Number(upload.chunkSize),total=Number(upload.chunks);
  if(!/^[a-f0-9-]{36}$/i.test(sessionId)||!Number.isSafeInteger(size)||size<5*1024*1024||!Number.isSafeInteger(total)||total!==Math.ceil(file.size/size))throw Error('La sesión de subida no es válida.');
  privateSaveUpload(file,sessionId);
  let confirmed=0;
  for(let part=1;part<=total;part++){
   if(row.cancelRequested)throw Error('Cancelación solicitada.');
   const from=(part-1)*size,to=Math.min(file.size,from+size);
   if(received.has(part)){confirmed+=to-from;privateUpdateUploadRow(row,'Retomando bloques existentes…',Math.min(99,Math.floor(confirmed/file.size*100)),'uploading');continue;}
   let delivered=false,error=null;
   for(let attempt=1;attempt<=8&&!delivered;attempt++){
    if(row.cancelRequested)throw Error('Cancelación solicitada.');
    privateUpdateUploadRow(row,'Bloque '+part+' de '+total+' · intento '+attempt+'/8',Math.min(99,Math.floor(confirmed/file.size*100)),'uploading');
    try{
     await privateSendMp4Part({sessionId,part,piece:file.slice(from,to),key,row,onProgress:n=>privateUpdateUploadRow(row,'Subiendo bloque '+part+' de '+total,Math.min(99,Math.floor((confirmed+n)/file.size*100)),'uploading')});
     delivered=true;
    }catch(e){
     error=e;
     if(row.cancelRequested)break;
     // The response to this block may have been lost AFTER R2 committed it.
     // Always ask the server before resending, preventing an accidental
     // duplicate and allowing continuation after an XHR network timeout.
     try{
      const checkpoint=await privateRequest('/api/private/upload/progress?id='+encodeURIComponent(sessionId),key,true);
      if(checkpoint?.uploadId===sessionId&&Array.isArray(checkpoint.receivedParts)&&checkpoint.receivedParts.includes(part)){
       delivered=true;
       privateUpdateUploadRow(row,'Bloque '+part+' recuperado desde el progreso confirmado en R2.',Math.min(99,Math.floor((confirmed+(to-from))/file.size*100)),'uploading');
       break;
      }
     }catch(checkError){
      if([401,403,404].includes(checkError?.status)){
       error=checkError?.status===404?new Error('La sesión fue cancelada o caducó en R2; sus bloques ya no pueden retomarse. Reinicia esta película desde cero.'):checkError;
       error.permanent=true;
       break;
      }
     }
     if(e?.permanent)break;
     if(attempt<8){
      privateUpdateUploadRow(row,'Conexión interrumpida o bloque ocupado. Esperando para retomar bloque '+part+' sin perder los anteriores…',Math.min(99,Math.floor(confirmed/file.size*100)),'uploading');
      await new Promise(resolve=>setTimeout(resolve,Math.min(12000,2000*attempt)));
     }
    }
   }
   if(!delivered)throw error||Error('No se pudo enviar el bloque '+part+'.');
   confirmed+=to-from;
   privateSaveUpload(file,sessionId);
   privateUpdateUploadRow(row,'Bloque '+part+' de '+total+' confirmado',Math.min(99,Math.floor(confirmed/file.size*100)),'uploading');
  }
  if(row.cancelRequested)throw Error('Cancelación solicitada.');
  privateUpdateUploadRow(row,'Confirmando la película completa en R2…',99,'finalizing');
  const done=await privateRequest('/api/private/upload/complete',key,true,'POST',{uploadId:sessionId,...(row.manualPoster?{manualPoster:row.manualPoster}:{})});
  if(!done?.stored)throw Error('R2 todavía no confirmó la película completa.');
  sessionId='';row.sessionId='';privateClearUpload(file);
  if(done.autoProcessing&&done.jobId){
   privateUpdateUploadRow(row,'Guardada. Esperando verificación o conversión automática a MP4…',100,'processing');
   // El procesamiento no bloquea la subida de la próxima película.
   void privateWatchAutomaticMovie(key,done,message=>privateUpdateUploadRow(row,message,null,'processing'))
    .then(ok=>privateUpdateUploadRow(row,null,100,ok?'prepared':'review'))
    .catch(e=>privateUpdateUploadRow(row,'Video guardado. No se pudo consultar la preparación: '+String(e?.message||'Error.'),100,'review'));
  }else if(done.validationError)privateUpdateUploadRow(row,'Guardada; la preparación requiere revisión: '+String(done.validationError),100,'review');
  else if(done.metadataPending)privateUpdateUploadRow(row,'Guardada en R2. Revisa su estado y portada desde Administración.',100,'review');
  else privateUpdateUploadRow(row,'Archivo guardado. Comprueba su compatibilidad y portada.',100,'stored');
 }catch(e){
  row.waitingStart=false;
  if(row.cancelRequested)await privateFinalizeCancelledUpload(row);
  else privateUpdateUploadRow(row,'Subida interrumpida: '+String(e?.message||'Error.')+(sessionId?' Vuelve a seleccionar este archivo para reanudar sus bloques.':''),row.percent,'failed');
 }finally{row.waitingStart=false;if(row.phase!=='failed')row.file=null;row.xhr=null;privateRenderUploadBatch(true);}
}
async function privateVerifyUploadKey(key){
 try{
  await privateRequest('/api/private/admin/catalog',key,true);
  const hint=document.getElementById('private-upload-status');
  if(hint&&hint.textContent.includes('Código de administrador'))hint.textContent='';
  return true;
 }catch(error){
  const message=String(error?.message||'No se pudo comprobar el código.');
  const rejected=/incorrect|administraci[oó]n|access_denied|access denied|HTTP 401|HTTP 403|sin permisos/i.test(message);
  const detail=rejected
   ?'Código de administrador rechazado por Render (HTTP 401/403). Escribe el código de administración correcto, no el código familiar. Los archivos continúan seleccionados.'
   :'No pudimos validar el acceso de administrador: '+message+'. No se inició ninguna subida; los archivos continúan seleccionados.';
  const hint=document.getElementById('private-upload-status');
  if(hint)hint.textContent=detail;
  toast(detail);
  return false;
 }
}
async function privateRetryUpload(id){
 const row=privateBatchUploads.find(x=>x.id===String(id||''));
 if(!row||row.phase!=='failed'||row.cancelRequested||row.retrying)return;
 if(!row.file)return toast('Vuelve a seleccionar el mismo archivo para recuperar sus bloques confirmados.');
 const key=document.getElementById('private-admin-key')?.value?.trim()||row.uploadKey||'';
 if(!key)return toast('Introduce el código de administración.');
 row.retrying=true;privateRenderUploadBatch(true);
 privateAdminKeyMemory=key;
 try{
  if(!await privateVerifyUploadKey(key))return;
  if(row.phase!=='failed'||row.cancelRequested)return;
  row.uploadKey=key;row.allowLegacy=true;
  privateUpdateUploadRow(row,'Consultando los bloques guardados para reanudar…',row.percent,'queued');
  void privateDrainUploadQueue();
 }finally{
  if(row.phase==='failed')row.retrying=false;
  privateRenderUploadBatch(true);
 }
}
async function privateDrainUploadQueue(){
 if(privateBatchRunning)return;
 privateBatchRunning=true;
 try{
  const ready=await privateRequest('/api/private/status','');
  if(!ready.configured||!ready.uploadReady)throw Error('Cloudflare R2 todavía no está listo. Comprueba la conexión.');
  // Dynamic queue: workers pick up new submissions after their active upload finishes.
  // Two workers maximum, keeping below the R2 backend's session limit.
  await Promise.all(Array.from({length:2},async()=>{
   for(;;){
    const row=privateBatchUploads.find(r=>r.phase==='queued'&&!r.dispatching&&!r.cancelRequested&&!r.removed);
    if(!row)break;
    row.dispatching=true;
    try{
     if(row.file&&!row.cancelRequested)await privateUploadOneFilm(row.file,row.uploadKey,row,Boolean(row.allowLegacy));
     else if(!row.cancelRequested)privateUpdateUploadRow(row,'Archivo no disponible. Selecciona nuevamente el video.',row.percent,'failed');
    }catch(error){
     if(!row.cancelRequested)privateUpdateUploadRow(row,'Subida interrumpida: '+String(error?.message||'Error de conexión.'),row.percent,'failed');
    }finally{
     row.dispatching=false;row.retrying=false;row.allowLegacy=false;
    }
   }
  }));
 }catch(error){
  for(const row of privateBatchUploads.filter(r=>r.phase==='queued'&&!r.cancelRequested))
   privateUpdateUploadRow(row,'No se inició: '+String(error?.message||'Error de conexión.'),row.percent,'failed');
 }finally{
  privateBatchRunning=false;
  privateRenderUploadBatch(true);
  if(privateBatchUploads.some(r=>r.phase==='queued'&&!r.cancelRequested&&!r.removed))
   void privateDrainUploadQueue();
 }
}
async function privateUploadAdmin(){
 if(privateUploadAuthPending)return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key){toast('Introduce tu código de administración (no el acceso familiar).');return;}
 privateAdminKeyMemory=key;
 privateReadUploadDraftValues();
 const drafts=privateUploadDrafts.slice();
 if(drafts.some(d=>d.posterPending)){toast('La portada personalizada todavía se está preparando.');return;}
 if(!drafts.length){toast('Selecciona una o varias películas.');return;}
 const invalid=drafts.find(d=>String(d.title||'').trim().length<2||String(d.title||'').trim().length>130||d.year&&!/^(19|20)\d{2}$/.test(String(d.year)));
 if(invalid){toast('Revisa el título y año de cada película antes de subirla.');return;}
 // Reject a bad admin key before placing files in the background queue.
 // This preserves the file selection and avoids misleading Interrumpida 0%.
 privateUploadAuthPending=true;
 let authorized=false;
 try{authorized=await privateVerifyUploadKey(key);}
 finally{privateUploadAuthPending=false;}
 if(!authorized)return;
 if(drafts.some(d=>d.posterPending)){toast('La portada personalizada todavía se está preparando.');return;}
 const currentlyQueued=new Set(privateBatchUploads.filter(r=>['queued','uploading','finalizing','processing'].includes(r.phase)&&!r.cancelRequested&&!r.removed).map(r=>r.token));
 const included=new Set();
 const selected=drafts.filter(d=>{
  const token=privateFileToken(d.file);
  if(currentlyQueued.has(token)||included.has(token))return false;
  included.add(token);return true;
 });
 if(!selected.length){toast('Los archivos ya están en la cola o se están subiendo.');return;}
 const rows=selected.map((d,i)=>({
  id:String(Date.now())+'-'+i+'-'+Math.random().toString(36).slice(2,6),
  name:d.file.name,title:String(d.title||'').trim(),year:String(d.year||''),manualPoster:d.manualPoster||'',
  size:d.file.size,file:d.file,token:privateFileToken(d.file),sessionId:'',uploadKey:key,
  percent:0,cancelRequested:false,removeAfterCancel:false,removed:false,waitingStart:false,
  phase:/\.(?:mp4|m4v|mkv|avi|mov|webm|wmv|mpeg|mpg|ts|m2ts)$/i.test(d.file.name)&&d.file.size>0&&d.file.size<5*1024*1024*1024?'queued':'failed',
  detail:'Esperando turno de transferencia'
 }));
 for(const row of rows.filter(r=>r.phase==='failed'))row.detail='Formato no admitido o archivo superior a 5 GiB.';
 privateBatchUploads.push(...rows);
 // Keep prior transfers; clear only the selection that was just submitted.
 privateUploadDrafts=[];
 const picker=document.getElementById('private-film-file');if(picker)picker.value='';
 const area=document.getElementById('private-upload-drafts');if(area)area.innerHTML='';
 privateRenderUploadBatch(true);
 const queued=rows.filter(r=>r.phase==='queued');
 if(!queued.length){toast('No se seleccionaron archivos válidos.');return;}
 toast(queued.length+' película(s) en cola. Puedes elegir más archivos sin detener las subidas anteriores.');
 void privateDrainUploadQueue();
}

const NEVIX_REMUX_JOB_KEY='nevix-r2-remux-active-job';
async function privateRemuxR2Admin(){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 const status=document.getElementById('private-remux-status');
 const button=document.querySelector('[data-action="private-remux-r2"]');
 if(button?.disabled)return;
 if(!key){toast('Introduce tu código de administración.');return;}
 const show=message=>{if(status)status.textContent=message;};
 let jobId='';
 const forgetJob=()=>{try{sessionStorage.removeItem(NEVIX_REMUX_JOB_KEY);}catch(_){}};
 const confirmRepaired=async()=>{
  try{
   const data=await privateRequest('/api/private/admin/catalog',key,true);
   const movies=(data.items||[]).filter(x=>x.status==='ready');
   if(movies.length===1&&movies[0].remuxed){
    forgetJob();
    show('MP4 estándar ya guardado en Cloudflare R2. El original sigue como respaldo. Abre Películas y comprueba la reproducción.');
    if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
    return true;
   }
  }catch(_){}
  return false;
 };
 if(button)button.disabled=true;
 try{
  show('Comprobando el estado real de Cloudflare R2…');
  const readiness=await privateRequest('/api/private/status','');
  if(!readiness?.uploadReady)throw Error('Cloudflare R2 todavía no responde. No se modificará la película original.');
  try{jobId=String(sessionStorage.getItem(NEVIX_REMUX_JOB_KEY)||'');}catch(_){}
  if(jobId){
   try{
    const previous=await privateRequest('/api/private/remux/status?jobId='+encodeURIComponent(jobId),key,true);
    if(previous?.completed){forgetJob();await confirmRepaired();return;}
   }catch(error){
    if(await confirmRepaired())return;
    const message=String(error?.message||'');
    if(/ya no está activa|job_not_found|HTTP 404/i.test(message)){jobId='';forgetJob();}
    else{
     show('La conexión con Render se interrumpió al comprobar el trabajo. No significa que la reparación haya fallado. Abre nuevamente este panel para consultar el mismo trabajo.');
     return;
    }
   }
  }
  if(!jobId){
   show('Comprobando si la película ya está reparada…');
   if(await confirmRepaired())return;
   const data=await privateRequest('/api/private/admin/catalog',key,true);
   const movies=(data.items||[]).filter(x=>['ready','review','processing_failed'].includes(x.status)&&!x.remuxed);
   if(!movies.length){show('No hay MP4 pendientes de reparación. Comprueba la reproducción en Películas.');return;}
   let movie=movies[0];
   if(movies.length>1){
    const choice=prompt('Escribe el número del MP4 que deseas reparar:\n'+movies.map((x,i)=>(i+1)+'. '+x.title).join('\n'),'1');
    if(choice===null){show('Reparación cancelada.');return;}
    movie=movies[Number(choice)-1];
    if(!movie)throw Error('Selecciona un número válido.');
   }
   show('Iniciando reparación sin recodificar el MP4…');
   const started=await privateRequest('/api/private/remux/start',key,true,'POST',{id:movie.id});
   jobId=String(started.job?.jobId||'');
   if(!/^[a-f0-9-]{36}$/i.test(jobId))throw Error('El servidor no devolvió una referencia válida de la reparación.');
   try{sessionStorage.setItem(NEVIX_REMUX_JOB_KEY,jobId);}catch(_){}
  }
  let interruptions=0;
  for(let round=0;round<440;round++){
   let item;
   try{
    item=await privateRequest('/api/private/remux/status?jobId='+encodeURIComponent(jobId),key,true);
    interruptions=0;
   }catch(error){
    if(await confirmRepaired())return;
    interruptions++;
    if(interruptions>=12){
     show('No pudimos confirmar el estado por una interrupción de conexión. La película original no se borró. Puedes volver a consultar este mismo trabajo sin iniciar otra reparación.');
     return;
    }
    show('Conexión temporalmente interrumpida. Recuperando estado de la reparación ('+interruptions+'/12)…');
    await new Promise(resolve=>setTimeout(resolve,5000));
    continue;
   }
   const phase={queued:'Preparando',downloading:'Descargando original',remuxing:'Reorganizando MP4',uploading:'Guardando MP4 compatible',indexing:'Actualizando catálogo',completed:'Completado',failed:'No completado'}[item.phase]||'Procesando';
   show(phase+' · '+(Number(item.percent)||0)+' % · '+String(item.message||''));
   if(item.completed){
    forgetJob();
    show('MP4 estándar listo. Archivo original conservado en R2. Abre Películas para probarlo.');
    if(nevixAdmin)await loadOwnerInventory();else if(privateFamilyCode)await loadPrivateMovies();
    return;
   }
   if(item.failed){
    forgetJob();
    show('La reparación no se completó: '+String(item.message||'Error de FFmpeg.')+' El archivo original sigue almacenado.');
    return;
   }
   await new Promise(resolve=>setTimeout(resolve,5000));
  }
  show('Todavía no se confirmó el resultado. Pulsa de nuevo este botón para consultar el mismo trabajo.');
 }catch(error){
  if(await confirmRepaired())return;
  show('No pudimos consultar o iniciar la reparación: '+String(error?.message||'Error de conexión.')+(jobId?' Puede volver a consultar el trabajo sin repetirlo.':' El MP4 original no se modificó.'));
 }finally{if(button)button.disabled=false;}
}

function render({focusSearch=false}={}){ensureAppsTopTab();stopVisibleYoutubeCheck();els.nav.innerHTML=navHTML();const bottom=$('#mobile-bottom-nav');if(bottom)bottom.innerHTML=mobileNavHTML();if(els.crumb)els.crumb.innerHTML=`NÉVIX TV <span>/</span> ${esc(NAMES[state.view])}`;
 const content={inicio:renderHome,live:renderLive,movie:()=>renderCatalog('movie'),series:()=>renderCatalog('series'),favorites:renderFavorites,apps:renderApps,search:renderSearch,admin:renderAdmin}[state.view];stopHomePreview();els.main.innerHTML=content?content():renderHome();try{window.nevixAdvertising?.renderAdmin();}catch(_){}document.querySelectorAll('.cinema-tab').forEach(btn=>{const active=btn.dataset.view===state.view;btn.classList.toggle('active',active);btn.setAttribute('aria-current',active?'page':'false');});if(state.view==='inicio'&&homePreviewActive)mountHomePreview();if(focusSearch)$('#global-search')?.focus();}
function go(view){if(view!=='inicio'){homePreviewActive=false;stopHomePreview();}if(view==='netflix'||view==='free')view='movie';if(!NAMES[view])view='inicio';state.view=view;state.category='Todos';state.search='';$('#sidebar').classList.remove('open');location.hash=view;render({focusSearch:view==='search'});if(view==='admin'&&nevixAdmin)void loadOwnerInventory();if(view==='movie')void loadPrivateMovies();if(view==='live')loadCountry('ve');if(view==='movie'&&!state.movieAttempted)loadWatchmodeCatalog();if(view==='series'&&!state.seriesAttempted)loadWatchmodeSeries();window.scrollTo({top:0,behavior:'instant'});}
function openDetail(id){const it=itemById(id);if(!it)return toast('No encontramos este contenido.');state.selected=it.id;const relevant=it.kind==='series'&&!it.watchmode?allItems().filter(x=>x.kind==='series'&&(x.seriesName||x.title)===(it.seriesName||it.title)).sort((a,b)=>(a.season-b.season)||(a.episode-b.episode)):[];
 els.modal.innerHTML=`<div class="detail-modal-root" role="presentation"><div class="detail-modal" role="dialog" aria-modal="true" aria-label="${esc(displayTitle(it))}"><button class="close-x" data-action="close-detail" aria-label="Cerrar">×</button><div class="detail-art">${artwork(it)}</div><div class="detail-body"><span class="eyebrow">${it.kind==='live'?'TELEVISIÓN':it.kind==='series'?'SERIE':'PELÍCULA / VIDEO'} ${it.sample?'· DEMOSTRACIÓN':''}</span><h1>${esc(displayTitle(it))}</h1><p class="text-muted">${esc(it.category)} ${it.year?'· '+esc(it.year):''} ${it.kind==='series'?`· ${relevant.length} episodio(s)`:''}</p><p>${esc(it.description||'Contenido agregado a tu biblioteca.')}</p><div class="actions">${it.official?`<a class="btn btn-primary" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">↗ Reproductor oficial</a>`:`<button class="btn btn-primary" data-action="play" data-id="${esc(it.id)}">▶ ${state.progress[it.id]?.time>1?'Continuar':'Reproducir'}</button>`}<button class="btn" data-action="favorite" data-id="${esc(it.id)}">${state.favorites.includes(it.id)?'♥ En mi lista':'♡ Añadir a mi lista'}</button></div>${relevant.length?`<div class="section-head"><h2>Episodios</h2></div><div class="episode-list">${relevant.map(ep=>`<button class="episode-item" data-action="play" data-id="${esc(ep.id)}"><span>▶ <b>T${ep.season||1} · E${ep.episode||1}</b> — ${esc(ep.title)}</span><small>Ver episodio</small></button>`).join('')}</div>`:''}<p class="hint" style="margin-top:22px">Fuente: ${esc(it.source)}${it.sample?' · Clip original de prueba':''}</p></div></div></div>`;
 els.modal.querySelector('.close-x')?.focus();}
function closeDetail(){state.selected=null;els.modal.innerHTML='';}
// NÉVIX V1.9: reproducción de YouTube con un único toque. El audio depende de la política del navegador.
let youtubePlayer=null;
let youtubeSession=null;
let youtubeSessionSerial=0;
let youtubeApiRequested=false;
function youtubeStatus(message){
 const status=document.getElementById('youtube-player-status');
 if(status)status.textContent=message;
}
function youtubeSessionActive(session){
 return youtubeSession===session && els.player.contains(document.getElementById('nevix-youtube-iframe'));
}
function connectYoutubeApiPlayer(){
 const session=youtubeSession;
 if(!session||session.bound||!youtubeSessionActive(session)||!window.YT||typeof window.YT.Player!=='function')return;
 session.bound=true;
 try{
  youtubePlayer=new window.YT.Player('nevix-youtube-iframe',{
   events:{
    onReady(event){
     if(!youtubeSessionActive(session))return;
     youtubeStatus('▶ Canal seleccionado. Iniciando el directo automáticamente…');
     // El evento onReady llega cuando YouTube está preparado. No requiere otro clic.
     try{event.target.playVideo();}catch(_){youtubeStatus('El reproductor no pudo iniciar esta emisión.');}
    },
    onAutoplayBlocked(event){
     if(!youtubeSessionActive(session))return;
     if(session.mutedFallback){
      youtubeStatus('El navegador bloqueó la reproducción automática incluso sin sonido. Prueba NÉVIX en HTTPS o revisa el permiso de inserción del emisor.');
      return;
     }
     session.mutedFallback=true;
     youtubeStatus('▶ El navegador bloqueó el audio automático. Intentando iniciar el canal sin sonido…');
     try{
      const player=event?.target||youtubePlayer;
      player?.mute?.();
      player?.playVideo?.();
      const button=document.getElementById('youtube-unmute');
      if(button)button.hidden=false;
     }catch(_){youtubeStatus('No fue posible comenzar la emisión automática. Prueba desde HTTPS.');}
    },
    onStateChange(event){
     if(!youtubeSessionActive(session))return;
     if(event.data===1){
      const muted=Boolean(event.target?.isMuted?.())||session.mutedFallback;
      youtubeStatus(muted?'▶ Canal reproduciéndose sin sonido. Pulsa «Activar sonido» si deseas escucharlo.':'▶ Transmisión en vivo reproduciéndose automáticamente.');
      const button=document.getElementById('youtube-unmute');
      if(button)button.hidden=!muted;
     }else if(event.data===3){
      youtubeStatus('Cargando la transmisión del canal…');
     }
    },
    onError(event){
     if(!youtubeSessionActive(session))return;
     invalidateLive(session.channelId);const code=Number(event?.data||0);
     const detail=code===153?'YouTube no recibió un origen HTTP válido. Publica NÉVIX en HTTPS.':
       [101,150].includes(code)?'El emisor no permite integrar esta señal en otra aplicación.':
       code===100?'La transmisión finalizó o fue retirada.':
       'La emisión no está disponible o el reproductor no pudo abrirla.';
     youtubeStatus('No se pudo iniciar el canal. '+detail);
     const button=document.getElementById('youtube-unmute');
     if(button)button.hidden=true;
    }
   }
  });
 }catch(err){
  session.bound=false;
  youtubeStatus('No se pudo preparar la API de YouTube. El reproductor intentará iniciar con autoplay=1.');
 }
}
window.onYouTubeIframeAPIReady=function(){connectYoutubeApiPlayer();};
let visibleYoutubeCheck=null;
function stopVisibleYoutubeCheck(){if(visibleYoutubeCheck){visibleYoutubeCheck.abort();visibleYoutubeCheck=null;}}
async function verifyYoutubeVisible(){
 if(state.view!=='live'||state.playing)return;
 const host=document.getElementById('live-youtube-check');if(!host)return;
 stopVisibleYoutubeCheck();
 const controller=new AbortController();visibleYoutubeCheck=controller;
 const active=()=>!controller.signal.aborted&&host.isConnected&&document.visibilityState==='visible'&&!state.playing;
 const candidates=youtubeCandidates().filter(x=>state.category==='Todos'||x.category===state.category);
 if(!candidates.length){host.textContent='No hay señales YouTube identificadas para esta categoría.';return;}
 host.innerHTML='<div class="panel-card"><p id="live-check-progress">Comprobando señales de YouTube…</p><button type="button" class="btn btn-sm" id="live-check-stop">Detener comprobación</button><div id="live-check-frame" style="width:100%;min-width:200px;min-height:200px;margin-top:12px"></div></div>';
 host.querySelector('#live-check-stop').onclick=()=>controller.abort();
 host.scrollIntoView({block:'center',behavior:'instant'});
 const status=host.querySelector('#live-check-progress'),frame=host.querySelector('#live-check-frame');
 requestYoutubeApi();
 for(let i=0;i<60&&active()&&!window.YT?.Player;i++)await new Promise(r=>setTimeout(r,150));
 if(!window.YT?.Player||!active()){if(host.isConnected)host.textContent='No se pudo iniciar la comprobación de YouTube.';return;}
 let attempts=0;
 for(const it of candidates){
  if(!active())break;
  status.textContent='Comprobando '+(++attempts)+' de '+candidates.length+'…';
  const playerNode=document.createElement('div');frame.replaceChildren(playerNode);
  const ok=await new Promise(resolve=>{
   let player=null,end=false,first=null,timer=null,poll=null;
   const finish=ok=>{if(end)return;end=true;clearTimeout(timer);clearInterval(poll);controller.signal.removeEventListener('abort',cancel);try{player?.destroy();}catch(_){}resolve(ok);};
   const cancel=()=>finish(false);
   controller.signal.addEventListener('abort',cancel,{once:true});
   function visible(){const r=frame.getBoundingClientRect();const h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(0,r.top));const w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(0,r.left));return r.width>=200&&r.height>=200&&h*w>=r.width*r.height/2;}
   timer=setTimeout(()=>finish(false),20000);
   try{player=new YT.Player(playerNode,{width:'100%',height:Math.max(200,Math.min(300,Math.floor(frame.clientWidth*9/16))),videoId:it.videoId,playerVars:{autoplay:0,playsinline:1,origin:location.origin},events:{
    onReady(e){if(!active()||!visible())return finish(false);try{e.target.mute();e.target.playVideo();}catch(_){finish(false);}},
    onError(){finish(false);},onAutoplayBlocked(){finish(false);}
   }});
   poll=setInterval(()=>{
    if(!active()||!visible())return finish(false);
    try{if(player?.getPlayerState?.()!==1)return;
     const data=player.getVideoData?.()||{},t=Number(player.getCurrentTime()),duration=Number(player.getDuration());
     if(data.video_id!==it.videoId||!Number.isFinite(t)||!Number.isFinite(duration))return;
     if(!first)first={t,duration};
     if(t-first.t>=1.5&&(data.isLive===true||duration-first.duration>=1))finish(true);
    }catch(_){}
   },500);
   }catch(_){finish(false);}
  });
  if(ok){youtubeProof[it.id]={videoId:it.videoId,testedAt:Date.now()};persistYoutubeProof();}
  else if(active()){delete youtubeProof[it.id];persistYoutubeProof();}
 }
 if(visibleYoutubeCheck===controller)visibleYoutubeCheck=null;
 if(host.isConnected&&state.view==='live')render();
}
function requestYoutubeApi(){
 if(window.YT&&typeof window.YT.Player==='function'){connectYoutubeApiPlayer();return;}
 if(youtubeApiRequested)return;
 youtubeApiRequested=true;
 const script=document.createElement('script');
 script.src='https://www.youtube.com/iframe_api';
 script.async=true;
 script.onerror=()=>youtubeStatus('La API de YouTube no cargó. Se mantiene el inicio automático básico del video; para mejores resultados utiliza HTTPS.');
 document.head.appendChild(script);
}
function unmuteYoutube(){
 if(!youtubeSession||!youtubePlayer)return;
 try{
  youtubePlayer.unMute();youtubePlayer.setVolume?.(100);
  document.getElementById('youtube-unmute').hidden=true;
  youtubeStatus('▶ Audio activado. Si el navegador lo impide, revisa sus permisos de reproducción.');
 }catch(_){youtubeStatus('No se pudo activar el sonido desde este navegador.');}
}
let currentLiveEngine=null;

let privateMediaSession=null;
let privateAudioContext=null;

// Android's HTML5 <video src> does not reliably start some fragmented MP4s.
// MSE receives the same signed, private HTTP Range stream, retaining the
// original file in Cloudflare R2 and avoiding an expensive conversion/re-upload.
function startPrivateFragmentedMP4({url,video,onStatus,onError}){
 const MSE=window.MediaSource;
 if(!MSE||typeof MSE.isTypeSupported!=='function')throw Error('Este navegador no admite el reproductor de MP4 fragmentado.');
 const controller=new AbortController();
 let active=true,mediaSource=null,sourceBuffer=null,objectUrl='',offset=0;
 const CHUNK=2*1024*1024;
 const sleep=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
 let startupGuard=null;
 const session={cancel(){
  active=false;
  if(startupGuard){clearTimeout(startupGuard);startupGuard=null;}
  controller.abort();
  if(objectUrl){try{URL.revokeObjectURL(objectUrl);}catch(_){}objectUrl='';}
 }};
 privateMediaSession=session;
 startupGuard=setTimeout(()=>{
  if(active&&(Number(video.currentTime)||0)<0.25){
   session.cancel();
   onError('El video sigue en 0:00. Este archivo necesita una conversión de contenedor antes de poder reproducirse en este navegador.');
  }
 },30000);
 const rangeFetch=async(start,end)=>{
  const response=await fetch(url,{method:'GET',headers:{Range:'bytes='+start+'-'+end},cache:'no-store',signal:controller.signal});
  if(response.status!==206)throw Error('El servidor no entregó el fragmento solicitado (HTTP '+response.status+').');
  const match=String(response.headers.get('content-range')||'').match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if(!match||Number(match[1])!==start)throw Error('El servidor respondió con un rango de video incorrecto.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!bytes.length||bytes.length!==Number(match[2])-start+1)throw Error('El video se recibió incompleto.');
  return {bytes,total:Number(match[3])};
 };
 const codecFromInit=bytes=>{
  const ascii=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
  // The initialization segment intentionally contains only ftyp + moov.
  // The actual Cloudflare R2 video has a 1473-byte init, so requiring >=1500 or
  // requiring moof in this buffer incorrectly rejects a valid movie.
  if(bytes.length<16||ascii(4,8)!=='ftyp')throw Error('El archivo no contiene una cabecera MP4 válida.');
  const limit=Math.min(bytes.length-12,60000);
  let videoCodec='',hasAudio=false,fragmented=false;
  for(let i=0;i<limit;i++){
   if(bytes[i]===0x61&&bytes[i+1]===0x76&&bytes[i+2]===0x63&&bytes[i+3]===0x43&&bytes[i+4]===1){
    videoCodec='avc1.'+[bytes[i+5],bytes[i+6],bytes[i+7]].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
   }
   if(bytes[i]===0x6d&&bytes[i+1]===0x70&&bytes[i+2]===0x34&&bytes[i+3]===0x61)hasAudio=true;
   if(bytes[i]===0x6d&&bytes[i+1]===0x76&&bytes[i+2]===0x65&&bytes[i+3]===0x78)fragmented=true;
  }
  if(!fragmented)throw Error('Este archivo no contiene segmentos MP4 compatibles con el motor alternativo.');
  if(!videoCodec)throw Error('No se pudo identificar el formato H.264 del video.');
  const candidates=[videoCodec+(hasAudio?', mp4a.40.2':''),videoCodec];
  const selected=candidates.map(x=>'video/mp4; codecs="'+x+'"').find(x=>MSE.isTypeSupported(x));
  if(!selected)throw Error('Este navegador no puede decodificar el video con su códec actual.');
  return selected;
 };
 const waitOpen=()=>new Promise((resolve,reject)=>{
  if(mediaSource.readyState==='open')return resolve();
  const opened=()=>{mediaSource.removeEventListener('error',failed);resolve();};
  const failed=()=>{mediaSource.removeEventListener('sourceopen',opened);reject(Error('El navegador rechazó el reproductor multimedia.'));};
  mediaSource.addEventListener('sourceopen',opened,{once:true});
  mediaSource.addEventListener('error',failed,{once:true});
 });
 const append=bytes=>new Promise((resolve,reject)=>{
  if(!active)return reject(Error('Reproducción cancelada.'));
  const done=()=>{sourceBuffer.removeEventListener('error',fail);resolve();};
  const fail=()=>{sourceBuffer.removeEventListener('updateend',done);reject(Error('El reproductor no pudo interpretar los fragmentos MP4.'));};
  sourceBuffer.addEventListener('updateend',done,{once:true});
  sourceBuffer.addEventListener('error',fail,{once:true});
  try{sourceBuffer.appendBuffer(bytes);}catch(e){
   sourceBuffer.removeEventListener('updateend',done);
   sourceBuffer.removeEventListener('error',fail);
   reject(Error(e?.name==='QuotaExceededError'?'El buffer del dispositivo se llenó.':'No se pudo procesar el video fragmentado.'));
  }
 });
 const bufferAhead=()=>{
  try{
   for(let i=0;i<video.buffered.length;i++){
    if(video.buffered.start(i)<=video.currentTime+0.5&&video.buffered.end(i)>=video.currentTime)
     return video.buffered.end(i)-video.currentTime;
   }
  }catch(_){}
  return 0;
 };
 const readBox=(bytes,position)=>{
  if(position+8>bytes.length)return null;
  const view=new DataView(bytes.buffer,bytes.byteOffset+position);
  let size=view.getUint32(0),header=8;
  const type=String.fromCharCode(...bytes.subarray(position+4,position+8));
  if(size===1){
   if(position+16>bytes.length)return null;
   const upper=view.getUint32(8),lower=view.getUint32(12);
   size=upper*4294967296+lower;
   header=16;
  }
  if(!size||!Number.isSafeInteger(size)||size<header||size>20*1024*1024)
   throw Error('El contenedor MP4 tiene un segmento demasiado grande o inválido.');
  return {type,size,end:position+size,complete:position+size<=bytes.length};
 };
 const findInitEnd=bytes=>{
  let offset=0,seenFtyp=false;
  for(let n=0;n<24&&offset<bytes.length;n++){
   const box=readBox(bytes,offset);
   if(!box||!box.complete)throw Error('No se recibió completa la cabecera inicial del MP4.');
   if(box.type==='ftyp')seenFtyp=true;
   if(box.type==='moov'&&seenFtyp)return box.end;
   if(box.type==='moof')throw Error('Falta la inicialización moov del video.');
   offset=box.end;
  }
  throw Error('No se encontró la información de inicio del MP4.');
 };
 const run=async()=>{
  onStatus('Preparando el MP4 fragmentado…');
  // Probe the initialization structure separately. Do not append partial media boxes.
  const first=await rangeFetch(0,65535);
  const total=first.total;
  if(!Number.isSafeInteger(total)||total<65536)throw Error('El archivo no tiene un tamaño válido.');
  const initEnd=findInitEnd(first.bytes);
  const mime=codecFromInit(first.bytes.subarray(0,initEnd));
  if(!active)return;
  mediaSource=new MSE();
  objectUrl=URL.createObjectURL(mediaSource);
  video.src=objectUrl;
  video.load();
  await waitOpen();
  if(!active)return;
  sourceBuffer=mediaSource.addSourceBuffer(mime);
  sourceBuffer.mode='segments';
  await append(first.bytes.slice(0,initEnd)); // ftyp + moov only
  offset=first.bytes.length;
  let carry=first.bytes.slice(initEnd);
  let processed=0;
  onStatus('Cargando los segmentos de imagen y sonido…');
  const drain=async()=>{
   let position=0,completedThrough=0,moofSeen=false,segments=[];
   while(position<carry.length){
    const box=readBox(carry,position);
    if(!box||!box.complete)break;
    if(box.type==='moof'){
     if(moofSeen)throw Error('El MP4 contiene un fragmento incompleto.');
     moofSeen=true;
    }else if(box.type==='mdat'){
     if(!moofSeen)throw Error('El MP4 contiene datos sin su encabezado moof.');
     segments.push(carry.slice(completedThrough,box.end));
     completedThrough=box.end;moofSeen=false;
    }
    position=box.end;
   }
   for(const bytes of segments){
    if(!active)return;
    await append(bytes);
    processed+=bytes.length;
   }
   if(completedThrough)carry=carry.slice(completedThrough);
  };
  await drain();
  if(!active)return;
  const tryStart=()=>video.play().catch(e=>{
   if(e?.name==='NotAllowedError')onStatus('Pulsa reproducir para comenzar la película.');
  });
  void tryStart();
  while(active&&offset<total){
   if(bufferAhead()>40){await sleep(400);continue;}
   if(sourceBuffer.updating){await sleep(60);continue;}
   // Keep memory bounded while retaining enough fragments for seeking backward.
   if(video.currentTime>75&&sourceBuffer.buffered.length){
    const cut=video.currentTime-35;
    if(sourceBuffer.buffered.start(0)<cut-15){
     await new Promise(resolve=>{
      sourceBuffer.addEventListener('updateend',resolve,{once:true});
      try{sourceBuffer.remove(sourceBuffer.buffered.start(0),cut);}catch(_){resolve();}
     });
    }
   }
   const part=await rangeFetch(offset,Math.min(total-1,offset+CHUNK-1));
   if(!active)return;
   const joined=new Uint8Array(carry.length+part.bytes.length);
   joined.set(carry,0);joined.set(part.bytes,carry.length);
   carry=joined;offset+=part.bytes.length;
   if(carry.length>24*1024*1024)throw Error('Un segmento MP4 sobrepasó el límite del reproductor.');
   await drain();
   if(!active)return;
   if(offset>=18*1024*1024&&video.buffered.length===0&&video.currentTime<0.1)
    throw Error('El navegador no pudo decodificar el MP4. Puede necesitar una conversión de contenedor, sin perder calidad.');
  }
  await drain();
  if(active&&mediaSource.readyState==='open'&&!sourceBuffer.updating){
   try{mediaSource.endOfStream();}catch(_){}
  }
 };
 void run().catch(e=>{
  if(!active||e?.name==='AbortError')return;
  session.cancel();
  onError(e?.message||'No se pudo reproducir el video fragmentado.');
 });
 return session;
}


function updatePlayerFullscreenButton(){
 const shell=document.querySelector('#player-root .player-shell');
 const button=shell?.querySelector('.player-fullscreen');
 if(!button)return;
 const expanded=Boolean(shell.classList.contains('nevix-expanded')||document.fullscreenElement===shell||document.webkitFullscreenElement===shell);
 button.textContent=expanded?'⛶ Pantalla normal':'⛶ Pantalla completa';
 button.setAttribute('aria-label',expanded?'Volver a pantalla normal':'Pantalla completa');
 button.setAttribute('title',expanded?'Volver a pantalla normal':'Pantalla completa');
 button.setAttribute('aria-pressed',expanded?'true':'false');
}
async function exitPlayerFullscreen(){
 const shell=document.querySelector('#player-root .player-shell');
 if(!shell)return;
 shell.classList.remove('nevix-expanded');
 shell.dataset.nativeFullscreen='';
 document.documentElement.classList.remove('nevix-theater-lock');
 document.body.classList.remove('nevix-theater-lock');
 try{
  if(document.fullscreenElement===shell&&document.exitFullscreen)await document.exitFullscreen();
  else if(document.webkitFullscreenElement===shell&&document.webkitExitFullscreen)document.webkitExitFullscreen();
 }catch(_){}
 updatePlayerFullscreenButton();
}
async function togglePlayerFullscreen(){
 const shell=document.querySelector('#player-root .player-shell');
 if(!shell)return;
 if(shell.classList.contains('nevix-expanded')||document.fullscreenElement===shell||document.webkitFullscreenElement===shell){await exitPlayerFullscreen();return;}
 // Chrome/Android emite un mensaje obligatorio cuando se llama a requestFullscreen().
 // Este modo cine ocupa la vista sin solicitar fullscreen nativo.
 shell.classList.add('nevix-expanded');
 document.documentElement.classList.add('nevix-theater-lock');
 document.body.classList.add('nevix-theater-lock');
 updatePlayerFullscreenButton();
}
function syncNativePlayerFullscreen(){
 const shell=document.querySelector('#player-root .player-shell');
 if(!shell)return;
 if(!document.fullscreenElement&&!document.webkitFullscreenElement&&shell.dataset.nativeFullscreen==='true'){
  shell.classList.remove('nevix-expanded');
  shell.dataset.nativeFullscreen='';
 }
 updatePlayerFullscreenButton();
}
document.addEventListener('fullscreenchange',syncNativePlayerFullscreen);
document.addEventListener('webkitfullscreenchange',syncNativePlayerFullscreen);
function disposePlayer(){
 try{window.nevixAdvertising?.detach();}catch(_){}
 document.documentElement.classList.remove('nevix-theater-lock');
 document.body.classList.remove('nevix-theater-lock');
 const oldShell=document.querySelector('#player-root .player-shell');
 if(oldShell&&(document.fullscreenElement===oldShell||document.webkitFullscreenElement===oldShell)){
  try{if(document.exitFullscreen)document.exitFullscreen().catch?.(()=>{});else document.webkitExitFullscreen?.();}catch(_){}
 }
 // Invalidamos la sesión antes de destruir el iframe para ignorar eventos retrasados.
 youtubeSession=null;
 if(youtubePlayer){try{youtubePlayer.destroy();}catch(_){}youtubePlayer=null;}
 if(currentLiveEngine){currentLiveEngine.cancel();currentLiveEngine=null;}
 if(privateMediaSession){privateMediaSession.cancel();privateMediaSession=null;}
 if(privateAudioContext){try{privateAudioContext.audio.pause();}catch(_){}privateAudioContext=null;}
 if(state.hls){state.hls.destroy();state.hls=null;}
 let video=$('#nevix-player');
 if(video){try{video.pause();video.removeAttribute('src');video.load();}catch(_){}}
 state.playing=null;els.player.innerHTML='';
}
function switchStreamEngine(){
 if(currentLiveEngine){currentLiveEngine.switchEngine();return;}
 toast('Esta opción solo se aplica a transmisiones HLS.');
}
function openOfficialEmbed(it){
 const vid=String(it.videoId||'');
 if(!/^[A-Za-z0-9_-]{11}$/.test(vid))return toast('No hay un identificador válido para este canal.');
 closeDetail();disposePlayer();state.playing=it.id;
 const local=(location.protocol==='content:'||location.protocol==='file:');
 const origin=location.protocol==='https:'?'&origin='+encodeURIComponent(location.origin):'';
 const src='https://www.youtube.com/embed/'+encodeURIComponent(vid)+'?autoplay=1&playsinline=1&enablejsapi=1&rel=0'+origin;
 const session={id:++youtubeSessionSerial,bound:false,mutedFallback:false,channelId:it.id};
 youtubeSession=session;
 els.player.innerHTML=`<div class="player-modal-root"><div class="player-shell" role="dialog" aria-modal="true" aria-label="Reproductor oficial de ${esc(it.short||it.title)}"><div class="player-top"><b>▶ ${esc(it.title)}${it.kind==='live'?' · En vivo':''}</b><div class="player-actions"><button class="player-fullscreen" data-action="toggle-player-fullscreen" aria-label="Pantalla completa" title="Pantalla completa" aria-pressed="false">⛶ Pantalla completa</button><button class="player-close" data-action="close-player">✕ Salir</button></div></div><div class="official-iframe-wrap"><iframe id="nevix-youtube-iframe" class="official-youtube-player" src="${src}" title="${esc(it.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="eager" frameborder="0"></iframe></div><div class="player-status" id="youtube-player-status" aria-live="polite">▶ Iniciando transmisión automáticamente… No es necesario pulsar Play otra vez.</div><div class="player-tools"><button class="btn btn-sm" id="youtube-unmute" data-action="unmute-youtube" hidden>🔊 Activar sonido</button></div></div></div>`;
 // El iframe se crea durante el mismo toque. autoplay=1 actúa aun si la API carga tarde.
 // Una vez lista la API, playVideo() hace un segundo intento sin otro toque del usuario.
 requestYoutubeApi();
 $('#player-root .player-close')?.focus();
}

function play(id,sourceIndex=0){
 stopVisibleYoutubeCheck();
 const it=itemById(id);
 if(!it)return toast('No encontramos el contenido.');
 if(it.privateMovie&&(!it.url||Date.now()>Number(it.privateUrlExpires||0)-60000)){void playPrivateFilm(it);return;}
 if(it.watchmode){void openWatchmodeTitle(it);return;}
 if(it.netflix){window.location.assign(it.url);return;}
 if(it.official){window.open(it.url,'_blank','noopener,noreferrer');return;}
 if(it.embedType==='youtube'){openOfficialEmbed(it);return;}
 const sourceOptions=it.featuredVenezuela?[...new Set([it.url,...VE_PUBLIC_HLS_CANDIDATES.filter(x=>x.name===it.title).map(x=>x.url)])]:[it.url];
 const url=it.sample?(DEMO_MEDIA[it.url]||it.url):sourceOptions[Math.max(0,Math.min(sourceIndex,sourceOptions.length-1))];
 if(!validStreamUrl(url,{localDemo:it.sample}))return toast('La dirección de este video no es válida.');
 closeDetail();disposePlayer();state.playing=it.id;
 const isHLS=/\.m3u8(?:[?#]|$)/i.test(url);
 els.player.innerHTML=`<div class="player-modal-root"><div class="player-shell" role="dialog" aria-modal="true" aria-label="Reproductor NÉVIX TV"><div class="player-top"><b>▶ ${esc(displayTitle(it))}${it.kind==='series'?` — ${esc(it.title)}`:''}</b><div class="player-actions"><button class="player-fullscreen" data-action="toggle-player-fullscreen" aria-label="Pantalla completa" title="Pantalla completa" aria-pressed="false">⛶ Pantalla completa</button><button class="player-close" data-action="close-player">✕ Salir</button></div></div><video id="nevix-player" class="player-video" controls controlsList="nofullscreen" autoplay playsinline></video>${it.privateMovie?'<div class="nevix-film-language"><label for="nevix-film-language">🔊 Idioma de audio</label> <select id="nevix-film-language" aria-label="Idioma de audio"><option value="original">Original (idioma del archivo)</option><option value="es" disabled>Español latino (aún no disponible)</option></select><span id="nevix-film-language-state" aria-live="polite">Comprobando pistas de audio...</span><audio id="nevix-film-spanish-audio" preload="none" hidden></audio></div>':''}<div class="player-status" id="player-status">${it.featuredVenezuela?`Intentando señal pública ${sourceIndex+1} de ${sourceOptions.length}…`:"Preparando reproducción gratuita…"}</div>${it.unverified?'<div class="nevix-engine-note">◌ <strong>Señal sin verificar:</strong> que el canal sea gratuito no significa que permita reproducirse dentro de otras aplicaciones.</div>':''}${it.openLicense?`<div class="player-credit">Obra abierta · ${esc(it.source)} · <a href="https://studio.blender.org/films/" target="_blank" rel="noopener noreferrer">Licencia / autoría ↗</a></div>`:''}<div id="player-details" class="player-diagnostics" hidden></div><div class="player-tools"><button class="btn btn-sm" data-action="retry-stream" data-id="${esc(it.id)}">↻ Reintentar</button>${isHLS?'<button class="btn btn-sm" data-action="switch-stream-engine">⇄ Cambiar motor</button>':''}${it.featuredVenezuela?'<button class="btn btn-sm" data-action="unmute-player" id="player-unmute" hidden>🔊 Activar sonido</button>':''}<button class="btn btn-sm" data-action="test-hls">🧪 Probar HLS</button><button class="btn btn-sm" data-action="show-player-diagnostics">ℹ Diagnóstico</button></div>${it.direct&&it.website?`<div class="stream-fallback"><span>Si el emisor bloquea la reproducción en aplicaciones externas, solo se puede ver donde lo autorice.</span> <a class="btn btn-sm" href="${esc(it.website)}" target="_blank" rel="noopener noreferrer">Sitio oficial ↗</a></div>`:''}</div></div>`;
 const video=$('#nevix-player'),status=$('#player-status'),details=$('#player-details');
 if(it.privateMovie){try{window.nevixAdvertising?.attach(video,it.id);}catch(e){console.error('NEVIX advertising attach',e);}}
 if(it.privateMovie&&status)status.textContent='Abriendo película privada desde Cloudflare R2…';
 if(it.privateMovie)void preparePrivateAudio(it,video);
 if(it.privateMovie&&status)status.classList.add('nevix-private-status');
 const openPrivateFallback=()=>{
  if(!it.privateMovie||it.privateProxyActive||!it.privateFallbackUrl)return false;
  it.privateProxyActive=true;
  it.privateForceProxy=true;
  it.url=it.privateFallbackUrl;
  it.privateUrlExpires=Date.now()+Math.max(60,Number(it.privateFallbackExpiresIn)||900)*1000;
  if(status)status.textContent='Conectando al reproductor compatible con tu película…';
  setTimeout(()=>{if(state.playing===it.id)play(it.id);},0);
  return true;
 };
 const context=location.protocol==='https:'?'HTTPS':(location.protocol==='content:'||location.protocol==='file:')?'archivo local ('+location.protocol+')':location.protocol;
 const diagBase='Entorno: '+context+' · HLS.js: '+(window.Hls?.isSupported?.()?'disponible':window.Hls?'no compatible':'no cargado')+' · HLS nativo: '+(video.canPlayType('application/vnd.apple.mpegurl')||'no')+' · Conexión reportada: '+(navigator.onLine?'en línea':'sin conexión');
 let engine='',attempt=0,watchdog=null,stopped=false,playing=false,jsAttempt=false,nativeAttempt=false,failingOver=false,errors=[];
 const hlsSupported=Boolean(window.Hls?.isSupported?.());
 const nativeSupported=Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
 const stopTimer=()=>{if(watchdog){clearTimeout(watchdog);watchdog=null;}};
 const issue=(reason,detail='')=>{
   status.textContent=reason;
   if(details){details.textContent=diagBase+' · Motor: '+(engine||'sin motor')+(detail?' · '+detail:'')+' · Últimos errores: '+(errors.join(' | ')||'ninguno')+' · Las señales externas pueden tener restricciones del emisor, región o CORS.';details.hidden=true;}
 };
 const release=()=>{
   stopTimer();
   if(state.hls){const h=state.hls;state.hls=null;try{h.destroy();}catch(_){}}
   try{video.pause();video.removeAttribute('src');video.load();}catch(_){}
 };
 const stopAndReport=(reason,detail)=>{stopTimer();errors.push(detail||reason);
   if(it.featuredVenezuela&&!playing&&sourceIndex+1<sourceOptions.length){if(failingOver)return;failingOver=true;status.textContent='La señal '+(sourceIndex+1)+' no respondió. Probando otra fuente pública…';const retryFrom=state.playing;setTimeout(()=>{if(!stopped&&state.playing===retryFrom)play(id,sourceIndex+1);},250);return;}
   issue(it.featuredVenezuela?'Sin transmisión compatible de '+it.title+' en este dispositivo. Utiliza el enlace oficial de abajo o vuelve a intentarlo más tarde.':reason,detail);
   if(it.kind==='live'&&!state.failedStreams.includes(it.id)){state.failedStreams.push(it.id);invalidateLive(it.id);toast('Señal retirada de tu catálogo porque no pudo reproducirse.');}
 };
 const watchdogAfter=(ms,why,run)=>{
   stopTimer();const n=attempt;
   watchdog=setTimeout(()=>{if(stopped||n!==attempt||playing)return;run(why);},ms);
 };
 const selectNative=(why)=>{
   if(stopped)return;
   if(!nativeSupported){stopAndReport('Este navegador no ofrece reproducción HLS nativa.',why);return;}
   release();engine='nativo';attempt++;nativeAttempt=true;playing=false;
   status.textContent=it.featuredVenezuela?'Probando fuente '+(sourceIndex+1)+' de '+sourceOptions.length+' en Android…':'Probando motor nativo de Android…';
   try{video.src=url;video.load();tryAutoPlay(video);}catch(e){stopAndReport('No se pudo iniciar el motor nativo.',String(e?.message||e));return;}
   watchdogAfter(11000,'La señal no respondió al motor nativo',()=>stopAndReport('La señal no se pudo reproducir en este dispositivo. Es posible que su URL esté caducada o restringida.','Tiempo de espera motor nativo'));
 };
 const selectJS=(why)=>{
   if(stopped)return;
   if(!hlsSupported){if(nativeSupported&&!nativeAttempt){selectNative(why);return;}stopAndReport('HLS.js no está disponible para esta transmisión.',why);return;}
   release();engine='HLS.js';attempt++;jsAttempt=true;playing=false;
   status.textContent=it.featuredVenezuela?'Conectando fuente '+(sourceIndex+1)+' de '+sourceOptions.length+' mediante HLS.js…':'Conectando con HLS.js…';
   try{
     const hls=new window.Hls({enableWorker:true,lowLatencyMode:false});state.hls=hls;
     hls.on(window.Hls.Events.MANIFEST_PARSED,()=>{if(stopped||state.hls!==hls)return;status.textContent='Formato HLS reconocido; cargando imagen…';tryAutoPlay(video);});
     hls.on(window.Hls.Events.ERROR,(_,data)=>{
       if(stopped||state.hls!==hls||!data?.fatal)return;
       const detail=String(data.type||'error')+' / '+String(data.details||'sin detalle');
       errors.push(detail);
       if(nativeSupported&&!nativeAttempt){selectNative(detail);return;}
       stopAndReport('El proveedor no entregó una señal compatible. Puede ser una URL caducada, un bloqueo CORS o regional.',detail);
     });
     hls.loadSource(url);hls.attachMedia(video);
     watchdogAfter(13000,'Se agotó el tiempo de conexión HLS.js',()=>{errors.push('HLS.js sin respuesta tras 13 s');if(nativeSupported&&!nativeAttempt){selectNative('HLS.js no respondió');return;}stopAndReport('La señal no comenzó a reproducirse. Comprueba el diagnóstico.','Tiempo de espera HLS.js');});
   }catch(e){errors.push(String(e?.message||e));if(nativeSupported&&!nativeAttempt){selectNative('HLS.js no inició');return;}stopAndReport('El reproductor HLS.js no pudo iniciarse.','Error de JavaScript al crear motor');}
 };
 const refreshPrivateAccess=()=>{
  if(!it.privateMovie||stopped||Date.now()<Number(it.privateUrlExpires||0)-60000)return false;
  const last=Number(video.currentTime)||0;
  if(last>0){
   state.progress[it.id]={time:Math.floor(last),duration:Number.isFinite(video.duration)?Math.floor(video.duration):0};
   store();
  }
  stopped=true;
  if(status)status.textContent='Renovando el acceso seguro a la película…';
  void playPrivateFilm(it);
  return true;
 };
 video.addEventListener('seeking',()=>{if(it.privateMovie)refreshPrivateAccess();});
 video.addEventListener('waiting',()=>{if(it.privateMovie)refreshPrivateAccess();});
 video.addEventListener('playing',()=>{if(stopped)return;playing=true;if(it.privateMovie&&video.currentTime>0.1)video.closest('.player-shell')?.classList.add('nevix-video-ready');if(it.verifiedManifest){it.verifiedPlayback=true;}stopTimer();status.textContent=it.id==='nevix-hls-test'?'Prueba HLS reproduciendo. Motor: '+(engine||'video'):(it.sample?'Reproduciendo demostración original':it.kind==='live'?'▶ EN VIVO — motor '+(engine||'video'):'Reproduciendo video');if(details)details.hidden=true;});
 video.addEventListener('error',()=>{
   if(stopped)return;
   if(it.privateMovie&&engine==='MP4 fragmentado'){
    const code=Number(video.error?.code)||0;
    if(privateMediaSession){privateMediaSession.cancel();privateMediaSession=null;}
    stopAndReport('Android no pudo decodificar este MP4 fragmentado (error multimedia '+code+'). Puede requerir una conversión de contenedor sin pérdida de calidad.','MSE MediaError '+code);
    return;
   }
   if(it.privateMovie&&openPrivateFallback())return;
   if(it.privateMovie&&refreshPrivateAccess())return;
   const detail='video.error '+String(video.error?.code||'desconocido');
   if(isHLS&&engine==='nativo'){errors.push(detail);stopAndReport('El motor nativo no pudo abrir esta señal. El canal puede requerir su reproductor oficial.',detail);}
   else if(!isHLS)stopAndReport('El video no se pudo descargar o decodificar.',detail);
 });
 video.addEventListener('loadedmetadata',()=>{if(it.privateMovie&&!playing&&status)status.textContent='Metadatos MP4 recibidos. Preparando imagen y sonido…';const last=state.progress[it.id]?.time||0;if(it.kind!=='live'&&last>1&&Number.isFinite(video.duration)&&last<video.duration-2)video.currentTime=last;});
 video.addEventListener('stalled',()=>{if(it.privateMovie&&!playing&&status)status.textContent='La transmisión MP4 no está recibiendo datos. Verificando conexión con R2…';});
 video.addEventListener('timeupdate',()=>{if(it.privateMovie&&video.currentTime>0.1)video.closest('.player-shell')?.classList.add('nevix-video-ready');if(it.kind==='live'||!Number.isFinite(video.duration)||!video.duration)return;let now=Date.now();if(now-state.lastSave<4000)return;state.lastSave=now;state.progress[it.id]={time:Math.floor(video.currentTime),duration:Math.floor(video.duration)};store();});
 video.addEventListener('ended',()=>{if(it.kind!=='live'){delete state.progress[it.id];store();}if(it.kind==='series'){const episodes=allItems().filter(x=>x.kind==='series'&&(x.seriesName||x.title)===(it.seriesName||it.title)).sort((a,b)=>(a.season-b.season)||(a.episode-b.episode));let n=episodes.findIndex(x=>x.id===it.id);if(n>=0&&episodes[n+1])status.textContent='Episodio terminado. El siguiente: '+episodes[n+1].title;}});
 currentLiveEngine={cancel:()=>{stopped=true;stopTimer();},switchEngine:()=>{
   if(!isHLS)return toast('El video no es una señal HLS.');
   if(engine==='HLS.js'){if(nativeSupported)selectNative('Cambio manual de motor');else issue('El navegador no ofrece un segundo motor HLS en este dispositivo.');}
   else if(hlsSupported)selectJS('Cambio manual de motor');
   else issue('HLS.js no está disponible para este navegador.');
 }};
 if(isHLS){if(hlsSupported)selectJS('Inicio');else if(nativeSupported)selectNative('HLS.js no disponible');else stopAndReport('Este navegador no soporta reproducción HLS.','No hay motores HLS');}
 else{
  engine='video HTML5';
  if(it.privateMovie&&it.privateProxyActive&&!it.privateStandardMp4&&window.MediaSource?.isTypeSupported){
   try{
    engine='MP4 fragmentado';
    startPrivateFragmentedMP4({url,video,onStatus:msg=>{if(status)status.textContent=msg;},onError:msg=>{if(state.playing===it.id)stopAndReport(msg,'El motor de MP4 fragmentado no consiguió reproducir el archivo.');}});

   }catch(e){stopAndReport(String(e.message||'Este navegador no admite reproducción MP4 fragmentada.'));}
  }else{
   video.src=url;
   tryAutoPlay(video);
  }
  if(it.privateMovie&&!it.privateProxyActive){
   watchdogAfter(11000,'El reproductor no pudo iniciar el video',()=>{
    if(video.readyState<2&&!openPrivateFallback())stopAndReport('No se pudo cargar el video. Comprueba si el MP4 es compatible con este dispositivo.','Reproductor sin imagen tras 11 segundos');
   });
  }else if(it.privateMovie){
   watchdogAfter(22000,'El video privado no respondió',()=>{
    if(video.readyState<2)stopAndReport('El MP4 no pudo comenzar en Android. Es posible que su índice de reproducción esté al final del archivo o que necesite otro formato de contenedor.','Sin metadatos reproducibles después de 22 segundos (readyState='+video.readyState+', networkState='+video.networkState+')');
    else if(!playing)stopAndReport('El reproductor recibió el MP4, pero no consiguió iniciar imagen y sonido.','Metadatos disponibles sin reproducción después de 22 segundos');
   });
  }
 }
 $('#player-root .player-close')?.focus();
}
function tryAutoPlay(video){
 const attempt=video.play();
 if(attempt?.catch)attempt.catch(async()=>{
  const st=$('#player-status');
  if(video.id==='nevix-player'&&state.playing==='featured-ve-globovision'){
   video.muted=true;
   try{
    await video.play();
    const button=$('#player-unmute');if(button)button.hidden=false;
    if(st)st.textContent='▶ Reproducción automática sin sonido. Pulsa «Activar sonido» para escucharlo.';
    return;
   }catch(_){/* El navegador o el servidor no permite el intento silencioso. */}
  }
  if(st)st.textContent='No se pudo comenzar automáticamente esta señal. Comprueba las fuentes del canal.';
 });
}

function setPrivateAudio(mode,remember=false){
 const ctx=privateAudioContext;
 if(!ctx||state.playing!==ctx.id)return;
 const {audio,video,select,label}=ctx;
 if(mode!=='es'||!ctx.url){
  ctx.mode='original';audio.pause();video.muted=false;
  if(select)select.value='original';
  if(label)label.textContent=ctx.url?'Audio original seleccionado.':'Audio original: español aún no disponible.';
  if(remember)try{localStorage.setItem('nevix-preferred-audio','original');}catch(_){}
  return;
 }
 ctx.mode='es';
 video.muted=true;
 if(audio.src!==ctx.url){audio.src=ctx.url;audio.load();}
 audio.playbackRate=video.playbackRate||1;
 try{if(Number.isFinite(video.currentTime))audio.currentTime=video.currentTime;}catch(_){}
 if(select)select.value='es';
 if(label)label.textContent='Español latino (doblaje con IA).';
 if(remember)try{localStorage.setItem('nevix-preferred-audio','es');}catch(_){}
 if(!video.paused){
  const p=audio.play();
  if(p?.catch)p.catch(()=>{if(privateAudioContext===ctx){setPrivateAudio('original');if(label)label.textContent='Pulsa Español latino otra vez para activar el audio.';}});
 }
}
async function preparePrivateAudio(item,video){
 const audio=document.getElementById('nevix-film-spanish-audio');
 const select=document.getElementById('nevix-film-language');
 const label=document.getElementById('nevix-film-language-state');
 if(!audio||!select||!label)return;
 const ctx={id:item.id,audio,video,select,label,url:'',mode:'original'};
 privateAudioContext=ctx;
 function syncPosition(force=false){
  if(privateAudioContext!==ctx||ctx.mode!=='es')return;
  if(!Number.isFinite(video.currentTime))return;
  try{if(force||Math.abs((audio.currentTime||0)-video.currentTime)>0.75)audio.currentTime=video.currentTime;}catch(_){}
 }
 video.addEventListener('playing',()=>{
  if(privateAudioContext!==ctx||ctx.mode!=='es')return;
  syncPosition(true);const promise=audio.play();
  if(promise?.catch)promise.catch(()=>{if(privateAudioContext===ctx)setPrivateAudio('original');});
 });
 video.addEventListener('pause',()=>{if(privateAudioContext===ctx)audio.pause();});
 video.addEventListener('seeking',()=>syncPosition(true));
 video.addEventListener('seeked',()=>syncPosition(true));
 video.addEventListener('timeupdate',()=>syncPosition());
 video.addEventListener('ratechange',()=>{if(privateAudioContext===ctx)audio.playbackRate=video.playbackRate||1;});
 video.addEventListener('ended',()=>audio.pause());
 audio.addEventListener('error',()=>{if(privateAudioContext===ctx){setPrivateAudio('original');label.textContent='No se pudo reproducir el audio español en este dispositivo.';}});
 try{
  const data=nevixAdmin?await privateRequest('/api/private/dubbing/status?id='+encodeURIComponent(item.id),'',true):await subscriberRequest('/dubbing/status?id='+encodeURIComponent(item.id));
  if(privateAudioContext!==ctx)return;
  const supported=Boolean(audio.canPlayType('audio/flac')||audio.canPlayType('audio/x-flac'));
  if(data.available&&typeof data.audioUrl==='string'&&/^https:\/\//.test(data.audioUrl)&&supported){
   ctx.url=data.audioUrl;
   select.querySelector('option[value="es"]').disabled=false;
   select.querySelector('option[value="es"]').textContent='Español latino (IA)';
   label.textContent='Audio español disponible; puedes cambiar durante la reproducción.';
   let preference='es';try{preference=localStorage.getItem('nevix-preferred-audio')||'es';}catch(_){}
   if(preference==='es')setPrivateAudio('es');
  }else{
   label.textContent=data.state==='queued'||data.state==='preparing'||data.state==='processing'||data.state==='storing'?
    'El doblaje español se está preparando. Por ahora se escucha el audio original.':
    data.available&&!supported?'Este navegador no admite el formato del audio español.':
    'El doblaje español todavía no está disponible para esta película.';
  }
 }catch(_){if(privateAudioContext===ctx)label.textContent='No se pudo consultar el idioma español. Continúa disponible el audio original.';}
}
async function requestPrivateDubbing(id){
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key)return toast('Introduce el código de administración antes de solicitar el doblaje.');
 if(!/^priv-[a-f0-9]{24}$/.test(String(id||'')))return;
 if(!confirm('¿Confirmas que tienes autorización para doblar esta película y compartir el archivo con ElevenLabs?'))return;
 if(!confirm('ElevenLabs puede cobrar créditos según la duración. ¿Autorizas iniciar el doblaje de esta película?'))return;
 try{
  const result=await privateRequest('/api/private/dubbing/start',key,true,'POST',{id,rightsConfirmed:true,paidConfirmed:true});
  toast(result.alreadyRequested?'El doblaje de esta película ya había sido solicitado.':'Solicitud de doblaje enviada a ElevenLabs.');
 }catch(e){toast('No se pudo iniciar el doblaje: '+String(e.message||'Error.'));}
}

function closePlayer(){const it=itemById(state.playing);const video=$('#nevix-player');if(it&&video&&it.kind!=='live'&&Number.isFinite(video.duration)&&video.duration){state.progress[it.id]={time:Math.floor(video.currentTime),duration:Math.floor(video.duration)};store();}disposePlayer();render();}
function toggleFavorite(id){if(!itemById(id))return;const n=state.favorites.indexOf(id);if(n>=0)state.favorites.splice(n,1);else state.favorites.push(id);store();if(state.selected){openDetail(state.selected);}else render();toast(n>=0?'Quitado de Mi lista':'Añadido a Mi lista');}
function deleteItem(id){const it=itemById(id)||state.items.find(x=>x.id===id)||state.sessionItems.find(x=>x.id===id);if(!it||!confirm(`¿Eliminar "${it.title}" de tu catálogo? No borrará el video original.`))return;state.items=state.items.filter(x=>x.id!==id);state.sessionItems=state.sessionItems.filter(x=>x.id!==id);state.favorites=state.favorites.filter(x=>x!==id);delete state.progress[id];store();render();toast('Contenido eliminado.');}
async function hashPin(pin){const encoded=new TextEncoder().encode('NEVIX-PIN-LOCAL:'+pin);const buffer=await crypto.subtle.digest('SHA-256',encoded);return Array.from(new Uint8Array(buffer)).map(x=>x.toString(16).padStart(2,'0')).join('');}
async function setPin(){let pin=prompt('Elige un PIN numérico de 4 a 12 dígitos para este dispositivo:');if(pin===null)return;if(!/^\d{4,12}$/.test(pin))return toast('El PIN debe tener entre 4 y 12 números.');let confirmation=prompt('Repite tu nuevo PIN:');if(pin!==confirmation)return toast('Los PIN no coinciden.');try{state.pinHash=await hashPin(pin);state.unlocked=true;store();render();toast('PIN local configurado.');}catch(e){toast('No se puede configurar el PIN en este contexto. Usa HTTPS.');}}
async function unlockPin(pin){if(!/^\d{4,12}$/.test(pin))return toast('PIN incorrecto.');if(await hashPin(pin)===state.pinHash){state.unlocked=true;render();toast('Panel desbloqueado.');}else toast('PIN incorrecto.');}
function downloadJSON(){const payload={format:'NEVIX-TV-V1',date:new Date().toISOString(),items:state.items.filter(x=>!x.sample),favorites:state.favorites,progress:state.progress};const href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=href;a.download='NEVIX_TV_Respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),2000);toast('Respaldo generado. Los videos no se incluyen.');}
function importM3uText(text){try{let records=parseM3U(text);if(!records.length)return toast('No encontramos enlaces válidos en la lista M3U.');const available=Math.max(0,2000-state.items.length);records=records.slice(0,available);if(!records.length)return toast('Límite de 2.000 entradas alcanzado.');state.items.push(...records);store();render();toast(`${records.length} canal(es) importados. Su reproducción depende de la fuente y permisos.`);}catch(e){toast(e.message||'La lista M3U no se pudo leer.');}}
function readFile(file,done){if(!file)return;if(file.size>2_000_000){toast('Archivo demasiado grande (máximo 2 MB).');return;}const reader=new FileReader();reader.onload=()=>done(String(reader.result||''));reader.onerror=()=>toast('No se pudo leer el archivo.');reader.readAsText(file);}
function importJSON(text){try{const data=JSON.parse(text);if(data.format!=='NEVIX-TV-V1'||!Array.isArray(data.items))throw Error('Formato incorrecto.');const verified=data.items.slice(0,2000).map(x=>normalizeItem({...x,sample:false},{allowDemo:false})).filter(Boolean);if(!confirm(`¿Importar ${verified.length} entrada(s)? Esto sustituirá tu catálogo actual y tus favoritos.`))return;state.items=verified;state.favorites=Array.isArray(data.favorites)?data.favorites.map(String).filter(id=>verified.some(it=>it.id===id)):[];state.progress={};store();render();toast(`${verified.length} entrada(s) restauradas.`);}catch(e){toast('El archivo JSON no tiene un formato de respaldo válido.');}}
function addItem(form){const fd=new FormData(form);let kind=String(fd.get('kind')||'live');const raw={kind,title:String(fd.get('title')||''),url:String(fd.get('url')||''),category:String(fd.get('category')||'')||'General',image:String(fd.get('image')||''),year:String(fd.get('year')||''),description:String(fd.get('description')||''),seriesName:String(fd.get('seriesName')||'')};
 const epcode=String(fd.get('episodeCode')||'').split('/');raw.season=Number(epcode[0])||1;raw.episode=Number(epcode[1])||1;
 if(kind==='series'&&!raw.seriesName.trim())return toast('Para un episodio, indica el nombre de la serie.');
 const item=normalizeItem(raw);if(!item)return toast('Revisa el nombre y la dirección HTTP(S) del contenido.');
 if(item.url.startsWith('http:')&&location.protocol==='https:')return toast('Usa un enlace HTTPS: los HTTP se bloquean en páginas seguras.');
 if(raw.image&&!item.image)return toast('La portada debe usar una URL HTTPS válida.');
 if(state.items.length>=2000)return toast('Límite de 2.000 entradas alcanzado.');state.items.push(item);store();form.reset();render();toast('Contenido guardado. Ahora puedes reproducirlo desde su sección.');}
function resetApp(){if(!confirm('¿Restaurar los datos de demostración? Se perderán los enlaces, favoritos y avances guardados.'))return;state.items=structuredClone(SAMPLES);state.worldChannels=[];state.loadedCountries=[];state.favorites=[];state.progress={};state.selectedChannel='direct-ve-canali';state.pinHash='';state.unlocked=false;store();render();toast('NÉVIX TV restaurado.');}

document.addEventListener('click',async e=>{const target=e.target.closest('[data-action]');if(!target)return;const a=target.dataset.action;const id=target.dataset.id;
 if(!nevixAdmin&&(a==='nav'&&target.dataset.view==='admin'||a.startsWith('private-')&&a!=='private-retry-catalog'||['delete','import-m3u','export-json','set-pin','remove-pin','lock','reset'].includes(a)))return;
 switch(a){case 'nav':go(target.dataset.view);break;case 'home-country':{homePreviewActive=false;stopHomePreview();state.view='live';state.category='Todos';location.hash='live';render();await loadCountry(target.dataset.code);window.scrollTo({top:0,behavior:'instant'});if(target.dataset.code==='doc')void verifyYoutubeVisible();break;}case 'home-preview':{if(!id)return;homePreviewId=id;homePreviewActive=true;render();break;}case 'home-expand':{const panel=document.getElementById('home-live-preview');if(!panel)break;if(!homePreviewActive){const candidate=homePreviewSource();if(!candidate)break;homePreviewId=candidate.id;homePreviewActive=true;render();}const activePanel=document.getElementById('home-live-preview');if(activePanel){const expand=!activePanel.classList.contains('nevix-preview-expanded');activePanel.classList.toggle('nevix-preview-expanded',expand);document.documentElement.classList.toggle('nevix-theater-lock',expand);document.body.classList.toggle('nevix-theater-lock',expand);const btn=activePanel.querySelector('[data-action="home-expand"]');if(btn){btn.textContent=expand?'↙':'⛶';btn.setAttribute('aria-label',expand?'Volver a pantalla normal':'Pantalla completa');btn.setAttribute('title',expand?'Pantalla normal':'Pantalla completa');}}break;}case 'private-publish-subscriber':void publishSubscriberMovie(id);break;case 'private-refresh-owner-library':void loadOwnerInventory();break;case 'private-login':await privateFamilyLogin();break;case 'private-upload-draft-remove':privateRemoveUploadDraft(id);break;case 'private-upload-poster':void privateFindUploadPoster(id);break;case 'private-upload-clear-poster':privateClearDraftPoster(id);break;case 'private-retry-upload':void privateRetryUpload(id);break;case 'private-retry-catalog':void loadPrivateMovies(true);break;case 'private-sync':void privateSyncAdmin();break;case 'private-upload':void privateUploadAdmin();break;
  case 'private-cancel-upload':void privateCancelUploadRow(id,false);break;case 'private-remove-upload':void privateCancelUploadRow(id,true);break;
  case 'private-remux-r2':void privateRemuxR2Admin();break;case 'private-dubbing-start':void requestPrivateDubbing(id);break;case 'private-library':void privateManageR2();break;case 'private-r2-edit':void privateEditR2(id);break;case 'private-r2-poster-preview':void privatePreviewR2Poster(id);break;case 'private-r2-edit-save':void privateSaveR2Metadata(id,target);break;case 'private-r2-edit-cancel':document.getElementById('private-edit-'+id)?.remove();break;case 'private-r2-delete':void privateDeleteR2(id);break;case 'private-review':void privateReviewAdmin();break;case 'private-approve':void privateApproveAdmin(id);break;case 'go-search':go('search');break;case 'toggle-menu':$('#sidebar').classList.toggle('open');break;case 'close-menu':$('#sidebar').classList.remove('open');break;case 'filter':state.category=target.dataset.category;render();break;case 'load-country':{const code=$('#country-select')?.value||'ve';await loadCountry(code,true);if(code==='doc')void verifyYoutubeVisible();break;}case 'live-check-youtube':void verifyYoutubeVisible();break;case 'quick-country':{const code=target.dataset.code;await loadCountry(code);if(code==='doc')void verifyYoutubeVisible();break;}case 'reset-country-filter':state.category='Todos';state.liveShown=100;render();break;case 'show-more-live':state.liveShown+=100;render();break;case 'refresh-movies':state.movieAttempted=false;state.moviePage={recent:0,popular:0};state.movieTotalPages={recent:0,popular:0};loadWatchmodeCatalog();break;case 'more-movies':void loadWatchmodeSection(target.dataset.section==='recent'?'recent':'popular',true);break;case 'refresh-series':state.seriesAttempted=false;state.seriesPage={recent:0,popular:0};state.seriesTotalPages={recent:0,popular:0};loadWatchmodeSeries();break;case 'more-series':void loadWatchmodeSeriesSection(target.dataset.section==='recent'?'recent':'popular',true);break;case 'select-channel':state.selectedChannel=id;render();play(id);break;case 'retry-stream':play(id);break;case 'unmute-youtube':unmuteYoutube();break;case 'unmute-player':{const video=$('#nevix-player');if(video){video.muted=false;video.play().catch(()=>{video.muted=true;toast('El navegador bloqueó el audio automático. Usa el volumen del reproductor.');});const button=$('#player-unmute');if(button)button.hidden=true;}break;}case 'switch-stream-engine':switchStreamEngine();break;case 'test-hls':play('nevix-hls-test');break;case 'show-player-diagnostics':{const d=$('#player-details');if(d){if(!d.textContent){const v=$('#nevix-player');d.textContent='Origen: '+location.protocol+' · HLS.js: '+(window.Hls?.isSupported?.()?'disponible':window.Hls?'no compatible':'no cargado')+' · HLS nativo: '+(v?.canPlayType('application/vnd.apple.mpegurl')||'no')+' · Red: '+(navigator.onLine?'en línea':'sin conexión')+' · La fuente y sus permisos deben verificarse por separado.';}d.hidden=!d.hidden;}break;}case 'detail':openDetail(id);break;case 'close-detail':closeDetail();break;case 'close-player':closePlayer();break;case 'toggle-player-fullscreen':togglePlayerFullscreen();break;case 'play':play(id);break;case 'favorite':toggleFavorite(id);break;case 'delete':deleteItem(id);break;case 'import-m3u':importM3uText($('#m3u-text')?.value||'');break;case 'export-json':downloadJSON();break;case 'set-pin':await setPin();break;case 'remove-pin':if(confirm('¿Quitar protección PIN en este dispositivo?')){state.pinHash='';store();render();}break;case 'lock':state.unlocked=false;render();break;case 'reset':resetApp();break;}
});
document.addEventListener('submit',async e=>{if(e.target.id==='add-form'){e.preventDefault();if(nevixAdmin)addItem(e.target);}else if(e.target.id==='unlock-form'){e.preventDefault();try{await unlockPin(String(new FormData(e.target).get('pin')||''));}catch{toast('No se pudo verificar el PIN. Usa HTTPS.');}}});
document.addEventListener('change',e=>{if(e.target.dataset?.uploadManualPoster!==undefined){void privateSelectUploadPoster(e.target.dataset.uploadManualPoster,e.target.files?.[0]);return;}if(e.target.id==='netflix-catalog-switch'){void saveNetflixSettings(e.target.checked);return;}if(e.target.id==='nevix-film-language'){setPrivateAudio(e.target.value,true);return;}if(e.target.id==='private-film-file'){privatePrepareUploadDrafts();return;}if(e.target.id==='country-select'){const c=COUNTRIES.find(x=>x[0]===e.target.value);if(c){if(c[0]==='doc')void loadCountry(c[0]).then(()=>verifyYoutubeVisible());else loadCountry(c[0]);}}if(e.target.id==='live-direct-toggle'){state.showOnlyPlayable=e.target.checked;state.liveShown=100;render();}if(e.target.id==='m3u-file'){readFile(e.target.files?.[0],importM3uText);e.target.value='';}if(e.target.id==='json-file'){readFile(e.target.files?.[0],importJSON);e.target.value='';}});
document.addEventListener('input',e=>{if(e.target.id==='private-admin-key'){privateAdminKeyMemory=e.target.value;return;}if(e.target.dataset?.uploadDraft){
 const i=Number(e.target.dataset.index),d=privateUploadDrafts[i],field=e.target.dataset.uploadDraft;
 if(d&&(field==='title'||field==='year')){
  const value=e.target.value.trim();
  if(d[field]!==value){d[field]=value;d.image='';d.posterMessage='La portada se volverá a buscar con el nuevo título y año.';
   const preview=document.getElementById('private-upload-draft-poster-'+i);if(preview)preview.innerHTML=privateUploadPosterPreview(d);}
 }
 return;
}if(e.target.id==='live-search'){const pos=e.target.selectionStart;state.liveQuery=e.target.value;state.liveShown=100;render();const inp=$('#live-search');inp?.focus();try{inp?.setSelectionRange(pos,pos);}catch(_){}}if(e.target.id==='movie-search'){const pos=e.target.selectionStart;state.movieQuery=e.target.value;render();const inp=$('#movie-search');inp?.focus();try{inp?.setSelectionRange(pos,pos);}catch(_){}}if(e.target.id==='series-search'){const pos=e.target.selectionStart;state.seriesQuery=e.target.value;render();const inp=$('#series-search');inp?.focus();try{inp?.setSelectionRange(pos,pos);}catch(_){}}if(e.target.id==='global-search'){const pos=e.target.selectionStart;state.search=e.target.value;const grid=$('#main .tile-grid');const result=chooseItems(allItems(),{q:state.search});const heading=$('#main .section-head h2');if(heading)heading.textContent=state.search?`${result.length} resultado(s)`:'Todo el contenido';if(grid)grid.innerHTML=seriesOnce(result.filter(x=>x.kind==='series')).concat(result.filter(x=>x.kind!=='series')).map(x=>card(x,true)).join('');else if(result.length){render({focusSearch:true});const inp=$('#global-search');inp?.setSelectionRange(pos,pos);}}});
document.addEventListener('keydown',e=>{if((e.key==='Escape'||e.key==='Backspace')&&document.querySelector('.cinema-preview.nevix-preview-expanded')){e.preventDefault();document.querySelector('.cinema-preview.nevix-preview-expanded')?.classList.remove('nevix-preview-expanded');document.documentElement.classList.remove('nevix-theater-lock');document.body.classList.remove('nevix-theater-lock');return;}if(e.key==='Escape'||e.key==='Backspace'&&e.target.tagName!=='INPUT'&&e.target.tagName!=='TEXTAREA'){if(els.player.innerHTML){const s=document.querySelector('#player-root .player-shell');if(s&&(s.classList.contains('nevix-expanded')||document.fullscreenElement===s||document.webkitFullscreenElement===s)){e.preventDefault();exitPlayerFullscreen();return;}closePlayer();return;}if(els.modal.innerHTML){closeDetail();return;}$('#sidebar').classList.remove('open');}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key) && !['INPUT','TEXTAREA','SELECT','VIDEO'].includes(document.activeElement?.tagName)&&!els.player.innerHTML){const focusables=[...document.querySelectorAll('button:not(:disabled),a[href]')].filter(el=>el.getBoundingClientRect().width>0);if(focusables.length){let i=focusables.indexOf(document.activeElement);if(i<0)return;let step=(e.key==='ArrowRight'||e.key==='ArrowDown')?1:-1;let next=focusables[(i+step+focusables.length)%focusables.length];if(next){e.preventDefault();next.focus({preventScroll:false});}}}});
window.addEventListener('hashchange',()=>{const requested=location.hash.slice(1);if(requested==='netflix'||requested==='free'){go('movie');return;}if(NAMES[requested]&&requested!==state.view){state.view=requested;state.category='Todos';state.search='';render();if(requested==='movie'&&!state.movieAttempted)void loadWatchmodeCatalog();if(requested==='series'&&!state.seriesAttempted)void loadWatchmodeSeries();}});

/* NÉVIX: preferencia global del catálogo externo, almacenada en R2. */
let netflixCatalogEnabled=false,netflixSettingsLoaded=false,netflixSettingsSaving=false;
let netflixSettingsRequest=null,netflixSettingsRevision=0;
function isNetflixCatalogItem(it){
 if(!it||it.kind==='live'||it.privateMovie)return false;
 return it.watchmode===true||it.netflix===true||
  /^https:\/\/(?:www\.)?netflix\.com\//i.test(String(it.url||''))||
  /netflix/i.test(String(it.source||''));
}
const oldMovieCatalogItems=movieCatalogItems;
movieCatalogItems=function(){return oldMovieCatalogItems().filter(it=>netflixCatalogEnabled||!isNetflixCatalogItem(it));};
const oldSeriesCatalogItems=seriesCatalogItems;
seriesCatalogItems=function(){return oldSeriesCatalogItems().filter(it=>netflixCatalogEnabled||!isNetflixCatalogItem(it));};
const oldAllItems=allItems;
allItems=function(){return oldAllItems().filter(it=>netflixCatalogEnabled||!isNetflixCatalogItem(it));};
const oldRenderCatalog=renderCatalog;
renderCatalog=function(kind){
 if(netflixCatalogEnabled)return oldRenderCatalog(kind);
 const own=allItems().filter(it=>it.kind===kind&&!it.privateMovie);
 const q=kind==='movie'?state.movieQuery:state.seriesQuery;
 const result=chooseItems(kind==='series'?seriesOnce(own):own,{q});
 const field=kind==='movie'?'movie-search':'series-search';
 const word=kind==='movie'?'películas':'series';
 return pageTitle(kind==='movie'?'Películas':'Series','Disfruta de las películas y series de tu biblioteca NÉVIX.')
  +'<div class="live-tools"><label class="live-search-label">⌕ <input type="search" id="'+field+'" value="'+esc(q)+'" placeholder="Buscar '+word+'…" autocomplete="off"></label></div>'
  +(kind==='movie'?privateFilmRail():'')
  +(result.length?'<section class="catalog-rail"><div class="section-head"><h2>Mi biblioteca</h2></div><div class="tile-grid">'+result.map(it=>card(it,true)).join('')+'</div></section>':(kind==='series'||!privateMovies.length?'<p class="hint">'+(kind==='movie'?'Las películas subidas por administración aparecerán automáticamente cuando estén listas.':(normalizeCatalogSearch(q)?'No se encontraron series para esta búsqueda.':'Por ahora no hay series disponibles.'))+'</p>':''));
};
const oldLoadWatchmodeCatalog=loadWatchmodeCatalog;
loadWatchmodeCatalog=function(){if(netflixCatalogEnabled)return oldLoadWatchmodeCatalog();};
const oldLoadWatchmodeSeries=loadWatchmodeSeries;
loadWatchmodeSeries=function(){if(netflixCatalogEnabled)return oldLoadWatchmodeSeries();};
const oldLoadWatchmodeSection=loadWatchmodeSection;
loadWatchmodeSection=function(section,next){if(netflixCatalogEnabled)return oldLoadWatchmodeSection(section,next);};
const oldLoadWatchmodeSeriesSection=loadWatchmodeSeriesSection;
loadWatchmodeSeriesSection=function(section,next){if(netflixCatalogEnabled)return oldLoadWatchmodeSeriesSection(section,next);};
const oldOpenWatchmodeTitle=openWatchmodeTitle;
openWatchmodeTitle=function(it){if(!netflixCatalogEnabled)return toast('Este catálogo está desactivado.');return oldOpenWatchmodeTitle(it);};
const oldRenderHome=renderHome;
renderHome=function(){
 if(netflixCatalogEnabled)return oldRenderHome();
 const oldMovies=state.movieRecentItems,oldPopular=state.moviePopularItems,oldSeries=state.seriesRecentItems,oldSeriesPopular=state.seriesPopularItems;
 // El render original solo utiliza estos arreglos para recomendaciones externas.
 state.movieRecentItems=[];state.moviePopularItems=[];state.seriesRecentItems=[];state.seriesPopularItems=[];
 try{
  let page=oldRenderHome();
  page=page.replace(/<p class="hint">Las películas y series se abren en sus proveedores oficiales; algunas requieren una suscripción\.[\s\S]*?<\/p><\/div>$/,'<p class="hint">Las señales de TV dependen de la disponibilidad del emisor.</p></div>');
  return page;
 }finally{
  state.movieRecentItems=oldMovies;state.moviePopularItems=oldPopular;state.seriesRecentItems=oldSeries;state.seriesPopularItems=oldSeriesPopular;
 }
};
function refreshNetflixAdmin(message=''){
 const input=document.getElementById('netflix-catalog-switch');
 if(input){input.checked=netflixCatalogEnabled;input.disabled=!netflixSettingsLoaded||netflixSettingsSaving;}
 const label=document.getElementById('netflix-catalog-state');
 if(label)label.textContent=message||(!netflixSettingsLoaded?'Configuración no disponible; Netflix oculto.':netflixSettingsSaving?'Guardando…':netflixCatalogEnabled?'Netflix activado: catálogo y series visibles.':'Netflix desactivado: películas, series y rankings ocultos.');
}
function applyNetflixSetting(enabled){
 enabled=Boolean(enabled);
 const changed=enabled!==netflixCatalogEnabled;
 netflixCatalogEnabled=enabled;
 if(changed){
  state.movieRecentItems=[];state.moviePopularItems=[];state.seriesRecentItems=[];state.seriesPopularItems=[];
  state.movieAttempted=false;state.seriesAttempted=false;
  state.movieLoading={recent:false,popular:false};state.seriesLoading={recent:false,popular:false};
  state.moviePage={recent:0,popular:0};state.seriesPage={recent:0,popular:0};
  state.movieTotalPages={recent:0,popular:0};state.seriesTotalPages={recent:0,popular:0};
  state.movieError='';state.seriesError='';
  try{localStorage.removeItem(CATALOG_CACHE_KEY);}catch(_){}
  if(state.selected&&!itemById(state.selected))closeDetail();
  if(state.view!=='admin')render();
  if(enabled){
   if(state.view==='inicio'||state.view==='movie')loadWatchmodeCatalog();
   if(state.view==='inicio'||state.view==='series')loadWatchmodeSeries();
  }
 }
 refreshNetflixAdmin();
}
async function loadNetflixSettings(){
 if(netflixSettingsSaving)return;
 if(netflixSettingsRequest)return netflixSettingsRequest;
 const version=netflixSettingsRevision;
 netflixSettingsRequest=(async()=>{
  try{
   const response=await fetch(WATCHMODE_BACKEND+'/api/private/netflix-settings',{cache:'no-store',signal:AbortSignal.timeout(15000)});
   const data=await response.json();
   if(!response.ok||typeof data.enabled!=='boolean')throw Error('Estado no disponible');
   if(version!==netflixSettingsRevision||netflixSettingsSaving)return;
   netflixSettingsLoaded=true;applyNetflixSetting(data.enabled);
  }catch(_){
   if(version!==netflixSettingsRevision||netflixSettingsSaving)return;
   netflixSettingsLoaded=false;applyNetflixSetting(false);
   refreshNetflixAdmin('No se pudo consultar la configuración. Netflix permanece oculto.');
  }
 })().finally(()=>{netflixSettingsRequest=null;});
 return netflixSettingsRequest;
}
async function saveNetflixSettings(enabled){
 if(netflixSettingsSaving)return;
 const key=document.getElementById('private-admin-key')?.value?.trim()||'';
 if(!key){refreshNetflixAdmin();toast('Introduce el código de administración para cambiar Netflix.');return;}
 netflixSettingsSaving=true;netflixSettingsRevision++;refreshNetflixAdmin();
 try{
  const result=await privateRequest('/api/private/netflix-settings',key,true,'POST',{enabled:Boolean(enabled)});
  if(result?.ok!==true||result.enabled!==Boolean(enabled))throw Error('Cambio no confirmado');
  netflixSettingsSaving=false;netflixSettingsLoaded=true;applyNetflixSetting(result.enabled);
  toast(enabled?'Netflix activado para todos los dispositivos.':'Netflix desactivado para todos los dispositivos.');
 }catch(e){
  netflixSettingsSaving=false;refreshNetflixAdmin('No se confirmó el cambio: '+String(e?.message||'Error')+'.');
  toast('No se pudo guardar la preferencia. Comprueba la conexión y el código.');
  void loadNetflixSettings();
 }
}

// No se registra un service worker: evita recibir versiones antiguas de la interfaz.
if(!saved){try{localStorage.setItem(DB,JSON.stringify({items:state.items,favorites:state.favorites,progress:state.progress,pinHash:state.pinHash,worldChannels:state.worldChannels.slice(0,1800),loadedCountries:state.loadedCountries}));}catch(_){}}const initial=location.hash.slice(1);state.view=initial==='netflix'||initial==='free'?'movie':NAMES[initial]?initial:'inicio';if(initial==='netflix'||initial==='free')location.hash='movie';render();void loadChannelLogos();void loadNetflixSettings();
void privateCheckStatus();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void loadNetflixSettings();});
setInterval(()=>{if(document.visibilityState==='visible')void loadNetflixSettings();},45000);
setInterval(()=>{if(document.visibilityState!=='visible'||state.playing||visibleYoutubeCheck||homePreviewActive||activeCountryLoad||!['inicio','live','favorites','search'].includes(state.view))return;const now=Date.now(),expired=state.worldChannels.some(x=>!isVerifiedLive(x,now))||Object.values(youtubeProof).some(x=>!Number.isFinite(x?.testedAt)||now-x.testedAt>=LIVE_PROOF_TTL);if(expired){state.worldChannels=state.worldChannels.filter(x=>isVerifiedLive(x,now));for(const [id,p] of Object.entries(youtubeProof))if(!Number.isFinite(p?.testedAt)||now-p.testedAt>=LIVE_PROOF_TTL)delete youtubeProof[id];persistYoutubeProof();store();render();}},30000);
if(nevixAdmin)void loadOwnerInventory();else void loadPrivateMovies();
setInterval(()=>{if(document.visibilityState!=='visible')return;if(nevixAdmin)void loadOwnerInventory();else void loadPrivateMovies();},180000);


window.nevixCatalogueStarted=true;
