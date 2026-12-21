/**
 * Control de Turnos — Respaldo de datos: descargar un archivo con todo lo guardado en
 * este navegador (configuración, programación, empleados y períodos cerrados),
 * restaurarlo en otro equipo y recordar cuando lleva días sin respaldo.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js).
 */
(function (SistemaTurnosMejorado) {
class RespaldoDeDatos {
  static get CLAVES_RESPALDO() {
    return {
      configuracion: "configuracionTurnos",
      programacion: "programacionTurnos_v1",
      empleados: "empleadosMaestro_v1",
      periodosCerrados: "periodosCerrados_v1",
    };
  }

  static get CLAVE_ULTIMO_RESPALDO() { return "ultimoRespaldo_v1"; }
  static get CLAVE_RECORDATORIO_POSPUESTO() { return "recordatorioRespaldoPospuesto_v1"; }
  static get DIAS_ENTRE_RESPALDOS() { return 7; }

  // ---------------------------------------------------------------- datos

  construirRespaldo() {
    const datos = {};
    Object.entries(SistemaTurnosMejorado.CLAVES_RESPALDO).forEach(([nombre, clave]) => {
      const crudo = localStorage.getItem(clave);
      try { datos[nombre] = crudo ? JSON.parse(crudo) : null; } catch (e) { datos[nombre] = null; }
    });
    return { tipo: "respaldo-control-turnos", version: 11, creadoEl: new Date().toISOString(), datos };
  }

  /** Revisa un respaldo leído de archivo. Devuelve una lista de problemas (vacía si sirve). */
  validarRespaldo(r) {
    const problemas = [];
    if (!r || typeof r !== "object" || r.tipo !== "respaldo-control-turnos" || !r.datos || typeof r.datos !== "object") {
      problemas.push("El archivo no es un respaldo de Control de Turnos.");
      return problemas;
    }
    const d = r.datos;
    if (d.configuracion !== null && (typeof d.configuracion !== "object" || !d.configuracion.tiposTurnoEspeciales)) problemas.push("La configuración del respaldo está incompleta.");
    if (d.empleados !== null && d.empleados !== undefined && !Array.isArray(d.empleados)) problemas.push("La lista de empleados del respaldo no es válida.");
    if (d.periodosCerrados !== null && d.periodosCerrados !== undefined && !Array.isArray(d.periodosCerrados)) problemas.push("Los períodos cerrados del respaldo no son válidos.");
    if (d.programacion !== null && d.programacion !== undefined && (typeof d.programacion !== "object" || !Array.isArray(d.programacion.empleados))) problemas.push("La programación del respaldo no es válida.");
    return problemas;
  }

  /** Texto corto de lo que trae un respaldo. */
  describirRespaldo(r) {
    const d = r?.datos || {};
    const partes = [];
    if (d.configuracion) partes.push("configuración");
    if (Array.isArray(d.empleados)) partes.push(`${d.empleados.length} ${d.empleados.length === 1 ? "empleado guardado" : "empleados guardados"}`);
    if (Array.isArray(d.periodosCerrados)) partes.push(`${d.periodosCerrados.length} ${d.periodosCerrados.length === 1 ? "período cerrado" : "períodos cerrados"}`);
    if (d.programacion?.empleados) partes.push(`programación en curso con ${d.programacion.empleados.length} ${d.programacion.empleados.length === 1 ? "empleado" : "empleados"}`);
    return partes.join(", ") || "sin datos";
  }

  /** Escribe el respaldo en este navegador (reemplaza lo que hay). */
  aplicarRespaldo(r) {
    const problemas = this.validarRespaldo(r);
    if (problemas.length) return problemas;
    Object.entries(SistemaTurnosMejorado.CLAVES_RESPALDO).forEach(([nombre, clave]) => {
      const valor = r.datos[nombre];
      if (valor === null || valor === undefined) localStorage.removeItem(clave);
      else localStorage.setItem(clave, JSON.stringify(valor));
    });
    return [];
  }

  diasDesdeUltimoRespaldo() {
    const ultimo = localStorage.getItem(SistemaTurnosMejorado.CLAVE_ULTIMO_RESPALDO);
    if (!ultimo) return null;
    return Math.floor((Date.now() - new Date(ultimo).getTime()) / 86400000);
  }

  _hayDatosParaRespaldar() {
    const c = SistemaTurnosMejorado.CLAVES_RESPALDO;
    return Boolean(localStorage.getItem(c.programacion) || localStorage.getItem(c.empleados) || localStorage.getItem(c.periodosCerrados));
  }

  /** Espacio usado por los datos del sistema en este navegador (en KB). */
  espacioUsadoKB() {
    let bytes = 0;
    Object.values(SistemaTurnosMejorado.CLAVES_RESPALDO).forEach((clave) => { bytes += (localStorage.getItem(clave) || "").length * 2; });
    return Math.round(bytes / 1024);
  }

  // ---------------------------------------------------------------- archivo

  async descargarRespaldo({ motivo = "" } = {}) {
    const respaldo = this.construirRespaldo();
    const texto = JSON.stringify(respaldo, null, 1);
    const fecha = this._fechaKey(new Date());
    const nombre = `Respaldo Control de Turnos ${fecha}${motivo ? ` (${motivo})` : ""}.json`;
    if (typeof window !== "undefined" && window.electronAPI) {
      const base64 = btoa(unescape(encodeURIComponent(texto)));
      const r = await window.electronAPI.saveFile({ data: base64, fileName: nombre });
      if (!r || !r.success) return false;
    } else {
      const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    localStorage.setItem(SistemaTurnosMejorado.CLAVE_ULTIMO_RESPALDO, new Date().toISOString());
    this._actualizarRecordatorioRespaldo();
    this._renderPanelDatos();
    return true;
  }

  async restaurarRespaldoDesdeArchivo(archivo) {
    if (!archivo) return;
    let respaldo;
    try {
      respaldo = JSON.parse(await archivo.text());
    } catch (e) {
      this.mostrarNotificacion("El archivo no se pudo leer. Elija un respaldo .json de Control de Turnos.", "error");
      return;
    }
    const problemas = this.validarRespaldo(respaldo);
    if (problemas.length) { this.mostrarNotificacion(problemas.join(" "), "error"); return; }
    const fecha = new Date(respaldo.creadoEl).toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" });
    if (!confirm(`Respaldo del ${fecha}: ${this.describirRespaldo(respaldo)}.\n\nReemplazará los datos actuales de este navegador. Antes se descargará un respaldo de lo que hay ahora, por si lo necesita.\n\n¿Restaurar?`)) return;
    await this.descargarRespaldo({ motivo: "antes de restaurar" });
    this.aplicarRespaldo(respaldo);
    sessionStorage.setItem("respaldoRestaurado", this.describirRespaldo(respaldo));
    location.reload();
  }

  // ---------------------------------------------------------------- pantalla

  _actualizarRecordatorioRespaldo() {
    const aviso = typeof document !== "undefined" ? document.getElementById("aviso-respaldo") : null;
    if (!aviso) return;
    const dias = this.diasDesdeUltimoRespaldo();
    const pospuesto = localStorage.getItem(SistemaTurnosMejorado.CLAVE_RECORDATORIO_POSPUESTO);
    const hoy = this._fechaKey(new Date());
    const toca = this._hayDatosParaRespaldar()
      && (dias === null || dias >= SistemaTurnosMejorado.DIAS_ENTRE_RESPALDOS)
      && pospuesto !== hoy;
    aviso.hidden = !toca;
    const texto = document.getElementById("aviso-respaldo-texto");
    if (texto) {
      texto.textContent = dias === null
        ? "Aún no ha descargado un respaldo de sus datos. Si se borra el navegador, se pierden."
        : `Hace ${dias} días que no descarga un respaldo de sus datos.`;
    }
  }

  _renderPanelDatos() {
    const info = typeof document !== "undefined" ? document.getElementById("datos-info") : null;
    if (!info) return;
    const dias = this.diasDesdeUltimoRespaldo();
    const r = this.construirRespaldo();
    const usado = this.espacioUsadoKB();
    info.innerHTML = `
      <div class="cifra"><span>Último respaldo</span><strong>${dias === null ? "Nunca" : dias === 0 ? "Hoy" : `Hace ${dias} ${dias === 1 ? "día" : "días"}`}</strong></div>
      <div class="cifra"><span>Datos guardados</span><strong>${this._escaparHTML(this.describirRespaldo(r))}</strong></div>
      <div class="cifra"><span>Espacio usado</span><strong>${usado < 1024 ? `${usado} KB` : `${(usado / 1024).toFixed(1)} MB`}</strong><small>de unos 5 MB que permite el navegador</small></div>`;
  }

  configurarEventosRespaldo() {
    if (typeof document === "undefined" || this._eventosRespaldo) return;
    this._eventosRespaldo = true;
    const $ = (id) => document.getElementById(id);
    $("btn-aviso-respaldo")?.addEventListener("click", () => this.descargarRespaldo());
    $("btn-aviso-respaldo-luego")?.addEventListener("click", () => {
      localStorage.setItem(SistemaTurnosMejorado.CLAVE_RECORDATORIO_POSPUESTO, this._fechaKey(new Date()));
      this._actualizarRecordatorioRespaldo();
    });
    $("btn-descargar-respaldo")?.addEventListener("click", () => this.descargarRespaldo());
    $("btn-restaurar-respaldo")?.addEventListener("click", () => $("archivo-respaldo")?.click());
    const archivo = $("archivo-respaldo");
    archivo?.addEventListener("change", () => {
      const f = archivo.files?.[0];
      archivo.value = "";
      this.restaurarRespaldoDesdeArchivo(f);
    });
    $("sc-tab-datos")?.addEventListener("change", () => this._renderPanelDatos());
    this._actualizarRecordatorioRespaldo();
    const restaurado = sessionStorage.getItem("respaldoRestaurado");
    if (restaurado) {
      sessionStorage.removeItem("respaldoRestaurado");
      setTimeout(() => this.mostrarNotificacion(`Respaldo restaurado: ${restaurado}.`, "success"), 300);
    }
  }
}

SistemaTurnosMejorado.incorporar(RespaldoDeDatos);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
