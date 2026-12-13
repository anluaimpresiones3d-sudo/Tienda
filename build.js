// Arma la tienda para Vercel: trae los productos de tu Google Sheet UNA vez al publicar
// y los deja escritos en las páginas. Así cargan al instante y Google, ChatGPT y otras
// IA pueden leer los productos sin esperar a la planilla.
// Vercel lo ejecuta solo (ver vercel.json). No hace falta instalar nada.
'use strict';
const fs = require('fs');
const path = require('path');
 
const ROOT = __dirname;
const OUT = path.join(ROOT, 'public');
const ESTATICOS = ['index.html', 'tienda.js', 'tienda.css', 'config.js', 'demo.js', 'admin.html', 'admin.js', 'admin.css', 'admin.webmanifest', 'sw-admin.js', 'icono-192.png', 'icono-512.png'];
 
function leerConfig() {
  const txt = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
  const api = (/API_URL\s*:\s*['"]([^'"]*)['"]/.exec(txt) || [])[1] || '';
  const site = (/SITE_URL\s*:\s*['"]([^'"]*)['"]/.exec(txt) || [])[1] || '';
  return { api: api.trim(), site: site.trim() };
}
 
function urlSitio(cfg) {
  const u = cfg.site || process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '';
  if (!u) return '';
  return (/^https?:\/\//.test(u) ? u : 'https://' + u).replace(/\/+$/, '');
}
 
async function traerDatos(api) {
  if (!api) return null;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const r = await fetch(api + '?action=data&t=' + Date.now(), { redirect: 'follow' });
      const d = await r.json();
      if (d && Array.isArray(d.productos)) return d;
      throw new Error(d && d.error || 'respuesta inválida');
    } catch (e) {
      console.warn('No se pudo leer la planilla (intento ' + intento + '): ' + e.message);
      await new Promise(res => setTimeout(res, 2000 * intento));
    }
  }
  return null;
}
 
/* ---------- utilidades ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => { n = Number(n) || 0; const dec = Math.abs(n - Math.round(n)) > 0.001 ? 2 : 0; return '$' + n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
const finalPrice = p => p.precio_oferta > 0 && p.precio_oferta < p.precio ? p.precio_oferta : p.precio;
function parseNum(v) { v = String(v).replace(/[$\s]/g, ''); if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); return parseFloat(v) || 0; }
function parseOpt(o) { const m = /^(.*?)\s*(?:\||\$)\s*\$?\s*([\d.,]+)\s*$/.exec(String(o)); return m && m[1] && parseNum(m[2]) > 0 ? { label: m[1].trim(), price: parseNum(m[2]) } : { label: String(o).trim(), price: 0 }; }
function precios(p) {
  const os = (p.opciones || []).map(parseOpt);
  const con = os.filter(o => o.price).map(o => o.price);
  if (!con.length) return { min: finalPrice(p), max: finalPrice(p), desde: false, os };
  const todos = con.length === os.length ? con : con.concat([finalPrice(p)]);
  return { min: Math.min(...todos), max: Math.max(...todos), desde: true, os };
}
const https = u => /^https:\/\//.test(String(u || '')) ? String(u) : '';
const plano = s => String(s || '').replace(/\s+/g, ' ').trim();
const corto = (s, n) => { s = plano(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const stockLabel = s => ({ disponible: 'Disponible', a_pedido: 'A pedido', agotado: 'Sin stock' }[s] || 'Disponible');
const schemaStock = s => s === 'agotado' ? 'https://schema.org/OutOfStock' : s === 'a_pedido' ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock';
const jsonScript = o => JSON.stringify(o).replace(/</g, '\\u003c');
 
/* ---------- piezas de HTML ---------- */
function card(p) {
  const pr = precios(p), foto = https((p.fotos || [])[0]);
  return '<article class="card"><a href="/p/' + encodeURIComponent(p.slug) + '/" class="card-img">' +
    (foto ? '<img src="' + esc(foto) + '" alt="' + esc(p.nombre) + '" loading="lazy" referrerpolicy="no-referrer">' : '<span class="noimg">Sin foto</span>') +
    '</a><div class="card-body">' + (p.categoria ? '<span class="card-cat">' + esc(p.categoria) + '</span>' : '') +
    '<h3><a href="/p/' + encodeURIComponent(p.slug) + '/">' + esc(p.nombre) + '</a></h3>' +
    '<div class="price">' + (pr.desde ? '<small>Desde</small>' : '') + '<strong>' + money(pr.min) + '</strong>' + (p.unidad ? '<small>/ ' + esc(p.unidad) + '</small>' : '') + '</div>' +
    (p.resumen ? '<p class="small muted">' + esc(p.resumen) + '</p>' : '') + '</div></article>';
}
const grid = list => '<div class="grid">' + list.map(card).join('') + '</div>';
const lineas = t => esc(t).replace(/\n/g, '<br>');
 
