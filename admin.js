(function () {
  'use strict';
  var API = String((window.TIENDA_CONFIG || {}).API_URL || '').trim();
  var main = document.getElementById('main');
  var PASS = null, DATA = null;
  try { PASS = sessionStorage.getItem('tienda3d_pass') || localStorage.getItem('tienda3d_pass_recordada'); } catch (e) {}

  /* ---------- utilidades ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) el.value = v;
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
  function money(n) { n = Number(n) || 0; var d = Math.abs(n - Math.round(n)) > 0.001 ? 2 : 0; return '$' + n.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function nf(n) { return (Number(n) || 0).toLocaleString('es-AR'); }
  function safeUrl(u) { return /^https:\/\//.test(String(u || '')) ? u : ''; }
  function stockLabel(s) { return { disponible: 'Disponible', a_pedido: 'A pedido', agotado: 'Sin stock' }[s] || 'Disponible'; }
  function img(u, cls) { return safeUrl(u) ? h('img', { src: u, alt: '', referrerpolicy: 'no-referrer', class: cls, loading: 'lazy' }) : h('span', null, 'Sin foto'); }
  function clear() { main.textContent = ''; }
  function flash(msg, err) {
    var old = document.querySelector('.flash'); if (old) old.remove();
    var f = h('div', { class: 'flash' + (err ? ' err' : '') }, msg);
    main.prepend(f); window.scrollTo(0, 0);
    if (!err) setTimeout(function () { f.remove(); }, 5000);
  }
  function loading(text) { clear(); add(main, h('div', { class: 'empty' }, text || 'Cargando…')); }
  function busy(btn, on, text) { if (!btn) return; if (on) { btn.dataset.t = btn.textContent; btn.textContent = text || 'Guardando…'; btn.disabled = true; } else { btn.textContent = btn.dataset.t; btn.disabled = false; } }

  function api(action, data) {
    return fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action, password: PASS }, data || {}))
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (r && r.error) {
        if (r.error === 'Clave incorrecta' && action !== 'login') { logout(); }
        throw new Error(r.error);
      }
      return r;
    });
  }
  function load(force) {
    if (DATA && !force) return Promise.resolve(DATA);
    return api('admin').then(function (d) { DATA = d; document.getElementById('storeName').textContent = d.ajustes.nombre_tienda || 'Tienda'; return d; });
  }
  function fail(err) { flash('Error: ' + (err && err.message || err), true); }

  /* ---------- login ---------- */
  function loginView() {
    document.getElementById('bar').hidden = true;
    clear();
    if (!API) {
      add(main, h('div', { class: 'login' }, h('div', { class: 'panel' },
        h('h1', null, 'Falta conectar tu Google Sheet'),
        h('p', { class: 'muted' }, 'Seguí los pasos del archivo LEEME para crear el Apps Script y pegá su URL en config.js. Después volvé a abrir esta página.'))));
      return;
    }
    var pass = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
    var err = h('p', { class: 'error', hidden: true });
    var btn = h('button', { class: 'btn' }, 'Ingresar');
    var rec = h('input', { type: 'checkbox' });
    var form = h('form', { class: 'panel' }, h('h1', null, 'Panel de la tienda'),
      h('label', null, 'Contraseña', pass),
      h('label', { class: 'check' }, rec, ' Recordarme en este dispositivo'), err, btn);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      PASS = pass.value; busy(btn, true, 'Ingresando…'); err.hidden = true;
      api('login').then(function () {
        try { sessionStorage.setItem('tienda3d_pass', PASS); localStorage.setItem('tienda3d_admin', '1'); if (rec.checked) localStorage.setItem('tienda3d_pass_recordada', PASS); } catch (e) {}
        route();
      }).catch(function (e) { PASS = null; err.textContent = e.message; err.hidden = false; busy(btn, false); });
    });
    add(main, h('div', { class: 'login' }, form));
    pass.focus();
  }
  function logout() {
    PASS = null; DATA = null;
    try { sessionStorage.removeItem('tienda3d_pass'); localStorage.removeItem('tienda3d_pass_recordada'); } catch (e) {}
    location.hash = ''; loginView();
  }
  document.getElementById('logout').addEventListener('click', function (e) { e.preventDefault(); logout(); });

  /* ---------- estadísticas ---------- */
  var statsDays = 30;
  function statsView() {
    loading('Calculando estadísticas…');
    api('estadisticas', { dias: statsDays }).then(function (s) {
      clear();
      var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Período' }, [7, 30, 90].map(function (d) {
        return h('a', { href: '#estadisticas', class: d === statsDays ? 'on' : '', onclick: function (e) { e.preventDefault(); statsDays = d; statsView(); } }, d + ' días');
      }));
      add(main, h('div', { class: 'head' }, h('h1', null, 'Estadísticas'), seg));
      function delta(now, prev) {
        if (!prev) return now ? h('span', { class: 'delta up' }, 'nuevo') : null;
        var p = Math.round((now - prev) * 100 / prev);
        return h('span', { class: 'delta ' + (p >= 0 ? 'up' : 'down') }, (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '%');
      }
      function kpi(label, val, sub, d) { return h('div', { class: 'kpi' }, h('span', null, label), h('b', null, val), d, h('small', null, sub)); }
      add(main, h('section', { class: 'kpis' },
        kpi('Visitantes', nf(s.visitantes), 'personas distintas', delta(s.visitantes, s.visitantes_prev)),
        kpi('Páginas vistas', nf(s.vistas), nf(s.vistas_producto) + ' en fichas de producto', delta(s.vistas, s.vistas_prev)),
        kpi('Hoy', nf(s.hoy_visitantes), nf(s.hoy_vistas) + ' páginas vistas'),
        kpi('Consultas', nf(s.clics_whatsapp), 'clics para escribirte'),
        kpi('Pedidos enviados', nf(s.pedidos), money(s.pedidos_total) + ' en total')));
      add(main, h('section', { class: 'panel' }, h('h2', null, 'Visitantes por día'), chart(s.serie)));

      var tmax = s.top.length ? s.top[0].vistas : 1;
      var topPanel = h('section', { class: 'panel' }, h('h2', null, 'Productos más vistos'),
        s.top.length ? h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, h('th', null, 'Producto'), h('th', { class: 'r' }, 'Vistas'), h('th', { class: 'r' }, 'Personas'), h('th', { class: 'r', title: 'Veces que lo agregaron al pedido' }, 'Al pedido'), h('th', { class: 'r', title: 'Consultas por Instagram o WhatsApp desde la ficha' }, 'Consultas'))),
          h('tbody', null, s.top.map(function (t) {
            return h('tr', null,
              h('td', null, h('div', { class: 'pcell' }, safeUrl(t.foto) && img(t.foto), h('a', { href: '#producto/' + encodeURIComponent(t.id) }, t.nombre)),
                h('div', { class: 'meter' }, h('i', { style: 'width:' + Math.round(t.vistas * 100 / tmax) + '%' }))),
              h('td', { class: 'r' }, nf(t.vistas)), h('td', { class: 'r' }, nf(t.personas)), h('td', { class: 'r' }, nf(t.agregados)), h('td', { class: 'r' }, nf(t.whatsapp)));
          }))) : h('p', { class: 'muted' }, 'Todavía no hay visitas a productos en este período.'));
      function meters(list) {
        var list2 = list.filter(function (x) { return x.nombre !== 'Interno'; });
        var tot = list2.reduce(function (a, x) { return a + x.n; }, 0) || 1;
        return list2.length ? list2.map(function (x) {
          var pct = Math.round(x.n * 100 / tot);
          return h('div', { class: 'row-meter' }, h('span', null, x.nombre), h('div', { class: 'meter' }, h('i', { style: 'width:' + pct + '%' })), h('b', null, pct + '%'));
        }) : h('p', { class: 'muted' }, 'Sin datos todavía.');
      }
      var base = location.href.replace(/admin\.html.*$/, '');
      add(main, h('div', { class: 'two' }, topPanel, h('div', { class: 'stack' },
        h('section', { class: 'panel' }, h('h2', null, 'De dónde llegan'), meters(s.origenes),
          h('p', { class: 'muted small' }, 'Tip: en Instagram usá el link ', h('code', null, base + '?utm_source=instagram'), ' para medirlo mejor.')),
        h('section', { class: 'panel' }, h('h2', null, 'Dispositivo'), meters(s.dispositivos)),
        h('section', { class: 'panel' }, h('h2', null, 'Secciones más visitadas'), s.secciones.length ? s.secciones.map(function (x) {
          var label = { inicio: 'Inicio', producto: 'Fichas de producto', pedido: 'Carrito / pedido' }[x.nombre] || x.nombre;
          return h('div', { class: 'row-simple' }, h('span', null, label), h('b', null, nf(x.n)));
        }) : h('p', { class: 'muted' }, 'Sin datos todavía.')))));
      add(main, h('section', { class: 'panel' }, h('h2', null, 'Últimos pedidos enviados'),
        h('p', { class: 'muted small' }, 'Es lo que el cliente armó en el carrito antes de abrir el chat. Confirmá siempre en Instagram o WhatsApp si te llegó.'),
        s.ultimos_pedidos.length ? h('div', { class: 'orders' }, s.ultimos_pedidos.map(function (o) {
          var d = new Date(o.fecha);
          return h('details', null, h('summary', null, h('span', null, d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })), h('b', null, money(o.valor))), h('pre', null, o.detalle));
        })) : h('p', { class: 'muted' }, 'Todavía no hay pedidos.')));
      add(main, h('p', { class: 'muted small center' }, 'Tus propias visitas desde este navegador no se cuentan. Los datos completos están en las pestañas "Visitas" y "Eventos" de tu Google Sheet.'));
    }).catch(fail);
  }

  function chart(serie) {
    var NS = 'http://www.w3.org/2000/svg';
    function s(tag, attrs) { var el = document.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); }); return el; }
    var W = 1000, H = 220, padB = 24, n = serie.length, gap = n > 40 ? 2 : 4, bw = (W - gap * (n - 1)) / n;
    var max = Math.max.apply(null, serie.map(function (d) { return d.visitantes; }).concat([1]));
    var top = Math.max(2, Math.ceil(max / 2) * 2);
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Visitantes por día' });
    for (var g = 0; g <= 2; g++) { var y = (H - padB) - (H - padB - 8) * g / 2; svg.appendChild(s('line', { x1: 0, x2: W, y1: y, y2: y, class: 'grid-l' })); }
    var wrap = h('div', { class: 'chart' });
    var tip = h('div', { class: 'tip-box', hidden: true });
    var meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    function label(d) { var p = d.split('-'); return +p[2] + ' ' + meses[+p[1] - 1]; }
    serie.forEach(function (d, i) {
      var hh = (H - padB - 8) * d.visitantes / top, x = i * (bw + gap), y = H - padB - hh, r = Math.min(4, bw / 2, hh);
      var grp = s('g', { class: 'col' });
      grp.appendChild(s('rect', { x: x, y: 0, width: bw + gap, height: H - padB, class: 'hit' }));
      var fill = null;
      if (hh > 0) { fill = s('path', { class: 'fill', d: 'M' + x + ',' + (H - padB) + ' V' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' H' + (x + bw - r) + ' Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + ' V' + (H - padB) + ' Z' }); grp.appendChild(fill); }
      grp.addEventListener('mouseenter', function () {
        tip.textContent = ''; add(tip, [h('b', null, label(d.dia)), d.visitantes + ' visitantes · ' + d.visitas + ' páginas']);
        var rr = grp.getBoundingClientRect(), c = wrap.getBoundingClientRect();
        tip.style.left = (rr.left - c.left + rr.width / 2) + 'px';
        tip.style.top = ((fill ? fill.getBoundingClientRect().top : rr.bottom - 20) - c.top) + 'px';
        tip.hidden = false;
      });
      grp.addEventListener('mouseleave', function () { tip.hidden = true; });
      svg.appendChild(grp);
    });
    add(wrap, [svg, h('div', { class: 'y-labels' }, h('span', null, top), h('span', null, top / 2), h('span', null, '0')),
      h('div', { class: 'x-labels' }, h('span', null, serie.length ? label(serie[0].dia) : ''), h('span', null, 'Hoy')), tip]);
    return wrap;
  }


  /* ---------- pedidos y ganancias ---------- */
  var VENTAS = null, MES = null, FILTRO = '';
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var ESTADOS = [['solicitado', 'Solicitado'], ['entregado', 'Entregado'], ['pagado', 'Pagado']];
  function hoy() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function mesDe(f) { return String(f || '').slice(0, 7); }
  function mesNombre(m, corto) { var p = m.split('-'); var n = MESES[+p[1] - 1] || ''; return corto ? n.slice(0, 3) : n + ' ' + p[0]; }
  function sumarMes(m, k) { var p = m.split('-'), d = new Date(+p[0], +p[1] - 1 + k, 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function fechaCorta(f) { var p = String(f).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] : f; }
  function mesPago(v) { return mesDe(v.fecha_pago || v.fecha); }
  /** Igual que en el script: solo pedidos pagados, en el mes en que se pagaron. */
  function calcMes(ventas, m) {
    var r = { mes: m, pedidos: 0, cobrado: 0, costos: 0, ganancia: 0, sinCosto: 0 };
    ventas.forEach(function (v) {
      if (v.estado !== 'pagado' || mesPago(v) !== m) return;
      r.pedidos++; r.cobrado += v.total; r.costos += v.costo; if (!v.costo) r.sinCosto++;
    });
    r.ganancia = r.cobrado - r.costos;
    return r;
  }
  function loadVentas(force) {
    if (VENTAS && !force) return Promise.resolve(VENTAS);
    return api('ventas').then(function (r) { VENTAS = { ventas: r.ventas || [], cierres: r.cierres || [] }; return VENTAS; });
  }
  function num(v) { v = String(v || '').replace(/[$\s]/g, ''); if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); return parseFloat(v) || 0; }
  function guardarPedido(v, cambios) {
    return api('guardarVenta', { venta: Object.assign({}, v, cambios) }).then(function () { return loadVentas(true); });
  }

  function salesView(editId) {
    loading();
    Promise.all([loadVentas(), load()]).then(function (res) {
      clear();
      var ventas = res[0].ventas, d = res[1], actual = mesDe(hoy());
      if (!MES) MES = actual;
      var r = calcMes(ventas, MES), ant = calcMes(ventas, sumarMes(MES, -1));
      var abiertos = ventas.filter(function (v) { return v.estado !== 'pagado'; });
      var porCobrar = abiertos.reduce(function (s, v) { return s + v.total; }, 0);
      var delMes = ventas.filter(function (v) { return mesDe(v.fecha) === MES; });
      var cuenta = { solicitado: 0, entregado: 0, pagado: 0 };
      delMes.forEach(function (v) { cuenta[v.estado]++; });

      function irMes(k) { MES = sumarMes(MES, k); salesView(); }
      var head = h('div', { class: 'head' }, h('h1', null, 'Pedidos'),
        h('div', { class: 'head-links' },
          h('a', { href: '#', onclick: function (e) { e.preventDefault(); VENTAS = null; salesView(); } }, '↻ Actualizar'),
          h('a', { class: 'btn', href: '#', onclick: function (e) { e.preventDefault(); form(null); } }, '+ Nuevo pedido')));
      var mesBar = h('div', { class: 'month-bar' },
        h('button', { type: 'button', class: 'btn ghost sm', onclick: function () { irMes(-1); }, 'aria-label': 'Mes anterior' }, '‹'),
        h('b', null, mesNombre(MES)),
        h('button', { type: 'button', class: 'btn ghost sm', onclick: function () { irMes(1); }, 'aria-label': 'Mes siguiente' }, '›'));

      var dif = ant.ganancia ? Math.round((r.ganancia - ant.ganancia) * 100 / Math.abs(ant.ganancia)) : null;
      var kpis = h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('span', null, 'Ganancia del mes'), h('b', { class: 'ok' }, money(r.ganancia)),
          h('small', null, (MES === actual ? 'Va sumando' : 'Cerrado') + (dif !== null ? ' · ' + (dif >= 0 ? '+' : '') + dif + '% vs. mes anterior' : ''))),
        h('div', { class: 'kpi' }, h('span', null, 'Cobrado'), h('b', null, money(r.cobrado)),
          h('small', null, r.pedidos + (r.pedidos === 1 ? ' pedido pagado' : ' pedidos pagados') + (r.costos ? ' · costos ' + money(r.costos) : ''))),
        h('div', { class: 'kpi' }, h('span', null, 'Por cobrar'), h('b', { class: porCobrar ? 'warn-t' : '' }, money(porCobrar)),
          h('small', null, abiertos.length + (abiertos.length === 1 ? ' pedido sin pagar' : ' pedidos sin pagar'))),
        h('div', { class: 'kpi' }, h('span', null, 'Pedidos del mes'), h('b', null, delMes.length),
          h('small', null, cuenta.solicitado + ' solicitados · ' + cuenta.entregado + ' entregados · ' + cuenta.pagado + ' pagados')));
      var aviso = r.sinCosto > 0 && h('p', { class: 'muted small' }, r.sinCosto === 1 ? '1 pedido pagado no tiene costo cargado: la ganancia lo cuenta completo.' : r.sinCosto + ' pedidos pagados no tienen costo cargado: la ganancia los cuenta completos.');

      // fila de un pedido, con los 3 estados
      function fila(v) {
        var pasos = h('div', { class: 'steps', role: 'group', 'aria-label': 'Estado' }, ESTADOS.map(function (e) {
          var b = h('button', { type: 'button', class: 'step ' + e[0] + (v.estado === e[0] ? ' on' : '') }, e[1]);
          b.onclick = function () {
            if (v.estado === e[0]) return;
            busy(b, true, '…');
            guardarPedido(v, { estado: e[0] }).then(function () {
              salesView(); if (e[0] === 'pagado') flash('Pagado: ' + money(v.total) + ' sumado a ' + mesNombre(actual) + '.');
            }).catch(function (err) { busy(b, false); fail(err); });
          };
          return b;
        }));
        var cuando = v.estado === 'pagado' ? 'Pagado el ' + fechaCorta(v.fecha_pago) : v.estado === 'entregado' ? 'Entregado el ' + fechaCorta(v.fecha_entrega) + ' · falta cobrar' : 'Pedido el ' + fechaCorta(v.fecha);
        return h('div', { class: 'sale st-' + v.estado },
          h('div', { class: 'sale-main' },
            h('b', null, money(v.total)),
            h('span', null, fechaCorta(v.fecha) + (v.cliente ? ' · ' + v.cliente : '') + (v.canal ? ' · ' + v.canal : '')),
            v.detalle && h('small', null, v.detalle),
            h('span', { class: 'tags' }, h('i', { class: 'tag light' }, cuando), v.costo ? h('i', { class: 'tag light' }, 'Costo ' + money(v.costo)) : null)),
          h('div', { class: 'sale-act' }, pasos, h('a', { href: '#', onclick: function (e) { e.preventDefault(); form(v); } }, 'Editar')));
      }

      var chips = h('div', { class: 'chips' }, [['', 'Todos', delMes.length]].concat(ESTADOS.map(function (e) { return [e[0], e[1] + 's', cuenta[e[0]]]; })).map(function (c) {
        return h('button', { type: 'button', class: 'chip' + (FILTRO === c[0] ? ' on' : ''), onclick: function () { FILTRO = c[0]; salesView(); } }, c[1] + ' (' + c[2] + ')');
      }));
      var visibles = delMes.filter(function (v) { return !FILTRO || v.estado === FILTRO; });
      var lista = h('section', { class: 'panel' }, h('h2', null, 'Pedidos de ' + mesNombre(MES)), chips,
        visibles.length ? h('div', { class: 'sales' }, visibles.map(fila)) : h('p', { class: 'muted' }, delMes.length ? 'No hay pedidos en este estado.' : 'No hay pedidos este mes. Tocá "+ Nuevo pedido" para agregar uno.'));
      var viejos = abiertos.filter(function (v) { return mesDe(v.fecha) < MES; }).reverse();
      var pendPanel = viejos.length > 0 && h('section', { class: 'panel' }, h('h2', null, 'Sin pagar de meses anteriores ', h('small', null, money(viejos.reduce(function (s, v) { return s + v.total; }, 0)))),
        h('div', { class: 'sales' }, viejos.map(fila)));

      var formBox = h('div');
      function form(v) {
        v = v || { fecha: MES === actual ? hoy() : MES + '-01', cliente: '', detalle: '', total: '', costo: '', estado: 'solicitado', canal: '', notas: '' };
        var f = {
          fecha: h('input', { type: 'date', value: v.fecha, required: true }),
          cliente: h('input', { value: v.cliente, placeholder: 'Nombre o @usuario' }),
          detalle: h('textarea', { rows: '2', value: v.detalle, placeholder: 'Ej: 2 Llaveros de gatitos (Naranja), 1 Kit del mar' }),
          total: h('input', { value: v.total || '', inputmode: 'decimal', placeholder: '15000', required: true }),
          costo: h('input', { value: v.costo || '', inputmode: 'decimal', placeholder: 'Opcional' }),
          canal: h('select', null, ['', 'Instagram', 'WhatsApp', 'En persona', 'Feria', 'Otro'].map(function (c) { return h('option', { value: c, selected: v.canal === c }, c || 'Elegí…'); })),
          estado: h('select', null, ESTADOS.map(function (e) { return h('option', { value: e[0], selected: v.estado === e[0] }, e[1]); })),
          fecha_pago: h('input', { type: 'date', value: v.fecha_pago || hoy() }),
          notas: h('input', { value: v.notas, placeholder: 'Ej: seña de $5.000, entrega el viernes' })
        };
        var pagoBox = h('label', null, 'Fecha de pago (define el mes de la ganancia)', f.fecha_pago);
        function verPago() { pagoBox.hidden = f.estado.value !== 'pagado'; }
        f.estado.onchange = verPago; verPago();
        var addProd = h('select', null, h('option', { value: '' }, '+ Agregar un producto al detalle…'),
          (d.productos || []).map(function (p) { return h('option', { value: p.id }, p.nombre + (p.precio ? ' — ' + money(p.precio) : '')); }));
        addProd.onchange = function () {
          var p = (d.productos || []).filter(function (x) { return x.id === addProd.value; })[0]; addProd.value = '';
          if (!p) return;
          f.detalle.value = (f.detalle.value.trim() ? f.detalle.value.trim() + ', ' : '') + '1 ' + p.nombre;
          var t = num(f.total.value); if (p.precio) f.total.value = t + p.precio;
        };
        var save = h('button', { class: 'btn' }, v.id ? 'Guardar cambios' : 'Guardar pedido');
        var el = h('form', { class: 'panel sale-form' }, h('h2', null, v.id ? 'Editar pedido' : 'Nuevo pedido'),
          h('div', { class: 'two' }, h('label', null, 'Fecha del pedido', f.fecha), h('label', null, 'Cliente', f.cliente)),
          h('label', null, 'Qué pidió', f.detalle), addProd,
          h('div', { class: 'two' }, h('label', null, 'Total que paga el cliente ($)', f.total), h('label', null, 'Costo (material, envío…) ($)', f.costo)),
          h('div', { class: 'two' }, h('label', null, 'Estado', f.estado), pagoBox),
          h('div', { class: 'two' }, h('label', null, 'Por dónde', f.canal), h('label', null, 'Notas', f.notas)),
          h('div', { class: 'save-bar' }, save,
            h('button', { type: 'button', class: 'btn ghost', onclick: function () { formBox.textContent = ''; } }, 'Cancelar'),
            v.id && h('button', { type: 'button', class: 'btn ghost danger', onclick: function (e) {
              if (!confirm('¿Borrar este pedido?')) return;
              busy(e.target, true, 'Borrando…');
              api('borrarVenta', { id: v.id }).then(function () { return loadVentas(true); }).then(function () { salesView(); flash('Pedido borrado.'); }).catch(fail);
            } }, 'Borrar')));
        el.addEventListener('submit', function (e) {
          e.preventDefault();
          var total = num(f.total.value);
          if (!total) return flash('Poné el total del pedido (ej: 15000).', true);
          busy(save, true);
          api('guardarVenta', { venta: { id: v.id || '', fecha: f.fecha.value, cliente: f.cliente.value, detalle: f.detalle.value, total: total,
            costo: num(f.costo.value), canal: f.canal.value, estado: f.estado.value, fecha_pago: f.estado.value === 'pagado' ? f.fecha_pago.value : '',
            fecha_entrega: v.fecha_entrega || '', notas: f.notas.value } })
            .then(function () { return loadVentas(true); })
            .then(function () { MES = mesDe(f.fecha.value) || MES; salesView(); flash('Pedido guardado.'); })
            .catch(function (err) { busy(save, false); fail(err); });
        });
        formBox.textContent = ''; add(formBox, el);
        formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      add(main, [head, mesBar, formBox, kpis, aviso, lista, pendPanel,
        h('p', { class: 'muted small' }, 'Un pedido suma a la ganancia del mes en que lo marcás como Pagado. Al terminar el mes, la ganancia queda guardada en "Ganancias".')]);
      if (editId === 'nuevo') form(null);
    }).catch(fail);
  }

  function profitView() {
    loading();
    loadVentas().then(function (res) {
      clear();
      var ventas = res.ventas, actual = mesDe(hoy());
      var filas = res.cierres.map(function (c) {
        var vivo = calcMes(ventas, c.mes);
        return Object.assign({}, c, { cambio: Math.round(vivo.ganancia) !== Math.round(c.ganancia) || vivo.pedidos !== c.pedidos ? vivo : null });
      });
      var enCurso = calcMes(ventas, actual); enCurso.enCurso = true;
      var todos = [enCurso].concat(filas.filter(function (c) { return c.mes !== actual; }));
      var anio = actual.slice(0, 4);
      var delAnio = todos.filter(function (c) { return c.mes.slice(0, 4) === anio; });
      var totalAnio = delAnio.reduce(function (s, c) { return s + c.ganancia; }, 0);
      var cerradosAnio = delAnio.filter(function (c) { return !c.enCurso; });
      var mejor = filas.slice().sort(function (a, b) { return b.ganancia - a.ganancia; })[0];

      var head = h('div', { class: 'head' }, h('h1', null, 'Ganancias'),
        h('div', { class: 'head-links' }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); VENTAS = null; profitView(); } }, '↻ Actualizar')));
      var kpis = h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('span', null, 'Este mes (en curso)'), h('b', { class: 'ok' }, money(enCurso.ganancia)), h('small', null, enCurso.pedidos + ' pagados hasta hoy')),
        h('div', { class: 'kpi' }, h('span', null, 'Ganancia ' + anio), h('b', null, money(totalAnio)), h('small', null, 'Meses cerrados + el actual')),
        h('div', { class: 'kpi' }, h('span', null, 'Promedio por mes'), h('b', null, money(cerradosAnio.length ? cerradosAnio.reduce(function (s, c) { return s + c.ganancia; }, 0) / cerradosAnio.length : 0)), h('small', null, 'Meses cerrados de ' + anio)),
        h('div', { class: 'kpi' }, h('span', null, 'Mejor mes'), h('b', null, mejor ? money(mejor.ganancia) : '—'), h('small', null, mejor ? mesNombre(mejor.mes) : 'Todavía no cerró ningún mes')));

      // gráfico: últimos 12 meses
      var porMes = {}; todos.forEach(function (c) { porMes[c.mes] = c; });
      var meses = []; for (var i = 11; i >= 0; i--) meses.push(sumarMes(actual, -i));
      var max = Math.max.apply(null, meses.map(function (m) { return porMes[m] ? Math.max(0, porMes[m].ganancia) : 0; }).concat([1]));
      var chart = h('div', { class: 'mchart' }, meses.map(function (m) {
        var c = porMes[m], g = c ? c.ganancia : 0;
        return h('div', { class: 'mcol' + (m === actual ? ' on' : ''), title: mesNombre(m) + ': ' + money(g) },
          h('span', { class: 'mval' }, g ? Math.round(g / 1000) + 'k' : ''),
          h('span', { class: 'mbars' }, h('i', { class: 'c' + (m === actual ? ' live' : ''), style: 'height:' + (Math.max(0, g) * 100 / max) + '%' })),
          h('small', null, mesNombre(m, true)));
      }));

      var tabla = h('table', { class: 'tbl gan' }, h('thead', null, h('tr', null, h('th', null, 'Mes'), h('th', { class: 'r' }, 'Pedidos'), h('th', { class: 'r' }, 'Cobrado'), h('th', { class: 'r' }, 'Costos'), h('th', { class: 'r' }, 'Ganancia'))),
        h('tbody', null, todos.map(function (c) {
          var nota = c.enCurso ? h('small', { class: 'muted' }, 'En curso') : h('small', { class: 'muted' }, 'Cerrado el ' + fechaCorta(c.cerrado));
          var recalc = c.cambio && h('button', { type: 'button', class: 'btn sm ghost', onclick: function (e) {
            busy(e.target, true, 'Recalculando…');
            api('recalcularCierre', { mes: c.mes }).then(function () { return loadVentas(true); }).then(function () { profitView(); flash('Mes recalculado.'); }).catch(fail);
          } }, 'Recalcular');
          return h('tr', { class: c.enCurso ? 'live' : '' },
            h('td', null, h('b', null, mesNombre(c.mes)), h('br'), nota, c.cambio ? h('div', { class: 'warn-t small' }, 'Cambiaron pedidos de este mes: ahora da ' + money(c.cambio.ganancia) + '. ', recalc) : null),
            h('td', { class: 'r' }, c.pedidos), h('td', { class: 'r' }, money(c.cobrado)), h('td', { class: 'r' }, money(c.costos)), h('td', { class: 'r' }, h('b', null, money(c.ganancia))));
        })));

      add(main, [head, kpis,
        h('section', { class: 'panel' }, h('h2', null, 'Ganancia por mes'), chart),
        h('section', { class: 'panel' }, h('h2', null, 'Historial'), h('div', { class: 'tbl-wrap' }, tabla)),
        h('p', { class: 'muted small' }, 'Cuando termina un mes, su ganancia se guarda sola en la pestaña "Cierres" de tu planilla (pasa la primera vez que abrís Pedidos o Ganancias en el mes nuevo). Ganancia = lo cobrado menos los costos cargados.')]);
    }).catch(fail);
  }

  /* ---------- productos ---------- */
  function productsView() {
    loading();
    load().then(function (d) {
      clear();
      var q = h('input', { type: 'search', placeholder: 'Buscar por nombre' });
      var cat = h('select', null, h('option', { value: '' }, 'Todas las categorías'), d.categorias.map(function (c) { return h('option', null, c.nombre); }));
      var list = h('div', { class: 'plist' });
      add(main, [h('div', { class: 'head' }, h('h1', null, 'Productos ', h('small', null, d.productos.length)),
        h('div', { class: 'head-links' }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); DATA = null; productsView(); } }, '↻ Actualizar'),
          h('a', { class: 'btn', href: '#producto/nuevo' }, '+ Nuevo producto'))),
        h('div', { class: 'filters' }, q, cat), list]);
      function render() {
        list.textContent = '';
        var t = q.value.toLowerCase();
        var items = d.productos.filter(function (p) { return (!t || p.nombre.toLowerCase().indexOf(t) >= 0) && (!cat.value || p.categoria === cat.value); })
          .sort(function (a, b) { return (b.publicado - a.publicado) || (b.destacado - a.destacado) || (a.orden - b.orden); });
        if (!items.length) { add(list, h('div', { class: 'panel empty' }, 'No hay productos. ', h('a', { href: '#producto/nuevo' }, 'Cargá el primero'))); return; }
        items.forEach(function (p) {
          var fp = p.precio_oferta > 0 && p.precio_oferta < p.precio ? p.precio_oferta : p.precio;
          var toggle = function (field) {
            return function (e) {
              busy(e.target, true, '…');
              var copy = Object.assign({}, p); copy[field] = !p[field];
              api('guardarProducto', { producto: copy }).then(function () { p[field] = !p[field]; render(); }).catch(function (err) { busy(e.target, false); fail(err); });
            };
          };
          add(list, h('div', { class: 'pitem' + (p.publicado ? '' : ' off') },
            h('a', { class: 'pthumb', href: '#producto/' + encodeURIComponent(p.id) }, img(p.fotos[0])),
            h('div', { class: 'pinfo' },
              h('a', { href: '#producto/' + encodeURIComponent(p.id) }, h('b', null, p.nombre)),
              h('span', { class: 'muted' }, (p.categoria || 'Sin categoría') + ' · ' + money(fp) + ' · ' + stockLabel(p.disponibilidad)),
              h('span', { class: 'tags' }, !p.publicado && h('em', { class: 'tag gray' }, 'Oculto'), p.destacado && h('em', { class: 'tag' }, 'Destacado'))),
            h('div', { class: 'pact' },
              h('button', { class: 'lnk', onclick: toggle('publicado') }, p.publicado ? 'Ocultar' : 'Publicar'),
              h('button', { class: 'lnk', onclick: toggle('destacado') }, p.destacado ? 'Quitar destacado' : 'Destacar'),
              h('a', { class: 'lnk', href: 'index.html#/p/' + encodeURIComponent(p.slug), target: '_blank', rel: 'noopener' }, 'Ver ↗'),
              h('a', { class: 'btn sm', href: '#producto/' + encodeURIComponent(p.id) }, 'Editar'))));
        });
      }
      q.addEventListener('input', render); cat.addEventListener('change', render);
      render();
    }).catch(fail);
  }

  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var max = 1200, sc = Math.min(1, max / Math.max(im.width, im.height));
        var c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = function () { reject(new Error('No se pudo leer ' + file.name)); };
      im.src = url;
    });
  }

  function editView(id) {
    loading();
    load().then(function (d) {
      clear();
      var p = d.productos.filter(function (x) { return x.id === id; })[0];
      var isNew = !p;
      p = p ? JSON.parse(JSON.stringify(p)) : { nombre: '', precio: '', precio_oferta: '', unidad: 'unidad', resumen: '', descripcion: '', opciones: [], disponibilidad: 'disponible', destacado: false, publicado: true, orden: 0, fotos: [], categoria: '' };
      var f = {
        nombre: h('input', { value: p.nombre, required: true, maxlength: '120', placeholder: 'Ej: Llavero personalizado con nombre' }),
        resumen: h('input', { value: p.resumen, maxlength: '200', placeholder: 'Ej: Elegí el nombre y el color. Medida 6 cm.' }),
        descripcion: h('textarea', { rows: '7', value: p.descripcion }),
        opciones: h('textarea', { rows: '4', value: p.opciones.join('\n'), placeholder: 'Rojo\nAzul\nChico | 3500\nGrande | 6000' }),
        precio: h('input', { value: p.precio || '', inputmode: 'decimal', placeholder: '12500' }),
        precio_oferta: h('input', { value: p.precio_oferta || '', inputmode: 'decimal', placeholder: '—' }),
        unidad: h('input', { value: p.unidad, maxlength: '30', list: 'units' }),
        categoria: h('select', null, h('option', { value: '' }, 'Sin categoría'), d.categorias.map(function (c) { return h('option', { selected: c.nombre === p.categoria }, c.nombre); })),
        disponibilidad: h('select', null, [['disponible', 'Disponible (en stock)'], ['a_pedido', 'A pedido (se imprime)'], ['agotado', 'Sin stock']].map(function (o) { return h('option', { value: o[0], selected: p.disponibilidad === o[0] }, o[1]); })),
        publicado: h('input', { type: 'checkbox', checked: p.publicado }),
        destacado: h('input', { type: 'checkbox', checked: p.destacado }),
        orden: h('input', { type: 'number', value: String(p.orden || 0) })
      };
      var fotos = p.fotos.slice();
      var imgs = h('div', { class: 'imgs' });
      function renderImgs() {
        imgs.textContent = '';
        fotos.forEach(function (u, i) {
          add(imgs, h('div', { class: 'img' + (i ? '' : ' is-main') }, img(u), !i && h('span', { class: 'tag' }, 'Principal'),
            h('div', { class: 'img-act' },
              i && h('button', { type: 'button', class: 'lnk', onclick: function () { fotos.unshift(fotos.splice(i, 1)[0]); renderImgs(); } }, 'Hacer principal'),
              h('button', { type: 'button', class: 'lnk danger', onclick: function () { fotos.splice(i, 1); renderImgs(); } }, 'Quitar'))));
        });
      }
      renderImgs();
      var fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true });
      var upStatus = h('span');
      fileIn.addEventListener('change', function () {
        var files = Array.prototype.slice.call(fileIn.files);
        var done = 0;
        upStatus.textContent = 'Subiendo 0 de ' + files.length + '…';
        files.reduce(function (pr, file) {
          return pr.then(function () { return resizeImage(file); })
            .then(function (dataUrl) { return api('subirFoto', { nombre: file.name, datos: dataUrl }); })
            .then(function (r) { fotos.push(r.url); renderImgs(); done++; upStatus.textContent = 'Subiendo ' + done + ' de ' + files.length + '…'; });
        }, Promise.resolve()).then(function () { upStatus.textContent = '✔ ' + done + ' foto(s) subida(s). Acordate de Guardar.'; })
          .catch(function (e) { upStatus.textContent = ''; fail(e); });
        fileIn.value = '';
      });
      var urlIn = h('input', { type: 'url', placeholder: 'o pegá el link de una foto (https://…) y apretá Enter' });
      urlIn.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return; e.preventDefault();
        var u = urlIn.value.trim();
        var m = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/.exec(u);
        if (m) u = 'https://lh3.googleusercontent.com/d/' + m[1];
        if (/^https:\/\//.test(u)) { fotos.push(u); renderImgs(); urlIn.value = ''; }
      });
      var saveBtn = h('button', { class: 'btn', type: 'submit' }, 'Guardar');
      var form = h('form', { class: 'edit' },
        h('div', { class: 'edit-main' },
          h('section', { class: 'panel' },
            h('label', null, 'Nombre', f.nombre),
            h('label', null, 'Resumen corto ', h('small', null, 'aparece arriba, al lado del precio'), f.resumen),
            h('label', null, 'Descripción ', h('small', null, 'medidas, material (PLA/PETG), colores, tiempos de entrega…'), f.descripcion)),
          h('section', { class: 'panel' }, h('h2', null, 'Fotos'), imgs,
            h('label', { class: 'drop' }, fileIn, h('span', null, h('b', null, 'Subir fotos'), ' desde tu compu o celular. Se achican solas y se guardan en tu Google Drive.'), h('div', null, upStatus)),
            h('div', { style: 'margin-top:10px' }, urlIn)),
          h('section', { class: 'panel' }, h('h2', null, 'Opciones / variantes'),
            h('label', null, h('small', null, 'Una por renglón. El cliente tiene que elegir una al agregar al pedido. Si una versión tiene otro precio, poné el precio después de una barra, ej: Chico | 3500. Dejalo vacío si no hay opciones.'), f.opciones))),
        h('aside', { class: 'edit-side' },
          h('section', { class: 'panel' }, h('h2', null, 'Precio'),
            h('label', null, 'Precio ($ ARS)', f.precio),
            h('label', null, 'Precio de oferta ', h('small', null, 'opcional, muestra el descuento'), f.precio_oferta),
            h('label', null, 'Se vende por', f.unidad, h('datalist', { id: 'units' }, ['unidad', 'set', 'par', 'set x 4', 'set x 6', 'docena'].map(function (u) { return h('option', null, u); })))),
          h('section', { class: 'panel' }, h('h2', null, 'Organización'),
            h('label', null, 'Categoría', f.categoria, h('small', null, h('a', { href: '#categorias' }, 'Administrar categorías'))),
            h('label', null, 'Disponibilidad', f.disponibilidad),
            h('label', { class: 'check' }, f.publicado, ' Publicado (visible en la tienda)'),
            h('label', { class: 'check' }, f.destacado, ' Destacado (aparece primero)'),
            h('label', null, 'Orden ', h('small', null, 'número más bajo = aparece antes'), f.orden)),
          h('div', { class: 'save-bar' }, saveBtn),
          !isNew && h('button', { type: 'button', class: 'lnk danger', onclick: function (e) {
            if (!confirm('¿Eliminar este producto para siempre? Si solo querés esconderlo, destildá "Publicado".')) return;
            busy(e.target, true, 'Eliminando…');
            api('borrarProducto', { id: p.id }).then(function () { DATA = null; location.hash = '#productos'; setTimeout(function () { flash('Producto eliminado.'); }, 600); }).catch(fail);
          } }, 'Eliminar producto')));
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var precio = num(f.precio.value), oferta = num(f.precio_oferta.value);
        var precOpts = f.opciones.value.split('\n').map(function (o) { var m = /(?:\||\$)\s*\$?\s*([\d.,]+)\s*$/.exec(o); return m ? num(m[1]) : 0; }).filter(Boolean);
        if (!precio && precOpts.length) precio = Math.min.apply(null, precOpts);
        if (!precio) return flash('Poné un precio válido (ej: 12500), o precios en las opciones (ej: Chico | 3500).', true);
        if (oferta && oferta >= precio) return flash('El precio de oferta tiene que ser menor al precio normal.', true);
        var data = { id: isNew ? '' : p.id, nombre: f.nombre.value.trim(), resumen: f.resumen.value.trim(), descripcion: f.descripcion.value.trim(),
          opciones: f.opciones.value.split('\n'), precio: precio, precio_oferta: oferta, unidad: f.unidad.value.trim(), categoria: f.categoria.value,
          disponibilidad: f.disponibilidad.value, publicado: f.publicado.checked, destacado: f.destacado.checked, orden: +f.orden.value || 0, fotos: fotos };
        busy(saveBtn, true);
        api('guardarProducto', { producto: data }).then(function (r) {
          DATA = null;
          if (isNew) { location.hash = '#producto/' + encodeURIComponent(r.id); setTimeout(function () { flash('Producto creado. Ya está en la tienda.'); }, 900); }
          else { busy(saveBtn, false); flash('Producto guardado.'); load(true); }
        }).catch(function (err) { busy(saveBtn, false); fail(err); });
      });
      add(main, [h('div', { class: 'head' }, h('h1', null, isNew ? 'Nuevo producto' : 'Editar producto'),
        h('div', { class: 'head-links' }, !isNew && p.publicado && h('a', { href: 'index.html#/p/' + encodeURIComponent(p.slug), target: '_blank', rel: 'noopener' }, 'Ver en la tienda ↗'), h('a', { href: '#productos' }, '← Volver'))), form]);
    }).catch(fail);
  }

  /* ---------- categorías ---------- */
  function catsView() {
    loading();
    load().then(function (d) {
      clear();
      var rows = d.categorias.map(function (c) { return { antes: c.nombre, nombre: c.nombre, orden: c.orden }; });
      var count = {}; d.productos.forEach(function (p) { count[p.categoria] = (count[p.categoria] || 0) + 1; });
      var tbody = h('tbody');
      function render() {
        tbody.textContent = '';
        rows.forEach(function (r, i) {
          var n = h('input', { value: r.nombre, required: true }); n.oninput = function () { r.nombre = n.value; };
          var o = h('input', { type: 'number', class: 'num', value: String(r.orden) }); o.oninput = function () { r.orden = +o.value; };
          add(tbody, h('tr', null, h('td', null, n), h('td', { class: 'r' }, o), h('td', { class: 'r' }, count[r.antes] || 0),
            h('td', { class: 'r' }, h('button', { type: 'button', class: 'lnk danger', onclick: function () { rows.splice(i, 1); render(); } }, 'Quitar'))));
        });
      }
      render();
      var saveBtn = h('button', { class: 'btn' }, 'Guardar cambios');
      var form = h('form', null, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', null, 'Nombre'), h('th', { class: 'r' }, 'Orden'), h('th', { class: 'r' }, 'Productos'), h('th'))), tbody), saveBtn);
      form.addEventListener('submit', function (e) {
        e.preventDefault(); busy(saveBtn, true);
        api('guardarCategorias', { categorias: rows }).then(function () { DATA = null; busy(saveBtn, false); catsView(); setTimeout(function () { flash('Categorías guardadas.'); }, 900); }).catch(function (err) { busy(saveBtn, false); fail(err); });
      });
      var nn = h('input', { placeholder: 'Ej: Macetas' });
      var addForm = h('form', { class: 'inline' }, nn, h('button', { class: 'btn ghost' }, 'Agregar'));
      addForm.addEventListener('submit', function (e) { e.preventDefault(); if (!nn.value.trim()) return; rows.push({ nombre: nn.value.trim(), orden: rows.length + 1 }); nn.value = ''; render(); });
      add(main, [h('div', { class: 'head' }, h('h1', null, 'Categorías')),
        h('div', { class: 'two narrow' }, h('section', { class: 'panel' }, form),
          h('section', { class: 'panel' }, h('h2', null, 'Nueva categoría'), addForm,
            h('p', { class: 'muted small' }, 'Agregala, después apretá "Guardar cambios". Las categorías sin productos publicados no se muestran en la tienda. Si renombrás una, sus productos se actualizan solos.')))]);
    }).catch(fail);
  }

  /* ---------- ajustes ---------- */
  function settingsView() {
    loading();
    load().then(function (d) {
      clear();
      var a = d.ajustes, inputs = {};
      var groups = [
        ['Tu tienda', [['nombre_tienda', 'Nombre de la tienda'], ['frase', 'Frase de presentación'], ['aviso', 'Aviso en la barra superior', 'text', 'Dejalo vacío para ocultarlo.'],
          ['logo', 'Logo (link a la imagen)', 'url', 'Opcional. Podés pegar un link de Google Drive.'], ['color', 'Color principal', 'color']]],
        ['Contacto', [['pedidos_por', 'Canal principal de pedidos', 'select', 'Si completás Instagram y WhatsApp, el cliente elige por cuál mandar el pedido. El principal aparece primero y en el botón flotante.'],
          ['instagram', 'Instagram', 'text', 'Tu usuario, ej: @mitienda3d. Ahí llegan los pedidos si elegiste Instagram.'],
          ['whatsapp', 'WhatsApp', 'tel', 'Con código de país y sin el 15. Ej: 5491122334455. Si lo completás, se habilita también enviar pedidos por WhatsApp.'],
          ['facebook', 'Facebook', 'text', 'Usuario o link de la página'], ['direccion', 'Dirección o zona de retiro'], ['horarios', 'Horarios', 'textarea']]],
        ['Envíos, pagos y encargos', [['envios', 'Envíos', 'textarea'], ['pagos', 'Medios de pago', 'textarea'],
          ['encargo_titulo', 'Título del bloque "a pedido"', 'text', 'Dejalo vacío para ocultar el bloque.'], ['encargo_texto', 'Texto del bloque "a pedido"', 'textarea']]]
      ];
      var saveBtn = h('button', { class: 'btn' }, 'Guardar ajustes');
      var form = h('form', { class: 'settings' }, groups.map(function (g) {
        return h('section', { class: 'panel' }, h('h2', null, g[0]), g[1].map(function (fd) {
          var el = fd[2] === 'textarea' ? h('textarea', { rows: '3', value: a[fd[0]] || '' })
            : fd[2] === 'select' ? h('select', null, [['instagram', 'Mensaje de Instagram'], ['whatsapp', 'WhatsApp']].map(function (o) { return h('option', { value: o[0], selected: (a[fd[0]] || 'instagram') === o[0] }, o[1]); }))
            : h('input', { type: fd[2] || 'text', value: a[fd[0]] || (fd[2] === 'color' ? '#e4572e' : '') });
          inputs[fd[0]] = el;
          return h('label', null, fd[1], fd[3] && [' ', h('small', null, fd[3])], el);
        }));
      }), h('div', { class: 'save-bar' }, saveBtn));
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var out = {}; Object.keys(inputs).forEach(function (k) { out[k] = inputs[k].value.trim(); });
        var m = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/.exec(out.logo); if (m) out.logo = 'https://lh3.googleusercontent.com/d/' + m[1];
        busy(saveBtn, true);
        api('guardarAjustes', { ajustes: out }).then(function () { DATA = null; busy(saveBtn, false); flash('Ajustes guardados. La tienda los muestra en unos segundos.'); load(true); }).catch(function (err) { busy(saveBtn, false); fail(err); });
      });
      add(main, [h('div', { class: 'head' }, h('h1', null, 'Ajustes')), form,
        h('p', { class: 'muted small' }, 'La contraseña del panel se cambia en el Apps Script (CLAVE_ADMIN) y después hay que volver a implementar.')]);
    }).catch(fail);
  }

  /* ---------- router ---------- */
  function route() {
    if (!PASS || !API) return loginView();
    document.getElementById('bar').hidden = false;
    if (!DATA) load().catch(function () {});
    var hash = decodeURIComponent(location.hash.replace(/^#/, '')) || 'estadisticas';
    var parts = hash.split('/');
    document.querySelectorAll('#nav a').forEach(function (a) {
      var t = a.getAttribute('href').slice(1);
      a.classList.toggle('on', t === parts[0] || (t === 'productos' && parts[0] === 'producto'));
    });
    if (parts[0] === 'productos') productsView();
    else if (parts[0] === 'producto') editView(parts[1] === 'nuevo' ? '' : parts.slice(1).join('/'));
    else if (parts[0] === 'pedidos' || parts[0] === 'ventas') salesView(parts[1]);
    else if (parts[0] === 'ganancias') profitView();
    else if (parts[0] === 'categorias') catsView();
    else if (parts[0] === 'ajustes') settingsView();
    else statsView();
  }
  window.addEventListener('hashchange', route);
  route();
})();
