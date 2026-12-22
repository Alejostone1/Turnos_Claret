// Pruebas del motor de cálculo, persistencia, resultados individuales y exportación.
// Ejecutar: node test/test_motor.js
const { crearApp, agregarEmpleado, assert, seccion, terminar, r2, extras } = require("./entorno_prueba");

const SEMANA = "2026-10-18";          // domingo; lunes a sábado sin festivos
const SEMANA_FESTIVO = "2026-11-15";  // domingo; lunes 16-nov-2026 es festivo

function calcular(semanas, opciones = {}) {
  const app = crearApp(opciones);
  const emp = agregarEmpleado(app, { inicio: opciones.inicio || SEMANA, semanas });
  app.calcularTurnos();
  return { app, emp, semana: emp.resultados[0], resultados: emp.resultados };
}

// ─── Tope semanal ─────────────────────────────────────────────────────────
seccion("Tope semanal de 42 horas");
{
  const { semana } = calcular([["C", "S7", "S7", "S7", "S7", "S7", "S7"]]);
  assert("42 horas exactas: 0 extras", extras(semana.resumen), 0);
  assert("42 horas exactas: 42 ordinarias", r2(semana.resumen.horasOrdinarias), 42);
}
{
  const { semana } = calcular([["C", "S7", "S7", "S7", "S7", "S7", "X10"]]);
  assert("45 horas reales: 3 extras", extras(semana.resumen), 3);
  assert("45 horas reales: extras diurnas ordinarias", r2(semana.resumen.extrasOrdinarias), 3);
}
{
  const { resultados } = calcular([
    ["C", "S7", "S7", "S7", "S7", "S7", "X10"],
    ["C", "S7", "S7", "S7", "S7", "S7", "S7"],
  ]);
  assert("El acumulado se reinicia cada domingo (semana 2 sin extras)", extras(resultados[1].resumen), 0);
}

// ─── Incapacidad y vacaciones ─────────────────────────────────────────────
seccion("Incapacidad y vacaciones (7 h; no domingo ni festivo; requiere turno real)");
{
  const { semana } = calcular([["C", "I", "I", "I", "I", "I", "I"]]);
  assert("Incapacidad lunes a sábado sin trabajo: 0 horas computables", semana.resumen.horasIncapacidad, 0);
  assert("Incapacidad lunes a sábado sin trabajo: 0 extras", extras(semana.resumen), 0);
  assert("Incapacidad lunes a sábado sin trabajo: no genera horas trabajadas", semana.resumen.totalHoras, 0);
  assert("Incapacidad lunes a sábado sin trabajo: deuda cubierta", semana.resumen.horasDeuda, 0);
}
{
  const { semana } = calcular([["I", "D", "C", "C", "C", "C", "C"]]);
  assert("Incapacidad en domingo: 0 horas reconocidas", semana.turnos[0].horasIncapacidad, 0);
}
{
  const { semana } = calcular([["C", "I", "D", "C", "C", "C", "C"]]);
  assert("Incapacidad lunes + un turno trabajado: 7 horas reconocidas", semana.resumen.horasIncapacidad, 7);
  assert("El día de incapacidad no genera horas ordinarias", semana.turnos[1].horasOrdinarias, 0);
}
{
  // Ejemplo obligatorio 2.3: 3 turnos de 11 h + 7 h de incapacidad = 40,33 h
  const { semana } = calcular([["I", "I", "D", "D", "D", "C", "C"]]);
  assert("Ejemplo 2.3: 33 horas trabajadas", r2(semana.resumen.totalHoras), 33);
  assert("Ejemplo 2.3: 7 h de incapacidad (el domingo no suma)", semana.resumen.horasIncapacidad, 7);
  assert("Ejemplo 2.3: 0 extras (40,33 < 42)", extras(semana.resumen), 0);
}
{
  // Vacaciones lun–mié (21 h) y luego tres turnos de 11 h (33 h): las vacaciones cuentan
  // para la jornada pero no para extras → 33 h trabajadas < 42 → 0 extras
  const { semana } = calcular([["V", "V", "V", "V", "D", "D", "D"]]);
  assert("Vacaciones en domingo: 0 horas", semana.turnos[0].horasVacaciones, 0);
  assert("Vacaciones lun–mié: 21 horas reconocidas", semana.resumen.horasVacaciones, 21);
  assert("Vacaciones no generan extras: 0 extras con 33 h de turnos", extras(semana.resumen), 0);
  assert("Vacaciones: las 33 h de turnos son ordinarias", r2(semana.resumen.horasOrdinarias), 33);
  assert("Vacaciones cubren la jornada: 0 horas faltantes", semana.resumen.horasDeuda, 0);
}
{
  const { semana } = calcular([["C", "V", "D", "C", "C", "C", "C"]], { inicio: SEMANA_FESTIVO });
  assert("Vacaciones en festivo (lunes 16-nov-2026): 0 horas", semana.turnos[1].horasVacaciones, 0);
  assert("El festivo queda identificado", semana.turnos[1].esFestivo, true);
}
{
  const { resultados } = calcular([
    ["I", "I", "I", "I", "I", "I", "I"],
    ["C", "S7", "S7", "S7", "S7", "S7", "S7"],
  ]);
  assert("Semana completa incapacitado: 0 horas al tope", resultados[0].resumen.horasIncapacidad, 0);
  assert("Semana completa incapacitado: no altera la semana siguiente", extras(resultados[1].resumen), 0);
}
{
  const { semana } = calcular([["C", "PR", "D", "D", "D", "D", "C"]]);
  assert("Permiso remunerado no suma al tope (44 h trabajadas → 2 extras)", extras(semana.resumen), 2);
}

