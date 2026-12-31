// Lee articulos.csv y arma el buscador. Las columnas se buscan por nombre,
// así que su orden en la planilla no importa, pero su título sí.
{
const $ = id => document.getElementById(id);
const REVISTA = 'Clepios';          // nombre que aparece en las citas
const POR_TANDA = 40;
const TEMAS = ['Psicosis','Internación','Interconsulta','Niños','Guardia','Género','Formación','Esquizofrenia','Familia','Trauma'];

let articulos = [], numeros = [], autores = [];
let filtro = {numero:0, autor:''}, visibles = POR_TANDA, visiblesAutores = 120;

// Minúsculas y sin tildes, para que "psicosis" y "Psicósis" coincidan
const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

function leerCSV(t){
  const filas = []; let fila = [], campo = '', comillas = false;
  t = t.replace(/^\uFEFF/,'');
  for (let i = 0; i < t.length; i++){
    const c = t[i];
    if (comillas){
      if (c === '"' && t[i+1] === '"'){ campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    }
    else if (c === '"') comillas = true;
    else if (c === ','){ fila.push(campo); campo = ''; }
    else if (c === '\n'){ fila.push(campo.replace(/\r$/,'')); filas.push(fila); fila = []; campo = ''; }
    else campo += c;
  }
  if (campo || fila.length){ fila.push(campo); filas.push(fila); }
  return filas.filter(f => f.some(Boolean));
}

// Crea un elemento con texto. Nunca se inserta HTML que venga de la planilla.
function el(tag, clase, texto){
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
}

function preparar(filas){
  const col = Object.fromEntries(filas[0].map((n,i) => [n.trim(), i]));
  articulos = filas.slice(1).map(f => {
    const v = n => (f[col[n]] || '').trim();
    const edicion = v('Número / Edición');               // "#17 - Vol. V - N° 3 - Septiembre / Noviembre 1999"
    const partes = edicion.split(' - ');
    const a = {
      numero: +edicion.match(/\d+/)[0],
      vol: (edicion.match(/Vol\. (\w+)/) || [])[1] || '',
      n: (edicion.match(/N° (\d+)/) || [])[1] || '',
      fecha: partes[partes.length-1],
      anio: (partes[partes.length-1].match(/\d{4}/) || [''])[0],
      titulo: v('Título del Artículo'),
      autores: v('Autor(es)').split(';').map(s => s.trim()).filter(Boolean),
      seccion: v('Sección / Tema'), pagina: v('Página de inicio'), resumen: v('Resumen breve')
    };
    a.indice = ' ' + plano([a.titulo, a.autores.join(' '), a.seccion, a.resumen].join(' ')).replace(/[^a-z0-9]+/g,' ');
    return a;
  });
  const porNumero = new Map(), porAutor = new Map();
  for (const a of articulos){
    porNumero.set(a.numero, (porNumero.get(a.numero) || 0) + 1);
    for (const x of new Set(a.autores)) porAutor.set(x, (porAutor.get(x) || 0) + 1);
  }
  numeros = [...porNumero].sort((a,b) => a[0]-b[0]);
  autores = [...porAutor].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0],'es'));
}

function armarControles(){
  for (const [n, total] of numeros){
    const a = articulos.find(x => x.numero === n);
    const b = el('button', 'lomo ' + ['a','b','c'][(+a.anio) % 3], n);
    b.type = 'button'; b.dataset.n = n;
    b.style.height = 44 + total*5 + 'px';
    b.title = `Número ${n}, ${a.fecha}: ${total} artículos`;
    b.setAttribute('aria-label', b.title);
    b.onclick = () => { filtro.numero = filtro.numero === n ? 0 : n; irAArticulos(); };
    $('estante').append(b);
  }
  const secciones = new Map();
  articulos.forEach(a => secciones.set(a.seccion, (secciones.get(a.seccion) || 0) + 1));
  [...secciones].sort((a,b) => a[0].localeCompare(b[0],'es')).forEach(([s,t]) => {
    const o = el('option', '', `${s} (${t})`); o.value = s; $('seccion').append(o);
  });
  for (const t of TEMAS){
    const b = el('button', '', t); b.type = 'button';
    b.onclick = () => { $('texto').value = t; cambiar(); };
    $('sugerencias').append(b);
  }
}

function buscar(){
  const palabras = plano($('texto').value).split(/[^a-z0-9]+/).filter(Boolean);
  const s = $('seccion').value, signo = $('orden').value === 'desc' ? -1 : 1;
  return articulos.filter(a =>
    (!filtro.numero || a.numero === filtro.numero) &&
    (!filtro.autor || a.autores.includes(filtro.autor)) &&
    (!s || a.seccion === s) &&
    palabras.every(p => a.indice.includes(' ' + p))
  ).sort((a,b) => signo*(a.numero-b.numero) || a.pagina-b.pagina);
}

