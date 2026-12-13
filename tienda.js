(function () {
  'use strict';
  var CFG = window.TIENDA_CONFIG || {};
  var API = String(CFG.API_URL || '').trim();
  var DEMO = !API;
  var CART_KEY = 'tienda3d_cart', DATA_KEY = 'tienda3d_datos';
  var D = null; // datos: {ajustes, categorias, productos}
  var app = document.getElementById('app');

  /* ---------- utilidades ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function money(n) {
    n = Number(n) || 0;
    var dec = Math.abs(n - Math.round(n)) > 0.001 ? 2 : 0;
    return '$' + n.toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function safeUrl(u) { u = String(u || ''); return /^(https:\/\/|data:image\/)/.test(u) ? u : ''; }
  function finalPrice(p) { return p.precio_oferta > 0 && p.precio_oferta < p.precio ? p.precio_oferta : p.precio; }
  // Opciones con precio propio: "Nombre | 3500" (también "Nombre $3.500")
  function parseNum(v) { v = String(v).replace(/[$\s]/g, ''); if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); return parseFloat(v) || 0; }
  function parseOpt(o) {
    var m = /^(.*?)\s*(?:\||\$)\s*\$?\s*([\d.,]+)\s*$/.exec(String(o));
    return m && m[1] && parseNum(m[2]) > 0 ? { label: m[1].trim(), price: parseNum(m[2]) } : { label: String(o).trim(), price: 0 };
  }
  function opts(p) { return (p.opciones || []).map(parseOpt); }
  function optPrice(p, label) { var o = opts(p).filter(function (x) { return x.label === label; })[0]; return o && o.price ? o.price : finalPrice(p); }
  function minPrice(p) { var ps = opts(p).filter(function (o) { return o.price; }).map(function (o) { return o.price; }); return ps.length ? Math.min.apply(null, ps.concat(ps.length === opts(p).length ? [] : [finalPrice(p)])) : 0; }
  function stockLabel(s) { return { disponible: 'Disponible', a_pedido: 'A pedido', agotado: 'Sin stock' }[s] || 'Disponible'; }
  function A(k) { return (D && D.ajustes && D.ajustes[k]) || ''; }
  function wa() { return String(A('whatsapp')).replace(/\D+/g, ''); }
  function waLink(t) { return 'https://wa.me/' + wa() + '?text=' + encodeURIComponent(t); }
  function igUser() {
    return String(A('instagram')).trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[\/?#].*$/, '').replace(/[^A-Za-z0-9._]/g, '');
  }
  function igLink() { return 'https://ig.me/m/' + igUser(); }
  // Canal por donde llegan pedidos y consultas: 'instagram' o 'whatsapp'
  function channel() {
    var pref = A('pedidos_por') === 'whatsapp' ? 'whatsapp' : 'instagram';
    if (pref === 'instagram' && igUser()) return 'instagram';
    if (wa()) return 'whatsapp';
    return igUser() ? 'instagram' : '';
  }
  function channelName() { return channel() === 'instagram' ? 'Instagram' : 'WhatsApp'; }
  // Atributos de un link de contacto. Instagram no permite precargar el mensaje: se copia al portapapeles.
  // Canales configurados (los dos pueden estar activos a la vez), el principal primero
  function channels() {
    var l = [];
    if (igUser()) l.push('instagram');
    if (wa()) l.push('whatsapp');
    if (A('pedidos_por') === 'whatsapp') l.reverse();
    return l;
  }
  function nameOf(via) { return via === 'instagram' ? 'Instagram' : 'WhatsApp'; }
  function contact(text, kind, productId, via) {
    var ig = (via || channel()) === 'instagram';
    // Instagram: no abrimos el chat directo. Primero copiamos el mensaje y mostramos la ventana con "Abrir Instagram".
    return { href: ig ? igLink() : waLink(text), target: ig ? null : '_blank', rel: 'noopener',
      'data-track': (ig ? 'instagram_' : 'whatsapp_') + kind, 'data-product': productId || null, 'data-copy': ig ? text : null };
  }
  function copyText(text) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
    } catch (e) {}
    try { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {}); ok = ok || !!navigator.clipboard; } catch (e) {}
    return ok;
  }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status' }); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 6000);
  }
  function catSlug(nombre) { var c = (D.categorias || []).filter(function (x) { return x.nombre === nombre; })[0]; return c ? c.slug : ''; }
  function image(src, alt, cls) {
    var u = safeUrl(src);
    if (!u) return h('span', { class: 'noimg' }, 'Sin foto');
    var im = h('img', { src: u, alt: alt || '', loading: 'lazy', referrerpolicy: 'no-referrer', class: cls });
    im.onerror = function () { im.replaceWith(h('span', { class: 'noimg' }, 'Sin foto')); };
    return im;
  }

  /* ---------- API ---------- */
  function send(body) {
    if (DEMO) return;
    try {
      fetch(API, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), keepalive: true });
    } catch (e) {}
  }
  function visitor() {
    var v = store('tienda3d_v');
    if (!v) { v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6); store('tienda3d_v', v); }
    return v;
  }
  var firstSource = (function () {
    var utm = (location.search.match(/[?&]utm_source=([^&]+)/) || [])[1];
    var s = (utm ? decodeURIComponent(utm) : document.referrer || '').toLowerCase();
    if (!s) return 'Directo';
    if (!utm) { try { if (new URL(document.referrer).host === location.host) return 'Interno'; } catch (e) {} }
    var map = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['fb.', 'Facebook'], ['whatsapp', 'WhatsApp'], ['wa.me', 'WhatsApp'],
      ['google', 'Google'], ['tiktok', 'TikTok'], ['mercadolibre', 'Mercado Libre'], ['youtube', 'YouTube']];
    for (var i = 0; i < map.length; i++) if (s.indexOf(map[i][0]) >= 0) return map[i][1];
    return 'Otros';
  })();
  var sourceUsed = false;
  function isAdmin() { return store('tienda3d_admin') === 1; }
  function track(seccion, productoId) {
    if (isAdmin() || /bot|crawl|spider|headless/i.test(navigator.userAgent)) return;
    send({ action: 'track', seccion: seccion, producto_id: productoId || '', visitante: visitor(),
      origen: sourceUsed ? 'Interno' : firstSource, dispositivo: /mobile|android|iphone|ipad/i.test(navigator.userAgent) ? 'Celular' : 'Computadora' });
    sourceUsed = true;
  }
  function event(tipo, data) {
    if (isAdmin()) return;
    send(Object.assign({ action: 'event', tipo: tipo, visitante: visitor() }, data || {}));
  }

  function loadData() {
    if (DEMO) { D = window.DEMO_DATA; document.getElementById('demoBar').hidden = false; return Promise.resolve(); }
    var cached = store(DATA_KEY);
    // Productos que vienen escritos en la página (versión publicada en Vercel): se muestran al instante
    var snap = window.TIENDA_DATOS;
    if (snap && snap.productos && (!cached || String(snap.actualizado || '') > String(cached.actualizado || ''))) cached = snap;
    var fresh = fetch(API + '?action=data&t=' + Date.now()).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) throw new Error(d.error);
      var changed = JSON.stringify(d.productos) + JSON.stringify(d.ajustes) !== (cached ? JSON.stringify(cached.productos) + JSON.stringify(cached.ajustes) : '');
      store(DATA_KEY, d);
      if (D && changed) { D = d; chrome(); route(true); }
      D = d;
    });
    if (cached) { D = cached; fresh.catch(function () {}); return Promise.resolve(); }
    return fresh;
  }

  /* ---------- carrito ---------- */
  function cart() { return store(CART_KEY) || []; }
  function saveCart(c) { store(CART_KEY, c); updateCount(); }
  function updateCount() {
    var n = cart().reduce(function (s, i) { return s + i.qty; }, 0);
    document.querySelectorAll('.cart-count').forEach(function (el) { el.textContent = n; el.hidden = n === 0; });
  }

  /* ---------- partes comunes ---------- */
  function chrome() {
    var color = /^#[0-9a-fA-F]{6}$/.test(A('color')) ? A('color') : '#e4572e';
    document.getElementById('accentStyle').textContent = ':root{--accent:' + color + '}';
    document.getElementById('brandName').textContent = A('nombre_tienda');
    var brand = document.getElementById('brand');
    var mark = brand.firstElementChild;
    if (safeUrl(A('logo'))) { var im = h('img', { src: safeUrl(A('logo')), alt: '', referrerpolicy: 'no-referrer' }); mark.replaceWith(im); }
    var an = document.getElementById('announce');
    an.textContent = A('aviso'); an.hidden = !A('aviso');

    var waF = document.getElementById('waFloat');
    if (channel()) {
      // Botón flotante de Instagram: abre el perfil (no la mensajería)
      var at = channel() === 'instagram'
        ? { href: 'https://www.instagram.com/' + igUser() + '/', target: '_blank', rel: 'noopener', 'data-track': 'instagram_consulta' }
        : contact('¡Hola! Vi la tienda y quería hacer una consulta.', 'consulta');
      Object.keys(at).forEach(function (k) { if (at[k] != null) waF.setAttribute(k, at[k]); });
      waF.setAttribute('aria-label', channel() === 'instagram' ? 'Ver nuestro Instagram' : 'Escribinos por ' + channelName());
      if (channel() === 'instagram') {
        waF.classList.add('ig');
        waF.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';
      }
      waF.hidden = false;
    }

    var foot = document.getElementById('foot');
    foot.textContent = '';
    var social = h('div', { class: 'social' },
      A('instagram') && h('a', { href: 'https://instagram.com/' + encodeURIComponent(A('instagram').replace(/^@/, '')), target: '_blank', rel: 'noopener' }, 'Instagram'),
      A('facebook') && h('a', { href: /^https:\/\//.test(A('facebook')) ? A('facebook') : 'https://facebook.com/' + encodeURIComponent(A('facebook')), target: '_blank', rel: 'noopener' }, 'Facebook'),
      wa() && h('a', { href: waLink('¡Hola! Quería hacer una consulta.'), target: '_blank', rel: 'noopener', 'data-track': 'whatsapp_consulta' }, 'WhatsApp'));
    if (A('instagram')) social.querySelector('a').setAttribute('data-track', 'instagram_consulta');
    var lines = function (t) { return String(t).split('\n').map(function (l, i) { return [i ? h('br') : null, l]; }); };
    add(foot, h('div', { class: 'wrap foot-grid' },
      h('div', null, h('h4', null, A('nombre_tienda')), h('p', null, A('frase')), social),
      (A('horarios') || A('direccion')) && h('div', null, h('h4', null, 'Dónde y cuándo'), A('direccion') && h('p', null, A('direccion')), A('horarios') && h('p', null, lines(A('horarios')))),
      h('div', null, h('h4', null, 'Envíos y pagos'), A('envios') && h('p', null, lines(A('envios'))), A('pagos') && h('p', null, lines(A('pagos'))))));
    add(foot, h('div', { class: 'wrap foot-bottom' }, '© ' + new Date().getFullYear() + ' ' + A('nombre_tienda')));
  }

  function cats(active) {
    var nav = document.getElementById('cats');
    nav.textContent = '';
    add(nav, h('a', { href: '#/', class: active ? '' : 'on' }, 'Todo'));
    (D.categorias || []).forEach(function (c) { add(nav, h('a', { href: '#/c/' + c.slug, class: active === c.slug ? 'on' : '' }, c.nombre)); });
  }

  function card(p) {
    var fp = finalPrice(p), sale = fp < p.precio;
    var url = '#/p/' + encodeURIComponent(p.slug);
    return h('article', { class: 'card' },
      h('a', { href: url, class: 'card-img' }, image(p.fotos[0], p.nombre),
        h('span', { class: 'badges' },
          sale && h('span', { class: 'badge sale' }, '-' + Math.round(100 - fp * 100 / p.precio) + '%'),
          p.destacado && h('span', { class: 'badge feat' }, 'Destacado'),
          p.disponibilidad !== 'disponible' && h('span', { class: 'badge stock-' + p.disponibilidad }, stockLabel(p.disponibilidad)))),
      h('div', { class: 'card-body' },
        p.categoria && h('span', { class: 'card-cat' }, p.categoria),
        h('h3', null, h('a', { href: url }, p.nombre)),
        minPrice(p) ? h('div', { class: 'price' }, h('small', null, 'Desde'), h('strong', null, money(minPrice(p))), p.unidad && h('small', null, '/ ' + p.unidad))
          : h('div', { class: 'price' }, h('strong', null, money(fp)), sale && h('s', null, money(p.precio)), p.unidad && h('small', null, '/ ' + p.unidad))));
  }
  function grid(list) { return h('div', { class: 'grid' }, list.map(card)); }

  /* ---------- páginas ---------- */
  function pageHome() {
    cats('');
    document.title = A('nombre_tienda');
    var prods = D.productos || [];
    var feat = prods.filter(function (p) { return p.destacado; }).slice(0, 8);
    add(app, h('section', { class: 'hero' }, h('div', { class: 'wrap hero-in' },
      h('div', null,
        h('p', { class: 'eyebrow' }, 'Impresión 3D hecha a mano'),
        h('h1', null, A('nombre_tienda')),
        h('p', { class: 'lead' }, A('frase')),
        h('div', { class: 'hero-cta' },
          h('a', { class: 'btn', href: '#productos', onclick: function (e) { e.preventDefault(); document.getElementById('productos').scrollIntoView({ behavior: 'smooth' }); } }, 'Ver productos'),
          channel() && h('a', Object.assign({ class: 'btn ghost' }, contact('¡Hola! Quería hacer una consulta.', 'consulta')), 'Escribinos'))),
      h('ul', { class: 'perks' },
        A('envios') && h('li', null, h('b', null, 'Envíos'), h('span', null, A('envios'))),
        A('pagos') && h('li', null, h('b', null, 'Pagos'), h('span', null, A('pagos'))),
        h('li', null, h('b', null, 'A medida'), h('span', null, 'Elegí color, tamaño o nombre y lo imprimimos para vos.'))))));
    if (feat.length) add(app, h('section', { class: 'wrap block' }, h('h2', null, 'Destacados'), grid(feat)));
    add(app, h('section', { class: 'wrap block', id: 'productos' },
      h('h2', null, 'Todos los productos', h('small', null, prods.length + (prods.length === 1 ? ' producto' : ' productos'))),
      prods.length ? grid(prods) : h('div', { class: 'empty' }, 'Todavía no hay productos cargados.')));
    if (A('encargo_titulo')) add(app, h('section', { class: 'wrap' }, h('div', { class: 'custom' },
      h('div', null, h('h2', null, A('encargo_titulo')), h('p', null, A('encargo_texto'))),
      channel() && h('a', Object.assign({ class: 'btn light' }, contact('¡Hola! Quiero pedir un presupuesto para una impresión a medida.', 'presupuesto')), 'Pedir presupuesto'))));
    track('inicio');
  }

  function pageList(title, list, active, seccion) {
    cats(active);
    document.title = title + ' · ' + A('nombre_tienda');
    add(app, h('section', { class: 'wrap block', id: 'productos' },
      h('h2', null, title, h('small', null, list.length + (list.length === 1 ? ' producto' : ' productos'))),
      list.length ? grid(list) : h('div', { class: 'empty' }, 'No encontramos productos. ', h('a', { href: '#/' }, 'Ver todo'))));
    track(seccion);
  }

  function pageProduct(slug) {
    var p = (D.productos || []).filter(function (x) { return x.slug === slug; })[0];
    if (!p) { cats(''); add(app, h('section', { class: 'wrap block' }, h('div', { class: 'empty' }, 'Este producto no existe o ya no está disponible. ', h('a', { href: '#/' }, 'Volver a la tienda')))); return; }
    var cs = catSlug(p.categoria);
    cats(cs);
    document.title = p.nombre + ' · ' + A('nombre_tienda');
    var fp = finalPrice(p), sale = fp < p.precio;
    var main = h('div', { class: 'gallery-main' }, image(p.fotos[0], p.nombre));
    var thumbs = p.fotos.length > 1 && h('div', { class: 'thumbs' }, p.fotos.map(function (f, i) {
      var b = h('button', { type: 'button', class: i ? '' : 'on', 'aria-label': 'Ver foto ' + (i + 1) }, image(f, ''));
      b.onclick = function () {
        main.textContent = ''; add(main, image(f, p.nombre));
        thumbs.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
      };
      return b;
    }));
    var qty = h('input', { type: 'number', name: 'qty', value: '1', min: '1', max: '999', 'aria-label': 'Cantidad' });
    var opt = p.opciones.length && h('select', { name: 'option', required: true },
      h('option', { value: '' }, 'Elegí una opción'), opts(p).map(function (o) { return h('option', { value: o.label }, o.label + (o.price ? ' — ' + money(o.price) : '')); }));
    var priceStrong = h('strong', null, minPrice(p) ? money(minPrice(p)) : money(fp));
    var priceBox = h('div', { class: 'price big' }, minPrice(p) > 0 && h('small', { class: 'from' }, 'Desde'), priceStrong, !minPrice(p) && sale && h('s', null, money(p.precio)), p.unidad && h('small', null, '/ ' + p.unidad));
    if (opt && minPrice(p)) opt.addEventListener('change', function () {
      var fr = priceBox.querySelector('.from'); if (fr) fr.hidden = !!opt.value;
      priceStrong.textContent = money(opt.value ? optPrice(p, opt.value) : minPrice(p));
    });
    var added = h('p', { class: 'added', hidden: true }, '¡Agregado! ', h('a', { href: '#/pedido' }, 'Ver mi pedido'));
    var agotado = p.disponibilidad === 'agotado';
    var url = /^https?:$/.test(location.protocol) && window.TIENDA_DATOS
      ? location.origin + '/p/' + encodeURIComponent(p.slug) + '/'
      : location.href.split('#')[0] + '#/p/' + encodeURIComponent(p.slug);
    var form = h('form', { class: 'buy' },
      opt && h('label', null, 'Opción', opt),
      h('div', { class: 'buy-row' },
        h('div', { class: 'qty' },
          h('button', { type: 'button', 'aria-label': 'Menos', onclick: function () { qty.value = Math.max(1, (+qty.value || 1) - 1); } }, '−'), qty,
          h('button', { type: 'button', 'aria-label': 'Más', onclick: function () { qty.value = (+qty.value || 1) + 1; } }, '+')),
        h('button', { class: 'btn', type: 'submit', disabled: agotado }, agotado ? 'Sin stock' : 'Agregar al pedido')),
      channels().map(function (via) {
        return h('a', Object.assign({ class: 'btn ghost wide' }, contact('¡Hola! Me interesa este producto: ' + p.nombre + ' (' + money(fp) + ')\n' + url, 'producto', p.id, via)), 'Consultar por ' + nameOf(via));
      }),
      added);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = Math.max(1, +qty.value || 1), o = opt ? opt.value : '';
      var c = cart();
      var f = c.filter(function (i) { return i.id === p.id && i.option === o; })[0];
      var pr = o ? optPrice(p, o) : fp;
      if (f) f.qty += q; else c.push({ id: p.id, slug: p.slug, name: p.nombre, price: pr, unit: p.unidad, img: p.fotos[0] || '', option: o, qty: q });
      saveCart(c);
      event('agregar', { producto_id: p.id, valor: q * pr });
      added.hidden = false;
    });
    add(app, h('section', { class: 'wrap block product' },
      h('nav', { class: 'crumbs' }, h('a', { href: '#/' }, 'Inicio'), cs && [' / ', h('a', { href: '#/c/' + cs }, p.categoria)]),
      h('div', { class: 'product-grid' },
        h('div', { class: 'gallery' }, main, thumbs),
        h('div', { class: 'info' },
          p.categoria && h('span', { class: 'card-cat' }, p.categoria),
          h('h1', null, p.nombre),
          priceBox,
          h('p', { class: 'stock stock-' + p.disponibilidad }, stockLabel(p.disponibilidad) + (p.disponibilidad === 'a_pedido' ? ' · se imprime cuando lo pedís' : '')),
          p.resumen && h('p', { class: 'short' }, p.resumen),
          form,
          p.descripcion && h('div', { class: 'desc' }, h('h2', null, 'Descripción'),
            h('p', null, p.descripcion.split('\n').map(function (l, i) { return [i ? h('br') : null, l]; })))))));
    var rel = (D.productos || []).filter(function (x) { return x.categoria === p.categoria && x.id !== p.id; }).slice(0, 4);
    if (rel.length) add(app, h('section', { class: 'wrap block' }, h('h2', null, 'También te puede gustar'), grid(rel)));
    track('producto', p.id);
  }

  function pageCart() {
    cats('');
    document.title = 'Mi pedido · ' + A('nombre_tienda');
    var list = h('ul', { class: 'cart-list' });
    var totalEl = h('strong', null, '$0');
    var empty = h('div', { class: 'empty' }, 'Tu pedido está vacío. ', h('a', { href: '#/' }, 'Ver productos'));
    var f = {
      name: h('input', { name: 'name', required: true, autocomplete: 'name' }),
      delivery: h('select', { name: 'delivery' }, h('option', null, 'Envío a domicilio'), h('option', null, 'Retiro en persona')),
      address: h('input', { name: 'address', autocomplete: 'street-address' }),
      notes: h('textarea', { name: 'notes', rows: '3' })
    };
    var form = h('form', { class: 'checkout' },
      h('h2', null, 'Enviar pedido'),
      h('p', { class: 'muted' }, channels().length > 1
        ? 'Elegí por dónde mandarnos el pedido. Lo armamos con todo el detalle y coordinamos pago y entrega por ahí.'
        : channel() === 'instagram'
          ? 'Armamos el mensaje con tu pedido y lo copiamos. Después abrís el chat de Instagram, lo pegás y lo enviás.'
          : 'Te llega a WhatsApp con el detalle armado. Coordinamos pago y entrega por ahí.'),
      h('label', null, 'Tu nombre', f.name), h('label', null, 'Entrega', f.delivery),
      h('label', null, 'Localidad / dirección (si es envío)', f.address),
      h('label', null, 'Comentarios (colores, nombres, fecha)', f.notes),
      h('div', { class: 'total' }, h('span', null, 'Total'), totalEl),
      h('p', { class: 'muted small' }, 'El envío se cotiza aparte.'),
      channels().length ? h('div', { class: 'send-btns' }, channels().map(function (via, i) {
        return h('button', { class: 'btn wide' + (i ? ' ghost' : '') + (via === 'whatsapp' ? ' wa' : ' ig'), type: 'submit', 'data-via': via }, 'Enviar pedido por ' + nameOf(via));
      })) : h('p', { class: 'warn' }, 'La tienda todavía no configuró su Instagram o WhatsApp.'));
    var box = h('div', { class: 'order-grid' }, h('div', null, list), form);
    add(app, h('section', { class: 'wrap block order' }, h('h1', null, 'Mi pedido'), empty, box));

    // precios actualizados desde la planilla
    var byId = {}; (D.productos || []).forEach(function (p) { byId[p.id] = p; });
    saveCart(cart().filter(function (i) { return byId[i.id] && byId[i.id].disponibilidad !== 'agotado'; })
      .map(function (i) { var p = byId[i.id]; i.price = i.option ? optPrice(p, i.option) : finalPrice(p); i.name = p.nombre; return i; }));

    function render() {
      var c = cart(), total = 0;
      empty.hidden = c.length > 0; box.hidden = c.length === 0;
      list.textContent = '';
      c.forEach(function (it, idx) {
        total += it.price * it.qty;
        var upd = function (fn) { return function () { var cc = cart(); fn(cc); saveCart(cc); render(); }; };
        add(list, h('li', null,
          image(it.img, ''),
          h('div', null, h('a', { href: '#/p/' + encodeURIComponent(it.slug) }, it.name), it.option && h('small', null, it.option), h('small', null, money(it.price) + (it.unit ? ' / ' + it.unit : ''))),
          h('div', { class: 'qty' },
            h('button', { type: 'button', 'aria-label': 'Menos', onclick: upd(function (cc) { cc[idx].qty--; if (cc[idx].qty < 1) cc.splice(idx, 1); }) }, '−'),
            h('span', null, it.qty),
            h('button', { type: 'button', 'aria-label': 'Más', onclick: upd(function (cc) { cc[idx].qty++; }) }, '+')),
          h('strong', null, money(it.price * it.qty)),
          h('button', { type: 'button', class: 'del', 'aria-label': 'Quitar', onclick: upd(function (cc) { cc.splice(idx, 1); }) }, '×')));
      });
      totalEl.textContent = money(total);
      return total;
    }
    render();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = cart(); if (!c.length || !channels().length) return;
      var via = (e.submitter && e.submitter.getAttribute('data-via')) || channels()[0];
      var total = 0, lines = ['¡Hola! Quiero hacer este pedido en ' + A('nombre_tienda') + ':', ''];
      c.forEach(function (i) { total += i.price * i.qty; lines.push('• ' + i.qty + ' x ' + i.name + (i.option ? ' (' + i.option + ')' : '') + ' — ' + money(i.price * i.qty)); });
      lines.push('', 'Total: ' + money(total), '', 'Nombre: ' + f.name.value, 'Entrega: ' + f.delivery.value);
      if (f.address.value) lines.push('Dirección: ' + f.address.value);
      if (f.notes.value) lines.push('Comentarios: ' + f.notes.value);
      var text = lines.join('\n');
      event('pedido_enviado', { valor: total, detalle: text });
      if (via === 'instagram') {
        copyText(text);
        showIgOrder(text, 'instagram', 'pedido');
      } else {
        window.open(waLink(text), '_blank', 'noopener');
        showIgOrder(text, 'whatsapp', 'pedido');
      }
      // El pedido ya salió: vaciamos el carrito (el texto queda en la ventana por si hace falta)
      saveCart([]); f.notes.value = ''; render();
      empty.textContent = '';
      add(empty, ['¡Gracias por tu pedido! Te respondemos por ' + nameOf(via) + '. ', h('a', { href: '#/' }, 'Seguir mirando productos')]);
    });
    track('pedido');
  }

  // Ventana con el pedido copiado, por si el portapapeles falla o la persona cerró Instagram
  function showIgOrder(text, via, kind) {
    var ig = via !== 'whatsapp', pedido = kind === 'pedido';
    var old = document.getElementById('igModal'); if (old) old.remove();
    var ta = h('textarea', { readonly: true, rows: '8' }); ta.value = text;
    var copied = h('span', { class: 'muted small' });
    var close = function () { m.remove(); };
    var m = h('div', { id: 'igModal', class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'igTitle', onclick: function (e) { if (e.target === m) close(); } },
      h('div', { class: 'modal-box' },
        h('h2', { id: 'igTitle' }, ig ? (pedido ? '¡Tu pedido está copiado!' : '¡Tu mensaje está copiado!') : '¡Tu pedido está listo!'),
        ig ? h('ol', { class: 'steps' },
          h('li', null, 'Ya copiamos ', pedido ? 'tu pedido' : 'tu mensaje', '. Lo ves abajo.'),
          h('li', null, 'Tocá ', h('b', null, 'Abrir Instagram'), ': se abre el chat con ', h('b', null, '@' + igUser()), '.'),
          h('li', null, 'Mantené apretado en el cuadro de mensaje, tocá ', h('b', null, 'Pegar'), ' y envialo.'))
        : h('ol', { class: 'steps' },
          h('li', null, 'Se abrió WhatsApp con tu pedido ya escrito.'),
          h('li', null, 'Tocá ', h('b', null, 'Enviar'), ' y te respondemos por ahí para coordinar pago y entrega.')),
        pedido && h('p', { class: 'muted small' }, ig ? 'Tu carrito quedó vacío, pero el pedido sigue acá por si lo necesitás.' : 'Tu carrito quedó vacío. Si no se abrió el chat, usá los botones de abajo: el pedido sigue acá.'),
        ta,
        h('div', { class: 'modal-actions' },
          h('button', { type: 'button', class: 'btn ghost', onclick: function () { copyText(text); ta.select(); copied.textContent = 'Copiado ✔'; } }, 'Copiar de nuevo'),
          h('a', { class: 'btn', href: ig ? igLink() : waLink(text), target: '_blank', rel: 'noopener', onclick: function () { if (ig) copyText(text); } }, ig ? 'Abrir Instagram' : 'Abrir WhatsApp')),
        copied,
        h('button', { type: 'button', class: 'modal-close', 'aria-label': 'Cerrar', onclick: close }, '×')));
    document.body.appendChild(m);
  }

  /* ---------- router ---------- */
  function route(keepScroll) {
    if (!D) return;
    var openModal = document.getElementById('igModal'); if (openModal) openModal.remove();
    var hash = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    var parts = hash.split('/');
    var y = window.scrollY;
    app.textContent = '';
    var q = document.getElementById('q');
    if (parts[0] !== 'buscar') q.value = '';
    if (parts[0] === 'p' && parts[1]) pageProduct(parts[1]);
    else if (parts[0] === 'c' && parts[1]) {
      var c = (D.categorias || []).filter(function (x) { return x.slug === parts[1]; })[0];
      pageList(c ? c.nombre : 'Categoría', (D.productos || []).filter(function (p) { return c && p.categoria === c.nombre; }), parts[1], 'Categoría: ' + (c ? c.nombre : parts[1]));
    } else if (parts[0] === 'buscar') {
      var term = parts.slice(1).join('/'); q.value = term;
      var t = term.toLowerCase();
      pageList('Resultados para “' + term + '”', (D.productos || []).filter(function (p) {
        return (p.nombre + ' ' + p.resumen + ' ' + p.descripcion + ' ' + p.categoria).toLowerCase().indexOf(t) >= 0;
      }), '', 'Búsquedas');
    } else if (parts[0] === 'pedido') pageCart();
    else pageHome();
    window.scrollTo(0, keepScroll ? y : 0);
  }

  document.getElementById('searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = document.getElementById('q').value.trim();
    location.hash = v ? '#/buscar/' + encodeURIComponent(v) : '#/';
  });
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest('[data-track]');
    if (a) event(a.getAttribute('data-track'), { producto_id: a.getAttribute('data-product') || '' });
    var cp = ev.target.closest('[data-copy]');
    if (cp) { ev.preventDefault(); copyText(cp.getAttribute('data-copy')); showIgOrder(cp.getAttribute('data-copy'), 'instagram', 'consulta'); }
  });
  window.addEventListener('hashchange', function () { route(false); });
  // Páginas fijas de producto o categoría (/p/nombre/ o /c/nombre/): pasar a la tienda normal
  var pm = /^\/(p|c)\/([^\/]+)\/?$/.exec(location.pathname);
  if (pm && !location.hash && history.replaceState) history.replaceState(null, '', '/#/' + pm[1] + '/' + pm[2]);
  updateCount();
  loadData().then(function () { chrome(); route(false); }).catch(function (err) {
    app.textContent = '';
    add(app, h('div', { class: 'wrap block' }, h('div', { class: 'empty' },
      'No pudimos cargar los productos. Revisá la conexión y recargá la página.', h('br'), h('small', null, String(err && err.message || err)))));
  });
})();
