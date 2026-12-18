// Congela una campaña CERRADA en data/campanias-cerradas.json, para sacarla del .xlsx.
//
// El problema que resuelve: una exportación de Albor que incluye las campañas viejas pesa el doble
// (28.381 filas / 11 MB contra 9.190 / 5 MB), y ese peso se paga ENTERO en cada subida, porque git
// guarda el .xlsx completo cada vez. Una zafra cerrada no cambia: se trae una vez y se deja acá.
//
//   node tools/congelar-campania.mjs 25/26              informa que haria, sin tocar nada
//   node tools/congelar-campania.mjs 25/26 --escribir   ademas escribe el JSON
//
// Despues de congelarla, el .xlsx vuelve a exportarse SOLO con la campaña vigente y el tablero
// sigue mostrando la vieja: js/loader.js suma estas filas a consultaOT antes de buildData, asi que
// el Resumen Ejecutivo, Avance Detallado, Servicios e Insumos por Parcela la siguen viendo en sus
// selectores de campaña, calculada por el MISMO codigo que la vigente. No hay una segunda via.
//
// El archivo guarda varias campañas: congelar una nueva NO borra las anteriores.
//
// Formato COLUMNAR (columnas + filas como arreglos) y no una lista de objetos: repetir los 65
// nombres de columna en cada una de las 13.790 filas lleva el JSON de 7,3 MB a 20 MB. Comprimido
// la diferencia es menor (704 KB contra 951), pero el navegador igual tiene que parsear el texto
// crudo, y el repo guarda el archivo sin comprimir.
//
// Corre desde cualquier directorio y no necesita npm install: usa el XLSX de vendor/ y las mismas
// funciones del tablero (hojaARows) cargadas con node:vm, igual que tools/baseline.mjs.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const XLSX_PATH = path.join(REPO, 'data', 'datosCampania2627.xlsx');
const SALIDA = path.join(REPO, 'data', 'campanias-cerradas.json');

const args = process.argv.slice(2);
const escribir = args.includes('--escribir');
const CAMPANIA = args.filter(a => !a.startsWith('--'))[0];
if (!CAMPANIA) {
  console.error('Falta la campaña. Ej: node tools/congelar-campania.mjs 25/26 --escribir');
  process.exit(1);
}

// ---- Arnes: el minimo navegador de mentira que necesita hojaARows ----
const noop = () => {};
const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error,
  isNaN, parseFloat, parseInt, Intl, Promise, setTimeout, clearTimeout,
  document: { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [] },
  window: { addEventListener: noop }, location: { hash: '' }, navigator: { userAgent: 'node' },
  fetch: () => Promise.reject(new Error('sin red: este script no descarga nada')) };
ctx.globalThis = ctx; ctx.self = ctx; ctx.window.document = ctx.document;
vm.createContext(ctx);
const cargar = rel => vm.runInContext(fs.readFileSync(path.join(REPO, rel), 'utf8'), ctx, { filename: rel });
cargar('vendor/xlsx.full.min.js'); cargar('js/config.js'); cargar('js/utils.js'); cargar('js/loader.js');

ctx.__wb = ctx.XLSX.read(new Uint8Array(fs.readFileSync(XLSX_PATH)), { type: 'array', cellDates: true });
const filasOT = vm.runInContext('hojaARows(__wb, HOJA_OT)', ctx);
const modificado = vm.runInContext('fechaModificacionXLSX(__wb)', ctx);

const dos = n => String(n).padStart(2, '0');
const fmt = d => d ? `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}` : null;

const deLaCampania = filasOT.filter(r => String(r.campania || '').trim() === CAMPANIA);
if (!deLaCampania.length) {
  const hay = [...new Set(filasOT.map(r => String(r.campania || '').trim()).filter(Boolean))].sort();
  console.error(`El .xlsx no trae ninguna fila de la campaña «${CAMPANIA}». Trae: ${hay.join(', ')}`);
  console.error('Hay que exportar de Albor una vez CON esa campaña para poder congelarla.');
  process.exit(1);
}