// ─── Clasificación horaria ────────────────────────────────────────────────
seccion("Clasificación nocturna, festiva y cruces de medianoche");
{
  const { semana } = calcular([["C", "C", "NM", "C", "C", "C", "C"]]);
  assert("Turno nocturno 22:00–06:00 un martes: 8 h nocturnas", r2(semana.turnos[2].horasNocturnas), 8);
}
{
  const { semana } = calcular([["C", "C", "C", "C", "C", "C", "NM"]]);
  const sabado = semana.turnos[6];
  assert("Sábado 22:00 → domingo 06:00: 2 h nocturnas del sábado", r2(sabado.horasNocturnas), 2);
  assert("Sábado 22:00 → domingo 06:00: 6 h nocturnas festivas del domingo", r2(sabado.horasNocturnasFestivas), 6);
}
{
  const { app, semana } = calcular([["C", "C", "24T", "C", "C", "C", "C"]], { almuerzo: { tipo: "predefinido", tiempoEnHoras: 0.5 } });
  const t = semana.turnos[2];
  assert("Turno de 24 h con 2 pausas de 30 min: 23 horas", r2(t.totalHoras), 23);
  assert("Turno de 24 h: 12,5 h diurnas", r2(t.horasOrdinarias), 12.5);
  assert("Turno de 24 h: 10,5 h nocturnas", r2(t.horasNocturnas), 10.5);
  void app;
}
{
  // 35 h antes del sábado y turno de madrugada 04:00–12:00: el tope se cruza a las 11:00.
  // Antes se procesaban primero las horas diurnas y la extra salía (mal) nocturna.
  const { semana } = calcular([["C", "S7", "S7", "S7", "S7", "S7", "MA"]]);
  const sabado = semana.turnos[6];
  assert("Cruce del tope en orden cronológico: 2 h nocturnas ordinarias (04–06)", r2(sabado.horasNocturnas), 2);
  assert("Cruce del tope: 1 h extra diurna (11–12), no nocturna", [r2(sabado.extrasOrdinarias), r2(sabado.extrasNocturnas)], [1, 0]);
}
{
  // Tope alcanzado antes del sábado: el turno nocturno del sábado es todo extra
  const { semana } = calcular([["C", "S7", "S7", "S7", "S7", "S7", "S7"], ], {});
  void semana;
  const r = calcular([["C", "S7", "S7", "S7", "S7", "S7", "NM"]]).semana;
  // 35 h antes del sábado: 7 h ordinarias y 1 h extra (la última, ya en domingo)
  const sab = r.turnos[6];
  assert("Sábado nocturno que cruza el tope: solo el excedente es extra", r2(extras(sab)), 1);
  assert("El excedente cae en domingo: extra nocturna festiva", r2(sab.extrasNocturnasFestivas), 1);
}

// ─── Alimentación ─────────────────────────────────────────────────────────
seccion("Descuento de alimentación");
{
  const app = crearApp();
  assert("30 minutos: 12 h → 11,5 h", app.calcularHorasTurnoConAlmuerzo("07:00", "19:00", { tipo: "predefinido", tiempoEnHoras: 0.5 }), 11.5);
  assert("1 hora: 12 h → 11 h", app.calcularHorasTurnoConAlmuerzo("07:00", "19:00", { tipo: "predefinido", tiempoEnHoras: 1 }), 11);
  assert("Personalizado 12:00–13:30: 12 h → 10,5 h", app.calcularHorasTurnoConAlmuerzo("07:00", "19:00", { tipo: "personalizado", inicio: "12:00", fin: "13:30" }), 10.5);
  assert("Sin almuerzo: 12 h", app.calcularHorasTurnoConAlmuerzo("07:00", "19:00", { tipo: "sin-almuerzo" }), 12);
}

// ─── Turnos dinámicos ─────────────────────────────────────────────────────
seccion("Eliminación de turnos dinámicos");
{
  const app = crearApp();
  const emp = agregarEmpleado(app, { inicio: SEMANA, semanas: [["C", "MA", "MA", "D", "C", "C", "C"]] });
  app.guardarConfiguracion();
  const eliminado = app.eliminarTurnoDinamico("MA", { confirmar: false });
  const guardada = JSON.parse(localStorage.getItem("configuracionTurnos"));
  assert("El turno se elimina", eliminado, true);
  assert("Desaparece de la configuración", "MA" in app.configuracion.turnosDinamicos, false);
  assert("Desaparece del selector de tipos", "MA" in app.tiposTurno, false);
  assert("Desaparece de la configuración guardada", "MA" in guardada.turnosDinamicos, false);
  assert("Se eliminan sus referencias en la programación", [...emp.turnosGuardados.values()].some((t) => t.turno === "MA"), false);
  assert("Las demás asignaciones se conservan", [...emp.turnosGuardados.values()].filter((t) => t.turno === "D").length, 1);
  assert("Los turnos base están protegidos", app.eliminarTurnoDinamico("D", { confirmar: false }), false);
}
seccion("Crear y editar turnos (modal)");
{
  const app = crearApp();
  const emp = agregarEmpleado(app, { inicio: SEMANA, semanas: [["C", "MA", "C", "C", "C", "C", "C"]] });
  assert("No crea sin nombre", app.guardarTurnoDinamico({ nombre: " ", codigo: "T9", inicio: "08:00", fin: "16:00" }).ok, false);
  assert("No acepta código repetido", app.guardarTurnoDinamico({ nombre: "X", codigo: "D", inicio: "08:00", fin: "16:00" }).error, "El código D ya está en uso.");
  assert("No acepta código de concepto", app.guardarTurnoDinamico({ nombre: "X", codigo: "I", inicio: "08:00", fin: "16:00" }).ok, false);
  assert("No acepta código inválido", app.guardarTurnoDinamico({ nombre: "X", codigo: "T 1", inicio: "08:00", fin: "16:00" }).ok, false);
  const r = app.guardarTurnoDinamico({ nombre: "Tarde", codigo: "tr", inicio: "14:00", fin: "22:00", color: "#14B8A6", descontarAlimentacion: false });
  assert("Crea el turno al guardar (código en mayúsculas)", [r.ok, r.codigo, app.tiposTurno.TR && app.tiposTurno.TR.nombre], [true, "TR", "Tarde"]);
  app.guardarTurnoDinamico({ nombre: "Madrugada", codigo: "MD", inicio: "04:00", fin: "12:00", color: "#fecaca", descontarAlimentacion: false }, "MA");
  assert("Editar código migra los días asignados", [...emp.turnosGuardados.values()].map((t) => t.turno).includes("MD"), true);
  assert("El código anterior desaparece", "MA" in app.configuracion.turnosDinamicos, false);
  assert("Turno base: no permite cambiar su código", app.guardarTurnoDinamico({ nombre: "Día", codigo: "DD", inicio: "06:00", fin: "18:00" }, "D").ok, false);
  const ok = app.guardarTurnoDinamico({ nombre: "Día", codigo: "D", inicio: "06:00", fin: "14:00", color: "#FDE68A" }, "D");
  assert("Turno base: sí permite cambiar horario", [ok.ok, app.configuracion.turnosDinamicos.D.fin], [true, "14:00"]);
}
{
  const app = crearApp();
  localStorage.setItem("configuracionTurnos", JSON.stringify({
    ...app.configuracion,
    versionTurnos: undefined,
    turnosDinamicos: {
      D: { codigo: "D", nombre: "Día", inicio: "07:00", fin: "19:00", color: "#fef3c7", activo: true },
      N: { codigo: "N", nombre: "Noche", inicio: "19:00", fin: "07:00", color: "#123456", activo: true },
      "24T": { codigo: "24T", nombre: "24 Horas", inicio: "07:00", fin: "07:00", color: "#e9d5ff", activo: true },
    },
  }));
  const conf = app.cargarConfiguracion();
  assert("Colores base: Día amarillo claro y 24 h violeta (desde el color anterior)", [conf.turnosDinamicos.D.color, conf.turnosDinamicos["24T"].color], ["#FDE68A", "#8B5CF6"]);
  assert("Colores base: Noche pasa a azul aunque tuviera otro color (migración única)", conf.turnosDinamicos.N.color, "#3B82F6");
  const yaMigrada = { ...conf, turnosDinamicos: { ...conf.turnosDinamicos, N: { ...conf.turnosDinamicos.N, color: "#123456" } } };
  localStorage.setItem("configuracionTurnos", JSON.stringify(yaMigrada));
  assert("Después de migrar, un color elegido por el usuario se respeta", app.cargarConfiguracion().turnosDinamicos.N.color, "#123456");
  localStorage.clear();
  const nueva = crearApp().cargarConfiguracion();
  assert("Instalación nueva: Noche azul", nueva.turnosDinamicos.N.color, "#3B82F6");
}

