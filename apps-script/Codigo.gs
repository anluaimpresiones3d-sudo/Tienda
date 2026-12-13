/**
 * TIENDA 3D — API sobre Google Sheets
 * -----------------------------------
 * Este script convierte tu Google Sheet en la base de datos de la tienda.
 * 1) Cambiá la clave de abajo.
 * 2) Ejecutá la función "configurar" una vez (crea las pestañas).
 * 3) Implementar > Nueva implementación > Aplicación web
 *    (Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario).
 * 4) Copiá la URL que termina en /exec y pegala en config.js.
 */

// ⚠️ CAMBIÁ ESTA CLAVE: es la contraseña del panel admin.
const CLAVE_ADMIN = 'cambiar-esta-clave';
// Opcional: el "Deploy Hook" de tu proyecto en Vercel (Settings → Git → Deploy Hooks).
// Con esto la página publicada se actualiza sola cuando cambiás productos. Dejalo vacío si no usás Vercel.
const VERCEL_DEPLOY_HOOK = '';

const TZ_OFFSET_HORAS = -3; // Argentina
const COLUMNAS = {
  Productos: ['id', 'nombre', 'slug', 'categoria', 'precio', 'precio_oferta', 'unidad', 'resumen', 'descripcion',
              'opciones', 'disponibilidad', 'destacado', 'publicado', 'orden', 'fotos', 'creado', 'actualizado'],
  Categorias: ['nombre', 'slug', 'orden'],
  Ajustes: ['clave', 'valor'],
  Visitas: ['fecha', 'seccion', 'producto_id', 'visitante', 'origen', 'dispositivo'],
  Eventos: ['fecha', 'tipo', 'producto_id', 'visitante', 'valor', 'detalle'],
};
const AJUSTES_INICIALES = {
  nombre_tienda: 'Mi Tienda 3D',
  frase: 'Diseños impresos en 3D: juguetes, regalos, deco y personalizados.',
  aviso: 'Envíos a todo el país · Personalizados a pedido',
  color: '#e4572e',
  logo: '',
  pedidos_por: 'instagram', // 'instagram' o 'whatsapp'
  whatsapp: '',
  instagram: '',
  facebook: '',
  direccion: '',
  horarios: 'Lunes a viernes de 9 a 19 h\nSábados de 9 a 13 h',
  envios: 'Enviamos a todo el país. Retiro sin cargo coordinando por mensaje.',
  pagos: 'Transferencia bancaria, Mercado Pago o efectivo al retirar.',
  encargo_titulo: '¿Tenés una idea? La imprimimos.',
  encargo_texto: 'Mandanos una foto, un link o un boceto y te pasamos presupuesto en el color y material que elijas.',
};
const TIPOS_EVENTO = ['whatsapp_consulta', 'whatsapp_producto', 'whatsapp_presupuesto',
  'instagram_consulta', 'instagram_producto', 'instagram_presupuesto', 'agregar', 'pedido_enviado'];