// Las columnas salen de la PRIMERA fila de la hoja y no de la campaña que se congela: hojaARows usa
// defval:'', asi que todas las filas traen todas las columnas, y guardar la lista completa deja el
// archivo congelado con la misma forma que el .xlsx del dia que se genero.
const columnas = Object.keys(filasOT[0]);
// Una fila con una columna que no este en esa lista significaria que la hoja no es homogenea; mejor
// enterarse aca que descubrir el dato faltante en el tablero.
const rara = deLaCampania.find(r => Object.keys(r).some(k => !columnas.includes(k)));
if (rara) {
  console.error('Hay filas con columnas que no estan en la primera fila de la hoja:',
    Object.keys(rara).filter(k => !columnas.includes(k)).join(', '));
  process.exit(1);
}
// Un valor Date romperia el viaje por JSON (volveria como texto). Hoy no hay ninguno —consultaOT
// trae las fechas como texto—, pero si Albor cambiara el tipo de una celda conviene que falle acá.
const conFecha = columnas.filter(c => deLaCampania.some(r => r[c] instanceof Date));
if (conFecha.length) {
  console.error('Estas columnas vienen como Date y no sobreviven al JSON:', conFecha.join(', '));
  process.exit(1);
}

const filas = deLaCampania.map(r => columnas.map(c => r[c]));
const ots = new Set(deLaCampania.map(r => r.ordenTrabajo));
const confirmadas = deLaCampania.filter(r => String(r.estado || '') === 'Confirmado');
const abiertas = deLaCampania.filter(r => String(r.estado || '') !== 'Confirmado');
const fechas = deLaCampania.map(r => String(r.fechaReal || r.fecha || '').slice(0, 10)).filter(Boolean).sort();

// Si ya existe el archivo se conservan las demas campañas: congelar 24/25 no puede borrar 25/26.
let previo = { campanias: {} };
if (fs.existsSync(SALIDA)) {
  try { previo = JSON.parse(fs.readFileSync(SALIDA, 'utf8')); }
  catch (e) { console.error('El JSON que ya existe no se puede leer:', e.message); process.exit(1); }
  if (previo.columnas && previo.columnas.join('|') !== columnas.join('|')) {
    console.warn('AVISO: las columnas del .xlsx cambiaron respecto del archivo congelado. Se vuelven a');
    console.warn('       escribir TODAS las campañas con las columnas nuevas no es posible desde acá:');
    console.warn('       hay que volver a congelar una por una desde un .xlsx que las traiga.');
  }
}

const salida = {
  _comentario: 'Campañas CERRADAS, sacadas del .xlsx para no pagar su peso en cada subida. Lo genera ' +
    'tools/congelar-campania.mjs y lo suma a consultaOT js/loader.js. No editar a mano.',
  generado: fmt(new Date()),
  exportacion_origen: fmt(modificado),
  hoja: 'consultaOT',
  columnas,
  campanias: Object.assign({}, previo.campanias, {
    [CAMPANIA]: {
      filas,
      n_filas: filas.length,
      n_ot: ots.size,
      desde: fechas[0] || null,
      hasta: fechas[fechas.length - 1] || null,
      congelada: fmt(new Date()),
      desde_exportacion: fmt(modificado),
    },
  }),
};

const texto = JSON.stringify(salida);
console.log(`campaña ${CAMPANIA}`);
console.log(`   ${filas.length} filas, ${ots.size} OT, del ${fechas[0]} al ${fechas[fechas.length - 1]}`);
console.log(`   ${confirmadas.length} filas confirmadas, ${abiertas.length} en otro estado`);
console.log(`   origen: exportacion del ${fmt(modificado)}`);
if (abiertas.length) {
  console.log('   OJO: quedan OT sin confirmar. Si despues se cierran, hay que volver a congelarla');
  console.log('        desde una exportacion nueva que las traiga.');
}
const otras = Object.keys(salida.campanias).filter(c => c !== CAMPANIA);
if (otras.length) console.log(`   se conservan tambien: ${otras.join(', ')}`);
console.log(`   archivo: ${(texto.length / 1024 / 1024).toFixed(2)} MB`);

if (!escribir) { console.log('\n(sin --escribir no se toco nada)'); process.exit(0); }
fs.writeFileSync(SALIDA, texto);
console.log(`\nok  ${path.relative(REPO, SALIDA)}`);