seccion("Eliminar empleado");
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "D", "D", "C", "C", "C", "C"]] });
  agregarEmpleado(app, { documento: "2", inicio: SEMANA, semanas: [["C", "N", "N", "C", "C", "C", "C"]] });
  app.guardarEstadoProgramacion();
  app.eliminarEmpleado("1", { confirmar: false });
  const guardado = JSON.parse(localStorage.getItem("programacionTurnos_v1"));
  assert("Eliminar empleado: sale de la programación", [...app.empleados.keys()], ["2"]);
  assert("Eliminar empleado: sale de lo guardado", guardado.empleados.map((e) => e.documento), ["2"]);
}

// ─── Pre-guardado ─────────────────────────────────────────────────────────
seccion("Pre-guardado y recuperación");
{
  const app = crearApp();
  const emp = agregarEmpleado(app, { documento: "0123", inicio: SEMANA, semanas: [["C", "D", "I", "V", "PR", "N", "C"]] });
  emp.turnosGuardados.set(app._fechaKey(new Date(2026, 9, 24)), { turno: "M", inicioManual: "08:00", finManual: "12:00" });
  assert("Pre-guardar guarda en el navegador", app.preGuardarTurnosEmpleado("0123", { silencioso: true }), true);

  const otra = crearApp();
  localStorage.setItem("programacionTurnos_v1", JSON.stringify(app.serializarProgramacion()));
  const datos = otra.leerEstadoProgramacion();
  otra.restaurarProgramacionDesdeDatos(datos);
  const recuperado = otra.empleados.get("0123");
  assert("Se recupera el empleado (conserva ceros iniciales)", recuperado && recuperado.documento, "0123");
  assert("Se recuperan todos los turnos", Object.fromEntries(recuperado.turnosGuardados), Object.fromEntries(emp.turnosGuardados));
  assert("Se recupera el estado pre-guardado", recuperado.preGuardado, true);
  otra.calcularTurnos();
  app.calcularTurnos();
  assert("La programación recuperada calcula igual", recuperado.resultados[0].resumen, emp.resultados[0].resumen);
}

// ─── Resultados individuales y exportación ────────────────────────────────
seccion("Resultados individuales y exportación a Excel");
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "1", nombre: "Ana", inicio: SEMANA, semanas: [["C", "V", "V", "V", "D", "D", "D"]] });
  agregarEmpleado(app, { documento: "2", nombre: "Luis", inicio: SEMANA, semanas: [["C", "S7", "S7", "S7", "S7", "S7", "X10"]] });

  app.calcularTurnos(["1"]);
  assert("Resultado individual: solo el empleado seleccionado", app._empleadosEnResultados().map((e) => e.documento), ["1"]);
  const libroIndividual = app.construirLibroExcel();
  const informe = libroIndividual.hojas.find((h) => h.nombre === "Informe Horas Extras").filas;
  assert("Exportación individual: solo filas del empleado", informe.slice(2, -1).every((f) => f[0] === "1"), true);

  app.calcularTurnos(null);
  assert("Resultado general: todos los empleados", app._empleadosEnResultados().map((e) => e.documento), ["1", "2"]);
  const libro = app.construirLibroExcel();
  const hoja = (nombre) => libro.hojas.find((h) => h.nombre === nombre);
  assert("Hojas con nombres claros",
    libro.hojas.map((h) => h.nombre),
    ["Informe Horas Extras", "Novedades de Nómina", "Liquidación de Pago", "Resumen Total Horas", "Semana 1", "Resumen de Turnos", "Reglas aplicadas"]);

  const ana = app.empleados.get("1");
  const resumenAna = app.calcularResumenPeriodo(ana);
  const filasResumen = hoja("Resumen Total Horas").filas;
  const valor = (doc, concepto) => {
    let actual = null;
    for (const f of filasResumen) {
      if (f[1]) actual = f[1];
      if (actual === doc && f[2] === concepto) return f[3];
    }
    return undefined;
  };
  assert("Excel = pantalla: horas ordinarias", valor("1", "Horas Ordinarias"), resumenAna.horasOrdinarias);
  assert("Excel = pantalla: vacaciones reconocidas", valor("1", "Horas reconocidas por vacaciones"), resumenAna.horasVacaciones);
  assert("Excel = pantalla: total trabajadas", valor("1", "TOTAL HORAS TRABAJADAS"), resumenAna.totalHoras);

  const liq = app.calcularLiquidacionEmpleado(ana);
  const filaTotalLiq = hoja("Liquidación de Pago").filas.find((f) => f[2] === "TOTAL ANA");
  assert("Excel = pantalla: total liquidación", filaTotalLiq[5], Math.round(liq.total));

  const semana1 = hoja("Semana 1").filas;
  const totalAna = semana1.find((f) => f[0] === "TOTAL ANA");
  const semanaAna = ana.resultados[0].resumen;
  assert("Hoja semanal: totales alineados con sus columnas",
    totalAna.slice(7, 15),
    ["horasOrdinarias", "horasNocturnas", "horasFestivas", "horasNocturnasFestivas", "extrasOrdinarias", "extrasNocturnas", "extrasFestivas", "extrasNocturnasFestivas"].map((k) => semanaAna[k]));
  assert("Hoja semanal: 'Horas x Turno' = suma de categorías (sin duplicar)", totalAna[15], r2(semanaAna.totalHoras));
  assert("Hoja semanal: 7 filas por empleado (domingo a sábado)", semana1.filter((f) => f[1] === "1" && !String(f[0]).startsWith("TOTAL")).length, 7);

  const novedades = hoja("Novedades de Nómina").filas;
  assert("Novedades: las 3 fechas de vacaciones de Ana", novedades.filter((f) => f[0] === "1" && f[5] === "V").map((f) => f[2]),
    [19, 20, 21].map((d) => new Date(2026, 9, d).toLocaleDateString("es-CO")));
  assert("Informe: incluye las fechas de vacaciones", informe.length > 0 && hoja("Informe Horas Extras").filas.filter((f) => f[0] === "1" && f[3] === "Vacaciones").length, 3);

  const filasInforme = hoja("Informe Horas Extras").filas.slice(2, -1);
  const claves = filasInforme.map((f) => `${f[0]}|${f[2]}`);
  assert("Informe: sin registros duplicados", new Set(claves).size, claves.length);
  const totalExtrasInforme = r2(filasInforme.reduce((acc, f) => acc + (Number(f[7]) || 0), 0));
  const totalExtrasPantalla = r2(["1", "2"].reduce((acc, d) => acc + app.calcularResumenPeriodo(app.empleados.get(d)).extrasOrdinarias, 0));
  assert("Informe: total de extras diurnas = pantalla", totalExtrasInforme, totalExtrasPantalla);
  assert("Informe: números como números (no texto)", typeof filasInforme.find((f) => f[0] === "2")[6], "number");
}