/* =================== Entradas web =================== */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'data') return json(datosPublicos());
    if (p.action === 'track') { registrarVisita(p); return json({ ok: true }); }
    return json({ ok: true, mensaje: 'API de la tienda funcionando ✔' });
  } catch (err) {
    return json({ error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (_) {}
  try {
    if (b.action === 'track') { registrarVisita(b); return json({ ok: true }); }
    if (b.action === 'event') { registrarEvento(b); return json({ ok: true }); }
    if (CLAVE_ADMIN === 'cambiar-esta-clave') {
      return json({ error: 'Primero cambiá CLAVE_ADMIN en el script y volvé a implementar.' });
    }
    if (String(b.password || '') !== CLAVE_ADMIN) {
      Utilities.sleep(800);
      return json({ error: 'Clave incorrecta' });
    }
    switch (b.action) {
      case 'login': return json({ ok: true });
      case 'admin': return json(datosAdmin());
      case 'guardarProducto': return json(conLock(() => guardarProducto(b.producto || {})));
      case 'borrarProducto': return json(conLock(() => borrarProducto(String(b.id || ''))));
      case 'guardarCategorias': return json(conLock(() => guardarCategorias(b.categorias || [])));
      case 'guardarAjustes': return json(conLock(() => guardarAjustes(b.ajustes || {})));
      case 'subirFoto': return json(subirFoto(b.nombre || 'foto', String(b.datos || '')));
      case 'estadisticas': return json(estadisticas(Number(b.dias) || 30));
    }
    return json({ error: 'Acción desconocida' });
  } catch (err) {
    return json({ error: String(err && err.message || err) });
  }
}

/* =================== Configuración inicial =================== */

/** Ejecutá esta función UNA vez desde el editor (botón ▶ Ejecutar). */
function configurar() {
  asegurarHojas();
  const ajustes = hoja('Ajustes');
  if (ajustes.getLastRow() < 2) {
    Object.keys(AJUSTES_INICIALES).forEach(k => ajustes.appendRow([k, seguro(AJUSTES_INICIALES[k])]));
  }
  const cats = hoja('Categorias');
  if (cats.getLastRow() < 2) {
    ['Llaveros', 'Juguetes y juegos', 'Hogar y deco', 'Personalizados'].forEach((n, i) => cats.appendRow([n, slugify(n), i + 1]));
  }
  const prods = hoja('Productos');
  if (prods.getLastRow() < 2) {
    const ahora = new Date();
    prods.appendRow(filaDe('Productos', {
      id: nuevoId(), nombre: 'Llavero personalizado (ejemplo)', slug: 'llavero-personalizado-ejemplo', categoria: 'Llaveros',
      precio: 2500, precio_oferta: '', unidad: 'unidad', resumen: 'Con el nombre que quieras. 6 cm.',
      descripcion: 'Impreso en PLA.\nEntrega en 3 a 5 días hábiles.', opciones: 'Rojo\nAzul\nNegro',
      disponibilidad: 'disponible', destacado: 'SI', publicado: 'SI', orden: 1, fotos: '', creado: ahora, actualizado: ahora,
    }));
  }
  limpiarCache();
  return 'Listo';
}

function asegurarHojas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(COLUMNAS).forEach(nombre => {
    let h = ss.getSheetByName(nombre);
    if (!h) {
      h = ss.insertSheet(nombre);
      h.getRange(1, 1, 1, COLUMNAS[nombre].length).setValues([COLUMNAS[nombre]]);
      h.setFrozenRows(1);
    }
  });
}

/* =================== Lectura =================== */

function datosPublicos() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('publico');
  if (c) return JSON.parse(c);
  const ajustes = leerAjustes();
  const productos = leerProductos().filter(p => p.publicado);
  const usadas = {};
  productos.forEach(p => { if (p.categoria) usadas[p.categoria] = true; });
  const datos = {
    ajustes: ajustes,
    categorias: leerCategorias().filter(c => usadas[c.nombre]),
    productos: productos,
    actualizado: new Date().toISOString(),
  };
  try { cache.put('publico', JSON.stringify(datos), 300); } catch (_) { /* demasiado grande para cache */ }
  return datos;
}

function datosAdmin() {
  return { ajustes: leerAjustes(), categorias: leerCategorias(), productos: leerProductos() };
}

function leerTabla(nombre) {
  asegurarHojas();
  const valores = hoja(nombre).getDataRange().getValues();
  const cab = valores.shift().map(String);
  return valores.map((fila, i) => {
    const o = { _fila: i + 2 };
    cab.forEach((c, j) => { o[c] = fila[j]; });
    return o;
  });
}

function leerAjustes() {
  const a = Object.assign({}, AJUSTES_INICIALES);
  leerTabla('Ajustes').forEach(r => { if (r.clave) a[String(r.clave)] = String(r.valor == null ? '' : r.valor); });
  return a;
}

function leerCategorias() {
  return leerTabla('Categorias')
    .filter(r => String(r.nombre).trim())
    .map(r => ({ nombre: String(r.nombre).trim(), slug: String(r.slug || '') || slugify(r.nombre), orden: Number(r.orden) || 0 }))
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
}

function leerProductos() {
  return leerTabla('Productos')
    .filter(r => String(r.nombre).trim())
    .map(r => {
      const slug = String(r.slug || '').trim() || slugify(r.nombre);
      return {
        id: String(r.id || '').trim() || slug,
        nombre: String(r.nombre).trim(),
        slug: slug,
        categoria: String(r.categoria || '').trim(),
        precio: numero(r.precio),
        precio_oferta: numero(r.precio_oferta),
        unidad: String(r.unidad || ''),
        resumen: String(r.resumen || ''),
        descripcion: String(r.descripcion || ''),
        opciones: String(r.opciones || '').split(/\n/).map(s => s.trim()).filter(Boolean),
        disponibilidad: ['disponible', 'a_pedido', 'agotado'].indexOf(String(r.disponibilidad)) >= 0 ? String(r.disponibilidad) : 'disponible',
        destacado: siNo(r.destacado),
        publicado: r.publicado === '' || r.publicado == null ? true : siNo(r.publicado),
        orden: Number(r.orden) || 0,
        fotos: String(r.fotos || '').split(/[\n,]+/).map(s => fotoUrl(s.trim())).filter(Boolean),
      };
    })
    .sort((a, b) => (b.destacado - a.destacado) || (a.orden - b.orden));
}