const cita = a => `${a.autores.join('; ')} (${a.anio}). ${a.titulo}${/[.?!]$/.test(a.titulo) ? '' : '.'} ${REVISTA}, vol. ${a.vol}, n.º ${a.n} (#${a.numero}), p. ${a.pagina}.`;

function ficha(a){
  const f = el('article', 'articulo');
  f.append(el('h3', '', a.titulo));
  const au = el('p', 'datos');
  a.autores.forEach(x => {
    const b = el('button', 'autor', x); b.type = 'button';
    b.onclick = () => verAutor(x); au.append(b);
  });
  f.append(au, el('p', 'resumen', a.resumen));
  const d = el('p', 'datos');
  const c = el('button', 'citar', 'Copiar cita'); c.type = 'button';
  c.onclick = async () => {
    try { await navigator.clipboard.writeText(cita(a)); c.textContent = 'Cita copiada'; }
    catch { c.replaceWith(el('span', '', cita(a))); }    // si el navegador no deja copiar, la muestra
  };
  d.append(el('span', '', a.seccion), el('span', '', 'Página ' + a.pagina), c);
  f.append(d);
  return f;
}

function dibujar(){
  const r = buscar(), lista = $('lista'); lista.replaceChildren();
  let grupo, actual = 0;
  for (const a of r.slice(0, visibles)){
    if (a.numero !== actual){
      actual = a.numero;
      const s = el('section', 'numero'), h = el('header');
      h.append(el('h2', '', 'N.º ' + a.numero), el('p', '', `${a.fecha}. Vol. ${a.vol}, n.º ${a.n}`));
      grupo = el('div'); s.append(h, grupo); lista.append(s);
    }
    grupo.append(ficha(a));
  }
  const donde = [filtro.numero && `en el número ${filtro.numero}`, filtro.autor && `de ${filtro.autor}`].filter(Boolean).join(' ');
  $('cuenta').textContent = r.length
    ? `${r.length.toLocaleString('es-AR')} ${r.length === 1 ? 'artículo' : 'artículos'} ${donde}`
    : `Ningún artículo coincide${donde && ' ' + donde}. Probá con menos palabras o quitá los filtros.`;
  $('limpiar').hidden = !(filtro.numero || filtro.autor || $('texto').value || $('seccion').value);
  $('mas').hidden = r.length <= visibles;
  document.querySelectorAll('.lomo').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === filtro.numero));
}

function dibujarAutores(){
  const q = plano($('texto-autor').value).trim();
  const r = autores.filter(([n]) => plano(n).includes(q));
  $('cuenta-autores').textContent = r.length ? `${r.length.toLocaleString('es-AR')} firmas, de mayor a menor cantidad de artículos` : 'Ninguna firma coincide. Probá solo con el apellido.';
  $('lista-autores').replaceChildren(...r.slice(0, visiblesAutores).map(([n,t]) => {
    const li = el('li'), b = el('button'); b.type = 'button';
    b.append(el('span', '', n), el('b', '', t)); b.onclick = () => verAutor(n);
    li.append(b); return li;
  }));
  $('mas-autores').hidden = r.length <= visiblesAutores;
}

function cambiar(){ visibles = POR_TANDA; dibujar(); }
function irAArticulos(){ if (location.hash === '#autores') location.hash = 'articulos'; vista(); cambiar(); }
function verAutor(n){
  filtro = {numero:0, autor:n}; $('texto').value = ''; $('seccion').value = '';
  irAArticulos(); document.querySelector('.pestanas').scrollIntoView();
}
function vista(){
  const au = location.hash === '#autores';
  $('vista-autores').hidden = !au; $('vista-articulos').hidden = au;
  $(au ? 'ver-autores' : 'ver-articulos').setAttribute('aria-current', 'true');
  $(au ? 'ver-articulos' : 'ver-autores').removeAttribute('aria-current');
}

$('filtros').onsubmit = e => e.preventDefault();
$('texto').oninput = $('seccion').onchange = $('orden').onchange = cambiar;
$('limpiar').onclick = () => { filtro = {numero:0, autor:''}; $('texto').value = ''; $('seccion').value = ''; cambiar(); };
$('mas').onclick = () => { visibles += POR_TANDA; dibujar(); };
$('texto-autor').oninput = () => { visiblesAutores = 120; dibujarAutores(); };
$('mas-autores').onclick = () => { visiblesAutores += 240; dibujarAutores(); };
addEventListener('hashchange', vista);

vista();
fetch('articulos.csv').then(r => { if (!r.ok) throw Error(r.status); return r.text(); })
  .then(t => { preparar(leerCSV(t)); armarControles(); dibujar(); dibujarAutores(); })
  .catch(e => { console.error(e); $('cuenta').textContent = 'No se pudo cargar articulos.csv. Revisá que esté en la misma carpeta que index.html y que conserve los títulos de las columnas.'; });
}