function paginaProducto(p, base) {
  const pr = precios(p), fotos = (p.fotos || []).map(https).filter(Boolean);
  return '<section class="wrap block product"><nav class="crumbs"><a href="/">Inicio</a>' + (p.categoria ? ' / ' + esc(p.categoria) : '') + '</nav>' +
    '<div class="product-grid"><div class="gallery"><div class="gallery-main">' +
    (fotos[0] ? '<img src="' + esc(fotos[0]) + '" alt="' + esc(p.nombre) + '" referrerpolicy="no-referrer">' : '<span class="noimg">Sin foto</span>') + '</div></div>' +
    '<div class="info">' + (p.categoria ? '<span class="card-cat">' + esc(p.categoria) + '</span>' : '') +
    '<h1>' + esc(p.nombre) + '</h1><div class="price big">' + (pr.desde ? '<small>Desde</small>' : '') + '<strong>' + money(pr.min) + '</strong>' + (p.unidad ? '<small>/ ' + esc(p.unidad) + '</small>' : '') + '</div>' +
    '<p class="stock stock-' + esc(p.disponibilidad) + '">' + stockLabel(p.disponibilidad) + '</p>' +
    (p.resumen ? '<p class="short">' + esc(p.resumen) + '</p>' : '') +
    (pr.os.length ? '<h2>Opciones</h2><ul>' + pr.os.map(o => '<li>' + esc(o.label) + (o.price ? ' — ' + money(o.price) : '') + '</li>').join('') + '</ul>' : '') +
    (p.descripcion ? '<div class="desc"><h2>Descripción</h2><p>' + lineas(p.descripcion) + '</p></div>' : '') +
    '</div></div></section>';
}
 
function schemaProducto(p, base, tienda) {
  const pr = precios(p), url = base + '/p/' + encodeURIComponent(p.slug) + '/';
  const oferta = pr.desde && pr.min !== pr.max
    ? { '@type': 'AggregateOffer', priceCurrency: 'ARS', lowPrice: pr.min, highPrice: pr.max, offerCount: pr.os.length, availability: schemaStock(p.disponibilidad), url }
    : { '@type': 'Offer', priceCurrency: 'ARS', price: pr.min, availability: schemaStock(p.disponibilidad), url };
  return { '@context': 'https://schema.org', '@type': 'Product', name: p.nombre, sku: String(p.id || p.slug),
    description: plano(p.resumen + ' ' + p.descripcion), image: (p.fotos || []).map(https).filter(Boolean), category: p.categoria || undefined,
    brand: { '@type': 'Brand', name: tienda }, url, offers: oferta };
}
 