/* =================== Escritura (admin) =================== */

function guardarProducto(p) {
  const nombre = String(p.nombre || '').trim();
  if (!nombre) throw new Error('Falta el nombre');
  const h = hoja('Productos');
  const filas = leerTabla('Productos');
  const existente = p.id ? filas.filter(r => String(r.id) === String(p.id))[0] : null;
  const id = existente ? String(existente.id) : nuevoId();
  // slug único
  const base = slugify(nombre);
  let slug = base, n = 2;
  while (filas.some(r => String(r.slug) === slug && String(r.id) !== id)) slug = base + '-' + n++;
  const ahora = new Date();
  const obj = {
    id: id, nombre: nombre, slug: slug, categoria: String(p.categoria || ''),
    precio: numero(p.precio), precio_oferta: numero(p.precio_oferta) || '',
    unidad: String(p.unidad || ''), resumen: String(p.resumen || ''), descripcion: String(p.descripcion || ''),
    opciones: (Array.isArray(p.opciones) ? p.opciones : String(p.opciones || '').split('\n')).map(s => String(s).trim()).filter(Boolean).join('\n'),
    disponibilidad: String(p.disponibilidad || 'disponible'),
    destacado: p.destacado ? 'SI' : 'NO', publicado: p.publicado === false ? 'NO' : 'SI',
    orden: Number(p.orden) || 0,
    fotos: (Array.isArray(p.fotos) ? p.fotos : []).filter(f => /^https:\/\//.test(f)).join('\n'),
    creado: existente ? existente.creado : ahora, actualizado: ahora,
  };
  const fila = filaDe('Productos', obj, h);
  if (existente) h.getRange(existente._fila, 1, 1, fila.length).setValues([fila]);
  else h.appendRow(fila);
  limpiarCache();
  return { ok: true, id: id, slug: slug };
}

function borrarProducto(id) {
  const r = leerTabla('Productos').filter(r => String(r.id) === id || (!r.id && slugify(r.nombre) === id))[0];
  if (r) hoja('Productos').deleteRow(r._fila);
  limpiarCache();
  return { ok: true };
}

function guardarCategorias(lista) {
  const h = hoja('Categorias');
  const viejas = leerCategorias();
  const filas = lista.filter(c => String(c.nombre || '').trim()).map((c, i) => [seguro(String(c.nombre).trim()), slugify(c.nombre), Number(c.orden) || i + 1]);
  if (h.getLastRow() > 1) h.deleteRows(2, h.getLastRow() - 1);
  if (filas.length) h.getRange(2, 1, filas.length, 3).setValues(filas);
  // Si se renombró una categoría, actualizar los productos
  const renombres = {};
  lista.forEach(c => { if (c.antes && c.antes !== c.nombre) renombres[c.antes] = String(c.nombre).trim(); });
  if (Object.keys(renombres).length) {
    const hp = hoja('Productos');
    const col = hp.getRange(1, 1, 1, hp.getLastColumn()).getValues()[0].indexOf('categoria') + 1;
    leerTabla('Productos').forEach(r => { if (renombres[r.categoria]) hp.getRange(r._fila, col).setValue(renombres[r.categoria]); });
  }
  limpiarCache();
  return { ok: true, antes: viejas.length };
}

function guardarAjustes(a) {
  const actuales = leerAjustes();
  Object.keys(a).forEach(k => { if (/^[a-z_]{1,40}$/.test(k)) actuales[k] = String(a[k] == null ? '' : a[k]); });
  actuales.whatsapp = String(actuales.whatsapp || '').replace(/\D+/g, '');
  if (!/^#[0-9a-fA-F]{6}$/.test(actuales.color)) actuales.color = '#e4572e';
  if (actuales.pedidos_por !== 'whatsapp') actuales.pedidos_por = 'instagram';
  actuales.instagram = String(actuales.instagram || '').trim();
  const h = hoja('Ajustes');
  if (h.getLastRow() > 1) h.deleteRows(2, h.getLastRow() - 1);
  const filas = Object.keys(actuales).map(k => [k, seguro(actuales[k])]);
  h.getRange(2, 1, filas.length, 2).setValues(filas);
  limpiarCache();
  return { ok: true };
}

function subirFoto(nombre, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error('La foto no es válida');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], String(nombre).slice(0, 80));
  const archivo = carpetaFotos().createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, url: 'https://lh3.googleusercontent.com/d/' + archivo.getId() };
}