// ─── Validaciones y configuración ─────────────────────────────────────────
seccion("Documento, contraseña y colores fijos");
{
  const app = crearApp();
  assert("Documento: quita letras, espacios y símbolos", app.normalizarDocumento(" 01 2a-3."), "0123");
  assert("Documento válido solo con dígitos", [app.esDocumentoValido("0123"), app.esDocumentoValido("12a"), app.esDocumentoValido("")], [true, false, false]);
  assert("Contraseña correcta: Alejostone", app.validarClaveConfiguracion("Alejostone"), true);
  assert("Contraseña anterior ya no sirve", app.validarClaveConfiguracion("Alejostone13"), false);

  app.configuracion.tiposTurnoEspeciales.I.color = "#000000";
  app.actualizarTiposTurno();
  assert("El color de incapacidad es configurable y se aplica en todo el sistema",
    [app.obtenerColorTurno("I").bg, app.tiposTurno.I.color, app._colorTurno("I")], ["#000000", "#000000", "#000000"]);
  assert("Colores de fábrica de los demás conceptos", ["SC", "PR", "A", "V"].map((c) => app.tiposTurno[c].color),
    ["#9E9E9E", "#9CCC65", "#E53935", "#2E7D32"]);

  localStorage.setItem("configuracionTurnos", JSON.stringify({
    ...app.configuracion,
    versionConceptos: 3,
    tiposTurnoEspeciales: {
      ...app.configuracion.tiposTurnoEspeciales,
      I: { nombre: "Incapacitado", horas: 7.33, descripcion: "Incapacidad", color: "#42A5F5" },
      V: { nombre: "Vacaciones", horas: 7.33, descripcion: "Vacaciones", color: "#2E7D32" },
      PR: { nombre: "Permiso remunerado", horas: 8, descripcion: "Permiso remunerado", color: "#9CCC65" },
    },
  }));
  const migrada = app.cargarConfiguracion();
  assert("Migración v4: incapacidad guardada en 7,33 h vuelve a 7 h", migrada.tiposTurnoEspeciales.I.horas, 7);
  assert("Migración v4: vacaciones guardadas en 7,33 h vuelven a 7 h", migrada.tiposTurnoEspeciales.V.horas, 7);
  assert("Migración v4: un valor personalizado se respeta (PR 8 h)", migrada.tiposTurnoEspeciales.PR.horas, 8);
  assert("Migración: se respeta el color guardado", migrada.tiposTurnoEspeciales.I.color, "#42A5F5");
  assert("Migración v5: efectos explícitos (I, V, PR jornada; A no aplica; SC reduce el tope)",
    ["I", "V", "PR", "A", "SC"].map((c) => migrada.tiposTurnoEspeciales[c].comportamiento),
    ["jornada", "jornada", "jornada", "ninguno", "reduce_tope"]);
  assert("Migración v5: se informan I y V en el Excel, PR no", ["I", "V", "PR"].map((c) => migrada.tiposTurnoEspeciales[c].informarExcel), [true, true, false]);
  localStorage.clear();
  const nueva = crearApp().configuracion.tiposTurnoEspeciales;
  assert("Instalación nueva: incapacidad y vacaciones de 7 h", [nueva.I.horas, nueva.V.horas], [7, 7]);
}

seccion("Período y regla de 24 horas");
{
  const app = crearApp();
  const r = app.resumirPeriodo(new Date(2026, 10, 1), new Date(2026, 10, 30));
  assert("Noviembre 2026: 30 días, 5 semanas, 2 festivos entre semana", r, { dias: 30, semanas: 5, festivos: 2 });
  const q = app.resumirPeriodo(new Date(2026, 10, 3), new Date(2026, 10, 21));
  assert("3 al 21 nov: 19 días, 3 semanas, 1 festivo", q, { dias: 19, semanas: 3, festivos: 1 });
  assert("Fin antes del inicio: sin resumen", app.resumirPeriodo(new Date(2026, 10, 5), new Date(2026, 10, 1)), null);
  const regla = app._htmlReglaTurno({ inicio: "19:00", fin: "07:00", color: "#3B82F6", descontarAlimentacion: true }, { tipo: "predefinido", tiempoEnHoras: 0.5 });
  assert("Regla de turno nocturno: se parte en la medianoche (2 tramos)", (regla.match(/class=\"regla-turno\"/g) || []).length, 2);
  assert("Regla: muestra la pausa de alimentación", regla.includes("regla-pausa"), true);
  const r24 = app._htmlReglaTurno({ inicio: "07:00", fin: "07:00", color: "#8B5CF6", descontarAlimentacion: true }, { tipo: "predefinido", tiempoEnHoras: 0.5 });
  assert("Regla de 24 h: dos pausas", (r24.match(/regla-pausa/g) || []).length, 2);
}

seccion("Excel: separación por semana");
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "100", nombre: "Alejo", inicio: "2026-11-01", semanas: [
    ["D", "D", "D", "D", "D", "N", "24T"],
    ["I", "I", "I", "I", "I", "D", "N"],
  ] });
  agregarEmpleado(app, { documento: "200", nombre: "Luis", inicio: "2026-11-01", semanas: [["C", "D", "D", "C", "C", "C", "C"], ["C", "C", "C", "C", "C", "C", "C"]] });
  app.calcularTurnos();
  const informe = app.construirLibroExcel().hojas.find((h) => h.nombre === "Informe Horas Extras");
  const fila = (r) => informe.filas[r];
  assert("Línea al empezar la semana 2 (domingo 8 nov)", informe.separadores.map((r) => fila(r)[2]), [new Date(2026, 10, 8).toLocaleDateString("es-CO")]);
  assert("Línea más gruesa al cambiar de empleado", informe.separadoresEmpleado.map((r) => fila(r)[0]), ["200"]);
  const nov = app.construirLibroExcel().hojas.find((h) => h.nombre === "Novedades de Nómina");
  assert("Novedades: sin separador dentro de una misma semana", nov.separadores.length + nov.separadoresEmpleado.length, 0);
}

