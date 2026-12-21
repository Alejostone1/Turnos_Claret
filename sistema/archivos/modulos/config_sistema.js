/**
 * Control de Turnos — Configuración del sistema: borrador, validación, pantalla de salario, recargos, horario nocturno y conceptos.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class ConfiguracionDelSistema {
  static get CONCEPTOS_RECARGO() {
    return [
      { key: "recargoNocturno", codigo: "RN", titulo: "Recargo nocturno", detalle: "Horas ordinarias trabajadas en horario nocturno.", exportacion: "recargoNocturno", tipo: "recargo" },
      { key: "recargoFestivo", codigo: "RF", titulo: "Recargo festivo diurno", detalle: "Horas ordinarias diurnas en domingo o festivo.", exportacion: "recargoFestivoDiurno", tipo: "recargo" },
      { key: "recargoNocturnoFestivo", codigo: "RFN", titulo: "Recargo festivo nocturno", detalle: "Horas ordinarias nocturnas en domingo o festivo.", exportacion: "recargoFestivoNocturno", tipo: "recargo" },
    ];
  }

  static get CONCEPTOS_EXTRA() {
    return [
      { key: "extraDiurna", codigo: "ED", titulo: "Extra diurna", detalle: "Horas después de las 42 en horario diurno.", exportacion: "horasExtrasDiurnas", tipo: "extra" },
      { key: "extraNocturna", codigo: "EN", titulo: "Extra nocturna", detalle: "Horas después de las 42 en horario nocturno.", exportacion: "horasExtrasNocturnas", tipo: "extra" },
      { key: "extraDiurnaFestiva", codigo: "EFD", titulo: "Extra festiva diurna", detalle: "Extras diurnas en domingo o festivo.", exportacion: "horasExtrasFestivasDiurnas", tipo: "extra" },
      { key: "extraNocturnaFestiva", codigo: "EFN", titulo: "Extra festiva nocturna", detalle: "Extras nocturnas en domingo o festivo.", exportacion: "horasExtrasFestivasNocturnas", tipo: "extra" },
    ];
  }

  /** Paleta para conceptos (además del selector libre). */
  static get PALETA_CONCEPTOS() {
    return ["#1E88E5", "#2E7D32", "#9CCC65", "#E53935", "#9E9E9E", "#7E57C2", "#00897B", "#F4511E", "#6D4C41", "#546E7A", "#C0CA33", "#D81B60"];
  }

  static get VALORES_POR_DEFECTO_SISTEMA() {
    return {
      porcentajes: {
        recargoNocturno: 35, recargoFestivo: 90, recargoNocturnoFestivo: 125,
        extraDiurna: 25, extraNocturna: 75, extraDiurnaFestiva: 115, extraNocturnaFestiva: 165,
      },
      nocturno: { inicio: "19:00", fin: "06:00" },
      codigos: {
        horasExtrasDiurnas: "045", horasExtrasNocturnas: "046", recargoFestivoDiurno: "011",
        recargoFestivoNocturno: "012", horasExtrasFestivasDiurnas: "047",
        horasExtrasFestivasNocturnas: "048", recargoNocturno: "010",
      },
    };
  }

  /**
   * Copia editable de la configuración que usa el motor.
   */
  crearBorradorConfiguracion() {
    const c = this.configuracion;
    const conceptos = [...SistemaTurnosMejorado.CONCEPTOS_RECARGO, ...SistemaTurnosMejorado.CONCEPTOS_EXTRA];
    return {
      salarioMinimo: this.salarioMinimo(),
      porcentajes: Object.fromEntries(conceptos.map(({ key }) => [key, Number(c[key]?.porcentaje) || 0])),
      nocturno: { inicio: c.recargoNocturno?.inicio || "19:00", fin: c.recargoNocturno?.fin || "06:00" },
      codigos: { ...SistemaTurnosMejorado.VALORES_POR_DEFECTO_SISTEMA.codigos, ...(c.codigoExportacion || {}) },
      programados: JSON.parse(JSON.stringify(this.porcentajesProgramados())),
      conceptos: JSON.parse(JSON.stringify(c.tiposTurnoEspeciales || {})),
    };
  }

  /**
   * Revisa el borrador. Devuelve una lista de { campo, mensaje } (vacía si todo está bien).
   */
  validarBorradorConfiguracion(b) {
    const errores = [];
    const sm = Number(b.salarioMinimo);
    if (!Number.isFinite(sm) || sm < 100000 || sm > 100000000) {
      errores.push({ campo: "salario-minimo", mensaje: "Escriba un salario mínimo válido (entre $100.000 y $100.000.000)." });
    }
    Object.entries(b.porcentajes).forEach(([key, valor]) => {
      if (!Number.isFinite(valor) || valor < 0 || valor > 500) {
        errores.push({ campo: `porcentaje-${key}`, mensaje: "El porcentaje debe estar entre 0 y 500." });
      }
    });
    const vistos = new Map();
    Object.entries(b.codigos).forEach(([key, codigo]) => {
      if (!/^\d{2,5}$/.test(codigo || "")) {
        errores.push({ campo: `codigo-${key}`, mensaje: "El código debe tener de 2 a 5 dígitos." });
      } else if (vistos.has(codigo)) {
        errores.push({ campo: `codigo-${key}`, mensaje: `El código ${codigo} está repetido.` });
      } else {
        vistos.set(codigo, key);
      }
    });
    const fechasVistas = new Set();
    (b.programados || []).forEach((p, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.desde || "")) {
        errores.push({ campo: `programado-${i}`, mensaje: "Elija la fecha desde la que rige el cambio." });
      } else if (fechasVistas.has(p.desde)) {
        errores.push({ campo: `programado-${i}`, mensaje: "Ya hay otro cambio programado para esa fecha." });
      }
      fechasVistas.add(p.desde);
      Object.values(p.porcentajes || {}).forEach((v) => {
        if (!Number.isFinite(v) || v < 0 || v > 500) {
          errores.push({ campo: `programado-${i}`, mensaje: "Los porcentajes deben estar entre 0 y 500." });
        }
      });
    });
    const hora = /^\d{2}:\d{2}$/;
    if (!hora.test(b.nocturno.inicio) || !hora.test(b.nocturno.fin)) {
      errores.push({ campo: "nocturno", mensaje: "Defina la hora de inicio y de fin del horario nocturno." });
    } else if (b.nocturno.inicio === b.nocturno.fin) {
      errores.push({ campo: "nocturno", mensaje: "El horario nocturno no puede empezar y terminar a la misma hora." });
    } else if (!this._nocturnoPasaMedianoche(b.nocturno.inicio, b.nocturno.fin)) {
      errores.push({ campo: "nocturno", mensaje: `De ${this.formatearHoraAMPM(b.nocturno.inicio)} a ${this.formatearHoraAMPM(b.nocturno.fin)} es de día. El horario nocturno debe empezar en la noche y terminar en la madrugada, por ejemplo de 7:00 pm a 6:00 am. Revise am y pm.` });
    }
    Object.entries(b.conceptos).forEach(([codigo, t]) => {
      if (!String(t.nombre || "").trim()) errores.push({ campo: `concepto-nombre-${codigo}`, mensaje: "Escriba el nombre del concepto." });
      if (!SistemaTurnosMejorado.VALORES_EFECTO.includes(t.comportamiento)) errores.push({ campo: `concepto-efecto-${codigo}`, mensaje: "Elija cómo cuenta el concepto." });
      if (!/^#[0-9a-fA-F]{6}$/.test(t.color || "")) errores.push({ campo: `concepto-color-${codigo}`, mensaje: "Elija un color válido." });
      const h = Number(t.horas);
      if (!Number.isFinite(h) || h < 0 || h > 24) errores.push({ campo: `concepto-horas-${codigo}`, mensaje: "Las horas deben estar entre 0 y 24." });
    });
    return errores;
  }

  /**
   * Aplica el borrador al motor y lo guarda. No depende del DOM.
   */
  aplicarBorradorConfiguracion(b) {
    const c = this.configuracion;
    const minimoAnterior = this.salarioMinimo();
    const minimoNuevo = Math.round(Number(b.salarioMinimo) || minimoAnterior);
    c.salarioMinimo = minimoNuevo;
    let empleadosActualizados = 0;
    if (minimoNuevo !== minimoAnterior) {
      // Quien ganaba el mínimo anterior pasa al nuevo; los demás salarios no se tocan.
      this.empleados.forEach((emp) => {
        if (Math.round(Number(emp.salario)) === minimoAnterior) {
          emp.salario = minimoNuevo;
          empleadosActualizados++;
        }
      });
      if (typeof this.leerMaestro === "function") {
        const maestro = this.leerMaestro();
        let cambiaron = 0;
        maestro.forEach((e) => { if (Math.round(Number(e.salario)) === minimoAnterior) { e.salario = minimoNuevo; cambiaron++; } });
        if (cambiaron) this.guardarMaestro(maestro);
      }
      const campo = typeof document !== "undefined" ? document.getElementById("salario-mensual") : null;
      if (campo && Number(String(campo.value).replace(/\D/g, "")) === minimoAnterior) {
        campo.value = this._formatoPesos(minimoNuevo);
      }
    }
    Object.entries(b.porcentajes).forEach(([key, valor]) => {
      c[key] = { ...(c[key] || {}), porcentaje: Number(valor) };
    });
    c.recargoNocturno = { ...c.recargoNocturno, inicio: b.nocturno.inicio, fin: b.nocturno.fin };
    c.codigoExportacion = { ...b.codigos };
    c.porcentajesProgramados = (b.programados || [])
      .map((p) => ({ desde: p.desde, nota: String(p.nota || "").trim(), porcentajes: { ...p.porcentajes } }))
      .sort((x, y) => x.desde.localeCompare(y.desde));
    c.tiposTurnoEspeciales = JSON.parse(JSON.stringify(b.conceptos));
    Object.values(c.tiposTurnoEspeciales).forEach((t) => {
      t.nombre = String(t.nombre).trim();
      t.horas = Number(t.horas);
    });
    this.guardarConfiguracion();
    this.actualizarTiposTurno();
    // Los resultados ya calculados quedan desactualizados
    this.empleados.forEach((emp) => { emp.resultados = null; });
    return { minimoAnterior, minimoNuevo, empleadosActualizados };
  }

  /**
   * Horas ordinarias del mes para calcular el valor de la hora:
   * (tope semanal / 6 días) × 30 días. Con 42 h (desde el 15 jul 2026) da 210.
   */
  _formatoPesos(valor) {
    return new Intl.NumberFormat("es-CO").format(Math.round(Number(valor) || 0));
  }

  /**
   * Valor de la hora ordinaria con el salario mínimo. Con la configuración del sistema
   * abierta usa el valor del borrador, para ver el efecto antes de guardar.
   */
  _valorHoraBase() {
    const borrador = this._borradorSistema?.salarioMinimo;
    const salario = Number.isFinite(borrador) && borrador > 0 ? borrador : this.salarioMinimo();
    return { salario, valorHora: salario / this.horasMensualesOrdinarias() };
  }

  _moneda(valor) {
    return Math.round(valor).toLocaleString("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
  }

  /**
   * Abre la configuración del sistema con un borrador nuevo.
   */
  /**
   * El horario nocturno siempre pasa la medianoche (por ejemplo 19:00 a 06:00).
   * Un rango como 07:00 a 19:00 es de día: suele ser 7:00 p. m. escrito como a. m.
   */
  _nocturnoPasaMedianoche(inicio, fin) {
    if (!/^\d{2}:\d{2}$/.test(inicio || "") || !/^\d{2}:\d{2}$/.test(fin || "")) return true;
    return this._toMinutes(fin) < this._toMinutes(inicio);
  }

  /** Muestra u oculta el aviso de horario nocturno mal configurado. */
  _actualizarAvisoNocturno() {
    if (typeof document === "undefined") return;
    const aviso = document.getElementById("aviso-nocturno");
    if (!aviso) return;
    const { inicio, fin } = this.configuracion.recargoNocturno || {};
    const mal = !this._nocturnoPasaMedianoche(inicio, fin);
    aviso.hidden = !mal;
    if (!mal) return;
    const texto = document.getElementById("aviso-nocturno-texto");
    if (texto) {
      texto.textContent = `Está de ${this.formatearHoraAMPM(inicio)} a ${this.formatearHoraAMPM(fin)}, es decir, de día. Así los turnos de noche casi no reciben recargo nocturno y sus extras salen como diurnas. Lo correcto es de 7:00 pm a 6:00 am.`;
    }
    const boton = document.getElementById("btn-aviso-nocturno");
    if (boton && !boton.dataset.listo) {
      boton.dataset.listo = "1";
      boton.addEventListener("click", () => {
        this._pestanaConfigPendiente = "nocturno";
        this.solicitarContraseñaParaConfig();
      });
    }
  }

  /** Pone en el borrador el horario nocturno de ley (7:00 pm a 6:00 am). */
  _usarNocturnoLegal() {
    const b = this._borradorSistema;
    if (!b) return;
    b.nocturno = { inicio: "19:00", fin: "06:00" };
    const ini = document.getElementById("config-inicio-recargoNocturno");
    const fin = document.getElementById("config-fin-recargoNocturno");
    if (ini) ini.value = "19:00";
    if (fin) fin.value = "06:00";
    this._renderNocturno();
    this._actualizarBarraConfigSistema();
  }

  abrirConfiguracionSistema() {
    this._borradorSistema = this.crearBorradorConfiguracion();
    this._borradorOriginal = JSON.stringify(this._borradorSistema);
    this.renderConfiguracionSistema();
    if (this._pestanaConfigPendiente) {
      this._mostrarPestanaConfigSistema(this._pestanaConfigPendiente);
      this._pestanaConfigPendiente = null;
    }
  }

  _configSistemaModificada() {
    return Boolean(this._borradorSistema) && JSON.stringify(this._borradorSistema) !== this._borradorOriginal;
  }

  renderConfiguracionSistema() {
    if (typeof document === "undefined" || !this._borradorSistema) return;
    this._renderFilasPorcentaje("config-recargos-group", SistemaTurnosMejorado.CONCEPTOS_RECARGO);
    this._renderFilasPorcentaje("config-extras-group", SistemaTurnosMejorado.CONCEPTOS_EXTRA);
    this._renderProgramados();
    const campoSm = document.getElementById("sc-salario-minimo");
    const sm = this._borradorSistema.salarioMinimo;
    if (campoSm) campoSm.value = Number.isFinite(sm) ? this._formatoPesos(sm) : "";
    this._actualizarResumenSalario();
    const ini = document.getElementById("config-inicio-recargoNocturno");
    const fin = document.getElementById("config-fin-recargoNocturno");
    if (ini) ini.value = this._borradorSistema.nocturno.inicio;
    if (fin) fin.value = this._borradorSistema.nocturno.fin;
    this._renderNocturno();
    this.generarTarjetasTiposTurnoEspeciales();
    this._actualizarBarraConfigSistema();
  }

  _renderFilasPorcentaje(contenedorId, conceptos) {
    const cont = document.getElementById(contenedorId);
    if (!cont) return;
    const b = this._borradorSistema;
    cont.innerHTML = conceptos.map((m) => `
      <div class="sc-fila" data-key="${m.key}">
        <span class="sc-codigo${m.tipo === "extra" ? " sc-codigo-extra" : ""}" aria-hidden="true">${m.codigo}</span>
        <div class="sc-info">
          <span class="sc-nombre">${m.titulo}</span>
          <span class="sc-detalle">${m.detalle}</span>
          ${this._notaProgramada(m.key)}
        </div>
        <label class="sc-campo">
          <span>Porcentaje</span>
          <span class="sc-entrada sc-entrada-sufijo">
            <input type="number" min="0" max="500" step="1" inputmode="numeric" data-porcentaje="${m.key}" value="${b.porcentajes[m.key]}" aria-label="Porcentaje de ${m.titulo}">
            <i>%</i>
          </span>
        </label>
        <div class="sc-valor">
          <span>${m.tipo === "extra" ? "Valor por hora" : "Adicional por hora"}</span>
          <strong data-valor="${m.key}"></strong>
        </div>
        <label class="sc-campo sc-campo-codigo">
          <span>Código Excel</span>
          <span class="sc-entrada">
            <input type="text" maxlength="5" inputmode="numeric" data-codigo="${m.exportacion}" value="${this._escaparHTML(b.codigos[m.exportacion] || "")}" aria-label="Código de exportación de ${m.titulo}">
          </span>
        </label>
        <span class="sc-error mensaje-error-campo" data-error-fila="${m.key}"></span>
      </div>`).join("");
    conceptos.forEach((m) => this._actualizarValorFila(m));
  }

  /** Texto bajo cada porcentaje con su próximo cambio programado (o vacío). */
  _notaProgramada(key) {
    const b = this._borradorSistema;
    const hoy = this._fechaKey(new Date());
    const proximo = (b?.programados || [])
      .filter((p) => p.desde >= hoy && Number(p.porcentajes?.[key]) !== Number(b.porcentajes[key]))
      .sort((x, y) => x.desde.localeCompare(y.desde))[0];
    if (!proximo) return "";
    return `<span class="sc-programado-nota">Desde el ${this._fechaLarga(proximo.desde)}: ${proximo.porcentajes[key]} %</span>`;
  }

  _fechaLarga(clave) {
    const [a, m, d] = String(clave).split("-").map(Number);
    if (!a || !m || !d) return clave;
    return new Date(a, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  }

  /** Lista de cambios de porcentaje programados (pantalla de configuración). */
  _renderProgramados() {
    const cont = typeof document !== "undefined" ? document.getElementById("sc-programados") : null;
    if (!cont || !this._borradorSistema) return;
    const lista = this._borradorSistema.programados || [];
    const hoy = this._fechaKey(new Date());
    const cats = SistemaTurnosMejorado.CATEGORIAS_LIQUIDACION;
    const corto = { recargoNocturno: "RN · Nocturno", recargoFestivo: "RF · Festivo", recargoNocturnoFestivo: "RFN · Fest. noct.", extraDiurna: "ED · Extra diurna", extraNocturna: "EN · Extra noct.", extraDiurnaFestiva: "EFD · Extra fest.", extraNocturnaFestiva: "EFN · Extra fest. noct." };
    cont.innerHTML = lista.length ? lista.map((p, i) => `
      <article class="sc-programado">
        <header class="sc-programado-encabezado">
          <label class="sc-campo">
            <span>Desde</span>
            <span class="sc-entrada"><input type="date" data-programado="${i}" data-prop="desde" value="${this._escaparHTML(p.desde || "")}"></span>
          </label>
          <label class="sc-campo sc-campo-ancho">
            <span>Motivo</span>
            <span class="sc-entrada"><input type="text" maxlength="80" data-programado="${i}" data-prop="nota" value="${this._escaparHTML(p.nota || "")}" placeholder="Ej. Ley 2466 de 2025"></span>
          </label>
          <span class="turno-fila-etiqueta">${p.desde && p.desde <= hoy ? "En vigor" : "Programado"}</span>
          <button type="button" class="btn-accion btn-accion-peligro" data-quitar-programado="${i}">Quitar</button>
        </header>
        <div class="sc-programado-porcentajes">
          ${cats.map((cat) => `
            <label class="sc-campo">
              <span title="${cat.etiqueta}">${corto[cat.key]}</span>
              <span class="sc-entrada sc-entrada-sufijo">
                <input type="number" min="0" max="500" step="1" data-programado="${i}" data-pkey="${cat.key}" value="${p.porcentajes?.[cat.key] ?? ""}">
                <i>%</i>
              </span>
            </label>`).join("")}
        </div>
        <span class="sc-error mensaje-error-campo" data-error-programado="${i}"></span>
      </article>`).join("")
      : '<p class="sc-explicacion">No hay cambios programados. Todos los días se pagan con los porcentajes de arriba.</p>';
  }

  /** Agrega un cambio programado con los porcentajes actuales del borrador. */
  agregarCambioProgramado() {
    if (!this._borradorSistema) return;
    const b = this._borradorSistema;
    const ultimo = (b.programados || []).slice().sort((x, y) => x.desde.localeCompare(y.desde)).pop();
    const proximoEnero = `${new Date().getFullYear() + 1}-01-01`;
    b.programados = b.programados || [];
    b.programados.push({
      desde: ultimo && ultimo.desde >= proximoEnero ? "" : proximoEnero,
      nota: "",
      porcentajes: { ...(ultimo ? ultimo.porcentajes : b.porcentajes) },
    });
    this._renderProgramados();
    this._actualizarBarraConfigSistema();
  }

  /** Hora ordinaria y textos que dependen del salario mínimo del borrador. */
  _actualizarResumenSalario() {
    if (typeof document === "undefined") return;
    const { salario, valorHora } = this._valorHoraBase();
    const fijar = (id, texto) => { const el = document.getElementById(id); if (el) el.textContent = texto; };
    fijar("sc-jornada", `${this.horasMaximasSemanalesNormal} h`);
    fijar("sc-divisor", `${this.horasMensualesOrdinarias()} h`);
    fijar("sc-hora-ordinaria", this._moneda(valorHora));
    fijar("sc-base-salario", `Con salario mínimo de ${this._moneda(salario)} · hora ordinaria ${this._moneda(valorHora)}`);
  }

  _actualizarValorFila(m) {
    const el = document.querySelector(`[data-valor="${m.key}"]`);
    if (!el) return;
    const { valorHora } = this._valorHoraBase();
    const pct = Number(this._borradorSistema.porcentajes[m.key]) || 0;
    const valor = m.tipo === "extra" ? valorHora * (1 + pct / 100) : valorHora * (pct / 100);
    el.textContent = this._moneda(valor);
  }

  _renderNocturno() {
    const b = this._borradorSistema;
    const reglaEl = document.getElementById("sc-nocturno-regla");
    const resumenEl = document.getElementById("sc-nocturno-resumen");
    const turnosEl = document.getElementById("sc-nocturno-turnos");
    const valido = /^\d{2}:\d{2}$/.test(b.nocturno.inicio) && /^\d{2}:\d{2}$/.test(b.nocturno.fin) && b.nocturno.inicio !== b.nocturno.fin;
    if (!valido) {
      if (reglaEl) reglaEl.innerHTML = "";
      if (resumenEl) resumenEl.textContent = "";
      if (turnosEl) turnosEl.innerHTML = "";
      return;
    }

    // Vista previa con el horario del borrador (sin tocar la configuración real)
    const real = this.configuracion.recargoNocturno;
    this.configuracion.recargoNocturno = { ...real, inicio: b.nocturno.inicio, fin: b.nocturno.fin };
    try {
      const duracion = this._duracionRangoMinutos(b.nocturno.inicio, b.nocturno.fin) / 60;
      if (resumenEl) {
        const pasa = this._toMinutes(b.nocturno.fin) <= this._toMinutes(b.nocturno.inicio);
        resumenEl.innerHTML = `<strong>${this._formatearHoras(duracion)} h</strong> nocturnas al día<span>${this.formatearHoraAMPM(b.nocturno.inicio)} a ${this.formatearHoraAMPM(b.nocturno.fin)}${pasa ? " del día siguiente" : ""}</span>`;
      }
      const errorEl = document.getElementById("error-nocturno");
      if (errorEl) {
        errorEl.textContent = this._nocturnoPasaMedianoche(b.nocturno.inicio, b.nocturno.fin)
          ? ""
          : `De ${this.formatearHoraAMPM(b.nocturno.inicio)} a ${this.formatearHoraAMPM(b.nocturno.fin)} es de día. Revise am y pm: lo usual es de 7:00 pm a 6:00 am.`;
      }
      if (reglaEl) {
        // Regla con solo la franja nocturna
        reglaEl.innerHTML = this._htmlReglaTurno({ inicio: "00:00", fin: "00:00", color: "transparent", descontarAlimentacion: false }, null)
          .replace(/<span class="regla-turno"[^>]*><\/span>/g, "");
      }
      if (turnosEl) {
        const confAlm = this._leerAlmuerzoFormulario();
        const lunes = new Date(2026, 10, 3); // martes hábil: sin efecto festivo
        turnosEl.innerHTML = Object.values(this.configuracion.turnosDinamicos || {})
          .filter((t) => t.activo !== false)
          .map((t) => {
            const r = { horasOrdinarias: 0, horasNocturnas: 0, horasFestivas: 0, horasNocturnasFestivas: 0, extrasOrdinarias: 0, extrasNocturnas: 0, extrasFestivas: 0, extrasNocturnasFestivas: 0 };
            this._procesarTurnoDetallado(r, lunes, 0, t.inicio, t.fin, 0, 1e6, t.descontarAlimentacion !== false);
            const estilos = this.calcularEstilosDeColor(t.color);
            return `
              <div class="turno-fila">
                <span class="turno-fila-codigo" style="background:${t.color}; color:${estilos.text}">${this._escaparHTML(t.codigo)}</span>
                <div class="turno-fila-info">
                  <span class="turno-fila-nombre">${this._escaparHTML(t.nombre)}</span>
                  <span class="turno-fila-detalle">${this._htmlHorarioTurno(t)}
                    <span class="turno-horas">${this._formatearHoras(r.horasOrdinarias)} h diurnas · <strong>${this._formatearHoras(r.horasNocturnas)} h nocturnas</strong></span>
                  </span>
                </div>
                <div class="turno-fila-regla">${this._htmlReglaTurno(t, confAlm, { conMarcas: false })}</div>
              </div>`;
          }).join("");
      }
    } finally {
      this.configuracion.recargoNocturno = real;
    }
  }

  /**
   * Tarjetas de los conceptos de nómina (sobre el borrador).
   */
  generarTarjetasTiposTurnoEspeciales() {
    const container = typeof document !== "undefined"
      ? document.getElementById("sc-lista-conceptos")
      : null;
    if (!container) return;
    if (!this._borradorSistema) this._borradorSistema = this.crearBorradorConfiguracion();
    const conceptos = this._borradorSistema.conceptos;
    const esc = (v) => this._escaparHTML(v);

    container.innerHTML = Object.entries(conceptos).map(([codigo, tc]) => {
      const base = this._esConceptoConColorFijo(codigo);
      const efecto = this._efectoConceptoBorrador(codigo, tc);
      const color = /^#[0-9a-fA-F]{6}$/.test(tc.color || "") ? tc.color : "#9E9E9E";
      const estilos = this.calcularEstilosDeColor(color);
      const cuentaHoras = efecto === "jornada" || efecto === "jornada_extras";
      const informar = typeof tc.informarExcel === "boolean" ? tc.informarExcel : this._conceptoSeInformaBorrador(codigo, tc);
      const botonesEfecto = SistemaTurnosMejorado.EFECTOS_CONCEPTO.map((e) => `
            <button type="button" class="sc-cuenta-opcion${e.valor === efecto ? " activo" : ""}" role="radio" aria-checked="${e.valor === efecto}"
              data-efecto-concepto="${esc(codigo)}" data-valor="${e.valor}" title="${esc(e.detalle)}">${e.nombre}</button>`).join("");
      const paleta = SistemaTurnosMejorado.PALETA_CONCEPTOS.map((c) => `
            <button type="button" class="sc-color${c.toLowerCase() === color.toLowerCase() ? " activo" : ""}" style="background:${c}"
              data-color-concepto="${esc(codigo)}" data-valor="${c}" aria-label="Color ${c}"></button>`).join("");
      return `
        <article class="sc-concepto" data-codigo="${esc(codigo)}">
          <header class="sc-concepto-encabezado">
            <span class="sc-concepto-codigo" style="background:${color}; color:${estilos.text}">${esc(codigo)}</span>
            <span class="sc-concepto-titulo">${esc(tc.nombre || codigo)}</span>
            ${base
              ? '<span class="turno-fila-etiqueta">Base</span>'
              : `<button type="button" class="btn-accion btn-accion-peligro" data-eliminar-concepto="${esc(codigo)}">Eliminar</button>`}
          </header>
          <div class="sc-concepto-campos">
            <label class="sc-campo sc-campo-ancho">
              <span>Nombre</span>
              <span class="sc-entrada"><input type="text" maxlength="40" data-concepto="${esc(codigo)}" data-prop="nombre" value="${esc(tc.nombre)}"></span>
            </label>
            <label class="sc-campo">
              <span>Horas por día</span>
              <span class="sc-entrada sc-entrada-sufijo">
                <input type="number" min="0" max="24" step="0.5" data-concepto="${esc(codigo)}" data-prop="horas" value="${tc.horas}">
                <i>h</i>
              </span>
            </label>
          </div>
          <div class="sc-concepto-bloque">
            <span class="sc-concepto-etiqueta" id="etq-cuenta-${esc(codigo)}">Cómo cuenta</span>
            <div class="sc-cuenta" role="radiogroup" aria-labelledby="etq-cuenta-${esc(codigo)}">${botonesEfecto}
            </div>
            <p class="sc-concepto-detalle">${this._describirReglaConcepto(codigo, efecto)}</p>
            ${efecto === "jornada_extras" ? `<p class="sc-aviso">Es una interpretación de la empresa: las horas de este concepto adelantan las extras de la semana. Confírmela con su asesor laboral o contador.</p>` : ""}
            ${cuentaHoras ? `
            <label class="sc-check">
              <input type="checkbox" data-concepto="${esc(codigo)}" data-prop="informarExcel"${informar ? " checked" : ""}>
              <span>Informar sus horas en el Excel y en los resultados</span>
            </label>` : ""}
          </div>
          <div class="sc-concepto-bloque">
            <span class="sc-concepto-etiqueta">Color</span>
            <div class="sc-colores">${paleta}
              <label class="sc-color-libre" title="Otro color">
                <input type="color" data-concepto="${esc(codigo)}" data-prop="color" value="${color}" aria-label="Otro color para ${esc(codigo)}">
                <span>Otro</span>
              </label>
            </div>
            <p class="sc-aviso sc-aviso-color" data-aviso-color="${esc(codigo)}"${this._colorParecido(codigo, color) ? "" : " hidden"}>${esc(this._colorParecido(codigo, color) || "")}</p>
          </div>
          <span class="mensaje-error-campo" data-error-concepto="${esc(codigo)}"></span>
        </article>`;
    }).join("");
  }

  _conceptoSeInformaBorrador(codigo, tipo) {
    return SistemaTurnosMejorado.EFECTOS_CONCEPTOS_BASE[codigo]?.informarExcel
      ?? ["incapacidad", "vacaciones"].includes(this._categoriaPorTexto(codigo, tipo));
  }

  /**
   * Devuelve un aviso si el color se parece al de otro concepto o turno (null si no).
   */
  _colorParecido(codigo, color) {
    const rgb = (hex) => {
      const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
      return m ? m.slice(1).map((x) => parseInt(x, 16)) : null;
    };
    const a = rgb(color);
    if (!a) return null;
    const otros = [];
    Object.entries(this._borradorSistema?.conceptos || this.configuracion.tiposTurnoEspeciales || {}).forEach(([c, tc]) => {
      if (c !== codigo) otros.push([`al de ${tc.nombre || c} (${c})`, tc.color]);
    });
    Object.entries(this.configuracion.turnosDinamicos || {}).forEach(([c, tc]) => {
      if (tc.activo !== false) otros.push([`al del turno ${tc.nombre || c} (${c})`, tc.color]);
    });
    for (const [nombre, otro] of otros) {
      const b = rgb(otro);
      if (b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 60) {
        return `Este color se parece ${nombre}. Puede confundirse en el selector y en el Excel.`;
      }
    }
    return null;
  }

  /** Aplica un color a la tarjeta sin redibujarla (para no cerrar el selector de color). */
  _pintarColorConcepto(codigo) {
    const tarjeta = document.querySelector(`.sc-concepto[data-codigo="${codigo}"]`);
    const color = this._borradorSistema?.conceptos?.[codigo]?.color;
    if (!tarjeta || !color) return;
    const tecla = tarjeta.querySelector(".sc-concepto-codigo");
    if (tecla) {
      tecla.style.background = color;
      tecla.style.color = this.calcularEstilosDeColor(color).text;
    }
    tarjeta.querySelectorAll("[data-color-concepto]").forEach((b) => {
      b.classList.toggle("activo", b.dataset.valor.toLowerCase() === color.toLowerCase());
    });
    const libre = tarjeta.querySelector('input[type="color"]');
    if (libre && libre.value.toLowerCase() !== color.toLowerCase()) libre.value = color;
    const aviso = tarjeta.querySelector("[data-aviso-color]");
    if (aviso) {
      const texto = this._colorParecido(codigo, color);
      aviso.textContent = texto || "";
      aviso.hidden = !texto;
    }
  }

  _efectoConceptoBorrador(codigo, tipoConfig) {
    const real = this.configuracion.tiposTurnoEspeciales;
    this.configuracion.tiposTurnoEspeciales = { ...real, [codigo]: tipoConfig };
    try {
      return this._obtenerComportamientoConceptoEspecial(codigo);
    } finally {
      this.configuracion.tiposTurnoEspeciales = real;
    }
  }

  // Compatibilidad: los porcentajes ahora se dibujan desde renderConfiguracionSistema()
  generarTarjetasRecargos() { if (this._borradorSistema) this.renderConfiguracionSistema(); }
  generarTarjetasExtras() {}

  _actualizarBarraConfigSistema() {
    const modificada = this._configSistemaModificada();
    const estado = document.getElementById("sc-estado");
    const guardar = document.getElementById("btn-guardar-sistema-config");
    const descartar = document.getElementById("btn-descartar-sistema-config");
    const barra = document.getElementById("sc-barra");
    if (estado) estado.textContent = modificada ? "Cambios sin guardar" : "Sin cambios";
    if (barra) barra.classList.toggle("sc-barra-pendiente", modificada);
    if (guardar) guardar.disabled = !modificada;
    if (descartar) descartar.disabled = !modificada;
  }

  _mostrarErroresConfigSistema(errores) {
    document.querySelectorAll("#seccion-sistema-configuracion .mensaje-error-campo").forEach((el) => { el.textContent = ""; });
    document.querySelectorAll("#seccion-sistema-configuracion .sc-entrada-error").forEach((el) => el.classList.remove("sc-entrada-error"));
    errores.forEach(({ campo, mensaje }) => {
      let destino = null;
      let input = null;
      if (campo.startsWith("programado-")) {
        destino = document.querySelector(`[data-error-programado="${campo.slice(11)}"]`);
      } else if (campo.startsWith("porcentaje-")) {
        const key = campo.slice(11);
        destino = document.querySelector(`[data-error-fila="${key}"]`);
        input = document.querySelector(`[data-porcentaje="${key}"]`);
      } else if (campo.startsWith("codigo-")) {
        const key = campo.slice(7);
        input = document.querySelector(`[data-codigo="${key}"]`);
        destino = input?.closest(".sc-fila")?.querySelector(".sc-error");
      } else if (campo === "salario-minimo") {
        destino = document.querySelector('[data-error-fila="salario-minimo"]');
        input = document.getElementById("sc-salario-minimo");
      } else if (campo === "nocturno") {
        destino = document.getElementById("error-nocturno");
      } else if (campo.startsWith("concepto-")) {
        const codigo = campo.replace(/^concepto-(nombre|horas|efecto|color)-/, "");
        destino = document.querySelector(`[data-error-concepto="${codigo}"]`);
        input = document.querySelector(`[data-concepto="${codigo}"][data-prop="${campo.includes("-nombre-") ? "nombre" : "horas"}"]`);
      }
      if (destino && !destino.textContent) destino.textContent = mensaje;
      input?.closest(".sc-entrada")?.classList.add("sc-entrada-error");
    });
  }

  /**
   * Guarda el borrador si es válido y lo aplica a todo el sistema.
   */
  guardarConfiguracionSistema() {
    const b = this._borradorSistema;
    if (!b) return false;
    const errores = this.validarBorradorConfiguracion(b);
    this._mostrarErroresConfigSistema(errores);
    if (errores.length) {
      const primero = errores[0].campo;
      const pestana = primero === "nocturno" ? "nocturno" : primero.startsWith("concepto-") ? "conceptos" : "recargos";
      if (primero === "salario-minimo") setTimeout(() => document.getElementById("sc-salario-minimo")?.focus(), 0);
      this._mostrarPestanaConfigSistema(pestana);
      this.mostrarNotificacion(`Revise ${errores.length === 1 ? "el campo marcado" : `los ${errores.length} campos marcados`} antes de guardar.`, "error");
      return false;
    }
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    const cambio = this.aplicarBorradorConfiguracion(b);
    this._borradorOriginal = JSON.stringify(b);
    this._actualizarBarraConfigSistema();
    // Lo que depende de la configuración se redibuja con los valores nuevos
    this.generarTarjetasTurnosDinamicos();
    this._refrescarProgramacion();
    this._actualizarAvisoNocturno();
    if (cambio.minimoNuevo !== cambio.minimoAnterior) {
      const n = cambio.empleadosActualizados;
      const detalle = n
        ? ` ${n} ${n === 1 ? "empleado que ganaba el mínimo anterior pasó" : "empleados que ganaban el mínimo anterior pasaron"} al nuevo.`
        : "";
      this.mostrarNotificacion(`Salario mínimo actualizado a $ ${this._formatoPesos(cambio.minimoNuevo)}.${detalle}`, "success");
    } else {
      this.mostrarNotificacion("Configuración guardada. Los próximos cálculos usan los valores nuevos.", "success");
    }
    return true;
  }

  salirConfiguracionSistema() {
    if (this._configSistemaModificada() && !confirm("Hay cambios sin guardar en la configuración. ¿Salir y descartarlos?")) return;
    this._borradorSistema = null;
    this.navegarA("seccion-configuracion");
  }

  _mostrarPestanaConfigSistema(nombre) {
    const radio = document.querySelector(`input[name="sc-pestana"][value="${nombre}"]`);
    if (radio) radio.checked = true;
    document.querySelectorAll("#seccion-sistema-configuracion .sc-panel").forEach((panel) => {
      panel.hidden = panel.dataset.panel !== nombre;
    });
  }

  /**
   * Eventos de la configuración inicial (turnos) y de la configuración del sistema.
   */
  configurarEventosConfiguracion() {
    const btnAddShift = document.getElementById("btn-add-shift");
    if (btnAddShift) btnAddShift.addEventListener("click", () => this.agregarNuevoTurnoDinamico());

    const seccion = document.getElementById("seccion-sistema-configuracion");
    if (!seccion) return;

    document.querySelectorAll('input[name="sc-pestana"]').forEach((radio) => {
      radio.addEventListener("change", () => this._mostrarPestanaConfigSistema(radio.value));
    });

    // Un solo listener para todos los campos del borrador
    seccion.addEventListener("input", (e) => {
      const b = this._borradorSistema;
      if (!b) return;
      const t = e.target;
      if (t.id === "sc-salario-minimo") {
        const digitos = t.value.replace(/\D/g, "");
        t.value = digitos ? this._formatoPesos(digitos) : "";
        b.salarioMinimo = digitos ? Number(digitos) : NaN;
        this._actualizarResumenSalario();
        [...SistemaTurnosMejorado.CONCEPTOS_RECARGO, ...SistemaTurnosMejorado.CONCEPTOS_EXTRA].forEach((m) => this._actualizarValorFila(m));
      } else if (t.dataset.porcentaje) {
        b.porcentajes[t.dataset.porcentaje] = t.value === "" ? NaN : Number(t.value);
        const meta = [...SistemaTurnosMejorado.CONCEPTOS_RECARGO, ...SistemaTurnosMejorado.CONCEPTOS_EXTRA].find((m) => m.key === t.dataset.porcentaje);
        if (meta) this._actualizarValorFila(meta);
      } else if (t.dataset.programado !== undefined) {
        const p = b.programados[Number(t.dataset.programado)];
        if (p) {
          if (t.dataset.pkey) p.porcentajes[t.dataset.pkey] = t.value === "" ? NaN : Number(t.value);
          else p[t.dataset.prop] = t.value;
        }
      } else if (t.dataset.codigo) {
        t.value = t.value.replace(/\D/g, "");
        b.codigos[t.dataset.codigo] = t.value;
      } else if (t.id === "config-inicio-recargoNocturno" || t.id === "config-fin-recargoNocturno") {
        b.nocturno[t.id === "config-inicio-recargoNocturno" ? "inicio" : "fin"] = t.value;
        this._renderNocturno();
      } else if (t.dataset.concepto) {
        const codigo = t.dataset.concepto;
        const concepto = b.conceptos[codigo];
        const prop = t.dataset.prop;
        if (concepto) {
          if (prop === "horas") concepto.horas = t.value === "" ? NaN : Number(t.value);
          else if (prop === "informarExcel") concepto.informarExcel = t.checked;
          else concepto[prop] = t.value;
        }
        if (prop === "color") this._pintarColorConcepto(codigo);
        if (prop === "nombre") {
          const titulo = t.closest(".sc-concepto")?.querySelector(".sc-concepto-titulo");
          if (titulo) titulo.textContent = t.value || codigo;
        }
      } else {
        return;
      }
      t.closest(".sc-entrada")?.classList.remove("sc-entrada-error");
      this._actualizarBarraConfigSistema();
    });

    seccion.addEventListener("click", (e) => {
      if (!this._borradorSistema) return;
      const quitarProgramado = e.target.closest("[data-quitar-programado]");
      if (quitarProgramado) {
        this._borradorSistema.programados.splice(Number(quitarProgramado.dataset.quitarProgramado), 1);
        this._renderProgramados();
        this._actualizarBarraConfigSistema();
        return;
      }
      const botonEfecto = e.target.closest("[data-efecto-concepto]");
      const botonColor = e.target.closest("[data-color-concepto]");
      if (botonEfecto || botonColor) {
        const codigo = (botonEfecto || botonColor).dataset[botonEfecto ? "efectoConcepto" : "colorConcepto"];
        const concepto = this._borradorSistema.conceptos[codigo];
        if (!concepto) return;
        if (botonEfecto) {
          concepto.comportamiento = botonEfecto.dataset.valor;
          if (typeof concepto.informarExcel !== "boolean") concepto.informarExcel = this._conceptoSeInformaBorrador(codigo, concepto);
          this.generarTarjetasTiposTurnoEspeciales();
          document.querySelector(`[data-efecto-concepto="${codigo}"][data-valor="${concepto.comportamiento}"]`)?.focus();
        } else {
          concepto.color = botonColor.dataset.valor;
          this._pintarColorConcepto(codigo);
        }
        this._actualizarBarraConfigSistema();
        return;
      }
      const eliminar = e.target.closest("[data-eliminar-concepto]");
      if (!eliminar) return;
      const codigo = eliminar.dataset.eliminarConcepto;
      if (this._esConceptoConColorFijo(codigo)) return;
      if (!confirm(`¿Eliminar el concepto "${codigo}"? Se aplicará al guardar los cambios.`)) return;
      delete this._borradorSistema.conceptos[codigo];
      this.generarTarjetasTiposTurnoEspeciales();
      this._actualizarBarraConfigSistema();
    });

    const btnReset = document.getElementById("btn-reset-config");
    if (btnReset) btnReset.addEventListener("click", () => this.restaurarConfiguracionPorDefecto());
    const btnDescartar = document.getElementById("btn-descartar-sistema-config");
    if (btnDescartar) {
      btnDescartar.addEventListener("click", () => {
        this._borradorSistema = JSON.parse(this._borradorOriginal);
        this._mostrarErroresConfigSistema([]);
        this.renderConfiguracionSistema();
      });
    }
    const btnAgregar = document.getElementById("btn-agregar-tipo-turno");
    if (btnAgregar) btnAgregar.addEventListener("click", () => this.agregarNuevoTipoTurnoEspecial());
    const btnProgramar = document.getElementById("btn-agregar-programado");
    if (btnProgramar) btnProgramar.addEventListener("click", () => this.agregarCambioProgramado());
  }

  /**
   * Agrega un concepto nuevo al borrador. No depende del DOM.
   * @returns {{ok: boolean, error?: string, codigo?: string}}
   */
  agregarConceptoAlBorrador({ codigo, nombre, horas, efecto, color }) {
    if (!this._borradorSistema) this._borradorSistema = this.crearBorradorConfiguracion();
    const cod = String(codigo || "").trim().toUpperCase();
    const nom = String(nombre || "").trim();
    const h = Number(horas);
    if (!/^[A-Z0-9]{1,4}$/.test(cod)) return { ok: false, error: "El código debe tener de 1 a 4 letras o números." };
    if (this._borradorSistema.conceptos[cod] || this.configuracion.turnosDinamicos?.[cod] || ["C", "M"].includes(cod)) {
      return { ok: false, error: `El código ${cod} ya está en uso.` };
    }
    if (!nom) return { ok: false, error: "Escriba el nombre del concepto." };
    if (!Number.isFinite(h) || h < 0 || h > 24) return { ok: false, error: "Las horas deben estar entre 0 y 24." };
    const efectos = SistemaTurnosMejorado.EFECTOS_CONCEPTO.map((e) => e.valor);
    this._borradorSistema.conceptos[cod] = {
      nombre: nom,
      horas: h,
      descripcion: nom,
      color: /^#[0-9a-fA-F]{6}$/.test(color || "") ? color : "#7E57C2",
      comportamiento: efectos.includes(efecto) ? efecto : "ninguno",
      informarExcel: efecto === "jornada" || efecto === "jornada_extras",
    };
    return { ok: true, codigo: cod };
  }

  agregarNuevoTipoTurnoEspecial() {
    const modal = document.getElementById("modal-concepto");
    if (!modal) return;
    const campo = (id) => document.getElementById(id);
    campo("concepto-codigo").value = "";
    campo("concepto-nombre").value = "";
    campo("concepto-horas").value = "7";
    campo("error-modal-concepto").textContent = "";

    let efecto = "ninguno";
    let color = "#7E57C2";
    const efectosEl = campo("concepto-efectos");
    const pintarEfectos = () => {
      efectosEl.innerHTML = SistemaTurnosMejorado.EFECTOS_CONCEPTO.map((e) => `
        <button type="button" class="sc-efecto${e.valor === efecto ? " activo" : ""}" data-efecto="${e.valor}" role="radio" aria-checked="${e.valor === efecto}">
          <strong>${e.nombre}</strong><span>${e.detalle}</span>
        </button>`).join("");
    };
    const colores = SistemaTurnosMejorado.PALETA_CONCEPTOS.slice(5);
    const coloresEl = campo("concepto-colores");
    const pintarColores = () => {
      coloresEl.innerHTML = colores.map((c) => `<button type="button" class="muestra-color${c === color ? " activa" : ""}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join("");
    };
    pintarEfectos();
    pintarColores();
    efectosEl.onclick = (e) => { const b = e.target.closest("[data-efecto]"); if (b) { efecto = b.dataset.efecto; pintarEfectos(); } };
    coloresEl.onclick = (e) => { const b = e.target.closest("[data-color]"); if (b) { color = b.dataset.color; pintarColores(); } };
    campo("concepto-codigo").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); };

    const cerrar = () => { modal.style.display = "none"; document.removeEventListener("keydown", onKey); };
    const guardar = () => {
      const r = this.agregarConceptoAlBorrador({
        codigo: campo("concepto-codigo").value,
        nombre: campo("concepto-nombre").value,
        horas: campo("concepto-horas").value,
        efecto,
        color,
      });
      if (!r.ok) { campo("error-modal-concepto").textContent = r.error; return; }
      cerrar();
      this.generarTarjetasTiposTurnoEspeciales();
      this._actualizarBarraConfigSistema();
      this.mostrarNotificacion(`Concepto ${r.codigo} agregado. Guarde los cambios para aplicarlo.`, "info");
    };
    const onKey = (e) => { if (e.key === "Escape") cerrar(); };
    campo("btn-guardar-concepto").onclick = guardar;
    campo("btn-cancelar-concepto").onclick = cerrar;
    campo("btn-cerrar-modal-concepto").onclick = cerrar;
    document.addEventListener("keydown", onKey);
    modal.style.display = "flex";
    setTimeout(() => campo("concepto-codigo").focus(), 50);
  }

  /**
   * Restaura los valores de fábrica en el borrador (se aplican al guardar).
   * Conserva los conceptos personalizados y los turnos.
   */
  restaurarConfiguracionPorDefecto() {
    if (!this._borradorSistema) this._borradorSistema = this.crearBorradorConfiguracion();
    if (!confirm("¿Cargar los valores por defecto de porcentajes, horario nocturno, códigos del Excel y conceptos base (horas, color y cómo cuentan)? Se aplicarán cuando guarde los cambios.")) return;
    const def = SistemaTurnosMejorado.VALORES_POR_DEFECTO_SISTEMA;
    const b = this._borradorSistema;
    b.porcentajes = { ...def.porcentajes };
    b.nocturno = { ...def.nocturno };
    b.codigos = { ...def.codigos };
    b.programados = JSON.parse(JSON.stringify(SistemaTurnosMejorado.PORCENTAJES_PROGRAMADOS_POR_DEFECTO));
    b.conceptos = { ...b.conceptos, ...this._conceptosPorDefecto() };
    this._mostrarErroresConfigSistema([]);
    this.renderConfiguracionSistema();
    this.mostrarNotificacion("Valores por defecto cargados. Guarde los cambios para aplicarlos.", "info");
  }

  /**
   * Muestra una notificación
   */
  validarClaveConfiguracion(valor) {
    return valor === SistemaTurnosMejorado.CLAVE_CONFIGURACION;
  }

  _configAutorizada() {
    if (this._configAutorizadaMemoria) return true;
    try { return sessionStorage.getItem("configAutorizada") === "1"; } catch (e) { return false; }
  }

  /**
   * Deja solo dígitos en un documento (sin espacios, letras ni símbolos). Conserva ceros iniciales.
   */
}

SistemaTurnosMejorado.incorporar(ConfiguracionDelSistema);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