function carpetaFotos() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CARPETA_FOTOS');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) {} }
  const carpeta = DriveApp.createFolder('Tienda 3D - fotos');
  props.setProperty('CARPETA_FOTOS', carpeta.getId());
  return carpeta;
}

/* =================== Seguimiento de visitas =================== */

function registrarVisita(p) {
  hoja('Visitas').appendRow([
    new Date(),
    seguro(corto(p.seccion, 60)),
    seguro(corto(p.producto_id, 40)),
    seguro(corto(p.visitante, 24)),
    seguro(corto(p.origen, 30) || 'Directo'),
    p.dispositivo === 'Celular' ? 'Celular' : 'Computadora',
  ]);
}

function registrarEvento(p) {
  if (TIPOS_EVENTO.indexOf(p.tipo) < 0) return;
  hoja('Eventos').appendRow([
    new Date(), p.tipo, seguro(corto(p.producto_id, 40)), seguro(corto(p.visitante, 24)),
    numero(p.valor), seguro(corto(p.detalle, 2000)),
  ]);
}

function estadisticas(dias) {
  if ([7, 30, 90].indexOf(dias) < 0) dias = 30;
  const hoy = diaDe(new Date());
  const desde = diaDe(new Date(Date.now() - (dias - 1) * 864e5));
  const desdePrev = diaDe(new Date(Date.now() - (2 * dias - 1) * 864e5));
  const visitas = leerTabla('Visitas').map(v => Object.assign(v, { dia: diaDe(v.fecha) }));
  const eventos = leerTabla('Eventos').map(v => Object.assign(v, { dia: diaDe(v.fecha) }));
  const enPeriodo = visitas.filter(v => v.dia >= desde);
  const prev = visitas.filter(v => v.dia >= desdePrev && v.dia < desde);
  const evP = eventos.filter(v => v.dia >= desde);
  const unicos = arr => Object.keys(arr.reduce((o, v) => (o[v.visitante] = 1, o), {})).length;

  const serie = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = diaDe(new Date(Date.now() - i * 864e5));
    const delDia = enPeriodo.filter(v => v.dia === d);
    serie.push({ dia: d, visitas: delDia.length, visitantes: unicos(delDia) });
  }

  const productos = leerProductos();
  const porId = {};
  productos.forEach(p => { porId[p.id] = p; });
  const top = {};
  enPeriodo.forEach(v => {
    if (!v.producto_id) return;
    const k = String(v.producto_id);
    top[k] = top[k] || { id: k, vistas: 0, quienes: {}, agregados: 0, whatsapp: 0 };
    top[k].vistas++; top[k].quienes[v.visitante] = 1;
  });
  evP.forEach(e => {
    const t = top[String(e.producto_id)];
    if (!t) return;
    if (e.tipo === 'agregar') t.agregados++;
    if (e.tipo === 'whatsapp_producto' || e.tipo === 'instagram_producto') t.whatsapp++;
  });
  const topLista = Object.keys(top).map(k => {
    const t = top[k], p = porId[k];
    return { id: k, nombre: p ? p.nombre : '(producto borrado)', foto: p && p.fotos[0] || '', vistas: t.vistas,
             personas: Object.keys(t.quienes).length, agregados: t.agregados, whatsapp: t.whatsapp };
  }).sort((a, b) => b.vistas - a.vistas).slice(0, 10);

  const agrupar = (campo) => {
    const g = {};
    enPeriodo.forEach(v => { const k = String(v[campo] || 'Otros'); g[k] = g[k] || {}; g[k][v.visitante] = 1; });
    return Object.keys(g).map(k => ({ nombre: k, n: Object.keys(g[k]).length })).sort((a, b) => b.n - a.n);
  };
  const secciones = {};
  enPeriodo.forEach(v => { secciones[v.seccion] = (secciones[v.seccion] || 0) + 1; });

  const pedidos = eventos.filter(e => e.tipo === 'pedido_enviado');
  return {
    dias: dias,
    visitantes: unicos(enPeriodo), visitantes_prev: unicos(prev),
    vistas: enPeriodo.length, vistas_prev: prev.length,
    vistas_producto: enPeriodo.filter(v => v.producto_id).length,
    hoy_visitantes: unicos(visitas.filter(v => v.dia === hoy)),
    hoy_vistas: visitas.filter(v => v.dia === hoy).length,
    clics_whatsapp: evP.filter(e => /^(whatsapp|instagram)_/.test(String(e.tipo))).length,
    pedidos: evP.filter(e => e.tipo === 'pedido_enviado').length,
    pedidos_total: evP.filter(e => e.tipo === 'pedido_enviado').reduce((s, e) => s + numero(e.valor), 0),
    serie: serie,
    top: topLista,
    origenes: agrupar('origen'),
    dispositivos: agrupar('dispositivo'),
    secciones: Object.keys(secciones).map(k => ({ nombre: k, n: secciones[k] })).sort((a, b) => b.n - a.n).slice(0, 8),
    ultimos_pedidos: pedidos.slice(-10).reverse().map(e => ({ fecha: new Date(e.fecha).toISOString(), valor: numero(e.valor), detalle: String(e.detalle || '') })),
  };
}