seccion("Motor de festivos de Colombia");
{
  const app = crearApp();
  const lista = (anio) => app.calcularFestivosColombia(anio).map((f) => app._fechaKey(f.fecha));
  // Lista oficial publicada (19 festivos por año)
  const oficial2026 = ["2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18", "2026-06-08", "2026-06-15", "2026-06-29", "2026-07-13", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12", "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25"];
  const oficial2027 = ["2027-01-01", "2027-01-11", "2027-03-22", "2027-03-25", "2027-03-26", "2027-05-01", "2027-05-10", "2027-05-31", "2027-06-07", "2027-07-05", "2027-07-12", "2027-07-20", "2027-08-07", "2027-08-16", "2027-10-18", "2027-11-01", "2027-11-15", "2027-12-08", "2027-12-25"];
  const anterior2025 = ["2025-01-01", "2025-01-06", "2025-03-24", "2025-04-17", "2025-04-18", "2025-05-01", "2025-06-02", "2025-06-23", "2025-06-30", "2025-07-20", "2025-08-07", "2025-08-18", "2025-10-13", "2025-11-03", "2025-11-17", "2025-12-08", "2025-12-25"];
  assert("2026: los 19 festivos oficiales", lista(2026), oficial2026);
  assert("2027: los 19 festivos oficiales", lista(2027), oficial2027);
  assert("2025: igual a la lista anterior (San Pedro y Sagrado Corazón coinciden el 30 jun)", [...new Set(lista(2025))], anterior2025);
  assert("Nombre del festivo", app.nombreFestivo(new Date(2026, 9, 12)), "Día de la Raza");
  assert("Años futuros también se calculan (Navidad 2031)", app.esFestivo(new Date(2031, 11, 25)), true);
  assert("Un día normal no es festivo", app.esFestivo(new Date(2026, 9, 13)), false);
}

seccion("V10: incapacidad y vacaciones no cargan a extras");
{
  // Caso de la imagen: dom 8 a sáb 14 nov 2026: I, I, I y cuatro turnos de 11 h (44 h)
  const { semana } = calcular([["I", "I", "I", "D", "D", "D", "D"]], { inicio: "2026-11-08" });
  assert("Solo los turnos suman extras: 44 h − 42 = 2 extras", extras(semana.resumen), 2);
  assert("Las 2 extras caen el sábado 14", [r2(extras(semana.turnos[5])), r2(extras(semana.turnos[6]))], [0, 2]);
  assert("La incapacidad se sigue informando: 7 h lunes y martes", [semana.turnos[0].horasIncapacidad, semana.turnos[1].horasIncapacidad, semana.turnos[2].horasIncapacidad], [0, 7, 7]);
  assert("Total de incapacidad reconocida en la semana: 14 h", semana.resumen.horasIncapacidad, 14);
}

seccion("Configuración del sistema integrada con el motor");
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "S7", "S7", "S7", "S7", "S7", "X10"]] });
  app.calcularTurnos();
  const antes = app.calcularLiquidacionEmpleado(app.empleados.get("1")).total;

  const b = app.crearBorradorConfiguracion();
  assert("El borrador trae los valores actuales", [b.porcentajes.extraDiurna, b.nocturno.inicio, b.codigos.horasExtrasDiurnas, b.conceptos.I.horas], [25, "19:00", "045", 7]);
  b.porcentajes.extraDiurna = 50;
  assert("Editar el borrador no cambia el motor hasta guardar", app.configuracion.extraDiurna.porcentaje, 25);

  b.codigos.horasExtrasNocturnas = "045";
  b.nocturno.fin = "19:00";
  b.conceptos.I.horas = 30;
  b.porcentajes.recargoFestivo = -5;
  const errores = app.validarBorradorConfiguracion(b).map((e) => e.campo);
  assert("Validación: código repetido, horario igual, horas y porcentaje fuera de rango",
    [errores.includes("codigo-horasExtrasNocturnas"), errores.includes("nocturno"), errores.includes("concepto-horas-I"), errores.includes("porcentaje-recargoFestivo")],
    [true, true, true, true]);

  const ok = app.crearBorradorConfiguracion();
  ok.porcentajes.extraDiurna = 50;
  assert("Un borrador correcto no tiene errores", app.validarBorradorConfiguracion(ok), []);
  app.aplicarBorradorConfiguracion(ok);
  app.calcularTurnos();
  const despues = app.calcularLiquidacionEmpleado(app.empleados.get("1")).total;
  const valorHora = 1750905 / 210;
  assert("Divisor de la hora con jornada de 42 h", app.horasMensualesOrdinarias(), 210);
  assert("Hora ordinaria con el mínimo 2026: $8.338", Math.round(app._valorHoraBase().valorHora), 8338);
  assert("Guardar aplica el porcentaje: 3 extras pasan de 125% a 150%", Math.round(despues - antes), Math.round(3 * valorHora * 0.25));
  assert("Se guarda en el navegador", JSON.parse(localStorage.getItem("configuracionTurnos")).extraDiurna.porcentaje, 50);
}

seccion("Efecto configurable de los conceptos");
{
  // Lunes V y martes a sábado 10 h: 50 h trabajadas
  const semanaV = (efecto, informar) => {
    const app = crearApp();
    const b = app.crearBorradorConfiguracion();
    b.conceptos.V.comportamiento = efecto;
    if (informar !== undefined) b.conceptos.V.informarExcel = informar;
    app.aplicarBorradorConfiguracion(b);
    agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "V", "X10", "X10", "X10", "X10", "X10"]] });
    app.calcularTurnos();
    return app.empleados.get("1").resultados[0];
  };
  let s = semanaV("jornada");
  assert("Vacaciones 'aplica para jornada': extras solo de lo trabajado (50 − 42 = 8)", [extras(s.resumen), s.resumen.horasVacaciones, s.resumen.horasDeuda], [8, 7, 0]);
  s = semanaV("jornada_extras");
  assert("Vacaciones 'jornada y extras': 7 h cuentan hacia las 42 → 7 + 50 − 42 = 15 extras", [extras(s.resumen), s.resumen.horasVacaciones], [15, 7]);
  s = semanaV("ninguno");
  assert("Vacaciones 'no aplica': no cubre jornada ni se informa", [extras(s.resumen), s.resumen.horasVacaciones, s.horasEquivalentesTope], [8, 0, 0]);
  s = semanaV("jornada", false);
  assert("Sin 'informar en el Excel': cubre la jornada pero no se informa", [s.resumen.horasVacaciones, s.horasEquivalentesTope], [0, 7]);

  const app = crearApp();
  agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "A", "X10", "X10", "X10", "X10", "X10"]] });
  app.calcularTurnos();
  assert("Ausencia 'no aplica': las horas sobre 42 trabajadas son extras (50 − 42 = 8)", extras(app.empleados.get("1").resultados[0].resumen), 8);

  const malo = app.crearBorradorConfiguracion();
  malo.conceptos.V.comportamiento = "resta";
  malo.conceptos.I.color = "azul";
  const campos = app.validarBorradorConfiguracion(malo).map((e) => e.campo);
  assert("Validación: efecto y color inválidos", [campos.includes("concepto-efecto-V"), campos.includes("concepto-color-I")], [true, true]);

  const otro = crearApp();
  otro.configuracion.tiposTurnoEspeciales.PNR = { nombre: "Permiso no remunerado", horas: 7, descripcion: "Permiso no remunerado", color: "#546E7A" };
  assert("Un 'permiso no remunerado' sin efecto guardado no se toma como remunerado", otro._obtenerComportamientoConceptoEspecial("PNR"), "ninguno");
}

