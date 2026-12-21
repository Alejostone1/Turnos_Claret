/**
 * Control de Turnos — Programación guardada en el navegador: guardar, leer, borrar y continuar.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class ProgramacionGuardada {
  static get CLAVE_PROGRAMACION() {
    return "programacionTurnos_v1";
  }

  /**
   * Serializa período, alimentación y empleados con sus turnos (datos reales, no la vista).
   */
  serializarProgramacion() {
    const leer = (id) => (typeof document !== "undefined" && document.getElementById(id)) ? document.getElementById(id).value : "";
    return {
      version: 1,
      guardadoEn: new Date().toISOString(),
      periodo: {
        fechaInicio: leer("fecha-inicio"),
        fechaFin: leer("fecha-fin"),
        numeroEmpleados: this.numeroEmpleadosDefinido,
        salario: leer("salario-mensual"),
      },
      almuerzo: this.configuracionAlmuerzo || null,
      empleados: Array.from(this.empleados.values()).map((emp) => ({
        documento: emp.documento,
        nombre: emp.nombre,
        salario: emp.salario,
        fechaInicio: emp.fechaInicio,
        fechaFin: emp.fechaFin,
        preGuardado: Boolean(emp.preGuardado),
        guardadoEn: emp.guardadoEn || null,
        turnos: Object.fromEntries(emp.turnosGuardados),
      })),
    };
  }

  guardarEstadoProgramacion() {
    try {
      if (this.empleados.size === 0) {
        localStorage.removeItem(SistemaTurnosMejorado.CLAVE_PROGRAMACION);
        return true;
      }
      localStorage.setItem(
        SistemaTurnosMejorado.CLAVE_PROGRAMACION,
        JSON.stringify(this.serializarProgramacion())
      );
      return true;
    } catch (e) {
      console.error("No se pudo guardar la programación:", e);
      return false;
    }
  }

  leerEstadoProgramacion() {
    try {
      const crudo = localStorage.getItem(SistemaTurnosMejorado.CLAVE_PROGRAMACION);
      if (!crudo) return null;
      const datos = JSON.parse(crudo);
      return datos && Array.isArray(datos.empleados) && datos.empleados.length ? datos : null;
    } catch (e) {
      return null;
    }
  }

  borrarEstadoProgramacion() {
    try { localStorage.removeItem(SistemaTurnosMejorado.CLAVE_PROGRAMACION); } catch (e) {}
  }

  /**
   * Reconstruye empleados y turnos desde un estado serializado (sin tocar la pantalla).
   */
  restaurarProgramacionDesdeDatos(datos) {
    this.empleados.clear();
    this.filtroResultados = null;
    this.numeroEmpleadosDefinido = datos.periodo?.numeroEmpleados || datos.empleados.length;
    if (datos.almuerzo) this.configuracionAlmuerzo = datos.almuerzo;
    datos.empleados.forEach((e) => {
      const documento = this.normalizarDocumento(e.documento);
      if (!documento) return;
      const inicio = new Date(`${e.fechaInicio}T00:00:00`);
      const fin = new Date(`${e.fechaFin}T00:00:00`);
      this.empleados.set(documento, {
        documento,
        nombre: e.nombre,
        salario: Number(e.salario) || 0,
        fechaInicio: e.fechaInicio,
        fechaFin: e.fechaFin,
        semanas: this.generarSemanas(inicio, fin),
        resultados: null,
        preGuardado: Boolean(e.preGuardado),
        guardadoEn: e.guardadoEn || null,
        cambiosSinGuardar: false,
        turnosGuardados: new Map(Object.entries(e.turnos || {})),
      });
    });
    this.empleadosAgregados = this.empleados.size;
    return this.empleados.size;
  }

  /**
   * Restaura en pantalla la programación guardada y abre la sección de turnos.
   */
  continuarProgramacionGuardada() {
    const datos = this.leerEstadoProgramacion();
    if (!datos) {
      this._ocultarAvisoProgramacionGuardada();
      return;
    }
    const p = datos.periodo || {};
    if (p.fechaInicio) document.getElementById("fecha-inicio").value = p.fechaInicio;
    if (p.fechaFin) document.getElementById("fecha-fin").value = p.fechaFin;
    if (p.numeroEmpleados) document.getElementById("numero-empleados").value = p.numeroEmpleados;
    if (p.salario) document.getElementById("salario-mensual").value = p.salario;
    this.mostrarDiaSemana(document.getElementById("fecha-inicio").value, "dia-semana-inicio");
    this.mostrarDiaSemana(document.getElementById("fecha-fin").value, "dia-semana-fin");
    this._aplicarAlmuerzoEnFormulario(datos.almuerzo);

    this.restaurarProgramacionDesdeDatos(datos);
    this.actualizarTiposTurno();
    this._ocultarAvisoProgramacionGuardada();
    this.mostrarFormularioTurnos();
    this.navegarA("seccion-turnos");
    this.mostrarNotificacion(`Programación recuperada: ${this.empleados.size} empleado(s).`, "success");
  }

  _aplicarAlmuerzoEnFormulario(almuerzo) {
    if (!almuerzo || typeof document === "undefined") return;
    const radio = document.querySelector(`input[name="tipo-almuerzo"][value="${almuerzo.tipo}"]`);
    if (radio) radio.checked = true;
    if (almuerzo.tipo === "predefinido") {
      const tiempo = document.querySelector(`input[name="tiempo-almuerzo"][value="${almuerzo.tiempoEnHoras}"]`);
      if (tiempo) tiempo.checked = true;
    }
    if (almuerzo.tipo === "personalizado") {
      if (almuerzo.inicio) document.getElementById("inicio-almuerzo").value = almuerzo.inicio;
      if (almuerzo.fin) document.getElementById("fin-almuerzo").value = almuerzo.fin;
    }
    this.manejarTipoAlmuerzo(almuerzo.tipo);
  }

  _mostrarAvisoProgramacionGuardada() {
    const aviso = document.getElementById("aviso-programacion-guardada");
    const datos = this.leerEstadoProgramacion();
    if (!aviso || !datos) return;
    const p = datos.periodo || {};
    const fecha = datos.guardadoEn
      ? new Date(datos.guardadoEn).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })
      : "";
    const formato = (f) => f ? new Date(`${f}T00:00:00`).toLocaleDateString("es-CO") : "—";
    aviso.querySelector(".aviso-detalle").textContent =
      `${datos.empleados.length} empleado(s) · Período ${formato(p.fechaInicio)} – ${formato(p.fechaFin)}` +
      (fecha ? ` · Guardada el ${fecha}` : "");
    aviso.style.display = "flex";
    aviso.querySelector(".btn-continuar-programacion").onclick = () => this.continuarProgramacionGuardada();
    aviso.querySelector(".btn-descartar-programacion").onclick = () => {
      if (confirm("¿Descartar la programación guardada? Esta acción no se puede deshacer.")) {
        this.borrarEstadoProgramacion();
        this._ocultarAvisoProgramacionGuardada();
      }
    };
  }

  _ocultarAvisoProgramacionGuardada() {
    const aviso = typeof document !== "undefined" ? document.getElementById("aviso-programacion-guardada") : null;
    if (aviso) aviso.style.display = "none";
  }

  /**
   * Actualiza el estilo de un selector de turno según su valor.
   */
}

SistemaTurnosMejorado.incorporar(ProgramacionGuardada);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
