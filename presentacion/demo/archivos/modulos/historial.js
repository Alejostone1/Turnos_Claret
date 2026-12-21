/**
 * Control de Turnos — Cierre de períodos, historial y resumen del período en pesos.
 * Un período cerrado guarda sus turnos, sus empleados y la configuración vigente al
 * cerrarlo; así se puede volver a ver o descargar con las mismas reglas aunque la
 * configuración cambie después.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js).
 */
(function (SistemaTurnosMejorado) {
class HistorialDePeriodos {
  static get CLAVE_HISTORIAL() {
    return "periodosCerrados_v1";
  }

  // ---------------------------------------------------------------- datos

  leerHistorial() {
    try {
      const lista = JSON.parse(localStorage.getItem(SistemaTurnosMejorado.CLAVE_HISTORIAL) || "[]");
      return Array.isArray(lista) ? lista : [];
    } catch (e) {
      return [];
    }
  }

  _guardarHistorial(lista) {
    const ordenada = [...lista].sort((a, b) => String(b.inicio).localeCompare(String(a.inicio)));
    try {
      localStorage.setItem(SistemaTurnosMejorado.CLAVE_HISTORIAL, JSON.stringify(ordenada));
      return true;
    } catch (e) {
      this.mostrarNotificacion("No hay espacio para guardar más períodos en este navegador. Descargue un respaldo y elimine períodos antiguos.", "error");
      return false;
    }
  }

  /**
   * Valor en pesos de extras y recargos por empleado (con su propio salario y los
   * porcentajes vigentes en cada día).
   */
  resumenEnPesos(empleados = this._empleadosEnResultados()) {
    const filas = empleados.filter((e) => e.resultados).map((emp) => {
      const r = this.calcularResumenPeriodo(emp);
      const liq = this.calcularLiquidacionEmpleado(emp);
      const suma = (tipo, campo) => liq.conceptos.filter((c) => c.tipo === tipo).reduce((s, c) => s + c[campo], 0);
      return {
        documento: emp.documento,
        nombre: emp.nombre,
        horasTrabajadas: r.totalHoras,
        horasExtras: this._redondearHoras(suma("extra", "horas")),
        horasRecargo: this._redondearHoras(suma("recargo", "horas")),
        valorExtras: Math.round(suma("extra", "subtotal")),
        valorRecargos: Math.round(suma("recargo", "subtotal")),
        total: Math.round(liq.total),
      };
    });
    const totales = filas.reduce((t, f) => {
      ["horasTrabajadas", "horasExtras", "horasRecargo", "valorExtras", "valorRecargos", "total"].forEach((k) => { t[k] += f[k]; });
      return t;
    }, { horasTrabajadas: 0, horasExtras: 0, horasRecargo: 0, valorExtras: 0, valorRecargos: 0, total: 0 });
    ["horasTrabajadas", "horasExtras", "horasRecargo"].forEach((k) => { totales[k] = this._redondearHoras(totales[k]); });
    return { filas, totales };
  }

  /** Período cerrado más reciente que termina antes de la fecha dada (o null). */
  periodoAnterior(inicio) {
    return this.leerHistorial()
      .filter((p) => p.fin < inicio)
      .sort((a, b) => b.fin.localeCompare(a.fin))[0] || null;
  }

  /**
   * Cierra el período en pantalla: calcula a todos los empleados y guarda una copia fija.
   * @returns {object|null} el registro guardado
   */
  cerrarPeriodoActual({ confirmar = true } = {}) {
    if (!this.empleados.size) { alert("No hay un período para cerrar."); return null; }
    const programacion = this.serializarProgramacion();
    const inicio = programacion.periodo.fechaInicio || [...this.empleados.values()][0].fechaInicio;
    const fin = programacion.periodo.fechaFin || [...this.empleados.values()][0].fechaFin;
    const historial = this.leerHistorial();
    const existente = historial.find((p) => p.inicio === inicio && p.fin === fin);
    if (confirmar) {
      const texto = existente
        ? `El período ${this._fechaLarga(inicio)} a ${this._fechaLarga(fin)} ya estaba cerrado. ¿Reemplazarlo con lo que hay ahora?`
        : `¿Cerrar el período ${this._fechaLarga(inicio)} a ${this._fechaLarga(fin)}?\n\nSe guardará una copia fija con sus turnos, resultados y las reglas de hoy. Podrá consultarla y descargar su Excel en "Períodos cerrados".`;
      if (!confirm(texto)) return null;
    }
    const todos = [...this.empleados.values()];
    todos.forEach((emp) => {
      this._sincronizarTurnosDesdeDOM(emp);
      emp.resultados = this._calcularResultadosEmpleado(emp);
    });
    const registro = {
      id: existente?.id || `p${Date.now().toString(36)}`,
      inicio,
      fin,
      cerradoEl: new Date().toISOString(),
      version: 11,
      programacion,
      configuracion: JSON.parse(JSON.stringify(this.configuracion)),
      resumen: this.resumenEnPesos(todos),
    };
    const lista = historial.filter((p) => p.id !== registro.id);
    lista.push(registro);
    if (!this._guardarHistorial(lista)) return null;
    this.guardarEstadoProgramacion();
    this.mostrarNotificacion(`Período ${this._fechaLarga(inicio)} a ${this._fechaLarga(fin)} cerrado y guardado.`, "success");
    return registro;
  }

  eliminarPeriodoCerrado(id) {
    this._guardarHistorial(this.leerHistorial().filter((p) => p.id !== id));
  }

  /**
   * Recalcula un período cerrado con SU configuración, sin tocar la pantalla ni lo guardado.
   * @returns {SistemaTurnosMejorado} instancia solo de datos
   */
  instanciaDePeriodoCerrado(registro) {
    const t = new SistemaTurnosMejorado({ skipUI: true, soloDatos: true });
    t.configuracion = JSON.parse(JSON.stringify(registro.configuracion));
    t._completarConceptosBase(t.configuracion);
    t.configuracionAlmuerzo = registro.programacion?.almuerzo || { tipo: "sin-almuerzo", tiempoEnHoras: 0 };
    t.actualizarTiposTurno();
    t.mostrarNotificacion = () => {};
    (registro.programacion?.empleados || []).forEach((e) => {
      if (!t.agregarEmpleado(e.documento, e.nombre, e.salario, e.fechaInicio, e.fechaFin)) return;
      const emp = t.empleados.get(e.documento);
      emp.turnosGuardados = new Map(Object.entries(e.turnos || {}));
      emp.resultados = t._calcularResultadosEmpleado(emp);
    });
    return t;
  }

  async descargarExcelDePeriodo(id) {
    const registro = this.leerHistorial().find((p) => p.id === id);
    if (!registro) return;
    if (typeof XLSX === "undefined") { this.mostrarNotificacion("No se pudo cargar la librería de Excel.", "error"); return; }
    const t = this.instanciaDePeriodoCerrado(registro);
    const wb = XLSX.utils.book_new();
    t.construirLibroExcel().hojas.forEach((hoja) => XLSX.utils.book_append_sheet(wb, t._crearHojaExcel(hoja), hoja.nombre));
    const nombre = `Reporte de Horas - Período ${registro.inicio} a ${registro.fin} (cerrado).xlsx`;
    if (typeof window !== "undefined" && window.electronAPI) {
      const data = XLSX.write(wb, { bookType: "xlsx", type: "base64", cellStyles: true });
      const r = await window.electronAPI.saveFile({ data, fileName: nombre });
      if (r && !r.success && r.message !== "Guardado cancelado por el usuario.") alert(`Error al guardar: ${r.message}`);
    } else {
      XLSX.writeFile(wb, nombre, { cellStyles: true });
    }
  }

  // ---------------------------------------------------------------- pantalla: resumen en pesos

  _variacion(actual, anterior) {
    if (!anterior) return "";
    const pct = Math.round(((actual - anterior) / anterior) * 100);
    const clase = pct > 0 ? "sube" : pct < 0 ? "baja" : "igual";
    return `<span class="variacion variacion-${clase}">${pct > 0 ? "+" : ""}${pct} %</span>`;
  }

  /** Panel de resultados: total en pesos, por empleado y comparado con el período anterior. */
  renderResumenEnPesos() {
    const cont = typeof document !== "undefined" ? document.getElementById("resumen-pesos") : null;
    if (!cont) return;
    const { filas, totales } = this.resumenEnPesos();
    if (!filas.length) { cont.innerHTML = ""; return; }
    const inicio = document.getElementById("fecha-inicio")?.value || filas[0] && this.empleados.get(filas[0].documento)?.fechaInicio;
    const anterior = this.periodoAnterior(inicio);
    const previoDe = (doc) => anterior?.resumen?.filas?.find((f) => f.documento === doc) || null;
    const individual = Boolean(this.filtroResultados && this.filtroResultados.length);
    const totalAnterior = individual ? previoDe(filas[0].documento)?.total : anterior?.resumen?.totales?.total;
    const esc = (v) => this._escaparHTML(v);
    const pesos = (v) => `$ ${this._formatoPesos(v)}`;
    cont.innerHTML = `
      <section class="pc-panel resumen-pesos">
        <header class="pc-panel-encabezado">
          <h3>Resumen del período en pesos</h3>
          <span class="pc-panel-nota">Extras y recargos, con el salario de cada empleado</span>
        </header>
        <div class="resumen-pesos-cifras">
          <div class="cifra cifra-clave"><span>Total ${individual ? "del empleado" : "de la nómina"}</span><strong>${pesos(totales.total)}</strong>${this._variacion(totales.total, totalAnterior)}</div>
          <div class="cifra"><span>Horas extra</span><strong>${totales.horasExtras.toFixed(2)} h</strong><small>${pesos(totales.valorExtras)}</small></div>
          <div class="cifra"><span>Horas con recargo</span><strong>${totales.horasRecargo.toFixed(2)} h</strong><small>${pesos(totales.valorRecargos)}</small></div>
          <div class="cifra"><span>Período anterior</span><strong>${anterior ? pesos(individual ? (totalAnterior || 0) : anterior.resumen.totales.total) : "—"}</strong><small>${anterior ? `${this._fechaLarga(anterior.inicio)} a ${this._fechaLarga(anterior.fin)}` : "Sin períodos cerrados para comparar"}</small></div>
        </div>
        ${individual ? "" : `
        <div class="resumen-pesos-tabla" role="table" aria-label="Valor por empleado">
          <div class="rp-fila rp-titulos" role="row"><span>Empleado</span><span>Horas extra</span><span>Horas recargo</span><span>Extras</span><span>Recargos</span><span>Total</span><span>Vs. anterior</span></div>
          ${filas.map((f) => `
          <div class="rp-fila" role="row">
            <span class="rp-nombre">${esc(f.nombre)}<small>${esc(f.documento)}</small></span>
            <span>${f.horasExtras.toFixed(2)}</span>
            <span>${f.horasRecargo.toFixed(2)}</span>
            <span>${pesos(f.valorExtras)}</span>
            <span>${pesos(f.valorRecargos)}</span>
            <strong>${pesos(f.total)}</strong>
            <span>${this._variacion(f.total, previoDe(f.documento)?.total) || "—"}</span>
          </div>`).join("")}
        </div>`}
      </section>`;
    const btnCerrar = document.getElementById("btn-cerrar-periodo");
    if (btnCerrar) btnCerrar.hidden = individual;
  }

  // ---------------------------------------------------------------- pantalla: períodos cerrados

  abrirHistorial() {
    this.navegarA("seccion-historial");
    this.renderHistorial();
  }

  renderHistorial() {
    const cont = document.getElementById("historial-lista");
    if (!cont) return;
    const lista = this.leerHistorial();
    const esc = (v) => this._escaparHTML(v);
    const pesos = (v) => `$ ${this._formatoPesos(v)}`;
    cont.innerHTML = lista.length ? lista.map((p) => {
      const r = p.resumen || { filas: [], totales: { total: 0, horasExtras: 0, horasRecargo: 0 } };
      return `
        <article class="historial-periodo">
          <header class="historial-encabezado">
            <div>
              <h4>${this._fechaLarga(p.inicio)} a ${this._fechaLarga(p.fin)}</h4>
              <p>Cerrado el ${new Date(p.cerradoEl).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })} · ${r.filas.length} ${r.filas.length === 1 ? "empleado" : "empleados"} · salario mínimo $ ${this._formatoPesos(p.configuracion?.salarioMinimo || SistemaTurnosMejorado.SALARIO_MINIMO_POR_DEFECTO)}</p>
            </div>
            <strong class="historial-total">${pesos(r.totales.total)}</strong>
          </header>
          <div class="historial-acciones">
            <button type="button" class="btn-accion" data-historial-detalle="${esc(p.id)}">Ver detalle</button>
            <button type="button" class="btn-accion" data-historial-excel="${esc(p.id)}">Descargar Excel</button>
            <button type="button" class="btn-accion btn-accion-peligro" data-historial-eliminar="${esc(p.id)}">Eliminar</button>
          </div>
          <div class="historial-detalle" id="detalle-${esc(p.id)}" hidden>
            <div class="resumen-pesos-tabla">
              <div class="rp-fila rp-titulos rp-sin-variacion"><span>Empleado</span><span>Horas extra</span><span>Horas recargo</span><span>Extras</span><span>Recargos</span><span>Total</span></div>
              ${r.filas.map((f) => `
              <div class="rp-fila rp-sin-variacion"><span class="rp-nombre">${esc(f.nombre)}<small>${esc(f.documento)}</small></span><span>${f.horasExtras.toFixed(2)}</span><span>${f.horasRecargo.toFixed(2)}</span><span>${pesos(f.valorExtras)}</span><span>${pesos(f.valorRecargos)}</span><strong>${pesos(f.total)}</strong></div>`).join("")}
            </div>
          </div>
        </article>`;
    }).join("") : '<p class="maestro-vacio">Aún no hay períodos cerrados. Al terminar un período, use "Cerrar período" en la pantalla de resultados.</p>';
  }

  configurarEventosHistorial() {
    if (typeof document === "undefined" || this._eventosHistorial) return;
    this._eventosHistorial = true;
    const $ = (id) => document.getElementById(id);
    $("btn-periodos-cerrados")?.addEventListener("click", () => this.abrirHistorial());
    $("btn-historial-volver")?.addEventListener("click", () => this.navegarA("seccion-configuracion"));
    $("btn-cerrar-periodo")?.addEventListener("click", () => {
      if (this.cerrarPeriodoActual()) this.renderResumenEnPesos();
    });
    $("historial-lista")?.addEventListener("click", (e) => {
      const detalle = e.target.closest("[data-historial-detalle]");
      const excel = e.target.closest("[data-historial-excel]");
      const eliminar = e.target.closest("[data-historial-eliminar]");
      if (detalle) {
        const panel = document.getElementById(`detalle-${detalle.dataset.historialDetalle}`);
        if (panel) {
          panel.hidden = !panel.hidden;
          detalle.textContent = panel.hidden ? "Ver detalle" : "Ocultar detalle";
        }
      }
      if (excel) this.descargarExcelDePeriodo(excel.dataset.historialExcel);
      if (eliminar) {
        const p = this.leerHistorial().find((x) => x.id === eliminar.dataset.historialEliminar);
        if (p && confirm(`¿Eliminar el período cerrado ${this._fechaLarga(p.inicio)} a ${this._fechaLarga(p.fin)}? No se puede deshacer (salvo que tenga un respaldo).`)) {
          this.eliminarPeriodoCerrado(p.id);
          this.renderHistorial();
        }
      }
    });
  }
}

SistemaTurnosMejorado.incorporar(HistorialDePeriodos);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