seccion("Empleados guardados (maestro) y copia de turnos");
{
  const app = crearApp();
  const r = app.importarMaestroDesdeFilas([
    ["Documento", "Nombre completo", "Salario mensual", "Cargo"],
    [1012345678, "  Ana María   Pérez ", 1750905, "Auxiliar"],
    ["0098765432", "Luis Gómez", "2.500.000", ""],
    ["", "Sin documento", 1750905, ""],
    ["12a", "Documento malo", 1750905, ""],
    [1012345678, "Repetido", 1750905, ""],
    ["", "", "", ""],
  ]);
  assert("Carga desde Excel: 2 nuevos y 3 filas con error (sin documento, con letras, repetido)",
    [r.nuevos, r.actualizados, r.errores.map((e) => e.fila)], [2, 0, [4, 5, 6]]);
  assert("Se normalizan nombre, salario y el 0 inicial del documento",
    app.leerMaestro().map((e) => [e.documento, e.nombre, e.salario]),
    [["1012345678", "Ana María Pérez", 1750905], ["0098765432", "Luis Gómez", 2500000]]);
  const r2b = app.importarMaestroDesdeFilas([["Documento", "Nombre completo", "Salario mensual"], ["0098765432", "Luis Gómez", 2600000]]);
  assert("Volver a cargar un documento lo actualiza", [r2b.nuevos, r2b.actualizados, app.buscarEnMaestro("0098765432").salario], [0, 1, 2600000]);
  assert("Archivo sin títulos: se explica el error", app.importarMaestroDesdeFilas([["a", "b"]]).errores.length, 1);
  assert("El formato de carga trae las columnas esperadas", app.construirFormatoMaestro()[0].filas[0], ["Documento", "Nombre completo", "Salario mensual", "Cargo"]);

  const b = app.crearBorradorConfiguracion();
  b.salarioMinimo = 1900000;
  app.aplicarBorradorConfiguracion(b);
  assert("Al subir el salario mínimo, quien lo ganaba en Empleados pasa al nuevo",
    [app.buscarEnMaestro("1012345678").salario, app.buscarEnMaestro("0098765432").salario], [1900000, 2600000]);

  const origen = agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "D", "N", "C", "D", "D", "V"], ["D", "C", "C", "N", "N", "C", "D"]] });
  agregarEmpleado(app, { documento: "2", inicio: SEMANA, semanas: [["D", "D", "D", "D", "D", "D", "D"], ["N", "N", "N", "N", "N", "N", "N"]] });
  const turnosDe = (doc) => [...app.empleados.get(doc).turnosGuardados.entries()].sort().map(([k, v]) => `${k}:${v.turno}`).join(",");
  app.copiarTurnosEntreEmpleados("1", "2", 2);
  assert("Copiar una semana: solo cambia esa semana", turnosDe("2").includes("2026-10-18:D") && turnosDe("2").includes("2026-10-25:D") && turnosDe("2").includes("2026-10-26:C"), true);
  const dias = app.copiarTurnosEntreEmpleados("1", "2");
  assert("Copiar todo el período: quedan iguales", [dias, turnosDe("2") === turnosDe("1")], [14, true]);
  assert("Copiar sobre sí mismo no hace nada", app.copiarTurnosEntreEmpleados("1", "1"), 0);
  origen.turnosGuardados.get("2026-10-19").turno = "N";
  assert("La copia es independiente del original", app.empleados.get("2").turnosGuardados.get("2026-10-19").turno, "D");
  localStorage.clear();
}

seccion("Cierre de períodos e historial");
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "1", nombre: "Ana", inicio: SEMANA, semanas: [["C", "X10", "X10", "X10", "X10", "X10", "X10"]] });
  agregarEmpleado(app, { documento: "2", nombre: "Luis", salario: 3000000, inicio: SEMANA, semanas: [["C", "S7", "S7", "S7", "S7", "S7", "S7"]] });
  app.calcularTurnos();
  const enPesos = app.resumenEnPesos();
  const valorHora = 1750905 / 210;
  assert("Resumen en pesos: 18 extras diurnas de Ana a 125 %", [enPesos.filas[0].horasExtras, enPesos.filas[0].valorExtras], [18, Math.round(18 * valorHora * 1.25)]);
  assert("Total de la nómina = suma de los empleados", enPesos.totales.total, enPesos.filas.reduce((s, f) => s + f.total, 0));

  const registro = app.cerrarPeriodoActual({ confirmar: false });
  assert("Cerrar período lo guarda en el historial", [app.leerHistorial().length, registro.inicio, registro.fin], [1, "2026-10-18", "2026-10-24"]);

  const b = app.crearBorradorConfiguracion();
  b.porcentajes.extraDiurna = 50;
  app.aplicarBorradorConfiguracion(b);
  app.calcularTurnos();
  const t = app.instanciaDePeriodoCerrado(app.leerHistorial()[0]);
  assert("El período cerrado conserva sus reglas aunque cambie la configuración",
    [Math.round(t.calcularLiquidacionEmpleado(t.empleados.get("1")).total), registro.resumen.filas[0].total], [registro.resumen.filas[0].total, registro.resumen.filas[0].total]);
  assert("…mientras el período actual ya usa el porcentaje nuevo", Math.round(app.calcularLiquidacionEmpleado(app.empleados.get("1")).total) > registro.resumen.filas[0].total, true);
  assert("El Excel del período cerrado se arma con sus datos", t.construirLibroExcel().hojas.some((h) => h.nombre === "Reglas aplicadas"), true);

  app.cerrarPeriodoActual({ confirmar: false });
  assert("Cerrar otra vez el mismo período lo reemplaza", app.leerHistorial().length, 1);
  assert("Período anterior para comparar", [app.periodoAnterior("2026-10-25")?.inicio, app.periodoAnterior("2026-10-18")], ["2026-10-18", null]);
  app.eliminarPeriodoCerrado(registro.id);
  assert("Eliminar un período cerrado", app.leerHistorial().length, 0);
  localStorage.clear();
}

