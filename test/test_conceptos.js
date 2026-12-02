// Test: reglas de comportamiento de conceptos especiales
// Ejecutar: node test/test_conceptos.js
const { crearApp, agregarEmpleado, assert, seccion, terminar } = require("./entorno_prueba");

const app = crearApp();

seccion("Comportamiento por concepto");
assert("I  = jornada",     app._obtenerComportamientoConceptoEspecial("I"),  "jornada");
assert("V  = jornada",     app._obtenerComportamientoConceptoEspecial("V"),  "jornada");
assert("PR = jornada",     app._obtenerComportamientoConceptoEspecial("PR"), "jornada");
assert("A  = no aplica",   app._obtenerComportamientoConceptoEspecial("A"),  "ninguno");
assert("SC = reduce_tope", app._obtenerComportamientoConceptoEspecial("SC"), "reduce_tope");
assert("C  = ninguno",     app._obtenerComportamientoConceptoEspecial("C"),  "ninguno");

seccion("Ajustes al acumulado y al tope");
const habil = { esFestivo: false, semanaConTurnoReal: true };
assert("I lunes con turno real: cuenta 7 para la jornada, no para extras",
  app._obtenerAjusteConceptoEspecial("I", false, habil),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 7, horasReconocidas: 7 });
assert("V domingo: no suma",
  app._obtenerAjusteConceptoEspecial("V", true, habil),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 });
assert("V festivo: no suma",
  app._obtenerAjusteConceptoEspecial("V", false, { esFestivo: true, semanaConTurnoReal: true }),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 });
assert("I sin turno real en la semana: no suma, pero cubre deuda",
  app._obtenerAjusteConceptoEspecial("I", false, { esFestivo: false, semanaConTurnoReal: false }),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 7, horasReconocidas: 0 });
assert("PR: cubre la jornada sin informarse",
  app._obtenerAjusteConceptoEspecial("PR", false, habil),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 7, horasReconocidas: 0 });
assert("A: no aplica (no resta ni cubre)",
  app._obtenerAjusteConceptoEspecial("A", false),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 });
app.configuracion.tiposTurnoEspeciales.V.comportamiento = "jornada_extras";
assert("V 'jornada y extras': suma 7 al acumulado",
  app._obtenerAjusteConceptoEspecial("V", false, habil),
  { ajusteAcumulador: 7, ajusteTope: 0, horasCubreDeuda: 7, horasReconocidas: 7 });
assert("V 'jornada y extras' en domingo: no suma",
  app._obtenerAjusteConceptoEspecial("V", true, habil).ajusteAcumulador, 0);
app.configuracion.tiposTurnoEspeciales.V.comportamiento = "jornada";
assert("SC lunes: reduce el tope 7",
  app._obtenerAjusteConceptoEspecial("SC", false),
  { ajusteAcumulador: 0, ajusteTope: -7, horasCubreDeuda: 0, horasReconocidas: 0 });
assert("SC domingo: no reduce el tope",
  app._obtenerAjusteConceptoEspecial("SC", true),
  { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 });

app.configuracion.tiposTurnoEspeciales.SC.horas = 8;
assert("SC con 8 h configuradas reduce el tope 8", app._obtenerAjusteConceptoEspecial("SC", false).ajusteTope, -8);
app.configuracion.tiposTurnoEspeciales.SC.horas = 7;

seccion("Conceptos antiguos sin efecto guardado: se deduce por el nombre");
app.configuracion.tiposTurnoEspeciales.LM = { nombre: "Licencia por incapacidad médica", horas: 7, descripcion: "" };
assert("Concepto con 'incapacidad' en el nombre se trata como I", app._obtenerComportamientoConceptoEspecial("LM"), "jornada");
delete app.configuracion.tiposTurnoEspeciales.LM;

seccion("El Informe Horas Extras incluye las fechas de los conceptos");
{
  const a = crearApp();
  agregarEmpleado(a, { documento: "11", nombre: "ale", inicio: "2026-10-04", semanas: [
    ["V", "V", "V", "V", "V", "D", "D"],
    ["I", "I", "I", "D", "D", "I", "C"],
  ] });
  a.calcularTurnos();
  const filas = a._generarDatosInformeHorasExtras().data;
  const fecha = (d) => new Date(2026, 9, d).toLocaleDateString("es-CO");
  const tipo = (d) => (filas.find((f) => f[2] === fecha(d)) || [])[3];
  assert("4/10 domingo de vacaciones", tipo(4), "Vacaciones");
  assert("8/10 vacaciones", tipo(8), "Vacaciones");
  assert("11/10 incapacidad", tipo(11), "Incapacitado");
  assert("16/10 incapacidad", tipo(16), "Incapacitado");
  assert("17/10 libre no aparece", tipo(17), undefined);
  const horas = (d) => (filas.find((f) => f[2] === fecha(d)) || [])[6];
  assert("Vacaciones lunes en semana con turnos: informa 7 h", horas(5), 7);
  assert("Incapacidad martes en semana con turnos: informa 7 h", horas(13), 7);
  assert("Incapacidad en festivo (12-oct-2026): no informa horas", horas(12), "");
  assert("Domingo de vacaciones: no informa horas", horas(4), "");
  assert("Domingo de incapacidad: no informa horas", horas(11), "");
}
{
  const a = crearApp();
  agregarEmpleado(a, { documento: "12", nombre: "sin turnos", inicio: "2026-10-18", semanas: [["C", "I", "I", "I", "I", "I", "C"]] });
  a.calcularTurnos();
  const filas = a._generarDatosInformeHorasExtras().data;
  const lunes = filas.find((f) => f[2] === new Date(2026, 9, 19).toLocaleDateString("es-CO"));
  assert("Semana sin turnos: la incapacidad aparece pero sin horas", [lunes && lunes[3], lunes && lunes[6]], ["Incapacitado", ""]);
  const totales = filas[filas.length - 1];
  assert("Las horas informativas no entran en los totales", totales.slice(7, 14).every((v) => v === ""), true);
}

terminar();
