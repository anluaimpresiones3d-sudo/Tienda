// Datos de ejemplo para ver la tienda sin configurar nada (se usan solo si API_URL está vacía).
(function () {
  function img(color, shape) {
    var s = shape === 0
      ? '<circle cx="200" cy="190" r="110" fill="' + color + '"/>'
      : shape === 1
        ? '<polygon points="200,70 320,290 80,290" fill="' + color + '"/>'
        : '<rect x="95" y="85" width="210" height="210" rx="18" fill="' + color + '"/>';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3eee6"/>' +
      '<ellipse cx="200" cy="335" rx="120" ry="16" fill="#00000018"/>' + s + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  var P = function (id, nombre, cat, precio, oferta, disp, dest, opciones, color, shape, resumen) {
    return { id: id, nombre: nombre, slug: id, categoria: cat, precio: precio, precio_oferta: oferta, unidad: 'unidad',
      resumen: resumen, descripcion: 'Impreso en PLA de alta calidad.\nTiempo de entrega: 3 a 5 días hábiles.',
      opciones: opciones, disponibilidad: disp, destacado: dest, publicado: true, orden: 0,
      fotos: [img(color, shape), img(color, (shape + 1) % 3)] };
  };
  window.DEMO_DATA = {
    ajustes: {
      nombre_tienda: 'Tienda 3D (demo)', frase: 'Diseños impresos en 3D: juguetes, regalos, deco y personalizados.',
      aviso: 'Envíos a todo el país · Personalizados a pedido', color: '#e4572e', logo: '', pedidos_por: 'instagram', instagram: '@tienda3d.demo', whatsapp: '5491100000000',
      facebook: '', direccion: '', horarios: 'Lunes a viernes de 9 a 19 h\nSábados de 9 a 13 h',
      envios: 'Enviamos a todo el país. Retiro sin cargo coordinando por mensaje.',
      pagos: 'Transferencia bancaria, Mercado Pago o efectivo al retirar.',
      encargo_titulo: '¿Tenés una idea? La imprimimos.',
      encargo_texto: 'Mandanos una foto, un link o un boceto y te pasamos presupuesto en el color y material que elijas.'
    },
    categorias: [
      { nombre: 'Llaveros', slug: 'llaveros' }, { nombre: 'Juguetes y juegos', slug: 'juguetes-y-juegos' },
      { nombre: 'Hogar y deco', slug: 'hogar-y-deco' }, { nombre: 'Personalizados', slug: 'personalizados' }
    ],
    productos: [
      P('llavero-con-nombre', 'Llavero con nombre', 'Llaveros', 2500, 0, 'disponible', true, ['Rojo', 'Azul', 'Negro'], '#e4572e', 0, 'Personalizado con el nombre que quieras. 6 cm.'),
      P('dinosaurio-articulado', 'Dinosaurio articulado XL', 'Juguetes y juegos', 45000, 38000, 'a_pedido', true, [], '#3d5af1', 1, 'Esqueleto flexible, 40 cm de largo.'),
      P('rompecabezas-numeros', 'Rompecabezas de números', 'Juguetes y juegos', 18000, 0, 'disponible', true, [], '#a04fc8', 1, 'Didáctico, del 1 al 10.'),
      P('maceta-geometrica', 'Maceta geométrica', 'Hogar y deco', 12000, 0, 'disponible', false, ['Chica', 'Mediana', 'Grande'], '#2eaa78', 2, 'Con plato. Ideal suculentas.'),
      P('soporte-joystick', 'Soporte para joystick', 'Hogar y deco', 9500, 0, 'disponible', false, [], '#f0b428', 0, 'Para PS5 y Xbox.'),
      P('cortantes-galletitas', 'Cortantes de galletitas', 'Personalizados', 10000, 0, 'agotado', false, [], '#1ea0c8', 2, 'Set x 6 formas.')
    ]
  };
})();