seccion("Respaldo de datos");
{
  const app = crearApp();
  app.guardarConfiguracion();
  app.guardarEmpleadoMaestro({ documento: "1010", nombre: "Ana Pérez", salario: 1750905, cargo: "Auxiliar" });
  agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "D", "D", "D", "D", "D", "D"]] });
  app.calcularTurnos();
  app.cerrarPeriodoActual({ confirmar: false });
  const respaldo = JSON.parse(JSON.stringify(app.construirRespaldo()));
  assert("El respaldo trae configuración, programación, empleados y períodos cerrados",
    [Boolean(respaldo.datos.configuracion), respaldo.datos.programacion.empleados.length, respaldo.datos.empleados.length, respaldo.datos.periodosCerrados.length], [true, 1, 1, 1]);
  assert("Describe su contenido", app.describirRespaldo(respaldo), "configuración, 1 empleado guardado, 1 período cerrado, programación en curso con 1 empleado");
  assert("Un archivo que no es respaldo se rechaza", app.validarRespaldo({ hola: 1 }).length > 0, true);
  assert("Un respaldo dañado se rechaza", app.validarRespaldo({ ...respaldo, datos: { ...respaldo.datos, empleados: "x" } }).length, 1);

  localStorage.clear();
  assert("Al restaurar vuelven todos los datos", [app.aplicarRespaldo(respaldo), app.leerMaestro().length, app.leerHistorial().length, Boolean(app.leerEstadoProgramacion())], [[], 1, 1, true]);
  const nueva = new app.constructor({ skipUI: true });
  assert("Una app nueva arranca con la configuración restaurada", nueva.configuracion.tiposTurnoEspeciales.V.horas, 7);
  localStorage.clear();
}

seccion("Porcentajes por fecha de vigencia");
{
  const app = crearApp();
  assert("Viene programado el cambio de ley del 1 jul 2027", app.porcentajesProgramados().map((p) => p.desde), ["2027-07-01"]);
  assert("30 jun 2027: festivo 90 %", app.porcentajesEn("2027-06-30").recargoFestivo, 90);
  assert("1 jul 2027: festivo 100 %, extra festiva diurna 125 %, nocturna 175 %",
    [app.porcentajesEn("2027-07-01").recargoFestivo, app.porcentajesEn("2027-07-01").extraDiurnaFestiva, app.porcentajesEn("2027-07-01").extraNocturnaFestiva], [100, 125, 175]);
  // Domingo 27 jun (antes del cambio) y domingo 4 jul (después), 7 h cada uno, con lunes libre
  agregarEmpleado(app, { documento: "1", inicio: "2027-06-27", semanas: [
    ["S7", "C", "S7", "S7", "S7", "S7", "S7"],
    ["S7", "C", "S7", "S7", "S7", "S7", "S7"],
  ] });
  app.calcularTurnos();
  const emp = app.empleados.get("1");
  const festivos = app.calcularLiquidacionEmpleado(emp).conceptos.filter((c) => c.etiqueta === "Recargo Festivo").map((c) => [c.porcentaje, c.horas]);
  assert("Un período que cruza el cambio paga cada domingo con su porcentaje", festivos, [[90, 7], [100, 7]]);
  assert("La etiqueta muestra los dos porcentajes", app.textoPorcentajePeriodo(emp, "recargoFestivo"), "90% y 100%");
  const valorHora = 1750905 / 210;
  const totalFestivo = app.calcularLiquidacionEmpleado(emp).conceptos.filter((c) => c.etiqueta === "Recargo Festivo").reduce((s, c) => s + c.subtotal, 0);
  assert("Valor: 7 h × 90 % + 7 h × 100 %", Math.round(totalFestivo), Math.round(7 * valorHora * 0.9 + 7 * valorHora * 1.0));

  const otro = crearApp();
  otro.configuracion.porcentajesProgramados = [];
  assert("Si se borran los cambios programados, rige el porcentaje actual", otro.porcentajesEn("2027-08-01").recargoFestivo, 90);
}

seccion("Semana partida entre dos períodos");
{
  const periodo = (ini, fin) => {
    const app = crearApp();
    app.agregarEmpleado("1", "Prueba", 1750905, ini, fin);
    const emp = app.empleados.get("1");
    for (let d = 18; d <= 31; d++) {
      const fecha = new Date(2026, 9, d);
      emp.turnosGuardados.set(app._fechaKey(fecha), { turno: fecha.getDay() ? "X10" : "C" });
    }
    app.calcularTurnos();
    return { app, emp, r: app.calcularResumenPeriodo(emp) };
  };
  const p1 = periodo("2026-10-18", "2026-10-21"); // domingo a miércoles
  const p2 = periodo("2026-10-22", "2026-10-31"); // jueves a sábado siguiente
  assert("Período 1 paga solo sus días (30 h, 0 extras: aún no llega a 42)", [p1.r.totalHoras, extras(p1.r)], [30, 0]);
  assert("Período 2 paga sus días con la semana calculada desde el domingo (36 extras)", [p2.r.totalHoras, extras(p2.r)], [90, 36]);
  assert("Entre los dos se pagan 36 extras, como la semana real (no 54)", extras(p1.r) + extras(p2.r), 36);
  assert("La semana sigue calculándose completa (tope y horas de otro período)",
    [p2.emp.resultados[0].resumenSemanaCompleta.totalHoras, p2.emp.resultados[0].horasFueraDelPeriodo], [60, 30]);
  const informe = p1.app._generarDatosInformeHorasExtras().data;
  const fechaFuera = new Date(2026, 9, 22).toLocaleDateString("es-CO");
  assert("El informe para nómina no trae días de otro período", informe.some((f) => f[2] === fechaFuera), false);
}

