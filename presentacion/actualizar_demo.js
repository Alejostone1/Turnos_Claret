// Genera la demostración en vivo de la presentación a partir del sistema real.
// Uso (desde la carpeta Turnos V11):  node presentacion/actualizar_demo.js
//
// - Copia sistema/archivos a presentacion/demo/archivos (motor, estilos y librerías reales).
// - Crea presentacion/demo/SISTEMA_DEMO.html: es INICIO_TURNOS.html con dos agregados:
//     1. Una memoria propia: la demo NO lee ni escribe los datos guardados del navegador.
//     2. El caso real ya programado (Ana María Pérez, 6 al 19 de diciembre de 2026).
const fs = require("fs");
const path = require("path");

const raiz = path.resolve(__dirname, "..");
const origen = path.join(raiz, "sistema");
const destino = path.join(__dirname, "demo");

fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(path.join(origen, "archivos"), path.join(destino, "archivos"), {
  recursive: true,
  filter: (f) => !/node_modules|package(-lock)?\.json$/.test(f),
});

// Turnos del caso, de domingo a sábado
const semanas = [
  ["C", "D", "D", "N", "C", "D", "N"], // 6 al 12 de diciembre (martes 8: festivo)
  ["D", "D", "N", "N", "C", "D", "C"], // 13 al 19 de diciembre
];
const turnos = {};
semanas.flat().forEach((turno, i) => {
  const f = new Date(2026, 11, 6 + i);
  const clave = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
  turnos[clave] = { turno };
});
const caso = {
  version: 1,
  guardadoEn: "2026-12-03T08:00:00.000Z",
  periodo: { fechaInicio: "2026-12-06", fechaFin: "2026-12-19", numeroEmpleados: 1, salario: "1.750.905" },
  almuerzo: { tipo: "predefinido", tiempoEnHoras: 0.5 },
  empleados: [{
    documento: "1012345678", nombre: "Ana María Pérez", salario: 1750905,
    fechaInicio: "2026-12-06", fechaFin: "2026-12-19",
    preGuardado: true, guardadoEn: "2026-12-03T08:00:00.000Z", turnos,
  }],
};

const memoria = `
<script>
/* DEMOSTRACIÓN: memoria propia. Nada se lee ni se escribe en los datos reales del navegador. */
(function () {
  function almacen(semilla) {
    var d = new Map(Object.entries(semilla || {}));
    return {
      getItem: function (k) { return d.has(k) ? d.get(k) : null; },
      setItem: function (k, v) { d.set(k, String(v)); },
      removeItem: function (k) { d.delete(k); },
      clear: function () { d.clear(); },
      key: function (i) { return Array.from(d.keys())[i] || null; },
      get length() { return d.size; }
    };
  }
  var semilla = {
    programacionTurnos_v1: ${JSON.stringify(JSON.stringify(caso))},
    ultimoRespaldo_v1: new Date().toISOString()
  };
  Object.defineProperty(window, "localStorage", { value: almacen(semilla), configurable: true });
  Object.defineProperty(window, "sessionStorage", { value: almacen(), configurable: true });
  /* Sin aviso de "salir de la página": reiniciar la demo debe ser inmediato */
  var agregar = window.addEventListener.bind(window);
  window.addEventListener = function (tipo) { if (tipo === "beforeunload") return; return agregar.apply(window, arguments); };
})();
</script>`;

const arranque = `
<div id="demo-cinta" style="position:fixed;right:14px;bottom:14px;z-index:99999;display:flex;align-items:center;gap:12px;background:#0F1B33;color:#fff;font:600 13px/1.2 'IBM Plex Sans',system-ui,sans-serif;padding:8px 10px 8px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.25)">
  <span style="width:8px;height:8px;border-radius:50%;background:#F2B632;display:inline-block"></span>
  Demostración: los cambios no se guardan
  <button onclick="location.reload()" style="font:inherit;background:#F2B632;color:#0F1B33;border:none;border-radius:999px;padding:6px 12px;cursor:pointer">Reiniciar caso</button>
</div>
<script>
window.addEventListener("load", function () {
  setTimeout(function () {
    if (window.sistemaTurnos && window.sistemaTurnos.continuarProgramacionGuardada) {
      window.sistemaTurnos.continuarProgramacionGuardada();
    }
  }, 60);
});
</script>`;

let html = fs.readFileSync(path.join(origen, "INICIO_TURNOS.html"), "utf8");
html = html.replace(/<head>/i, `<head>${memoria}`);
html = html.replace(/<title>[^<]*<\/title>/i, "<title>Demostración · Control de Turnos</title>");
html = html.replace(/<\/body>/i, `${arranque}\n</body>`);
fs.writeFileSync(path.join(destino, "SISTEMA_DEMO.html"), html);
console.log("Demo generada en", path.relative(raiz, destino));