/* =================== Utilidades =================== */

function hoja(nombre) {
  let h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!h) { asegurarHojas(); h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre); }
  return h;
}

function filaDe(nombre, obj, h) {
  const cab = h ? h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(String) : COLUMNAS[nombre];
  return cab.map(c => (obj[c] === undefined ? '' : seguro(obj[c])));
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function conLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function limpiarCache() {
  CacheService.getScriptCache().remove('publico');
  if (VERCEL_DEPLOY_HOOK) PropertiesService.getScriptProperties().setProperty('SITIO_PENDIENTE', String(Date.now()));
}

/* =================== Actualizar la página publicada en Vercel =================== */
// La página publicada trae los productos escritos (cargan al instante y las IA los leen).
// Cuando cambiás algo, esto le avisa a Vercel que vuelva a armarla (tarda 1 o 2 minutos).

/** Ejecutalo UNA vez desde el editor (▶ Ejecutar) después de pegar tu VERCEL_DEPLOY_HOOK. */
function activarActualizacionAutomatica() {
  if (!VERCEL_DEPLOY_HOOK) throw new Error('Primero pegá tu Deploy Hook de Vercel en VERCEL_DEPLOY_HOOK.');
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'actualizarSitio').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('actualizarSitio').timeBased().everyMinutes(10).create();
  PropertiesService.getScriptProperties().setProperty('SITIO_PENDIENTE', String(Date.now()));
  actualizarSitio();
  return 'Listo: la página se actualiza sola hasta 10 minutos después de cada cambio.';
}

/** Lo llama el reloj cada 10 minutos: si hubo cambios, rearma la página en Vercel. */
function actualizarSitio() {
  const props = PropertiesService.getScriptProperties();
  if (!VERCEL_DEPLOY_HOOK || !props.getProperty('SITIO_PENDIENTE')) return;
  props.deleteProperty('SITIO_PENDIENTE');
  UrlFetchApp.fetch(VERCEL_DEPLOY_HOOK, { method: 'post', muteHttpExceptions: true });
}

/** Evita que un texto que empieza con = + - @ se interprete como fórmula. */
function seguro(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function corto(v, n) { return String(v == null ? '' : v).slice(0, n); }

function numero(v) {
  if (typeof v === 'number') return v;
  let s = String(v == null ? '' : v).replace(/[$\s]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function siNo(v) { return v === true || /^(si|sí|true|1|x|verdadero)$/i.test(String(v).trim()); }

function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
}

function nuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/** Fecha → "yyyy-mm-dd" en hora argentina. */
function diaDe(f) {
  const d = f instanceof Date ? f : new Date(f);
  if (isNaN(d)) return '';
  return new Date(d.getTime() + TZ_OFFSET_HORAS * 3600e3).toISOString().slice(0, 10);
}

/** Acepta links de Google Drive y los convierte en links de imagen directos. */
function fotoUrl(u) {
  if (!u) return '';
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/.exec(u);
  if (m) return 'https://lh3.googleusercontent.com/d/' + m[1];
  return /^https:\/\//.test(u) ? u : '';
}