seccion("Semanas con festivo entre semana");
{
  const semana = (inicio, turnos) => {
    const app = crearApp();
    agregarEmpleado(app, { documento: "1", inicio, semanas: [turnos] });
    app.calcularTurnos();
    return app.empleados.get("1").resultados[0];
  };
  // Lunes 2 nov 2026 es festivo (Todos los Santos)
  let s = semana("2026-11-01", ["C", "X10", "X10", "X10", "X10", "X10", "X10"]);
  assert("Festivo dentro de las 42 h: lleva recargo (10 h festivas, 0 extras ese día)",
    [r2(s.turnos[1].horasFestivas), extras(s.turnos[1])], [10, 0]);
  assert("El festivo trabajado cuenta para las 42 h → extras 60 − 42 = 18", extras(s.resumen), 18);
  assert("El tope sigue en 42 h", s.horasMaximas, 42);

  s = semana("2026-11-01", ["S7", "X10", "X10", "X10", "X10", "X10", "X10"]);
  assert("Sin días libres: el festivo suma para extras (domingo 7 extras + 25 de la semana = 32)", extras(s.resumen), 32);

  s = semana("2026-11-01", ["C", "C", "S7", "S7", "S7", "S7", "S7"]);
  assert("Festivo no trabajado: es descanso remunerado, no deja horas faltantes", s.resumen.horasDeuda, 0);
  s = semana("2026-11-01", ["C", "C", "X10", "X10", "X10", "X10", "X10"]);
  assert("Festivo no trabajado no baja el tope: 50 h → 8 extras (no 15)", extras(s.resumen), 8);

  // Viernes 25 dic 2026 es festivo (Navidad)
  s = semana("2026-12-20", ["C", "X10", "X10", "X10", "X10", "X10", "X10"]);
  assert("Festivo después de 40 h: 2 h con recargo, 8 h extras festivas; el sábado todo extra",
    [r2(s.turnos[5].horasFestivas), r2(s.turnos[5].extrasFestivas), extras(s.turnos[6])], [2, 8, 10]);
  s = semana("2026-12-20", ["C", "X10", "X10", "X10", "N", "C", "X10"]);
  assert("Turno nocturno que cruza al festivo: separa las horas de cada día",
    [r2(s.turnos[4].horasNocturnas), r2(s.turnos[4].horasNocturnasFestivas)], [5, 6]);
  assert("…y todas suman para las 42 h (51 − 42 = 9)", extras(s.resumen), 9);

  // Caso reportado por nómina (almuerzo de 1 h): 9 + 9 + 9 (festivo) + 13 + 9 = 49 h → 7 extras el sábado
  const semanaUnaHora = (inicio, turnos) => {
    const app = crearApp({ almuerzo: { tipo: "predefinido", tiempoEnHoras: 1 } });
    agregarEmpleado(app, { documento: "1", inicio, semanas: [turnos] });
    app.calcularTurnos();
    return app.empleados.get("1").resultados[0];
  };
  s = semanaUnaHora("2026-12-06", ["CD", "CD", "CD", "CN", "C", "C", "CD"]);
  assert("Semana real con festivo: 49 h trabajadas → 7 extras, todas el sábado",
    [r2(s.turnos.reduce((a, d) => a + d.totalHoras, 0)), extras(s.resumen), r2(s.turnos[6].extrasOrdinarias)], [49, 7, 7]);
  // 13 + 9 + 9 + 13 + 13 = 57 h: el tope se cumple a las 5 a. m. del festivo
  s = semanaUnaHora("2026-12-20", ["CN", "C", "CD", "CD", "CN", "CN", "C"]);
  assert("Noches en festivo después de 42 h: extras nocturnas y festivas nocturnas (15 en total)",
    [extras(s.resumen), extras(s.turnos[4]), r2(s.turnos[5].extrasNocturnasFestivas), r2(s.turnos[5].extrasNocturnas)], [15, 2, 5, 6]);

  s = semana("2026-10-18", ["C", "X10", "X10", "X10", "X10", "X10", "X10"]);
  assert("Semana sin festivo: sin cambios (60 − 42 = 18 extras)", extras(s.resumen), 18);
}

seccion("Salario mínimo configurable");
{
  const app = crearApp();
  assert("Por defecto: salario mínimo 2026", app.salarioMinimo(), 1750905);
  agregarEmpleado(app, { documento: "1", salario: 1750905, inicio: SEMANA, semanas: [["C", "S7", "S7", "S7", "S7", "S7", "X10"]] });
  agregarEmpleado(app, { documento: "2", salario: 3000000, inicio: SEMANA, semanas: [["C", "S7", "S7", "S7", "S7", "S7", "X10"]] });
  app.calcularTurnos();
  const antes = app.calcularLiquidacionEmpleado(app.empleados.get("1")).total;

  const malo = app.crearBorradorConfiguracion();
  malo.salarioMinimo = 50000;
  assert("Un salario mínimo fuera de rango no se acepta", app.validarBorradorConfiguracion(malo).map((e) => e.campo), ["salario-minimo"]);

  const b = app.crearBorradorConfiguracion();
  assert("El borrador trae el salario mínimo", b.salarioMinimo, 1750905);
  b.salarioMinimo = 1900000;
  app._borradorSistema = b;
  assert("Con el borrador abierto, la hora se calcula con el valor nuevo", Math.round(app._valorHoraBase().valorHora), Math.round(1900000 / 210));
  assert("El motor no cambia hasta guardar", app.salarioMinimo(), 1750905);

  const cambio = app.aplicarBorradorConfiguracion(b);
  app._borradorSistema = null;
  assert("Guardar cambia el salario mínimo", [app.salarioMinimo(), cambio.empleadosActualizados], [1900000, 1]);
  assert("Quien ganaba el mínimo anterior pasa al nuevo", app.empleados.get("1").salario, 1900000);
  assert("Un salario distinto no cambia", app.empleados.get("2").salario, 3000000);
  assert("Se guarda en el navegador", JSON.parse(localStorage.getItem("configuracionTurnos")).salarioMinimo, 1900000);
  app.calcularTurnos();
  const despues = app.calcularLiquidacionEmpleado(app.empleados.get("1")).total;
  assert("La liquidación sube en la misma proporción que el salario", r2(despues / antes), r2(1900000 / 1750905));

  const app2 = new app.constructor({ skipUI: true });
  assert("Al abrir de nuevo, el sistema conserva el salario mínimo guardado", app2.salarioMinimo(), 1900000);
  localStorage.clear();
}
{
  const app = crearApp();
  agregarEmpleado(app, { documento: "1", inicio: SEMANA, semanas: [["C", "C", "NM", "C", "C", "C", "C"]] });
  const b = app.crearBorradorConfiguracion();
  b.nocturno = { inicio: "21:00", fin: "05:00" };
  app.aplicarBorradorConfiguracion(b);
  app.calcularTurnos();
  const t = app.empleados.get("1").resultados[0].turnos[2];
  assert("Horario nocturno nuevo (21:00–05:00): turno 22:00–06:00 da 7 h nocturnas y 1 h diurna", [r2(t.horasNocturnas), r2(t.horasOrdinarias)], [7, 1]);
}
{
  const app = crearApp();
  const r = app.agregarConceptoAlBorrador({ codigo: "lut", nombre: "Licencia de luto", horas: 7, efecto: "jornada", color: "#00897B" });
  assert("Nuevo concepto en el borrador", [r.ok, r.codigo], [true, "LUT"]);
  assert("Código repetido rechazado", app.agregarConceptoAlBorrador({ codigo: "I", nombre: "x", horas: 1 }).ok, false);
  app.aplicarBorradorConfiguracion(app._borradorSistema);
  assert("El efecto elegido se respeta en el motor", app._obtenerComportamientoConceptoEspecial("LUT"), "jornada");
  assert("Los conceptos base conservan su efecto de fábrica", app._obtenerComportamientoConceptoEspecial("I"), "jornada");
  agregarEmpleado(app, { documento: "9", inicio: SEMANA, semanas: [["C", "LUT", "D", "D", "C", "C", "C"]] });
  app.calcularTurnos();
  assert("El concepto nuevo cubre horas faltantes (42 − 22 − 7 = 13)", app.empleados.get("9").resultados[0].resumen.horasDeuda, 13);
}
{
  const app = crearApp();
  const b = app.crearBorradorConfiguracion();
  b.conceptos.V.horas = 8;
  app.aplicarBorradorConfiguracion(b);
  agregarEmpleado(app, { documento: "5", inicio: SEMANA, semanas: [["C", "V", "D", "C", "C", "C", "C"]] });
  app.calcularTurnos();
  assert("Las horas de vacaciones configuradas llegan al cálculo", app.empleados.get("5").resultados[0].resumen.horasVacaciones, 8);
}

terminar();