/* ---------- plantilla ---------- */
function armar(plantilla, o) {
  let h = plantilla;
  h = h.replace(/<title>[\s\S]*?<\/title>/, '<title>' + esc(o.title) + '</title>');
  h = h.replace(/<meta name="description"[^>]*>/, '<meta name="description" content="' + esc(o.desc) + '">');
  const head = [
    o.baseHref ? '<base href="/">' : '',
    o.canonical ? '<link rel="canonical" href="' + esc(o.canonical) + '">' : '',
    '<meta property="og:type" content="' + (o.ogType || 'website') + '">',
    '<meta property="og:title" content="' + esc(o.title) + '">',
    '<meta property="og:description" content="' + esc(o.desc) + '">',
    o.canonical ? '<meta property="og:url" content="' + esc(o.canonical) + '">' : '',
    o.image ? '<meta property="og:image" content="' + esc(o.image) + '">' : '',
    '<meta name="twitter:card" content="' + (o.image ? 'summary_large_image' : 'summary') + '">',
    o.color ? '<style>:root{--accent:' + o.color + '}</style>' : '',
    ...(o.schemas || []).map(s => '<script type="application/ld+json">' + jsonScript(s) + '</script>'),
  ].filter(Boolean).join('\n');
  h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + (o.baseHref ? '<base href="/">' : ''));
  h = h.replace('</head>', head.replace('<base href="/">\n', '') + '\n</head>');
  h = h.replace('<span id="brandName">Tienda 3D</span>', '<span id="brandName">' + esc(o.tienda) + '</span>');
  h = h.replace(/<div id="demoBar"[\s\S]*?<\/div>\n?/, '');
  h = h.replace(/<main id="app">[\s\S]*?<\/main>/, '<main id="app">' + o.cuerpo + '</main>');
  h = h.replace('<script src="config.js"></script>', '<script>window.TIENDA_DATOS=' + jsonScript(o.datos) + '</script>\n<script src="config.js"></script>');
  return h;
}
 
