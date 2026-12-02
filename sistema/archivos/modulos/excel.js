/**
 * Control de Turnos — Exportación a Excel: libro, hojas e informe para nómina.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class ExportacionExcel {
  async exportarResultados() {
    const empleados = this._empleadosEnResultados().filter((e) => e.resultados);
    if (empleados.length === 0) {
      alert("No hay resultados para exportar. Calcule primero los resultados.");
      return;
    }
    if (typeof XLSX === "undefined") {
      alert("No se pudo cargar la librería de Excel. Verifique la conexión a internet y recargue la página.");
      return;
    }

    const libro = this.construirLibroExcel();
    const wb = XLSX.utils.book_new();
    libro.hojas.forEach((hoja) => {
      XLSX.utils.book_append_sheet(wb, this._crearHojaExcel(hoja), hoja.nombre);
    });

    const fecha = new Date().toLocaleDateString("es-CO").replace(/\//g, "-");
    const nombreArchivo = empleados.length === 1 && this.filtroResultados
      ? `Reporte de Horas - ${empleados[0].nombre} (${empleados[0].documento}) - ${fecha}.xlsx`
      : `Reporte de Horas - Varios Empleados - ${fecha}.xlsx`;

    if (window.electronAPI) {
      try {
        const wbout = XLSX.write(wb, { bookType: "xlsx", type: "base64", cellStyles: true });
        const result = await window.electronAPI.saveFile({
          data: wbout,
          fileName: nombreArchivo,
        });
        if (result.success) {
          alert(`¡Reporte exportado exitosamente en: ${result.path}`);
        } else if (result.message !== "Guardado cancelado por el usuario.") {
          alert(`Error al guardar: ${result.message}`);
        }
      } catch (error) {
        console.error("Error al invocar el guardado de archivo en Electron:", error);
        alert("Ocurrió un error inesperado al intentar exportar.");
      }
    } else {
      XLSX.writeFile(wb, nombreArchivo, { cellStyles: true });
      this.mostrarNotificacion(`Excel generado: ${nombreArchivo}`, "success");
    }
  }

  /**
   * Convierte una hoja descrita por construirLibroExcel() en una hoja de SheetJS,
   * con formatos numéricos y estilos (los estilos requieren xlsx-js-style).
   */
  _crearHojaExcel(hoja) {
    const ws = XLSX.utils.aoa_to_sheet(hoja.filas);
    ws["!cols"] = hoja.cols.map((wch) => ({ wch }));
    const rango = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
    const borde = { style: "thin", color: { rgb: "D0D7E2" } };
    const bordes = { top: borde, bottom: borde, left: borde, right: borde };

    for (let r = rango.s.r; r <= rango.e.r; r++) {
      for (let c = rango.s.c; c <= rango.e.c; c++) {
        const ref = XLSX.utils.encode_cell({ r, c });
        const celda = ws[ref];
        if (!celda) continue;
        const estilo = { font: { name: "Calibri", sz: 11 }, alignment: { vertical: "center" } };

        if (celda.t === "n") {
          const formato = hoja.formatos?.[c] || "0.00";
          celda.z = formato;
          estilo.numFmt = formato;
          estilo.alignment.horizontal = "right";
        }
        if (hoja.encabezados?.includes(r)) {
          estilo.font = { name: "Calibri", sz: 11, bold: true, color: { rgb: "FFFFFF" } };
          estilo.fill = { patternType: "solid", fgColor: { rgb: "1F3A5F" } };
          estilo.alignment = { vertical: "center", horizontal: "center", wrapText: true };
        } else if (hoja.totales?.includes(r)) {
          estilo.font = { name: "Calibri", sz: 11, bold: true };
          estilo.fill = { patternType: "solid", fgColor: { rgb: "E8EEF6" } };
        }
        const relleno = hoja.rellenos?.find((x) => x.r === r && x.c === c);
        if (relleno) {
          const color = relleno.color.replace("#", "").toUpperCase();
          const texto = this.calcularEstilosDeColor(relleno.color).text.replace("#", "").toUpperCase();
          estilo.fill = { patternType: "solid", fgColor: { rgb: color } };
          estilo.font = { ...estilo.font, color: { rgb: texto === "FFFFFF" ? "FFFFFF" : "1E293B" } };
        }
        if (!hoja.sinBordes?.includes(r)) estilo.border = bordes;
        // Línea que separa cada semana (y una más gruesa entre empleados)
        if (hoja.separadoresEmpleado?.includes(r)) {
          estilo.border = { ...bordes, top: { style: "thick", color: { rgb: "15213A" } } };
        } else if (hoja.separadores?.includes(r)) {
          estilo.border = { ...bordes, top: { style: "medium", color: { rgb: "15213A" } } };
        }
        celda.s = estilo;
      }
    }
    if (hoja.congelarFilas) {
      ws["!freeze"] = { xSplit: 0, ySplit: hoja.congelarFilas };
      ws["!views"] = [{ state: "frozen", ySplit: hoja.congelarFilas }];
    }
    return ws;
  }

  /**
   * Construye el contenido de todas las hojas del Excel a partir de los resultados
   * calculados. No depende del DOM ni de la librería XLSX (se prueba en Node).
   * @returns {{hojas: Array<{nombre, filas, cols, encabezados, totales, formatos, rellenos}>}}
   */
  construirLibroExcel() {
    const empleados = this._empleadosEnResultados().filter((e) => e.resultados);
    const hojas = [];

    // 1. Informe de horas extras (formato de importación a nómina)
    const informe = this._generarDatosInformeHorasExtras();
    hojas.push({
      nombre: "Informe Horas Extras",
      filas: informe.data,
      cols: informe.cols.map((c) => c.wch),
      encabezados: [0, 1],
      totales: [informe.data.length - 1],
      formatos: {},
      rellenos: informe.rellenos,
      separadores: informe.separadores,
      separadoresEmpleado: informe.separadoresEmpleado,
      congelarFilas: 2,
    });

    // 2. Novedades de nómina: días de incapacidad, vacaciones, permisos y demás conceptos
    hojas.push(this._generarHojaNovedades(empleados));

    // 3. Liquidación de pago
    hojas.push(this._generarHojaLiquidacion(empleados));

    // 4. Resumen total del período por empleado
    hojas.push(this._generarHojaResumenTotal(empleados));

    // 5. Una hoja por semana
    this._generarHojasSemanales(empleados).forEach((h) => hojas.push(h));

    // 6. Conteo de turnos por tipo y semana
    hojas.push(this._generarHojaResumenTurnos(empleados));

    // 7. Reglas con las que se hizo esta liquidación (respaldo para auditoría)
    hojas.push(this._generarHojaReglasAplicadas());

    return { hojas };
  }

  /**
   * Hoja "Reglas aplicadas": deja constancia de los valores y reglas vigentes
   * en el momento de exportar.
   */
  _generarHojaReglasAplicadas() {
    const c = this.configuracion;
    const tope = this.horasMaximasSemanalesNormal;
    const salario = this.salarioMinimo();
    const divisor = this.horasMensualesOrdinarias();
    const codigos = { ...SistemaTurnosMejorado.VALORES_POR_DEFECTO_SISTEMA.codigos, ...(c.codigoExportacion || {}) };
    const nombreEfecto = Object.fromEntries(SistemaTurnosMejorado.EFECTOS_CONCEPTO.map((e) => [e.valor, e.nombre]));
    const ahora = new Date();
    const filas = [["Regla", "Valor", "Detalle"]];
    const totales = [];
    const seccion = (titulo) => { filas.push([]); totales.push(filas.length); filas.push([titulo, "", ""]); };

    filas.push(["Fecha de exportación", ahora.toLocaleDateString("es-CO"), ahora.toLocaleTimeString("es-CO")]);
    seccion("JORNADA Y SALARIO");
    filas.push(
      ["Jornada máxima semanal", `${tope} h`, "Semana de domingo a sábado"],
      ["Salario mínimo mensual", `$ ${this._formatoPesos(salario)}`, "Configurado en Configuración del sistema"],
      ["Horas ordinarias al mes (divisor)", `${divisor} h`, `${tope} h / 6 días × 30 días`],
      ["Valor hora ordinaria (salario mínimo)", `$ ${this._formatoPesos(salario / divisor)}`, "Cada empleado usa su propio salario"],
      ["Horario nocturno", `${this.formatearHoraAMPM(c.recargoNocturno.inicio)} a ${this.formatearHoraAMPM(c.recargoNocturno.fin)}`, ""],
    );
    seccion("RECARGOS Y EXTRAS");
    [...SistemaTurnosMejorado.CONCEPTOS_RECARGO, ...SistemaTurnosMejorado.CONCEPTOS_EXTRA].forEach((m) => {
      filas.push([m.titulo, `${c[m.key]?.porcentaje ?? 0} %`, `Código Excel ${codigos[m.exportacion] || ""} · ${m.tipo === "extra" ? "hora ordinaria más el porcentaje" : "adicional sobre la hora ordinaria"}`]);
    });
    const programados = this.porcentajesProgramados();
    if (programados.length) {
      seccion("CAMBIOS DE PORCENTAJE PROGRAMADOS");
      programados.forEach((p) => {
        const lista = SistemaTurnosMejorado.CATEGORIAS_LIQUIDACION.map((cat) => `${cat.etiqueta} ${p.porcentajes?.[cat.key] ?? "—"} %`).join(" · ");
        filas.push([`Desde ${p.desde}`, p.nota || "", lista]);
      });
    }
    seccion("FESTIVOS ENTRE SEMANA");
    filas.push(
      ["Festivo trabajado en semana con día libre", "Solo recargo", "Sus horas llevan recargo festivo; no cuentan para las 42 h ni son extras"],
      ["Festivo trabajado en semana sin días libres", "Cuenta para extras", "Sus horas suman como cualquier día; pueden ser extras festivas"],
      ["Festivo no trabajado", "Descanso remunerado", `Cubre ${this._redondearHoras(tope / 6)} h de la jornada; no baja el tope para las extras`],
      ["Domingo trabajado", "Regla de domingo", "Sin días libres en la semana: sus horas son extras festivas"],
    );
    seccion("CONCEPTOS DE NÓMINA");
    filas.push(["Concepto", "Cómo cuenta", "Horas por día · informar en Excel · color"]);
    const filaColores = [];
    Object.entries(c.tiposTurnoEspeciales || {}).forEach(([codigo, tc]) => {
      const efecto = this._obtenerComportamientoConceptoEspecial(codigo);
      const informa = (efecto === "jornada" || efecto === "jornada_extras") ? (this._conceptoSeInforma(codigo) ? "se informa" : "no se informa") : "—";
      filaColores.push({ r: filas.length, c: 0, color: tc.color || "#9E9E9E" });
      filas.push([`${codigo} · ${tc.nombre || codigo}`, nombreEfecto[efecto] || efecto, `${Number(tc.horas) || 0} h · ${informa} · ${tc.color || ""}`]);
    });

    return {
      nombre: "Reglas aplicadas",
      filas,
      cols: [44, 22, 70],
      encabezados: [0],
      totales,
      formatos: {},
      rellenos: filaColores,
      sinBordes: filas.map((fila, i) => (fila.length === 0 ? i : -1)).filter((i) => i >= 0),
      congelarFilas: 1,
    };
  }

  _tipoDiaTexto(turno) {
    if (turno.esDomingo) return "Domingo";
    if (turno.esFestivo) return "Festivo";
    return "Hábil";
  }

  _colorTurno(codigo) {
    return this.obtenerColorTurno(codigo)?.bg || this.tiposTurno[codigo]?.color || "#9e9e9e";
  }

  _generarHojaNovedades(empleados) {
    const filas = [[
      "Documento", "Nombre", "Fecha", "Día", "Tipo de día", "Código", "Concepto",
      "Horas configuradas", "Horas para la jornada", "Horas que cubren deuda", "Observación",
    ]];
    const rellenos = [];
    const separadores = [];
    const separadoresEmpleado = [];
    empleados.forEach((emp) => {
      let primeraFilaEmpleado = true;
      emp.resultados.forEach((semana) => {
        let primeraFilaSemana = true;
        semana.turnos.forEach((t) => {
          if (!this.configuracion.tiposTurnoEspeciales?.[t.turno]) return;
          if (t.enRango === false) return; // pertenece a otro período
          if (filas.length > 1 && primeraFilaEmpleado) separadoresEmpleado.push(filas.length);
          else if (filas.length > 1 && primeraFilaSemana) separadores.push(filas.length);
          primeraFilaEmpleado = false;
          primeraFilaSemana = false;
          const config = this.configuracion.tiposTurnoEspeciales[t.turno];
          const comportamiento = this._obtenerComportamientoConceptoEspecial(t.turno);
          const sumadas = t.horasReconocidas || 0;
          const tope = this.horasMaximasSemanalesNormal;
          let observacion = "Solo registro: no cuenta para jornada ni extras";
          if (comportamiento === "jornada" || comportamiento === "jornada_extras") {
            if (t.esDomingo || t.esFestivo) observacion = "Domingo/festivo: no cuenta";
            else if (comportamiento === "jornada") observacion = `Cubre la jornada de ${tope} h; no cuenta para extras`;
            else if (!semana.semanaConTurnoReal) observacion = "Cubre la jornada; semana sin turno trabajado";
            else observacion = `Cuenta hacia las ${tope} h: lo trabajado después es extra`;
          } else if (comportamiento === "reduce_tope") observacion = t.esDomingo ? "Domingo: no reduce el tope" : "Reduce el tope semanal";
          if (t.enRango === false) observacion += " (día fuera del período)";

          rellenos.push({ r: filas.length, c: 6, color: this._colorTurno(t.turno) });
          filas.push([
            emp.documento,
            emp.nombre,
            t.fecha.toLocaleDateString("es-CO"),
            t.dia,
            this._tipoDiaTexto(t),
            t.turno,
            config.nombre || t.turno,
            Number(config.horas) || 0,
            this._redondearHoras(sumadas),
            t.horasEquivalentesTope || 0,
            observacion,
          ]);
        });
      });
    });
    if (filas.length === 1) filas.push(["Sin novedades en el período."]);
    return {
      nombre: "Novedades de Nómina",
      filas,
      cols: [14, 28, 12, 11, 12, 8, 22, 12, 12, 12, 40],
      encabezados: [0],
      totales: [],
      formatos: {},
      rellenos,
      separadores,
      separadoresEmpleado,
      congelarFilas: 1,
    };
  }

  _generarHojaLiquidacion(empleados) {
    const filas = [["Empleado", "Documento", "Concepto", "Cantidad Horas", "Valor Unitario", "Subtotal"]];
    const totales = [];
    empleados.forEach((emp) => {
      if (!emp.salario || emp.salario <= 0) return;
      const liq = this.calcularLiquidacionEmpleado(emp);
      if (!liq.conceptos.length) {
        filas.push([emp.nombre, emp.documento, "Sin recargos ni extras en el período", 0, 0, 0]);
      }
      liq.conceptos.forEach((c) => {
        filas.push([emp.nombre, emp.documento, c.etiqueta, this._redondearHoras(c.horas), Math.round(c.valorUnitario), Math.round(c.subtotal)]);
      });
      totales.push(filas.length);
      filas.push(["", "", `TOTAL ${emp.nombre.toUpperCase()}`, "", "", Math.round(liq.total)]);
      filas.push([]);
    });
    if (filas.length === 1) filas.push(["No hay datos de liquidación para exportar."]);
    return {
      nombre: "Liquidación de Pago",
      filas,
      cols: [30, 14, 34, 15, 18, 18],
      encabezados: [0],
      totales,
      formatos: { 3: "0.00", 4: '"$"#,##0', 5: '"$"#,##0' },
      rellenos: [],
      sinBordes: filas.map((f, i) => (f.length === 0 ? i : -1)).filter((i) => i >= 0),
      congelarFilas: 1,
    };
  }

  _generarHojaResumenTotal(empleados) {
    const conf = this.configuracion;
    const filas = [["Empleado", "Documento", "Concepto", "Total Horas"]];
    const totales = [];
    empleados.forEach((emp) => {
      const r = this.calcularResumenPeriodo(emp);
      filas.push(
        [emp.nombre, emp.documento, "Horas Ordinarias", r.horasOrdinarias],
        ["", "", `Recargo Nocturno (${this.textoPorcentajePeriodo(emp, "recargoNocturno")})`, r.horasNocturnas],
        ["", "", `Recargo Festivo (${this.textoPorcentajePeriodo(emp, "recargoFestivo")})`, r.horasFestivas],
        ["", "", `Recargo Noc. Festivo (${this.textoPorcentajePeriodo(emp, "recargoNocturnoFestivo")})`, r.horasNocturnasFestivas],
        ["", "", `Extra Ordinaria (${this.textoPorcentajePeriodo(emp, "extraDiurna")})`, r.extrasOrdinarias],
        ["", "", `Extra Nocturna (${this.textoPorcentajePeriodo(emp, "extraNocturna")})`, r.extrasNocturnas],
        ["", "", `Extra Festiva (${this.textoPorcentajePeriodo(emp, "extraDiurnaFestiva")})`, r.extrasFestivas],
        ["", "", `Extra Noc. Festiva (${this.textoPorcentajePeriodo(emp, "extraNocturnaFestiva")})`, r.extrasNocturnasFestivas],
        ["", "", "Horas reconocidas por incapacidad", r.horasIncapacidad],
        ["", "", "Horas reconocidas por vacaciones", r.horasVacaciones],
        ...(r.horasReconocidas - r.horasIncapacidad - r.horasVacaciones > 0.004
          ? [["", "", "Horas reconocidas por otros conceptos", this._redondearHoras(r.horasReconocidas - r.horasIncapacidad - r.horasVacaciones)]]
          : []),
      );
      totales.push(filas.length, filas.length + 1);
      filas.push(
        ["", "", "TOTAL HORAS TRABAJADAS", r.totalHoras],
        ["", "", "TOTAL HORAS FALTANTES", r.horasDeuda],
        []
      );
    });
    return {
      nombre: "Resumen Total Horas",
      filas,
      cols: [30, 14, 48, 14],
      encabezados: [0],
      totales,
      formatos: { 3: "0.00" },
      rellenos: [],
      sinBordes: filas.map((f, i) => (f.length === 0 ? i : -1)).filter((i) => i >= 0),
      congelarFilas: 1,
    };
  }

  _generarHojasSemanales(empleados) {
    const porSemana = new Map();
    empleados.forEach((emp) => {
      emp.resultados.forEach((semana) => {
        if (!porSemana.has(semana.numero)) porSemana.set(semana.numero, []);
        porSemana.get(semana.numero).push({ emp, semana });
      });
    });

    const categorias = [
      "horasOrdinarias", "horasNocturnas", "horasFestivas", "horasNocturnasFestivas",
      "extrasOrdinarias", "extrasNocturnas", "extrasFestivas", "extrasNocturnasFestivas",
    ];
    const totalCategorias = (obj) => this._redondearHoras(categorias.reduce((acc, k) => acc + (obj[k] || 0), 0));

    return Array.from(porSemana.keys()).sort((a, b) => a - b).map((numero) => {
      const filas = [[
        "Empleado", "Documento", "Día", "Fecha", "Tipo de día", "En período", "Turno",
        "H. Ord.", "H. Noc.", "H. Fest.", "H. N.F.", "E. Ord.", "E. Noc.", "E. Fest.", "E. N.F.",
        "Horas x Turno", "Inc./Vac. (jornada)",
      ]];
      const totales = [];
      const rellenos = [];
      porSemana.get(numero).forEach(({ emp, semana }) => {
        semana.turnos.forEach((t) => {
          rellenos.push({ r: filas.length, c: 6, color: this._colorTurno(t.turno) });
          filas.push([
            emp.nombre,
            emp.documento,
            t.dia,
            t.fecha.toLocaleDateString("es-CO"),
            this._tipoDiaTexto(t),
            t.enRango === false ? "No" : "Sí",
            this.formatearNombreYHorarioTexto(t.turno),
            ...categorias.map((k) => t[k] || 0),
            totalCategorias(t),
            this._redondearHoras(t.horasReconocidas || 0),
          ]);
        });
        const r = semana.resumen;
        totales.push(filas.length);
        filas.push([
          `TOTAL ${emp.nombre.toUpperCase()}`, emp.documento, "", "", "", "", `Tope: ${semana.horasMaximas} h`,
          ...categorias.map((k) => r[k] || 0),
          totalCategorias(r),
          this._redondearHoras(r.horasReconocidas || 0),
        ]);
        if (r.horasDeuda > 0) {
          totales.push(filas.length);
          filas.push(["", "", "", "", "", "", "Horas faltantes en la semana", "", "", "", "", "", "", "", "", r.horasDeuda, ""]);
        }
        filas.push([]);
      });
      return {
        nombre: `Semana ${numero}`,
        filas,
        cols: [28, 13, 11, 11, 11, 9, 30, 8, 8, 8, 8, 8, 8, 8, 8, 12, 13],
        encabezados: [0],
        totales,
        formatos: {},
        rellenos,
        sinBordes: filas.map((f, i) => (f.length === 0 ? i : -1)).filter((i) => i >= 0),
        congelarFilas: 1,
      };
    });
  }

  _generarHojaResumenTurnos(empleados) {
    const numerosSemana = [...new Set(empleados.flatMap((e) => e.resultados.map((s) => s.numero)))].sort((a, b) => a - b);
    const filas = [["Empleado", "Tipo de Turno", ...numerosSemana.map((n) => `Semana ${n}`), "Total Período"]];
    const totales = [];
    const rellenos = [];
    empleados.forEach((emp) => {
      const tipos = [...new Set(emp.resultados.flatMap((s) => s.turnos.map((t) => t.turno)))].filter(Boolean);
      const totalPorSemana = Object.fromEntries(numerosSemana.map((n) => [n, 0]));
      let totalGeneral = 0;
      tipos.forEach((tipo) => {
        const fila = [emp.nombre, this.tiposTurno[tipo]?.nombre || tipo];
        let totalTipo = 0;
        numerosSemana.forEach((n) => {
          const semana = emp.resultados.find((s) => s.numero === n);
          const conteo = semana ? semana.turnos.filter((t) => t.turno === tipo).length : 0;
          fila.push(conteo);
          totalTipo += conteo;
          totalPorSemana[n] += conteo;
        });
        fila.push(totalTipo);
        totalGeneral += totalTipo;
        rellenos.push({ r: filas.length, c: 1, color: this._colorTurno(tipo) });
        filas.push(fila);
      });
      totales.push(filas.length);
      filas.push([`TOTAL ${emp.nombre.toUpperCase()}`, "", ...numerosSemana.map((n) => totalPorSemana[n]), totalGeneral]);
      filas.push([]);
    });
    return {
      nombre: "Resumen de Turnos",
      filas,
      cols: [30, 25, ...numerosSemana.map(() => 11), 13],
      encabezados: [0],
      totales,
      formatos: Object.fromEntries([...numerosSemana.map((_, i) => [i + 2, "0"]), [numerosSemana.length + 2, "0"]]),
      rellenos,
      sinBordes: filas.map((f, i) => (f.length === 0 ? i : -1)).filter((i) => i >= 0),
      congelarFilas: 1,
    };
  }

  /**
   * Número para Excel: vacío si es 0, redondeado a 2 decimales en otro caso.
   */
  _formatearNumeroExcel(num) {
    if (num === 0 || !num) {
      return "";
    }
    return Math.round(num * 100) / 100;
  }

  /**
   * Hoja "Informe Horas Extras": una fila por día trabajado o con concepto de nómina.
   * Conserva el orden de columnas y los códigos de exportación para la importación a nómina.
   */
  _generarDatosInformeHorasExtras() {
    // Parte 1: Tabla de conceptos
    const header1 = [
      "Informe Generado:", new Date().toLocaleDateString("es-CO"), "", "", "", "", "",
      "Horas Extras Diurnas",
      "Horas Extras Nocturnas",
      "Horas Recargo Festivo Diurno",
      "Horas Recargo Festivo Nocturno",
      "Horas Extra Festivo Diurno",
      "Horas Extra Festivo Nocturno",
      "Horas Recargo Nocturno",
      "",
    ];

    const header2 = [
      "Usuario Nro#", "Nombre", "Fecha", "Tipo de turno", "Horario de entrada", "Horario de salida", "Horas Trabajadas",
      this.configuracion.codigoExportacion?.horasExtrasDiurnas || "045",
      this.configuracion.codigoExportacion?.horasExtrasNocturnas || "046",
      this.configuracion.codigoExportacion?.recargoFestivoDiurno || "011",
      this.configuracion.codigoExportacion?.recargoFestivoNocturno || "012",
      this.configuracion.codigoExportacion?.horasExtrasFestivasDiurnas || "047",
      this.configuracion.codigoExportacion?.horasExtrasFestivasNocturnas || "048",
      this.configuracion.codigoExportacion?.recargoNocturno || "010",
      "Dia"
    ];

    const data = [];
    const rellenos = [];
    // Filas (índice en la hoja) donde empieza una semana o un empleado: llevan línea superior marcada
    const separadores = [];
    const separadoresEmpleado = [];
    const totales = {
      extrasOrdinarias: 0, extrasNocturnas: 0, horasFestivas: 0, horasNocturnasFestivas: 0,
      extrasFestivas: 0, extrasNocturnasFestivas: 0, horasNocturnas: 0,
    };
    const formatHora = (hora) => {
      if (!hora) return "";
      const [h, m] = hora.split(":");
      return `${h}:${m}`;
    };

    this._empleadosEnResultados().forEach(empleado => {
        if (!empleado.resultados) return;
        let primeraFilaEmpleado = true;
        empleado.resultados.forEach(semana => {
            let primeraFilaSemana = true;
            semana.turnos.forEach(turno => {
                const totalHorasTurno =
                (turno.horasOrdinarias || 0) + (turno.horasNocturnas || 0) + (turno.horasFestivas || 0) +
                (turno.horasNocturnasFestivas || 0) + (turno.extrasOrdinarias || 0) + (turno.extrasNocturnas || 0) +
                (turno.extrasFestivas || 0) + (turno.extrasNocturnasFestivas || 0);

                // Incluir filas con horas trabajadas y también los días con concepto especial
                // (I, PR, V, A, SC...) para que sus fechas queden en el informe aunque no sumen horas.
                const esTurnoEspecial = this.configuracion.tiposTurnoEspeciales[turno.turno];
                if (!(totalHorasTurno > 0 || esTurnoEspecial)) return;
                // Los días de otro período solo sirven para calcular la semana: no se importan aquí
                if (turno.enRango === false) return;

                let horarioEntrada = formatHora(turno.inicio);
                const horarioSalida = formatHora(turno.fin);

                // Si es un concepto especial (sin horario de entrada/salida), muestra el nombre del concepto.
                if (esTurnoEspecial && !turno.inicio && turno.turno !== 'M') {
                    horarioEntrada = this.tiposTurno[turno.turno]?.nombre || turno.turno;
                }

                const tipoTurnoNombre = this.tiposTurno[turno.turno]?.nombre || turno.turno;
                // Incapacidad/vacaciones: se informan sus horas reconocidas (p. ej. 7) solo si
                // ese día contó para la jornada (semana con turnos, no domingo ni festivo).
                // Es informativo: no se suma en ninguna columna de recargos ni extras.
                const horasReconocidas = turno.horasReconocidas || 0;
                const horasInforme = totalHorasTurno > 0 ? totalHorasTurno : horasReconocidas;

                const filaHoja = data.length + 2;
                if (data.length > 0 && primeraFilaEmpleado) separadoresEmpleado.push(filaHoja);
                else if (data.length > 0 && primeraFilaSemana) separadores.push(filaHoja);
                primeraFilaEmpleado = false;
                primeraFilaSemana = false;

                rellenos.push({ r: filaHoja, c: 3, color: this._colorTurno(turno.turno) });
                data.push([
                    empleado.documento,
                    empleado.nombre,
                    turno.fecha.toLocaleDateString('es-CO'),
                    tipoTurnoNombre,
                    horarioEntrada,
                    horarioSalida,
                    this._formatearNumeroExcel(horasInforme),
                    this._formatearNumeroExcel(turno.extrasOrdinarias),
                    this._formatearNumeroExcel(turno.extrasNocturnas),
                    this._formatearNumeroExcel(turno.horasFestivas),
                    this._formatearNumeroExcel(turno.horasNocturnasFestivas),
                    this._formatearNumeroExcel(turno.extrasFestivas),
                    this._formatearNumeroExcel(turno.extrasNocturnasFestivas),
                    this._formatearNumeroExcel(turno.horasNocturnas),
                    turno.dia
                ]);

                Object.keys(totales).forEach((k) => { totales[k] += turno[k] || 0; });
            });
        });
    });

    // Fila de totales
    const footer = [
      "", "", "", "", "", "", "TOTALES:",
      this._formatearNumeroExcel(totales.extrasOrdinarias),
      this._formatearNumeroExcel(totales.extrasNocturnas),
      this._formatearNumeroExcel(totales.horasFestivas),
      this._formatearNumeroExcel(totales.horasNocturnasFestivas),
      this._formatearNumeroExcel(totales.extrasFestivas),
      this._formatearNumeroExcel(totales.extrasNocturnasFestivas),
      this._formatearNumeroExcel(totales.horasNocturnas),
      ""
    ];

    const cols = [ {wch: 15}, {wch: 30}, {wch: 12}, {wch: 20}, {wch: 18}, {wch: 18}, {wch: 15}, {wch: 12}, {wch: 12}, {wch: 14}, {wch: 14}, {wch: 14}, {wch: 14}, {wch: 12}, {wch: 12} ];

    return { data: [header1, header2, ...data, footer], cols, rellenos, separadores, separadoresEmpleado };
  }
}

SistemaTurnosMejorado.incorporar(ExportacionExcel);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