function escribir(rel, contenido) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, contenido);
}
 
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  ESTATICOS.forEach(f => { if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f)); });
 
  const cfg = leerConfig();
  const d = await traerDatos(cfg.api);
  if (!d) { console.warn('Sin datos de la planilla: se publica la tienda sin productos precargados.'); return; }
 
  const base = urlSitio(cfg);
  const A = d.ajustes || {};
  const tienda = A.nombre_tienda || 'Tienda 3D';
  const color = /^#[0-9a-fA-F]{6}$/.test(A.color || '') ? A.color : '';
  const prods = d.productos || [];
  const cats = d.categorias || [];
  const plantilla = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const ig = String(A.instagram || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[\/?#].*$/, '');
  const comun = { tienda, color, datos: d };
 
  const tiendaSchema = { '@context': 'https://schema.org', '@type': 'Store', name: tienda, description: A.frase || undefined,
    url: base ? base + '/' : undefined, address: A.direccion || undefined, sameAs: ig ? ['https://www.instagram.com/' + ig + '/'] : undefined };
  const lista = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Productos de ' + tienda,
    itemListElement: prods.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: base + '/p/' + encodeURIComponent(p.slug) + '/', name: p.nombre })) };
  const navCats = cats.length ? '<p class="small">Categorías: ' + cats.map(c => '<a href="/c/' + encodeURIComponent(c.slug) + '/">' + esc(c.nombre) + '</a>').join(' · ') + '</p>' : '';
 
  // Inicio
  escribir('index.html', armar(plantilla, Object.assign({}, comun, {
    title: tienda, desc: corto(A.frase || ('Productos impresos en 3D de ' + tienda), 160),
    canonical: base ? base + '/' : '', image: https(A.logo) || https((prods[0] && prods[0].fotos || [])[0]),
    schemas: [tiendaSchema, lista],
    cuerpo: '<section class="wrap block"><h1>' + esc(tienda) + '</h1>' + (A.frase ? '<p class="lead">' + esc(A.frase) + '</p>' : '') + navCats +
      '<h2>Todos los productos <small>' + prods.length + ' productos</small></h2>' + grid(prods) + '</section>',
  })));
 
  // Productos
  prods.forEach(p => {
    const pr = precios(p);
    escribir('p/' + p.slug + '/index.html', armar(plantilla, Object.assign({}, comun, {
      baseHref: true, ogType: 'product', title: p.nombre + ' · ' + tienda,
      desc: corto((pr.desde ? 'Desde ' : '') + money(pr.min) + '. ' + (p.resumen || p.descripcion || ''), 160),
      canonical: base ? base + '/p/' + encodeURIComponent(p.slug) + '/' : '', image: https((p.fotos || [])[0]),
      schemas: [schemaProducto(p, base, tienda)], cuerpo: paginaProducto(p, base),
    })));
  });
 
  // Categorías
  cats.forEach(c => {
    const lc = prods.filter(p => p.categoria === c.nombre);
    escribir('c/' + c.slug + '/index.html', armar(plantilla, Object.assign({}, comun, {
      baseHref: true, title: c.nombre + ' · ' + tienda, desc: corto(c.nombre + ': ' + lc.map(p => p.nombre).join(', '), 160),
      canonical: base ? base + '/c/' + encodeURIComponent(c.slug) + '/' : '', image: https((lc[0] && lc[0].fotos || [])[0]),
      cuerpo: '<section class="wrap block"><nav class="crumbs"><a href="/">Inicio</a></nav><h1>' + esc(c.nombre) + '</h1>' + grid(lc) + '</section>',
    })));
  });
 
  // Para buscadores e IA
  const urls = [''].concat(cats.map(c => 'c/' + encodeURIComponent(c.slug) + '/'), prods.map(p => 'p/' + encodeURIComponent(p.slug) + '/'));
  if (base) escribir('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => '  <url><loc>' + esc(base + '/' + u) + '</loc></url>').join('\n') + '\n</urlset>\n');
  escribir('robots.txt', 'User-agent: *\nAllow: /\nDisallow: /admin.html\n' + (base ? 'Sitemap: ' + base + '/sitemap.xml\n' : ''));
  escribir('productos.json', JSON.stringify({ tienda, actualizado: d.actualizado, productos: prods.map(p => {
    const pr = precios(p);
    return { nombre: p.nombre, url: base + '/p/' + p.slug + '/', categoria: p.categoria, precio: pr.min, precio_desde: pr.desde, moneda: 'ARS',
      opciones: pr.os.map(o => o.price ? { nombre: o.label, precio: o.price } : { nombre: o.label }), disponibilidad: stockLabel(p.disponibilidad),
      resumen: p.resumen, descripcion: p.descripcion, fotos: (p.fotos || []).map(https).filter(Boolean) };
  }) }, null, 2));
  escribir('llms.txt', '# ' + tienda + '\n\n> ' + plano(A.frase || 'Productos impresos en 3D') + '\n\n' +
    [A.direccion && 'Zona: ' + plano(A.direccion), ig && 'Instagram: https://www.instagram.com/' + ig + '/', A.envios && 'Envíos: ' + plano(A.envios), A.pagos && 'Pagos: ' + plano(A.pagos),
      'Precios en pesos argentinos (ARS). Pedidos por mensaje de Instagram' + (A.whatsapp ? ' o WhatsApp' : '') + '.',
      'Datos completos en JSON: ' + base + '/productos.json'].filter(Boolean).join('\n') + '\n\n' +
    cats.map(c => '## ' + c.nombre + '\n\n' + prods.filter(p => p.categoria === c.nombre).map(p => {
      const pr = precios(p);
      return '- [' + p.nombre + '](' + base + '/p/' + p.slug + '/): ' + (pr.desde ? 'desde ' : '') + money(pr.min) + '. ' + corto(p.resumen || p.descripcion, 200);
    }).join('\n')).join('\n\n') + '\n');
 
  console.log('Tienda armada con ' + prods.length + ' productos y ' + cats.length + ' categorías' + (base ? ' (' + base + ')' : '') + '.');
})().catch(e => { console.error(e); process.exit(0); });
 