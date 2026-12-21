/**
 * Sistema de Control de Turnos y Cálculo de Horas Extras - Versión Mejorada
 * Maneja períodos completos con cálculo semanal y acumulado correcto
 * Versión: 10
 *
 * CAMBIOS v10:
 * - Incapacidad y vacaciones cuentan para la jornada de 42 h pero NO suman para extras:
 *   las extras salen solo de los turnos trabajados
 *
 * CAMBIOS v5.0:
 * - Incapacidad y vacaciones cuentan 7 h para la jornada de 42 h (no en domingo ni
 *   festivo, y solo si la semana tiene turnos), pero NO generan ni adelantan extras
 * - Clasificación cronológica real al cruzar el tope (antes se agrupaba diurno/nocturno)
 * - Selector de turnos con tarjetas, colores fijos de conceptos, contraseña de configuración
 * - Pre-guardado persistente, resultados individuales, eliminación real de turnos y empleados
 * - Exportación Excel auditada (números reales, columnas alineadas, hoja de novedades)
 *
 * CAMBIOS v4.8:
 * - Salario mínimo actualizado a $1.750.905 (desde v11 se configura en Configuración del sistema)
 * - Corrección crítica: El cálculo de horas ahora considera la semana COMPLETA (dom-sáb)
 *   para determinar correctamente cuándo inician las horas extras
 * - Corrección: La función Editar ya NO borra los turnos preguardados
 * - Los turnos se preservan al ampliar/reducir el período
 */

class SistemaTurnosMejorado {
  constructor(options = {}) {
    // Propiedades de configuración inicial de la clase.
    this.diasSemana = [
      "Domingo",
      "Lunes",
      "Martes",
      "Miércoles",
      "Jueves",
      "Viernes",
      "Sábado",
    ]; // Nombres de los días para visualización.
    this.horasMaximasSemanalesNormal = 42; // Tope de horas ordinarias por semana según la ley.
    this.empleados = new Map(); // Estructura para múltiples empleados
    this.numeroEmpleadosDefinido = 1; // Número de empleados a programar
    this.empleadosAgregados = 0; // Contador de empleados agregados

    this.configuracion = this.cargarConfiguracion();
    this.actualizarTiposTurno(); // Carga los tipos de turno desde la configuración

    // Opciones de inicialización (por ejemplo, tests pueden pasar { skipUI: true })
    this._options = options || {};
    if (!this._options.skipUI) {
      // Llama a los métodos iniciales para configurar la aplicación.
      this.inicializarEventos();
      this.configurarFechasActuales();
      this.popularFormularioDeConfiguracion();
      this.inicializarSelectorPeriodo();
      this.inicializarStepperEmpleados();
      this._actualizarPasos("seccion-configuracion");
    }

    // Festivos de Colombia: se calculan por año (Ley 51 de 1983 / Ley Emiliani y fiestas
    // movibles según la Pascua). Ver calcularFestivosColombia().
    this._festivosPorAnio = new Map();
    this.festivosColombia = new Set();
    const anioActual = new Date().getFullYear();
    for (let anio = 2025; anio <= Math.max(anioActual + 5, 2030); anio++) {
      this._festivosDelAnio(anio).forEach((_, key) => this.festivosColombia.add(key));
    }

    // El resumen del período cuenta festivos: se actualiza cuando ya existen
    if (!this._options.skipUI) this._actualizarEtiquetaPeriodo();
  }

  /**
   * Reemplaza cada <select> de turno por un selector visual de tarjetas.
   * El <select> nativo sigue siendo la fuente de verdad (oculto y sincronizado),
   * así el cálculo, el pre-guardado y la accesibilidad no dependen del componente visual.
   */
  inicializarCustomSelects() {
    if (typeof document === 'undefined') return;

    // Un único listener global cierra el panel abierto (no uno por selector)
    if (!this._selectorGlobalInit) {
      this._selectorGlobalInit = true;
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.turno-picker-panel') && !e.target.closest('.custom-select-toggle')) {
          this._cerrarPanelTurnos();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this._cerrarPanelTurnos(true);
      });
    }

    document.querySelectorAll('.selector-wrapper').forEach(wrapper => {
      const select = wrapper.querySelector('.selector-turno');
      if (!select || select.dataset.customInit === '1') return;

      const custom = document.createElement('div');
      custom.className = 'custom-select';

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'custom-select-toggle';
      toggle.setAttribute('aria-haspopup', 'dialog');
      toggle.setAttribute('aria-expanded', 'false');

      const valueSpan = document.createElement('div');
      valueSpan.className = 'custom-select-value';

      const caret = document.createElement('span');
      caret.className = 'select-caret';
      caret.textContent = '▾';

      toggle.appendChild(valueSpan);
      toggle.appendChild(caret);
      custom.appendChild(toggle);

      wrapper.insertBefore(custom, select);
      select.setAttribute('aria-hidden', 'true');
      select.tabIndex = -1;
      select.dataset.customInit = '1';

      // Mantener sincronizado el valor mostrado cuando el <select> cambie
      select.addEventListener('change', () => this._updateCustomValue(select, valueSpan));

      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._panelTurnosAbierto && this._panelTurnosAbierto.select === select) {
          this._cerrarPanelTurnos();
        } else {
          this._abrirPanelTurnos(select, toggle);
        }
      });

      this._updateCustomValue(select, valueSpan);
    });
  }

  /**
   * Datos de presentación de una opción de turno: nombre, horario y color.
   */
  _datosOpcionTurno(opt) {
    const codigo = opt.value;
    const tipo = this.tiposTurno?.[codigo] || {};
    const color = tipo.color || opt.dataset.color || '#9e9e9e';
    const detalle = tipo.inicio && tipo.fin
      ? `${this.formatearHoraAMPM(tipo.inicio)} – ${this.formatearHoraAMPM(tipo.fin)}`
      : (tipo.descripcion && tipo.descripcion !== tipo.nombre ? tipo.descripcion : '');
    return { codigo, nombre: tipo.nombre || codigo, detalle, color, grupo: opt.dataset.grupo || 'turno' };
  }

  _abrirPanelTurnos(select, toggle) {
    this._cerrarPanelTurnos();

    const panel = document.createElement('div');
    panel.className = 'turno-picker-panel';
    panel.setAttribute('role', 'dialog');

    const diaTurno = select.closest('.dia-turno');
    const label = diaTurno?.querySelector('label');
    const etiquetaDia = label
      ? (label.innerText || label.textContent).split(/\n+/).map((t) => t.trim()).filter(Boolean).join(' · ')
      : '';

    const opciones = Array.from(select.options).map((opt) => this._datosOpcionTurno(opt));
    const grupos = [
      { titulo: 'Turnos', items: opciones.filter((o) => o.grupo !== 'concepto') },
      { titulo: 'Conceptos de nómina', items: opciones.filter((o) => o.grupo === 'concepto') },
    ].filter((g) => g.items.length);

    panel.innerHTML = `
      <div class="turno-picker-header">
        <span class="turno-picker-titulo">Seleccionar turno</span>
        <span class="turno-picker-dia">${this._escaparHTML(etiquetaDia)}</span>
      </div>
      ${grupos.map((g) => `
        <div class="turno-picker-grupo">
          <div class="turno-picker-grupo-titulo">${g.titulo}</div>
          <div class="turno-picker-grid">
            ${g.items.map((o) => {
              const estilos = this.calcularEstilosDeColor(o.color);
              const activo = o.codigo === select.value;
              return `
                <button type="button" class="turno-card${activo ? ' seleccionado' : ''}" data-value="${this._escaparHTML(o.codigo)}"
                  style="--turno-color:${o.color}; --turno-texto:${estilos.text};" aria-pressed="${activo}">
                  <span class="turno-card-codigo">${this._escaparHTML(o.codigo)}</span>
                  <span class="turno-card-info">
                    <span class="turno-card-nombre">${this._escaparHTML(o.nombre)}</span>
                    ${o.detalle ? `<span class="turno-card-detalle">${this._escaparHTML(o.detalle)}</span>` : ''}
                  </span>
                  <span class="turno-card-check" aria-hidden="true">${activo ? '✓' : ''}</span>
                </button>`;
            }).join('')}
          </div>
        </div>`).join('')}
    `;

    panel.addEventListener('click', (e) => {
      const card = e.target.closest('.turno-card');
      if (!card) return;
      e.stopPropagation();
      select.value = card.dataset.value;
      // bubbles: true para que el contenedor detecte el cambio (cambios sin guardar)
      select.dispatchEvent(new Event('change', { bubbles: true }));
      this._cerrarPanelTurnos(true);
    });

    document.body.appendChild(panel);
    this._panelTurnosAbierto = { panel, select, toggle };
    toggle.setAttribute('aria-expanded', 'true');

    // Posicionar junto al selector sin salirse de la ventana
    const rect = toggle.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const ancho = Math.min(600, vw - 24);
    panel.style.width = `${ancho}px`;
    const alto = Math.min(panel.scrollHeight, vh - 32);
    panel.style.maxHeight = `${vh - 32}px`;
    let left = rect.left + window.scrollX;
    if (left + ancho > window.scrollX + vw - 12) left = window.scrollX + vw - ancho - 12;
    left = Math.max(window.scrollX + 12, left);
    let top = rect.bottom + window.scrollY + 6;
    if (rect.bottom + alto + 12 > vh && rect.top > alto + 12) {
      top = rect.top + window.scrollY - alto - 6;
    } else if (rect.bottom + alto + 12 > vh) {
      top = window.scrollY + Math.max(16, vh - alto - 16);
    }
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;

    const seleccionado = panel.querySelector('.turno-card.seleccionado') || panel.querySelector('.turno-card');
    if (seleccionado) seleccionado.focus({ preventScroll: true });
  }

  _cerrarPanelTurnos(devolverFoco = false) {
    const abierto = this._panelTurnosAbierto;
    if (!abierto) return;
    abierto.panel.remove();
    abierto.toggle.setAttribute('aria-expanded', 'false');
    if (devolverFoco) abierto.toggle.focus({ preventScroll: true });
    this._panelTurnosAbierto = null;
  }

  _updateCustomValue(select, valueSpan) {
    const opt = select.options[select.selectedIndex];
    if (!opt) return;
    const datos = this._datosOpcionTurno(opt);
    const estilos = this.calcularEstilosDeColor(datos.color);

    valueSpan.innerHTML = `
      <span class="custom-select-texto" title="${this._escaparHTML(`${datos.codigo} · ${datos.nombre}${datos.detalle ? ` (${datos.detalle})` : ''}`)}">
        <span class="custom-select-nombre">${this._escaparHTML(datos.nombre)}</span>
        ${datos.detalle ? `<span class="custom-select-detalle">${this._escaparHTML(datos.detalle)}</span>` : ''}
      </span>`;

    const toggle = valueSpan.closest('.custom-select-toggle');
    if (toggle) {
      toggle.style.background = estilos.bg;
      toggle.style.color = estilos.text;
      toggle.style.borderColor = estilos.border;
    }

    const wrapper = select.closest('.dia-turno');
    if (wrapper) {
      wrapper.style.background = estilos.bg;
      wrapper.style.color = estilos.text;
      this._aplicarBordeDia(wrapper, estilos);
    }
  }

  /**
   * Borde de la tarjeta del día. Domingos y festivos llevan un borde naranja suave
   * para distinguirlos sin importar el color del turno asignado.
   */
  _aplicarBordeDia(diaContainer, estilos) {
    if (diaContainer.classList.contains('festivo')) {
      diaContainer.style.border = '2px solid #F2A65A';
      diaContainer.style.boxShadow = '0 0 0 3px rgba(242, 166, 90, 0.22), 0 4px 12px rgba(2,6,23,0.08)';
    } else {
      diaContainer.style.border = estilos ? `1px solid ${estilos.border}` : '';
      diaContainer.style.boxShadow = '0 4px 12px rgba(2,6,23,0.08)';
    }
  }

  // ─── Selector de período (calendario de rango) ─────────────────────────────

  static get MESES() {
    return ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  }

  _parsearFechaKey(valor) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor || "")) return null;
    const [a, m, d] = valor.split("-").map(Number);
    return new Date(a, m - 1, d);
  }

  _fechaCorta(fecha) {
    return `${fecha.getDate()} ${SistemaTurnosMejorado.MESES[fecha.getMonth()].slice(0, 3)} ${fecha.getFullYear()}`;
  }

  /**
   * Resumen del período: días, semanas de cálculo (domingo a sábado) y festivos entre semana.
   */
  resumirPeriodo(inicio, fin) {
    if (!inicio || !fin || fin < inicio) return null;
    const dias = Math.round((fin - inicio) / 86400000) + 1;
    const primerDomingo = new Date(inicio);
    primerDomingo.setDate(inicio.getDate() - inicio.getDay());
    const ultimoSabado = new Date(fin);
    ultimoSabado.setDate(fin.getDate() + (6 - fin.getDay()));
    const semanas = Math.round((ultimoSabado - primerDomingo) / 86400000 + 1) / 7;
    let festivos = 0;
    if (this.festivosColombia) {
      for (let d = new Date(inicio); d <= fin; d.setDate(d.getDate() + 1)) {
        if (d.getDay() !== 0 && this.esFestivo(d)) festivos++;
      }
    }
    return { dias, semanas, festivos };
  }

  _actualizarEtiquetaPeriodo() {
    if (typeof document === "undefined") return;
    const inicio = this._parsearFechaKey(document.getElementById("fecha-inicio")?.value);
    const fin = this._parsearFechaKey(document.getElementById("fecha-fin")?.value);
    const diaSemana = (f) => (f ? this.diasSemana[f.getDay()] : "");
    const poner = (id, texto) => { const el = document.getElementById(id); if (el) el.textContent = texto; };
    poner("sp-desde", inicio ? this._fechaCorta(inicio) : "Elegir fecha");
    poner("sp-hasta", fin ? this._fechaCorta(fin) : "Elegir fecha");
    poner("sp-desde-dia", diaSemana(inicio));
    poner("sp-hasta-dia", diaSemana(fin));

    const resumenEl = document.getElementById("resumen-periodo");
    if (!resumenEl) return;
    const r = this.resumirPeriodo(inicio, fin);
    if (!r) {
      resumenEl.textContent = "Elija las fechas del período para empezar.";
      return;
    }
    const partes = [
      `${r.dias} días`,
      `${r.semanas} ${r.semanas === 1 ? "semana" : "semanas"} de cálculo`,
      r.festivos ? `${r.festivos} ${r.festivos === 1 ? "festivo" : "festivos"} entre semana` : "sin festivos entre semana",
    ];
    resumenEl.innerHTML = partes.map((p) => `<span>${p}</span>`).join("");
  }

  inicializarSelectorPeriodo() {
    const boton = document.getElementById("campo-periodo");
    if (!boton || boton.dataset.init === "1") return;
    boton.dataset.init = "1";
    boton.addEventListener("click", (e) => {
      e.stopPropagation();
      if (this._calendario) this._cerrarCalendarioPeriodo();
      else this._abrirCalendarioPeriodo();
    });
    document.addEventListener("click", (e) => {
      if (this._calendario && !e.target.closest(".calendario-periodo") && !e.target.closest("#campo-periodo")) {
        this._cerrarCalendarioPeriodo();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this._calendario) this._cerrarCalendarioPeriodo(true);
    });
    this._actualizarEtiquetaPeriodo();
  }

  _abrirCalendarioPeriodo() {
    const inicio = this._parsearFechaKey(document.getElementById("fecha-inicio").value);
    const fin = this._parsearFechaKey(document.getElementById("fecha-fin").value);
    const base = inicio || new Date();
    this._calendario = {
      inicio,
      fin,
      hover: null,
      mes: new Date(base.getFullYear(), base.getMonth(), 1),
      panel: document.createElement("div"),
    };
    const panel = this._calendario.panel;
    panel.className = "calendario-periodo";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Elegir período");
    document.body.appendChild(panel);
    document.getElementById("campo-periodo").setAttribute("aria-expanded", "true");

    panel.addEventListener("click", (e) => this._clicCalendario(e));
    panel.addEventListener("mouseover", (e) => {
      const dia = e.target.closest(".cal-dia");
      if (!dia || !this._calendario.inicio || this._calendario.fin) return;
      this._calendario.hover = this._parsearFechaKey(dia.dataset.fecha);
      this._pintarRangoCalendario();
    });

    this._renderCalendarioPeriodo();
    this._posicionarCalendario();
    const foco = panel.querySelector(".cal-dia.inicio") || panel.querySelector(".cal-dia.hoy") || panel.querySelector(".cal-dia");
    if (foco) foco.focus({ preventScroll: true });
  }

  _posicionarCalendario() {
    const cal = this._calendario;
    if (!cal) return;
    const boton = document.getElementById("campo-periodo");
    const r = boton.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const ancho = Math.min(cal.panel.offsetWidth || 640, vw - 24);
    let left = r.left + window.scrollX;
    if (left + ancho > window.scrollX + vw - 12) left = window.scrollX + vw - ancho - 12;
    cal.panel.style.left = `${Math.max(window.scrollX + 12, left)}px`;
    cal.panel.style.top = `${r.bottom + window.scrollY + 10}px`;
  }

  _cerrarCalendarioPeriodo(devolverFoco = false) {
    if (!this._calendario) return;
    this._calendario.panel.remove();
    this._calendario = null;
    const boton = document.getElementById("campo-periodo");
    if (boton) {
      boton.setAttribute("aria-expanded", "false");
      if (devolverFoco) boton.focus();
    }
  }

  _renderCalendarioPeriodo() {
    const cal = this._calendario;
    const dosMeses = document.documentElement.clientWidth > 700;
    const meses = dosMeses ? [cal.mes, new Date(cal.mes.getFullYear(), cal.mes.getMonth() + 1, 1)] : [cal.mes];
    const hoyKey = this._fechaKey(new Date());
    const nombreMes = (m) => `${SistemaTurnosMejorado.MESES[m.getMonth()]} ${m.getFullYear()}`;
    const cabecera = ["D", "L", "M", "M", "J", "V", "S"].map((d, i) => `<span class="${i === 0 ? "cal-cab-domingo" : ""}">${d}</span>`).join("");

    const htmlMes = (m) => {
      const primero = new Date(m.getFullYear(), m.getMonth(), 1);
      const diasMes = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      let celdas = "";
      for (let i = 0; i < primero.getDay(); i++) celdas += `<span class="cal-vacio"></span>`;
      for (let d = 1; d <= diasMes; d++) {
        const fecha = new Date(m.getFullYear(), m.getMonth(), d);
        const key = this._fechaKey(fecha);
        const festivo = this.festivosColombia && fecha.getDay() !== 0 && this.esFestivo(fecha);
        const clases = ["cal-dia"];
        if (fecha.getDay() === 0) clases.push("domingo");
        if (festivo) clases.push("festivo");
        if (key === hoyKey) clases.push("hoy");
        celdas += `<button type="button" class="${clases.join(" ")}" data-fecha="${key}" aria-label="${d} de ${SistemaTurnosMejorado.MESES[m.getMonth()]}${festivo ? ", festivo" : ""}">${d}</button>`;
      }
      return `
        <div class="cal-mes">
          <div class="cal-mes-titulo">${nombreMes(m)}</div>
          <div class="cal-cabecera">${cabecera}</div>
          <div class="cal-grilla">${celdas}</div>
        </div>`;
    };

    cal.panel.innerHTML = `
      <div class="cal-navegacion">
        <button type="button" class="cal-nav" data-accion="anterior" aria-label="Mes anterior">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <div class="cal-atajos">
          <button type="button" class="cal-atajo" data-accion="mes">Mes completo</button>
          <button type="button" class="cal-atajo" data-accion="q1">1 al 15</button>
          <button type="button" class="cal-atajo" data-accion="q2">16 a fin de mes</button>
        </div>
        <button type="button" class="cal-nav" data-accion="siguiente" aria-label="Mes siguiente">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
        </button>
      </div>
      <div class="cal-meses">${meses.map(htmlMes).join("")}</div>
      <div class="cal-pie">
        <div class="cal-seleccion" aria-live="polite"></div>
        <div class="cal-pie-acciones">
          <button type="button" class="pc-boton pc-boton-secundario pc-boton-sm" data-accion="cancelar">Cancelar</button>
          <button type="button" class="pc-boton pc-boton-primario pc-boton-sm" data-accion="aplicar">Aplicar</button>
        </div>
      </div>`;
    this._pintarRangoCalendario();
  }

  _pintarRangoCalendario() {
    const cal = this._calendario;
    if (!cal) return;
    const ini = cal.inicio;
    const fin = cal.fin || (ini && cal.hover && cal.hover >= ini ? cal.hover : null);
    cal.panel.querySelectorAll(".cal-dia").forEach((btn) => {
      const f = this._parsearFechaKey(btn.dataset.fecha);
      const esIni = ini && f.getTime() === ini.getTime();
      const esFin = fin && f.getTime() === fin.getTime();
      btn.classList.toggle("inicio", Boolean(esIni));
      btn.classList.toggle("fin", Boolean(esFin));
      btn.classList.toggle("en-rango", Boolean(ini && fin && f > ini && f < fin));
      btn.classList.toggle("previa", Boolean(!cal.fin && esFin));
      btn.setAttribute("aria-pressed", String(Boolean(esIni || esFin)));
    });
    const sel = cal.panel.querySelector(".cal-seleccion");
    const aplicar = cal.panel.querySelector('[data-accion="aplicar"]');
    if (!ini) {
      sel.innerHTML = `<span class="cal-ayuda">Elija el primer día del período.</span>`;
    } else if (!cal.fin) {
      sel.innerHTML = `<strong>${this._fechaCorta(ini)}</strong><span class="cal-ayuda">Ahora elija el último día.</span>`;
    } else {
      const r = this.resumirPeriodo(ini, cal.fin);
      sel.innerHTML = `<strong>${this._fechaCorta(ini)} – ${this._fechaCorta(cal.fin)}</strong><span class="cal-ayuda">${r.dias} días · ${r.semanas} ${r.semanas === 1 ? "semana" : "semanas"} de cálculo${r.festivos ? ` · ${r.festivos} ${r.festivos === 1 ? "festivo" : "festivos"}` : ""}</span>`;
    }
    if (aplicar) aplicar.disabled = !(ini && cal.fin);
  }

  _clicCalendario(e) {
    const cal = this._calendario;
    const objetivo = e.target.closest("button");
    if (!objetivo) return;
    e.stopPropagation();
    const accion = objetivo.dataset.accion;
    const a = cal.mes.getFullYear();
    const m = cal.mes.getMonth();

    if (objetivo.classList.contains("cal-dia")) {
      const f = this._parsearFechaKey(objetivo.dataset.fecha);
      if (!cal.inicio || cal.fin || f < cal.inicio) {
        cal.inicio = f;
        cal.fin = null;
      } else {
        cal.fin = f;
      }
      cal.hover = null;
      this._pintarRangoCalendario();
      return;
    }
    if (accion === "anterior" || accion === "siguiente") {
      cal.mes = new Date(a, m + (accion === "anterior" ? -1 : 1), 1);
      this._renderCalendarioPeriodo();
      return;
    }
    if (accion === "mes" || accion === "q1" || accion === "q2") {
      const ultimo = new Date(a, m + 1, 0).getDate();
      cal.inicio = new Date(a, m, accion === "q2" ? 16 : 1);
      cal.fin = new Date(a, m, accion === "q1" ? 15 : ultimo);
      this._pintarRangoCalendario();
      return;
    }
    if (accion === "cancelar") {
      this._cerrarCalendarioPeriodo(true);
      return;
    }
    if (accion === "aplicar" && cal.inicio && cal.fin) {
      this.aplicarPeriodo(this._fechaKey(cal.inicio), this._fechaKey(cal.fin));
      this._cerrarCalendarioPeriodo(true);
    }
  }

  /**
   * Fija el período en el formulario (fuente de verdad: #fecha-inicio y #fecha-fin).
   */
  aplicarPeriodo(inicioKey, finKey) {
    const ini = document.getElementById("fecha-inicio");
    const fin = document.getElementById("fecha-fin");
    ini.value = inicioKey;
    fin.value = finKey;
    ini.dispatchEvent(new Event("change", { bubbles: true }));
    fin.dispatchEvent(new Event("change", { bubbles: true }));
    this._actualizarEtiquetaPeriodo();
  }

  // ─── Número de empleados ───────────────────────────────────────────────────

  inicializarStepperEmpleados() {
    const input = document.getElementById("numero-empleados");
    if (!input) return;
    const fijar = (valor) => {
      const min = Number(input.min) || 1;
      const max = Number(input.max) || 50;
      input.value = Math.min(max, Math.max(min, Math.round(Number(valor) || min)));
    };
    document.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => fijar(Number(input.value) + Number(btn.dataset.paso)));
    });
    input.addEventListener("change", () => fijar(input.value));
  }

  // ─── Regla de 24 horas ─────────────────────────────────────────────────────

  /**
   * Regla de 0 a 24 h con el horario del turno, el horario nocturno y la pausa de alimentación.
   */
  _htmlReglaTurno(turno, confAlm, { conMarcas = true } = {}) {
    if (!turno.inicio || !turno.fin) return "";
    const pct = (min) => `${((min / 1440) * 100).toFixed(3)}%`;
    const tramo = (desde, hasta, clase, estilo = "") =>
      `<span class="${clase}" style="left:${pct(desde)};width:${pct(hasta - desde)};${estilo}"></span>`;
    const partir = (desde, hasta) => {
      // Devuelve tramos dentro de [0, 1440], partiendo los que pasan la medianoche
      const d = ((desde % 1440) + 1440) % 1440;
      const largo = hasta - desde;
      if (largo >= 1440) return [[0, 1440]];
      return d + largo <= 1440 ? [[d, d + largo]] : [[d, 1440], [0, d + largo - 1440]];
    };

    const ini = this._toMinutes(turno.inicio);
    let fin = this._toMinutes(turno.fin);
    if (fin <= ini) fin += 1440;

    const nocturno = this.configuracion?.recargoNocturno || { inicio: "19:00", fin: "06:00" };
    const ni = this._toMinutes(nocturno.inicio);
    let nf = this._toMinutes(nocturno.fin);
    if (nf <= ni) nf += 1440;

    let html = partir(ni, nf).map(([d, h]) => tramo(d, h, "regla-noche")).join("");
    html += partir(ini, fin).map(([d, h]) => tramo(d, h, "regla-turno", `background:${turno.color};`)).join("");

    if (turno.descontarAlimentacion !== false) {
      const ctx = this._obtenerContextoAlimentacionTurno(turno.inicio, turno.fin, confAlm, turno.inicio === turno.fin);
      const pausas = [[ctx.inicioProgramado, ctx.inicioEfectivo], ...ctx.ventanasNoLaboradas.map((w) => [w.start, w.end])];
      pausas.filter(([d, h]) => h > d).forEach(([d, h]) => {
        html += partir(d, h).map(([a, b]) => tramo(a, b, "regla-pausa")).join("");
      });
    }

    const marcas = conMarcas
      ? `<div class="regla-marcas">${[0, 6, 12, 18, 24].map((h) => `<span style="left:${(h / 24) * 100}%">${String(h).padStart(2, "0")}</span>`).join("")}</div>`
      : "";
    return `<div class="regla" role="img" aria-label="Turno de ${this.formatearHoraAMPM(turno.inicio)} a ${this.formatearHoraAMPM(turno.fin)}"><div class="regla-pista">${html}</div>${marcas}</div>`;
  }

  /**
   * Ejemplo vivo de la alimentación aplicada al turno Día (o al primer turno activo).
   */
  _actualizarEjemploAlimentacion() {
    const cont = typeof document !== "undefined" ? document.getElementById("alimentacion-ejemplo") : null;
    if (!cont) return;
    const turnos = this.configuracion.turnosDinamicos || {};
    const turno = (turnos.D && turnos.D.activo !== false) ? turnos.D : Object.values(turnos).find((t) => t.activo);
    if (!turno) { cont.innerHTML = ""; return; }
    const conf = this._leerAlmuerzoFormulario();
    const ejemplo = { ...turno, descontarAlimentacion: true };
    const horas = this._horasEfectivasTurno(ejemplo, conf);
    const total = this._duracionRangoMinutos(turno.inicio, turno.fin) / 60 || 24;
    cont.innerHTML = `
      <div class="alim-ejemplo-texto">
        <span>Así queda el turno <strong>${this._escaparHTML(turno.nombre)}</strong></span>
        <span class="alim-ejemplo-cifra">${this._formatearHoras(horas)} h <small>de ${this._formatearHoras(total)} h</small></span>
      </div>
      ${this._htmlReglaTurno(ejemplo, conf)}`;
  }

  formatearHoraAMPM(timeStr) {
    if (!timeStr) return "";
    const [hourStr, minStr] = timeStr.split(":");
    let h = parseInt(hourStr, 10);
    const m = parseInt(minStr, 10);
    const ampm = h >= 12 ? "pm" : "am";
    h = h % 12;
    if (h === 0) h = 12;
    const mFormatted = m === 0 ? "00" : m.toString().padStart(2, "0");
    return `${h}:${mFormatted} ${ampm}`;
  }

  formatearRangoHorario(inicio, fin) {
    if (!inicio || !fin) return "";
    return `(${this.formatearHoraAMPM(inicio)} - ${this.formatearHoraAMPM(fin)})`;
  }

  formatearNombreYHorarioTurno(codigo) {
    const turno = this.tiposTurno ? this.tiposTurno[codigo] : null;
    if (!turno) return codigo;
    if (turno.inicio && turno.fin) {
      return `${turno.nombre} <small>${this.formatearRangoHorario(turno.inicio, turno.fin)}</small>`;
    }
    if (turno.descripcion && turno.descripcion !== turno.nombre) {
      return `${turno.nombre} <small>(${turno.descripcion})</small>`;
    }
    return turno.nombre;
  }

  formatearNombreYHorarioTexto(codigo) {
    const turno = this.tiposTurno ? this.tiposTurno[codigo] : null;
    if (!turno) return codigo;
    if (turno.inicio && turno.fin) {
      return `${turno.nombre} ${this.formatearRangoHorario(turno.inicio, turno.fin)}`;
    }
    if (turno.descripcion && turno.descripcion !== turno.nombre) {
      return `${turno.nombre} (${turno.descripcion})`;
    }
    return turno.nombre;
  }

  obtenerColorTurno(codigo) {
    const coloresEspeciales = {
      C: { bg: "#bbf7d0", text: "#064e3b", border: "#86efac" },
      M: { bg: "#fef9c3", text: "#713f12", border: "#fde047" },
    };

    // Allow admin-configured special types to override built-in palette
    if (this.configuracion && this.configuracion.tiposTurnoEspeciales && this.configuracion.tiposTurnoEspeciales[codigo] && this.configuracion.tiposTurnoEspeciales[codigo].color) {
      return this.calcularEstilosDeColor(this.configuracion.tiposTurnoEspeciales[codigo].color);
    }

    if (coloresEspeciales[codigo]) {
      return coloresEspeciales[codigo];
    }

    const turno = (this.tiposTurno && this.tiposTurno[codigo]) || 
                  (this.configuracion && this.configuracion.turnosDinamicos && this.configuracion.turnosDinamicos[codigo]);

    const bgHex = (turno && turno.color) ? turno.color : "#9e9e9e";
    return this.calcularEstilosDeColor(bgHex);
  }

  calcularEstilosDeColor(hex) {
    if (!hex) hex = "#9e9e9e";
    let colorHex = hex.replace("#", "");
    if (colorHex.length === 3) {
      colorHex = colorHex.split("").map(c => c + c).join("");
    }
    const r = parseInt(colorHex.substring(0, 2), 16) || 0;
    const g = parseInt(colorHex.substring(2, 4), 16) || 0;
    const b = parseInt(colorHex.substring(4, 6), 16) || 0;

    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    const isLight = luminance > 150;

    const textColor = isLight ? "#1e293b" : "#ffffff";

    const borderR = Math.max(0, Math.min(255, isLight ? r - 45 : r + 45));
    const borderG = Math.max(0, Math.min(255, isLight ? g - 45 : g + 45));
    const borderB = Math.max(0, Math.min(255, isLight ? b - 45 : b + 45));
    const borderColor = `#${borderR.toString(16).padStart(2, "0")}${borderG.toString(16).padStart(2, "0")}${borderB.toString(16).padStart(2, "0")}`;

    return {
      bg: hex.startsWith("#") ? hex : `#${hex}`,
      text: textColor,
      border: borderColor
    };
  }

  /**
   * Crea el HTML de un badge/chip de turno de forma consistente.
   * Solo maneja presentación: background, text y border se calculan desde el color.
   */
  crearBadgeTurnoHTML(codigo, texto) {
    const estilo = this.obtenerColorTurno(codigo) || { bg: '#9e9e9e', text: '#ffffff', border: '#7a7a7a' };
    const inline = `background:${estilo.bg}; color:${estilo.text}; border:1px solid ${estilo.border};`;
    return `<span class="turno-badge" style="${inline}"><span class="turno-text">${texto}</span></span>`;
  }

  actualizarTiposTurno() {
    this.tiposTurno = {
      C: { nombre: "Libre", horas: 0, descripcion: "Descanso", color: "#bbf7d0" },
      M: { nombre: "Turno Manual", horas: 0, descripcion: "Manual", color: "#fef9c3" },
      ...this.configuracion.tiposTurnoEspeciales,
    };

    const configuracionAlmuerzo = typeof this.obtenerConfiguracionAlmuerzo === 'function'
      ? this.obtenerConfiguracionAlmuerzo()
      : { tipo: "predefinido", tiempoEnHoras: 0.5 };

    // Fusión de turnos dinámicos
    if (this.configuracion.turnosDinamicos) {
      Object.keys(this.configuracion.turnosDinamicos).forEach(codigo => {
        const t = this.configuracion.turnosDinamicos[codigo];
        if (t.activo) {
          const es24h = (t.inicio === t.fin);
          let horas = 0;
          if (t.descontarAlimentacion !== false) {
            horas = this.calcularHorasTurnoConAlmuerzo(t.inicio, t.fin, configuracionAlmuerzo, es24h);
          } else {
            horas = this.calcularHorasDesdeTiempos(t.inicio, t.fin, false, 0);
          }
          const descHorario = `${this.formatearHoraAMPM(t.inicio)} - ${this.formatearHoraAMPM(t.fin)}`;

          this.tiposTurno[codigo] = {
            id: t.id,
            nombre: t.nombre,
            codigo: t.codigo,
            inicio: t.inicio,
            fin: t.fin,
            color: t.color || "#9e9e9e",
            horas: horas,
            descontarAlimentacion: t.descontarAlimentacion !== false,
            descripcion: descHorario
          };
        }
      });
    }
  }

  cargarConfiguracion() {
    const configGuardada = localStorage.getItem("configuracionTurnos");
    let config;
    if (configGuardada) {
      config = JSON.parse(configGuardada);
    } else {
      config = {
        recargoNocturno: { porcentaje: 35, inicio: "19:00", fin: "06:00" },
        recargoFestivo: { porcentaje: 90 },
        recargoNocturnoFestivo: { porcentaje: 125 },
        extraDiurna: { porcentaje: 25 },
        extraNocturna: { porcentaje: 75 },
        extraDiurnaFestiva: { porcentaje: 115 },
        extraNocturnaFestiva: { porcentaje: 165 },
        tiposTurnoEspeciales: this._conceptosPorDefecto(),
        porcentajesProgramados: SistemaTurnosMejorado.PORCENTAJES_PROGRAMADOS_POR_DEFECTO,
        versionConceptos: 5,
      };
    }
    let huboLimpiezaInicial = this._eliminarConceptosObsoletos(config);

    // Asegurarse de que la configuración vieja tenga los nuevos tipos
    if (!config.tiposTurnoEspeciales) {
      config.tiposTurnoEspeciales = this._conceptosPorDefecto();
    }

    // Migración v2: A y SC pasan a tener horas equivalentes funcionales (7h)
    if (!config.versionConceptos || config.versionConceptos < 2) {
      const esp = config.tiposTurnoEspeciales;
      if (esp?.A && esp.A.horas === 0) esp.A.horas = 7;
      if (esp?.SC && esp.SC.horas === 0) esp.SC.horas = 7;
      config.versionConceptos = 2;
    }

    // Migración v4: incapacidad y vacaciones valen 7 h. Corrige el 7,33 que se aplicó
    // por defecto entre las versiones 5 y 10 (un valor personalizado distinto se respeta).
    if (config.versionConceptos < 4) {
      const esp = config.tiposTurnoEspeciales;
      ["I", "V"].forEach((codigo) => {
        if (esp?.[codigo] && Number(esp[codigo].horas) === 7.33) esp[codigo].horas = 7;
      });
      config.versionConceptos = 4;
      huboLimpiezaInicial = true;
    }

    // Los conceptos base conservan siempre su color identificativo
    // Migración v5: cada concepto guarda su color y su efecto (jornada, jornada y extras,
    // reduce el tope o no aplica). La ausencia deja de restar del acumulado: pasa a "no aplica".
    if (config.versionConceptos < 5) {
      Object.entries(config.tiposTurnoEspeciales || {}).forEach(([codigo, tipo]) => {
        if (!tipo || typeof tipo !== "object") return;
        tipo.comportamiento = this._efectoInicialConcepto(codigo, tipo);
      });
      config.versionConceptos = 5;
      huboLimpiezaInicial = true;
    }
    if (this._completarConceptosBase(config)) huboLimpiezaInicial = true;
    // Cambios de porcentaje ya previstos por la ley (se cargan una vez; luego el usuario decide)
    if (!Array.isArray(config.porcentajesProgramados)) {
      config.porcentajesProgramados = SistemaTurnosMejorado.PORCENTAJES_PROGRAMADOS_POR_DEFECTO;
      huboLimpiezaInicial = true;
    }

    // FASE 1: Migración a Turnos Dinámicos
    if (!config.turnosDinamicos) {
      // Auto-inyección de los turnos base para mantener retrocompatibilidad
      const c = SistemaTurnosMejorado.COLORES_TURNOS_BASE;
      config.turnosDinamicos = {
        D: { id: 't_dia', nombre: "Día", codigo: "D", inicio: "07:00", fin: "19:00", color: c.D, descontarAlimentacion: true, activo: true, descripcion: "" },
        N: { id: 't_noche', nombre: "Noche", codigo: "N", inicio: "19:00", fin: "07:00", color: c.N, descontarAlimentacion: true, activo: true, descripcion: "" },
        "24T": { id: 't_24', nombre: "24 Horas", codigo: "24T", inicio: "07:00", fin: "07:00", color: c["24T"], descontarAlimentacion: true, activo: true, descripcion: "" }
      };
      config.versionTurnos = 3;
    } else {
      // Garantizar propiedad descontarAlimentacion en configuraciones guardadas
      Object.values(config.turnosDinamicos).forEach(t => {
        if (t.descontarAlimentacion === undefined) {
          t.descontarAlimentacion = true;
        }
      });
      // Migración (una sola vez): colores base solicitados para Día (amarillo claro),
      // Noche (azul) y 24 Horas (violeta). Después el usuario puede cambiarlos.
      if (!config.versionTurnos || config.versionTurnos < 3) {
        Object.entries(SistemaTurnosMejorado.COLORES_TURNOS_BASE).forEach(([codigo, color]) => {
          const t = config.turnosDinamicos[codigo];
          if (t) t.color = color;
        });
        config.versionTurnos = 3;
        huboLimpiezaInicial = true;
      }
    }

    // Añadir códigos de exportación por defecto si faltan
    if (!config.codigoExportacion) {
      config.codigoExportacion = {
        horasExtrasDiurnas: "045",
        horasExtrasNocturnas: "046",
        recargoFestivoDiurno: "011",
        recargoFestivoNocturno: "012",
        horasExtrasFestivasDiurnas: "047",
        horasExtrasFestivasNocturnas: "048",
        recargoNocturno: "010",
      };
    } else {
      const defaults = {
        horasExtrasDiurnas: "045",
        horasExtrasNocturnas: "046",
        recargoFestivoDiurno: "011",
        recargoFestivoNocturno: "012",
        horasExtrasFestivasDiurnas: "047",
        horasExtrasFestivasNocturnas: "048",
        recargoNocturno: "010",
      };
      Object.keys(defaults).forEach((key) => {
        if (!config.codigoExportacion[key]) {
          config.codigoExportacion[key] = defaults[key];
        }
      });
    }

    // El horario nocturno siempre pasa la medianoche (ley: 7:00 pm a 6:00 am).
    // Un horario guardado "de día" (p. ej. 07:00 a 19:00, un pm escrito como am) daña
    // todos los recargos nocturnos: se corrige solo al horario de ley.
    const rn = config.recargoNocturno || {};
    const aMin = (h) => { const [hh, mm] = String(h).split(":").map(Number); return hh * 60 + mm; };
    if (/^\d{2}:\d{2}$/.test(rn.inicio || "") && /^\d{2}:\d{2}$/.test(rn.fin || "") && aMin(rn.fin) >= aMin(rn.inicio)) {
      this._nocturnoCorregido = { inicio: rn.inicio, fin: rn.fin };
      config.recargoNocturno = { ...rn, inicio: "19:00", fin: "06:00" };
      huboLimpiezaInicial = true;
    }

    if (huboLimpiezaInicial) {
      localStorage.setItem("configuracionTurnos", JSON.stringify(config));
    }

    return config;
  }

  /**
   * Conceptos de nómina base. Todos valen 7 h por defecto (42 h / 6 días).
   */
  _conceptosPorDefecto() {
    const c = SistemaTurnosMejorado.COLORES_CONCEPTOS_FIJOS;
    const e = SistemaTurnosMejorado.EFECTOS_CONCEPTOS_BASE;
    const base = (codigo, nombre, descripcion) => ({ nombre, horas: 7, descripcion, color: c[codigo], ...e[codigo] });
    return {
      I: base("I", "Incapacitado", "Incapacidad"),
      SC: base("SC", "Sin contrato", "Sin contrato"),
      PR: base("PR", "Permiso remunerado", "Permiso remunerado"),
      A: base("A", "Ausencia", "Ausencia"),
      V: base("V", "Vacaciones", "Vacaciones"),
    };
  }

  /**
   * Completa color, efecto y "informar en Excel" que falten en los conceptos guardados.
   * No cambia lo que el usuario ya eligió. Retorna true si completó algo.
   */
  _eliminarConceptosObsoletos(config) {
    if (!config || typeof config !== "object") return;
    let huboCambios = false;

    const limpiarColeccion = (coleccion) => {
      if (!coleccion || typeof coleccion !== "object") return;

      Object.keys(coleccion).forEach((codigo) => {
        const item = coleccion[codigo];
        if (this._esConceptoObsoleto(codigo, item?.nombre)) {
          delete coleccion[codigo];
          huboCambios = true;
        }
      });
    };

    limpiarColeccion(config.tiposTurnoEspeciales);
    limpiarColeccion(config.turnosDinamicos);
    return huboCambios;
  }

  _esConceptoObsoleto(codigo, nombre) {
    const normalizar = (valor) =>
      String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]/g, "");

    const codigoNormalizado = normalizar(codigo);
    const nombreNormalizado = normalizar(nombre);

    return (
      codigoNormalizado === "df" ||
      codigoNormalizado.includes("familyday") ||
      nombreNormalizado.includes("diafamilia") ||
      nombreNormalizado.includes("familyday")
    );
  }

  _normalizarTexto(valor) {
    return String(valor || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]/g, "");
  }

  /**
   * Clave de fecha YYYY-MM-DD en hora LOCAL.
   * (toISOString usa UTC y puede correr la fecha un día según la zona horaria.)
   */
  _fechaKey(fecha) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    const dia = String(fecha.getDate()).padStart(2, "0");
    return `${anio}-${mes}-${dia}`;
  }

  /**
   * Efecto de un concepto en la semana (lo elige el usuario en Configuración del sistema):
   * 'jornada'        → cubre la jornada (horas faltantes); no cuenta para extras.
   * 'jornada_extras' → cubre la jornada y sus horas avanzan el acumulado hacia el tope:
   *                    lo trabajado después en la semana es extra.
   * 'reduce_tope'    → reduce el tope semanal (solo lunes–sábado, nunca domingo).
   * 'ninguno'        → solo registra el día.
   * Domingo y festivo nunca aportan horas de concepto.
   */
  guardarConfiguracion() {
    localStorage.setItem(
      "configuracionTurnos",
      JSON.stringify(this.configuracion)
    );
  }

  popularFormularioDeConfiguracion() {
    const huboLimpieza = this._eliminarConceptosObsoletos(this.configuracion);
    if (huboLimpieza) {
      this.guardarConfiguracion();
      this.actualizarTiposTurno();
    }

    this.generarTarjetasTurnosDinamicos();
    this.configurarEventosConfiguracion();
    this._aplicarSalarioMinimoEnFormulario();
    if (typeof this.configurarEventosEmpleados === "function") this.configurarEventosEmpleados();
    if (typeof this.configurarEventosHistorial === "function") this.configurarEventosHistorial();
    if (typeof this.configurarEventosRespaldo === "function") this.configurarEventosRespaldo();
    document.getElementById("btn-nocturno-legal")?.addEventListener("click", () => this._usarNocturnoLegal());
    if (typeof this._actualizarAvisoNocturno === "function") this._actualizarAvisoNocturno();
    if (this._nocturnoCorregido) {
      const { inicio, fin } = this._nocturnoCorregido;
      setTimeout(() => this.mostrarNotificacion(`El horario nocturno estaba de ${this.formatearHoraAMPM(inicio)} a ${this.formatearHoraAMPM(fin)} (de día) y se corrigió a 7:00 pm – 6:00 am. Vuelva a calcular y exportar los resultados.`, "error"), 400);
    }
  }

  /** El salario base del período y el del modal de empleado parten del salario mínimo configurado. */
  _aplicarSalarioMinimoEnFormulario() {
    if (typeof document === "undefined") return;
    const texto = this._formatoPesos(this.salarioMinimo());
    const campo = document.getElementById("salario-mensual");
    if (campo && (!campo.value || campo.value === campo.defaultValue)) campo.value = texto;
    const modal = document.getElementById("modal-salario");
    if (modal) modal.placeholder = texto;
  }

  /**
   * Lista de turnos configurados (tabla compacta). Crear y editar se hace en un modal.
   */
  generarTarjetasTurnosDinamicos() {
    const container = document.getElementById("dynamic-shifts-list");
    if (!container) return;
    container.innerHTML = "";
    if (!this.configuracion.turnosDinamicos) return;

    const confAlm = this._leerAlmuerzoFormulario();
    Object.values(this.configuracion.turnosDinamicos).forEach((turno) => {
      const protegido = SistemaTurnosMejorado.TURNOS_PROTEGIDOS.includes(turno.codigo);
      const horas = this._horasEfectivasTurno(turno, confAlm);
      const estilos = this.calcularEstilosDeColor(turno.color);
      const fila = document.createElement("div");
      fila.className = `turno-fila${turno.activo ? "" : " turno-inactivo"}`;
      fila.innerHTML = `
        <span class="turno-fila-codigo" style="background:${turno.color}; color:${estilos.text}; border-color:${estilos.border}">${this._escaparHTML(turno.codigo)}</span>
        <div class="turno-fila-info">
          <span class="turno-fila-nombre">${this._escaparHTML(turno.nombre)}${protegido ? ' <span class="turno-fila-etiqueta">Base</span>' : ""}${turno.activo ? "" : ' <span class="turno-fila-etiqueta etiqueta-inactivo">Inactivo</span>'}</span>
          <span class="turno-fila-detalle">${this._htmlHorarioTurno(turno)}<span class="turno-horas">${this._formatearHoras(horas)} h efectivas</span>${turno.descontarAlimentacion !== false ? "" : '<span class="turno-sin-alim">sin descuento de alimentación</span>'}</span>
        </div>
        <div class="turno-fila-regla">${this._htmlReglaTurno(turno, confAlm, { conMarcas: false })}</div>
        <div class="turno-fila-acciones">
          <button type="button" class="btn-accion btn-editar-turno" data-codigo="${this._escaparHTML(turno.codigo)}">Editar</button>
          ${protegido ? "" : `
          <button type="button" class="btn-accion toggle-shift-btn" data-codigo="${this._escaparHTML(turno.codigo)}">${turno.activo ? "Desactivar" : "Activar"}</button>
          <button type="button" class="btn-accion btn-accion-peligro delete-shift-btn" data-codigo="${this._escaparHTML(turno.codigo)}" aria-label="Eliminar turno ${this._escaparHTML(turno.nombre)}">Eliminar</button>`}
        </div>
      `;
      container.appendChild(fila);
    });

    container.querySelectorAll(".btn-editar-turno").forEach((btn) => {
      btn.addEventListener("click", (e) => this.abrirModalTurno(e.currentTarget.dataset.codigo));
    });
    container.querySelectorAll(".toggle-shift-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => this.toggleTurnoDinamico(e.currentTarget.dataset.codigo));
    });
    container.querySelectorAll(".delete-shift-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => this.eliminarTurnoDinamico(e.currentTarget.dataset.codigo));
    });
    this._actualizarEjemploAlimentacion();
  }

  _horasEfectivasTurno(turno, confAlm) {
    if (!turno.inicio || !turno.fin) return 0;
    const es24h = turno.inicio === turno.fin;
    return turno.descontarAlimentacion !== false
      ? this.calcularHorasTurnoConAlmuerzo(turno.inicio, turno.fin, confAlm, es24h)
      : this.calcularHorasDesdeTiempos(turno.inicio, turno.fin, false, 0);
  }

  /**
   * Alimentación seleccionada hoy en el formulario (sin usar la del último cálculo).
   */
  _leerAlmuerzoFormulario() {
    const guardada = this.configuracionAlmuerzo;
    if (typeof document === "undefined" || !document.querySelector('input[name="tipo-almuerzo"]')) {
      return guardada || { tipo: "predefinido", tiempoEnHoras: 0.5 };
    }
    this.configuracionAlmuerzo = null;
    const leida = this.obtenerConfiguracionAlmuerzo();
    this.configuracionAlmuerzo = guardada;
    return leida;
  }

  /**
   * Horario del turno como bloque destacado: "7:00 am → 7:00 pm" (+1 si termina al día siguiente).
   */
  _htmlHorarioTurno(turno) {
    const pasaMedianoche = this._toMinutes(turno.fin) <= this._toMinutes(turno.inicio);
    return `<span class="turno-horario">
      <span class="turno-horario-hora">${this.formatearHoraAMPM(turno.inicio)}</span>
      <svg class="turno-horario-flecha" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
      <span class="turno-horario-hora">${this.formatearHoraAMPM(turno.fin)}</span>${pasaMedianoche ? '<span class="turno-horario-dia" title="Termina al día siguiente">+1</span>' : ""}
    </span>`;
  }

  _formatearHoras(valor) {
    return (Math.round((valor || 0) * 100) / 100).toLocaleString("es-CO", { maximumFractionDigits: 2 });
  }

  /**
   * "Añadir nuevo turno": abre el modal vacío; el turno solo se crea al guardar.
   */
  agregarNuevoTurnoDinamico() {
    this.abrirModalTurno(null);
  }

  _proponerCodigoTurno() {
    let contador = 1;
    let codigo = "T1";
    while (!this._codigoTurnoDisponible(codigo)) {
      contador++;
      codigo = "T" + contador;
    }
    return codigo;
  }

  _codigoTurnoDisponible(codigo, codigoActual = null) {
    if (codigo === codigoActual) return true;
    return !(
      this.configuracion.turnosDinamicos[codigo] ||
      this.configuracion.tiposTurnoEspeciales[codigo] ||
      ["C", "M"].includes(codigo)
    );
  }

  /**
   * Abre el modal para crear (codigo = null) o editar un turno.
   */
  abrirModalTurno(codigo) {
    const modal = document.getElementById("modal-turno");
    if (!modal) return;
    const turno = codigo ? this.configuracion.turnosDinamicos[codigo] : null;
    const protegido = Boolean(turno && SistemaTurnosMejorado.TURNOS_PROTEGIDOS.includes(codigo));
    const datos = turno || {
      nombre: "",
      codigo: this._proponerCodigoTurno(),
      inicio: "08:00",
      fin: "16:00",
      color: "#14B8A6",
      descontarAlimentacion: true,
    };

    const campo = (id) => document.getElementById(id);
    campo("titulo-modal-turno").textContent = turno ? `Editar turno ${turno.nombre}` : "Nuevo turno";
    campo("turno-nombre").value = datos.nombre;
    campo("turno-codigo").value = datos.codigo;
    campo("turno-codigo").readOnly = protegido;
    campo("turno-codigo-ayuda").textContent = protegido
      ? "Código de turno base: no se puede cambiar."
      : "De 1 a 4 letras o números. No puede repetirse.";
    campo("turno-inicio").value = datos.inicio;
    campo("turno-fin").value = datos.fin;
    campo("turno-color").value = datos.color;
    campo("turno-alimentacion").checked = datos.descontarAlimentacion !== false;
    campo("error-modal-turno").textContent = "";

    const actualizarVista = () => this._actualizarVistaPreviaTurno();
    ["turno-nombre", "turno-codigo", "turno-inicio", "turno-fin", "turno-color", "turno-alimentacion"].forEach((id) => {
      campo(id).oninput = actualizarVista;
      campo(id).onchange = actualizarVista;
    });
    modal.querySelectorAll(".muestra-color").forEach((btn) => {
      btn.onclick = () => { campo("turno-color").value = btn.dataset.color; actualizarVista(); };
    });
    actualizarVista();

    const cerrar = () => { modal.style.display = "none"; document.removeEventListener("keydown", onKey); };
    const guardar = () => {
      const resultado = this.guardarTurnoDinamico({
        nombre: campo("turno-nombre").value,
        codigo: campo("turno-codigo").value,
        inicio: campo("turno-inicio").value,
        fin: campo("turno-fin").value,
        color: campo("turno-color").value,
        descontarAlimentacion: campo("turno-alimentacion").checked,
      }, codigo);
      if (!resultado.ok) {
        campo("error-modal-turno").textContent = resultado.error;
        return;
      }
      cerrar();
      this.mostrarNotificacion(turno ? "Turno actualizado" : `Turno ${resultado.codigo} creado`, "success");
    };
    const onKey = (e) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") guardar();
    };
    campo("btn-guardar-turno").onclick = guardar;
    campo("btn-cancelar-turno").onclick = cerrar;
    campo("btn-cerrar-modal-turno").onclick = cerrar;
    document.addEventListener("keydown", onKey);

    modal.style.display = "flex";
    setTimeout(() => campo("turno-nombre").focus(), 50);
  }

  _actualizarVistaPreviaTurno() {
    const campo = (id) => document.getElementById(id);
    const vista = campo("turno-vista-previa");
    if (!vista) return;
    const turno = {
      inicio: campo("turno-inicio").value,
      fin: campo("turno-fin").value,
      descontarAlimentacion: campo("turno-alimentacion").checked,
    };
    const color = campo("turno-color").value || "#9e9e9e";
    const estilos = this.calcularEstilosDeColor(color);
    const codigo = (campo("turno-codigo").value || "?").toUpperCase();
    const nombre = campo("turno-nombre").value || "Nombre del turno";
    const horas = turno.inicio && turno.fin ? this._horasEfectivasTurno(turno, this._leerAlmuerzoFormulario()) : 0;
    vista.innerHTML = `
      <span class="turno-fila-codigo" style="background:${color}; color:${estilos.text}; border-color:${estilos.border}">${this._escaparHTML(codigo)}</span>
      <div class="turno-fila-info">
        <span class="turno-fila-nombre">${this._escaparHTML(nombre)}</span>
        <span class="turno-fila-detalle">${turno.inicio && turno.fin
          ? `${this._htmlHorarioTurno(turno)}<span class="turno-horas">${this._formatearHoras(horas)} h efectivas</span>`
          : "Defina inicio y fin"}</span>
      </div>
      ${turno.inicio && turno.fin ? `<div class="turno-vista-regla">${this._htmlReglaTurno({ ...turno, color }, this._leerAlmuerzoFormulario())}</div>` : ""}`;
    document.querySelectorAll("#modal-turno .muestra-color").forEach((btn) => {
      btn.classList.toggle("activa", btn.dataset.color.toLowerCase() === color.toLowerCase());
    });
  }

  /**
   * Crea o actualiza un turno dinámico con validación. No depende del DOM.
   * @param {object} datos  { nombre, codigo, inicio, fin, color, descontarAlimentacion }
   * @param {string|null} codigoOriginal  null para crear
   * @returns {{ok: boolean, error?: string, codigo?: string}}
   */
  guardarTurnoDinamico(datos, codigoOriginal = null) {
    const nombre = String(datos.nombre || "").trim();
    const codigo = String(datos.codigo || "").trim().toUpperCase();
    const existente = codigoOriginal ? this.configuracion.turnosDinamicos[codigoOriginal] : null;
    if (codigoOriginal && !existente) return { ok: false, error: "El turno ya no existe." };
    const protegido = Boolean(existente && SistemaTurnosMejorado.TURNOS_PROTEGIDOS.includes(codigoOriginal));

    if (!nombre) return { ok: false, error: "Escriba el nombre del turno." };
    if (!/^[A-Z0-9]{1,4}$/.test(codigo)) return { ok: false, error: "El código debe tener de 1 a 4 letras o números, sin espacios." };
    if (protegido && codigo !== codigoOriginal) return { ok: false, error: "El código de un turno base no se puede cambiar." };
    if (!this._codigoTurnoDisponible(codigo, codigoOriginal)) return { ok: false, error: `El código ${codigo} ya está en uso.` };
    if (!/^\d{2}:\d{2}$/.test(datos.inicio || "") || !/^\d{2}:\d{2}$/.test(datos.fin || "")) {
      return { ok: false, error: "Defina la hora de inicio y de fin." };
    }
    const color = /^#[0-9a-fA-F]{6}$/.test(datos.color || "") ? datos.color : "#9e9e9e";

    // Conservar lo que está en pantalla antes de cambiar la configuración
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));

    const turno = existente || { id: "t_" + Date.now(), activo: true, descripcion: "" };
    Object.assign(turno, {
      nombre,
      codigo,
      inicio: datos.inicio,
      fin: datos.fin,
      color,
      descontarAlimentacion: datos.descontarAlimentacion !== false,
    });

    if (codigoOriginal && codigo !== codigoOriginal) {
      delete this.configuracion.turnosDinamicos[codigoOriginal];
      this._reemplazarReferenciasTurno(codigoOriginal, codigo);
    }
    this.configuracion.turnosDinamicos[codigo] = turno;

    this.guardarConfiguracion();
    this.actualizarTiposTurno();
    this.generarTarjetasTurnosDinamicos();
    this._refrescarProgramacion();
    return { ok: true, codigo };
  }

  toggleTurnoDinamico(codigo) {
    if (SistemaTurnosMejorado.TURNOS_PROTEGIDOS.includes(codigo)) {
        alert("Los turnos base de sistema no pueden ser desactivados, solo modificados. (Si no los usas, puedes cambiar su color o nombre)");
        return;
    }
    const turno = this.configuracion.turnosDinamicos[codigo];
    if (turno) {
        this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
        turno.activo = !turno.activo;
        this.guardarConfiguracion();
        this.actualizarTiposTurno();
        this.generarTarjetasTurnosDinamicos();
        this._refrescarProgramacion();
    }
  }

  eliminarTurnoDinamico(codigo, { confirmar = true } = {}) {
    if (SistemaTurnosMejorado.TURNOS_PROTEGIDOS.includes(codigo)) {
        alert("Los turnos base de sistema no pueden ser eliminados para preservar compatibilidad con registros antiguos. Puedes modificar su inicio/fin.");
        return false;
    }
    const turno = this.configuracion.turnosDinamicos[codigo];
    if (!turno) return false;

    // Conservar lo que está en pantalla antes de contar y limpiar referencias
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    const usos = this._contarUsosTurno(codigo);
    const detalleUsos = usos > 0
      ? `\n\nEstá asignado en ${usos} día(s) de la programación actual; esos días quedarán como "Libre".`
      : "";
    if (confirmar && !confirm(`¿Eliminar definitivamente el turno '${turno.nombre}' (${codigo})?${detalleUsos}`)) {
      return false;
    }

    delete this.configuracion.turnosDinamicos[codigo];
    this.guardarConfiguracion();
    this.actualizarTiposTurno();
    this.generarTarjetasTurnosDinamicos();
    this._reemplazarReferenciasTurno(codigo, null);
    this._refrescarProgramacion();
    return true;
  }

  _contarUsosTurno(codigo) {
    let usos = 0;
    this.empleados.forEach((emp) => {
      emp.turnosGuardados.forEach((data) => { if (data.turno === codigo) usos++; });
    });
    return usos;
  }

  /**
   * Renombra (nuevoCodigo) o elimina (nuevoCodigo = null) un código de turno en toda la programación.
   */
  _reemplazarReferenciasTurno(codigo, nuevoCodigo) {
    this.empleados.forEach((emp) => {
      emp.turnosGuardados.forEach((data, fechaKey) => {
        if (data.turno !== codigo) return;
        if (nuevoCodigo) data.turno = nuevoCodigo;
        else emp.turnosGuardados.delete(fechaKey);
      });
      emp.resultados = null;
    });
  }

  /**
   * Redibuja la programación (selectores incluidos) con los turnos vigentes y la persiste.
   */
  _refrescarProgramacion() {
    if (this.empleados.size === 0) return;
    const contenedor = typeof document !== "undefined" ? document.getElementById("contenedor-semanas") : null;
    if (contenedor && contenedor.children.length) this.mostrarFormularioTurnos();
    this.guardarEstadoProgramacion();
  }

  // ─── Configuración del sistema ─────────────────────────────────────────────
  // Se edita un BORRADOR: nada cambia en el cálculo hasta "Guardar cambios".

  mostrarNotificacion(mensaje, tipo = "info") {
    if (typeof document === "undefined" || !document.body) return;
    const notificacion = document.createElement("div");
    notificacion.className = `aviso-flotante aviso-flotante-${tipo}`;
    notificacion.setAttribute("role", tipo === "error" ? "alert" : "status");
    notificacion.textContent = mensaje;
    document.body.appendChild(notificacion);

    // Se retira sola después de unos segundos
    setTimeout(() => {
      notificacion.classList.add("saliendo");
      setTimeout(() => notificacion.remove(), 250);
    }, tipo === "error" ? 9000 : 3500);
  }

  _formatarNombreConfig(key) {
    const nombres = {
      recargoNocturno: "Recargo Nocturno",
      recargoFestivo: "Recargo Festivo",
      recargoNocturnoFestivo: "Recargo Nocturno Festivo",
      extraDiurna: "Hora Extra Diurna",
      extraNocturna: "Hora Extra Nocturna",
      extraDiurnaFestiva: "Hora Extra Diurna Festiva",
      extraNocturnaFestiva: "Hora Extra Nocturna Festiva",
    };
    return nombres[key] || key;
  }

  actualizarConfiguracionDesdeFormulario() {
    return this.guardarConfiguracionSistema();
  }

  /**
   * Inicializa los eventos del DOM
   */
  inicializarEventos() {
    const btnGenerar = document.getElementById("btn-generar-periodo");
    if (btnGenerar) btnGenerar.addEventListener("click", () => this.generarPeriodo());
    const btnCalcular = document.getElementById("btn-calcular");
    if (btnCalcular) btnCalcular.addEventListener("click", () => this.calcularTurnos());
    const btnLimpiar = document.getElementById("btn-limpiar-todo");
    if (btnLimpiar) btnLimpiar.addEventListener("click", () => this.limpiarTodo());
    const btnExport = document.getElementById("btn-exportar");
    if (btnExport) btnExport.addEventListener("click", () => this.exportarResultados());
    const btnManual = document.getElementById("btn-manual-usuario");
    if (btnManual) btnManual.addEventListener("click", () => this.mostrarInstructivo());

    // Asigna eventos a los botones de navegación entre secciones.
    document.querySelectorAll(".btn-atras-a-config").forEach((btn) => {
      btn.addEventListener("click", () =>
        this.navegarA("seccion-configuracion")
      );
    });

    document.querySelectorAll(".btn-atras-a-turnos").forEach((btn) => {
      btn.addEventListener("click", () => this.navegarA("seccion-turnos"));
    });

    // Asigna evento para cambiar entre las pestañas de resultados.
    document.querySelectorAll(".pestana").forEach((pestana) => {
      pestana.addEventListener("click", (e) =>
        this.cambiarPestana(e.target.dataset.pestana)
      );
    });

    // Asigna eventos a los campos de fecha para mostrar el día de la semana dinámicamente.
    document
      .getElementById("fecha-inicio")
      .addEventListener("change", (e) =>
        this.mostrarDiaSemana(e.target.value, "dia-semana-inicio")
      );
    document
      .getElementById("fecha-fin")
      .addEventListener("change", (e) =>
        this.mostrarDiaSemana(e.target.value, "dia-semana-fin")
      );

    document
      .getElementById("btn-sistema-config")
      .addEventListener("click", () =>
        this.solicitarContraseñaParaConfig()
      );
    document
      .getElementById("btn-guardar-sistema-config")
      .addEventListener("click", () =>
        this.actualizarConfiguracionDesdeFormulario()
      );
    document
      .getElementById("btn-cancelar-sistema-config")
      .addEventListener("click", () => this.salirConfiguracionSistema());

    // Eventos para manejar el tipo de almuerzo
    document
      .querySelectorAll('input[name="tipo-almuerzo"]')
      .forEach((radio) => {
        radio.addEventListener("change", (e) =>
          this.manejarTipoAlmuerzo(e.target.value)
        );
      });

    // Las horas efectivas de la lista de turnos siguen la alimentación elegida
    document
      .querySelectorAll('input[name="tipo-almuerzo"], input[name="tiempo-almuerzo"], #inicio-almuerzo, #fin-almuerzo')
      .forEach((el) => el.addEventListener("change", () => this.generarTarjetasTurnosDinamicos()));

    // Formatear salario mientras se escribe
    document.getElementById('salario-mensual').addEventListener('input', (e) => {
        const value = e.target.value.replace(/\D/g, '');
        e.target.value = new Intl.NumberFormat('es-CO').format(value);
    });

    // Eventos para el modal de agregar empleado
    document.getElementById('btn-abrir-modal-empleado').addEventListener('click', () => {
        this.abrirModalEmpleado();
    });
    document.getElementById('btn-cerrar-modal').addEventListener('click', () => this.cerrarModalEmpleado());
    const btnCancelarEmpleado = document.getElementById('btn-cancelar-modal-empleado');
    if (btnCancelarEmpleado) btnCancelarEmpleado.addEventListener('click', () => this.cerrarModalEmpleado());
    document.getElementById('btn-confirmar-agregar-empleado').addEventListener('click', () => {
        this.agregarEmpleadoDesdeModal();
    });

    // Formatear salario del modal
    document.getElementById('modal-salario').addEventListener('input', (e) => {
        const value = e.target.value.replace(/\D/g, '');
        e.target.value = new Intl.NumberFormat('es-CO').format(value);
    });

    // Documento: solo números (sin letras, espacios ni caracteres especiales; conserva ceros iniciales)
    const inputDocumento = document.getElementById('modal-documento');
    if (inputDocumento) {
      inputDocumento.addEventListener('input', (e) => {
        const limpio = this.normalizarDocumento(e.target.value);
        if (limpio !== e.target.value) {
          e.target.value = limpio;
          this._mostrarErrorDocumento('El documento solo admite números.');
        } else {
          this._mostrarErrorDocumento('');
        }
      });
      inputDocumento.addEventListener('keydown', (e) => {
        if (e.key.length === 1 && !/\d/.test(e.key) && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this._mostrarErrorDocumento('El documento solo admite números.');
        }
      });
    }

    // Marcar cambios sin guardar en la programación
    const contenedorSemanas = document.getElementById('contenedor-semanas');
    if (contenedorSemanas) {
      const marcar = (e) => {
        const selector = e.target.closest('.selector-turno') ||
          e.target.closest('.dia-turno')?.querySelector('.selector-turno');
        if (selector) this._marcarCambiosSinGuardar(selector.dataset.empleado);
      };
      contenedorSemanas.addEventListener('change', marcar);
    }

    // Protección contra pérdida accidental de información
    window.addEventListener('beforeunload', (e) => {
      const hayPendientes = Array.from(this.empleados.values()).some((emp) => emp.cambiosSinGuardar);
      if (hayPendientes) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    this._mostrarAvisoProgramacionGuardada();

    // Cerrar modal al hacer clic fuera - DESACTIVADO
    /*
    document.getElementById('modal-agregar-empleado').addEventListener('click', (e) => {
        if (e.target.id === 'modal-agregar-empleado') {
            e.target.style.display = 'none';
        }
    });
    */
  }

  // Controla la visibilidad de las secciones principales de la aplicación.
  navegarA(seccionId) {
    document.getElementById("seccion-configuracion").style.display = "none";
    document.getElementById("seccion-turnos").style.display = "none";
    document.getElementById("seccion-resultados").style.display = "none";
    document.getElementById("seccion-sistema-configuracion").style.display =
      "none";
    document.getElementById("seccion-instructivo").style.display = "none";
    ["seccion-empleados", "seccion-historial"].forEach((id) => {
      const s = document.getElementById(id);
      if (s) s.style.display = "none";
    });

    if (seccionId === "seccion-sistema-configuracion") this.abrirConfiguracionSistema();
    document.getElementById(seccionId).style.display = "block";
    this._actualizarPasos(seccionId);
    window.scrollTo(0, 0);
  }

  /**
   * Marca el paso actual (Configuración → Programación → Resultados).
   */
  _actualizarPasos(seccionId) {
    const nav = document.getElementById("pasos-app");
    if (!nav) return;
    const pasos = Array.from(nav.querySelectorAll("li"));
    const actual = pasos.findIndex((li) => li.dataset.seccion === seccionId);
    nav.style.display = actual === -1 ? "none" : "";
    pasos.forEach((li, i) => {
      li.classList.toggle("activo", i === actual);
      li.classList.toggle("completado", actual > -1 && i < actual);
      if (i === actual) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  /**
   * Acceso al módulo de configuración con contraseña.
   * Una vez autorizada, la sesión del navegador no vuelve a pedirla.
   * Nota: es una validación solo de frontend; no es seguridad real.
   */
  solicitarContraseñaParaConfig() {
    if (this._configAutorizada()) {
      this.navegarA("seccion-sistema-configuracion");
      return;
    }

    const modal = document.getElementById("modal-clave-config");
    const input = document.getElementById("input-clave-config");
    const error = document.getElementById("error-clave-config");
    if (!modal || !input) return;

    input.value = "";
    error.textContent = "";
    modal.style.display = "flex";
    setTimeout(() => input.focus(), 50);

    const cerrar = () => {
      modal.style.display = "none";
      btnEntrar.removeEventListener("click", validar);
      btnCancelar.removeEventListener("click", cerrar);
      input.removeEventListener("keydown", onKey);
    };
    const validar = () => {
      if (this.validarClaveConfiguracion(input.value)) {
        try { sessionStorage.setItem("configAutorizada", "1"); } catch (e) {}
        this._configAutorizadaMemoria = true;
        cerrar();
        this.navegarA("seccion-sistema-configuracion");
      } else {
        error.textContent = input.value ? "Contraseña incorrecta. Inténtelo de nuevo." : "Ingrese la contraseña.";
        input.select();
      }
    };
    const onKey = (e) => {
      if (e.key === "Enter") validar();
      if (e.key === "Escape") cerrar();
    };
    const btnEntrar = document.getElementById("btn-entrar-clave-config");
    const btnCancelar = document.getElementById("btn-cancelar-clave-config");
    btnEntrar.addEventListener("click", validar);
    btnCancelar.addEventListener("click", cerrar);
    input.addEventListener("keydown", onKey);
  }

  normalizarDocumento(valor) {
    return String(valor || "").replace(/\D/g, "");
  }

  esDocumentoValido(valor) {
    return /^\d+$/.test(String(valor || ""));
  }

  _mostrarErrorDocumento(mensaje) {
    const el = document.getElementById("error-documento");
    if (el) el.textContent = mensaje;
  }

  /**
   * Carga y muestra el manual de usuario con estilos.
   */
  mostrarInstructivo() {
    const contenedor = document.getElementById("contenido-instructivo");

    // Si el contenido ya está embebido como Base64 en instructivo.js, usarlo directamente
    // Esto evita el bloqueo de CORS al abrir el HTML directamente desde file://
    if (typeof window.INSTRUCTIVO_B64 !== "undefined") {
      try {
        // Decodificar Base64 → bytes UTF-8 → string
        const bytes = Uint8Array.from(atob(window.INSTRUCTIVO_B64), c => c.charCodeAt(0));
        const markdown = new TextDecoder("utf-8").decode(bytes);
        contenedor.innerHTML = typeof marked !== "undefined"
          ? marked.parse(markdown)
          : `<pre style="white-space:pre-wrap;">${markdown}</pre>`;
        this.navegarA("seccion-instructivo");
      } catch (e) {
        contenedor.innerHTML = `<p style="color:red;">Error al decodificar el manual: ${e.message}</p>`;
        this.navegarA("seccion-instructivo");
      }
      return;
    }

    // Fallback: intentar cargar usando fetch (funciona con servidor local)
    contenedor.innerHTML = "<p>Cargando manual...</p>";
    fetch('./archivos/instructivo.md')
      .then(response => {
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return response.text();
      })
      .then(markdown => {
        contenedor.innerHTML = typeof marked !== "undefined"
          ? marked.parse(markdown)
          : `<pre style="white-space:pre-wrap;">${markdown}</pre>`;
        this.navegarA("seccion-instructivo");
      })
      .catch(error => {
        contenedor.innerHTML = `
          <div style="color: #721c24; padding: 20px; border: 1px solid #f5c6cb; border-radius: 8px; background: #f8d7da;">
            <h3>No se pudo cargar el manual</h3>
            <p><strong>Archivo buscado:</strong> <code>archivos/instructivo.md</code></p>
            <p><strong>Error:</strong> ${error.message}</p>
            <p>Para resolver este problema, ejecute la aplicación desde un servidor local.</p>
          </div>
        `;
        this.navegarA("seccion-instructivo");
      });
  }

  /**
   * Maneja el cambio entre tipo de almuerzo predefinido, personalizado y sin almuerzo
   */
  manejarTipoAlmuerzo(tipo) {
    const opcionesPredefinidas = document.getElementById(
      "opciones-predefinidas"
    );
    const horarioPersonalizado = document.getElementById(
      "horario-personalizado"
    );

    if (tipo === "predefinido") {
      opcionesPredefinidas.style.display = "block";
      horarioPersonalizado.style.display = "none";
    } else if (tipo === "personalizado") {
      opcionesPredefinidas.style.display = "none";
      horarioPersonalizado.style.display = "block";
    } else if (tipo === "sin-almuerzo") {
      opcionesPredefinidas.style.display = "none";
      horarioPersonalizado.style.display = "none";
    }
  }

  /**
   * Obtiene la configuración de almuerzo según el tipo seleccionado
   */
  obtenerConfiguracionAlmuerzo() {
    // Si se inyectó una configuración (útil para tests), úsala
    if (this.configuracionAlmuerzo && typeof this.configuracionAlmuerzo === 'object') {
      return this.configuracionAlmuerzo;
    }

    // Intentar leer desde el DOM; si no existen los elementos, devolver valor por defecto
    const tipoEl = document.querySelector('input[name="tipo-almuerzo"]:checked');
    const tipoAlmuerzo = tipoEl ? tipoEl.value : 'sin-almuerzo';

    if (tipoAlmuerzo === 'sin-almuerzo') {
      return { tipo: 'sin-almuerzo', tiempoEnHoras: 0 };
    }

    if (tipoAlmuerzo === 'predefinido') {
      const tiempoEl = document.querySelector('input[name="tiempo-almuerzo"]:checked');
      const tiempoEnHoras = tiempoEl ? parseFloat(tiempoEl.value) : 0;
      return { tipo: 'predefinido', tiempoEnHoras: isNaN(tiempoEnHoras) ? 0 : tiempoEnHoras };
    }

    if (tipoAlmuerzo === 'personalizado') {
      const inicioAlmEl = document.getElementById('inicio-almuerzo');
      const finAlmEl = document.getElementById('fin-almuerzo');
      const inicioAlmuerzo = inicioAlmEl ? inicioAlmEl.value : null;
      const finAlmuerzo = finAlmEl ? finAlmEl.value : null;
      const tiempoEnHoras = (inicioAlmuerzo && finAlmuerzo) ? this.calcularHorasDesdeTiempos(inicioAlmuerzo, finAlmuerzo, false, 0) : 0;
      return { tipo: 'personalizado', tiempoEnHoras: tiempoEnHoras, inicio: inicioAlmuerzo, fin: finAlmuerzo };
    }

    return { tipo: 'sin-almuerzo', tiempoEnHoras: 0 };
  }

  /**
   * Configura las fechas actuales por defecto
   */
  configurarFechasActuales() {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1); // Primer día del mes actual.
    const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0); // Último día del mes actual.

    document.getElementById("fecha-inicio").value = this._fechaKey(inicioMes);
    document.getElementById("fecha-fin").value = this._fechaKey(finMes);

    // Mostrar día de la semana para fechas iniciales
    this.mostrarDiaSemana(
      document.getElementById("fecha-inicio").value,
      "dia-semana-inicio"
    );
    this.mostrarDiaSemana(
      document.getElementById("fecha-fin").value,
      "dia-semana-fin"
    );
  }

  /**
   * Muestra el día de la semana junto al campo de fecha.
   */
  mostrarDiaSemana(fechaStr, elementId) {
    const elemento = document.getElementById(elementId); // Elemento span donde se mostrará el día.
    if (!fechaStr) {
      elemento.textContent = "";
      return;
    }
    // Se ajusta la zona horaria a T00:00:00 para evitar errores de cálculo por la diferencia horaria del navegador.
    const fecha = new Date(fechaStr + "T00:00:00");
    const opciones = {
      weekday: "long",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }; // Formato de fecha deseado.
    elemento.textContent = fecha.toLocaleDateString("es-CO", opciones);
    this._actualizarEtiquetaPeriodo();
  }

  /**
   * Calcula las horas entre dos tiempos
   */
  calcularHorasDesdeTiempos(
    inicioStr,
    finStr,
    deductAlmuerzo = false,
    tiempoAlmuerzo = 0
  ) {
    const inicio = new Date(`1970-01-01T${inicioStr}:00`);
    let fin = new Date(`1970-01-01T${finStr}:00`);

    // Si la hora de fin es menor o igual a la de inicio, se asume que el turno cruza la medianoche.
    if (fin <= inicio) {
      fin.setDate(fin.getDate() + 1); // Se añade un día a la fecha de fin.
    }
    const horasTotales = (fin - inicio) / (1000 * 60 * 60); // Diferencia en milisegundos convertida a horas.
    return deductAlmuerzo
      ? Math.max(0, horasTotales - tiempoAlmuerzo)
      : horasTotales;
  }

  /**
   * Calcula las horas de un turno considerando la configuración de almuerzo.
   * Para turnos de 24 horas, se aplica un doble descuento de alimentación.
   */
  calcularHorasTurnoConAlmuerzo(
    inicioTurnoStr,
    finTurnoStr,
    configuracionAlmuerzo,
    esTurno24T = false
  ) {
    const minutos = this.contarMinutosEfectivos(inicioTurnoStr, finTurnoStr, configuracionAlmuerzo, esTurno24T);
    return minutos / 60;
  }
  /**
   * Genera el período de trabajo dividido en semanas
   */
  generarPeriodo() {
    // Recoge los valores de configuración inicial.
    const fechaInicio = document.getElementById("fecha-inicio").value;
    const fechaFin = document.getElementById("fecha-fin").value;
    // Validación de campos obligatorios.
    if (!fechaInicio || !fechaFin) {
      alert("Por favor, complete las fechas de inicio y fin");
      return;
    }

    const inicio = new Date(`${fechaInicio}T00:00:00`);
    const fin = new Date(`${fechaFin}T00:00:00`);

    if (inicio >= fin) {
      alert("La fecha de inicio debe ser anterior a la fecha de fin");
      return;
    }

    // Si ya hay una programación, no se pierde sin confirmación
    let conservarProgramacion = false;
    if (this.empleados.size > 0) {
      conservarProgramacion = !confirm(
        `Ya existe una programación con ${this.empleados.size} empleado(s).\n\n` +
        `Aceptar: descartarla e iniciar un período nuevo.\n` +
        `Cancelar: volver a la programación actual (se aplican los cambios de alimentación y turnos).`
      );
    }

    // Obtiene la configuración de almuerzo ACTUAL del formulario (no la de un cálculo anterior)
    this.configuracionAlmuerzo = null;
    const configuracionAlmuerzo = this.obtenerConfiguracionAlmuerzo();
    this.configuracionAlmuerzo = configuracionAlmuerzo;
    this.actualizarTiposTurno();

    if (conservarProgramacion) {
      this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
      this.mostrarFormularioTurnos();
      this.guardarEstadoProgramacion();
      this.navegarA("seccion-turnos");
      return;
    }

    // Obtener el número de empleados definido
    const numeroEmpleadosDefinido = parseInt(document.getElementById("numero-empleados").value) || 1;
    this.numeroEmpleadosDefinido = numeroEmpleadosDefinido;
    this.empleadosAgregados = 0;

    // Función auxiliar para formatear la hora en formato am/pm.
    const formatTime = (timeStr) => {
      if (!timeStr) return "";
      const [hour, minute] = timeStr.split(":");
      const h = parseInt(hour, 10); // Hora en formato 24h.
      const m = parseInt(minute, 10);
      const ampm = h >= 12 ? "pm" : "am";
      const formattedHour = h % 12 === 0 ? 12 : h % 12;
      const formattedMinute =
        m === 0 ? "" : `:${m.toString().padStart(2, "0")}`;
      return `${formattedHour}${formattedMinute}${ampm}`;
    };

    // Actualiza los turnos dinámicos en tiposTurno con horas y descripciones
    if (this.configuracion.turnosDinamicos) {
        Object.keys(this.configuracion.turnosDinamicos).forEach(codigo => {
            const t = this.configuracion.turnosDinamicos[codigo];
            if (t.activo && this.tiposTurno[codigo]) {
                const es24h = (t.inicio === t.fin);
                const horas = this.calcularHorasTurnoConAlmuerzo(t.inicio, t.fin, configuracionAlmuerzo, es24h);
                this.tiposTurno[codigo].horas = horas;
                this.tiposTurno[codigo].descripcion = `${formatTime(t.inicio)}-${formatTime(t.fin)}`;
                this.tiposTurno[codigo].inicio = t.inicio;
                this.tiposTurno[codigo].fin = t.fin;
            }
        });
    }

    // Limpiar empleados anteriores (y la programación guardada)
    this.empleados.clear();
    this.filtroResultados = null;
    this.borrarEstadoProgramacion();
    this._ocultarAvisoProgramacionGuardada();

    // Si hay empleados guardados se eligen de la lista; si no, se escriben uno a uno
    if (typeof this.leerMaestro === "function" && this.leerMaestro().length) this.abrirModalElegirEmpleados();
    else this.abrirModalEmpleado();

    this.mostrarFormularioTurnos();
    this.navegarA("seccion-turnos");
  }
  /**
   * Genera las semanas del período empezando desde la fecha de inicio seleccionada
   */
  generarSemanas(fechaInicio, fechaFin) {
    const semanas = [];
    // Ajusta la fecha de inicio para que siempre comience en domingo.
    const fechaInicioAjustada = new Date(fechaInicio);
    while (fechaInicioAjustada.getDay() !== 0) {
      fechaInicioAjustada.setDate(fechaInicioAjustada.getDate() - 1);
    }

    // Ajusta la fecha de fin para que siempre termine en sábado.
    const fechaFinAjustada = new Date(fechaFin);
    while (fechaFinAjustada.getDay() !== 6) {
      fechaFinAjustada.setDate(fechaFinAjustada.getDate() + 1);
    }

    let fechaActual = new Date(fechaInicioAjustada);
    let numeroSemana = 1;

    // Itera semana por semana desde la fecha de inicio ajustada hasta la de fin.
    while (fechaActual <= fechaFinAjustada) {
      const inicioSemana = new Date(fechaActual);
      const finSemana = new Date(fechaActual);
      finSemana.setDate(finSemana.getDate() + 6);

      const dias = [];
      // Crea los 7 días de la semana.
      for (let i = 0; i < 7; i++) {
        const fechaDia = new Date(inicioSemana);
        fechaDia.setDate(inicioSemana.getDate() + i);
        // `enRango` determina si el día está dentro del período seleccionado por el usuario.
        const enRango = fechaDia >= fechaInicio && fechaDia <= fechaFin;
        dias.push({
          fecha: new Date(fechaDia),
          nombreDia: this.diasSemana[fechaDia.getDay()],
          esFestivo: this.esFestivo(fechaDia), // Detección automática de festivos
          enRango: enRango,
        });
      }

      // Añade la semana al array siempre, para que el cálculo incluya todos los días de la semana completa
      semanas.push({
        numero: numeroSemana,
        inicioSemana,
        finSemana,
        dias,
      });

      fechaActual.setDate(fechaActual.getDate() + 7); // Avanza a la siguiente semana.
      numeroSemana++;
    }

    return semanas;
  }

  /**
   * Determina si una fecha es festivo (domingo o festivo predefinido).
   */
  agregarEmpleado(documento, nombre, salario, fechaInicio, fechaFin) {
    if (this.empleados.has(documento)) {
        alert(`El empleado con documento ${documento} ya existe.`);
        return false;
    }

    const inicio = new Date(`${fechaInicio}T00:00:00`);
    const fin = new Date(`${fechaFin}T00:00:00`);

    const semanas = this.generarSemanas(inicio, fin);

    this.empleados.set(documento, {
        documento,
        nombre,
        salario,
        fechaInicio,
        fechaFin,
        semanas,
        resultados: null,
        turnosGuardados: new Map() // Mapa persistente para turnos: fecha -> {turno, inicioManual, finManual}
    });
    return true;
  }

  abrirModalEmpleado() {
    // Pre-rellena las fechas en el modal con las del formulario principal
    const fechaInicioGeneral = document.getElementById('fecha-inicio').value;
    const fechaFinGeneral = document.getElementById('fecha-fin').value;
    const salarioGeneral = document.getElementById('salario-mensual').value;

    document.getElementById('modal-fecha-inicio').value = fechaInicioGeneral;
    document.getElementById('modal-fecha-fin').value = fechaFinGeneral;
    document.getElementById('modal-salario').value = salarioGeneral;

    // Actualizar título del modal con progreso
    const tituloModal = document.querySelector('#modal-agregar-empleado .modal-header h2');
    const progreso = this.empleadosAgregados + 1;
    tituloModal.textContent = this.numeroEmpleadosDefinido > 1
      ? `Agregar empleado (${progreso} de ${this.numeroEmpleadosDefinido})`
      : "Agregar empleado";

    // Muestra el modal
    document.getElementById('modal-agregar-empleado').style.display = 'flex';
    setTimeout(() => document.getElementById('modal-documento').focus(), 50);
  }

  /**
   * Cierra el modal de empleado y lo deja listo para agregar (aunque se haya abierto para editar).
   */
  cerrarModalEmpleado() {
    document.getElementById('modal-agregar-empleado').style.display = 'none';
    this._restablecerModalEmpleado();
  }

  _restablecerModalEmpleado() {
    const tituloModal = document.querySelector('#modal-agregar-empleado .modal-header h2');
    const progreso = this.empleadosAgregados + 1;
    tituloModal.textContent = this.numeroEmpleadosDefinido > 1
      ? `Agregar empleado (${progreso} de ${this.numeroEmpleadosDefinido})`
      : "Agregar empleado";
    const doc = document.getElementById('modal-documento');
    doc.readOnly = false;
    ['modal-documento', 'modal-nombre', 'modal-salario', 'modal-fecha-inicio', 'modal-fecha-fin']
      .forEach((id) => { document.getElementById(id).value = ''; });
    this._mostrarErrorDocumento('');

    // Quitar el listener de "editar" y volver a "agregar"
    const btnConfirmar = document.getElementById('btn-confirmar-agregar-empleado');
    const nuevo = btnConfirmar.cloneNode(true);
    nuevo.textContent = 'Agregar empleado';
    btnConfirmar.parentNode.replaceChild(nuevo, btnConfirmar);
    nuevo.addEventListener('click', () => this.agregarEmpleadoDesdeModal());
  }

  agregarEmpleadoDesdeModal() {
    const documentoBruto = document.getElementById('modal-documento').value;
    const documento = this.normalizarDocumento(documentoBruto);
    const nombre = document.getElementById('modal-nombre').value.trim();
    const salarioStr = document.getElementById('modal-salario').value.replace(/\D/g, '');
    const salario = parseFloat(salarioStr) || 0;
    const fechaInicio = document.getElementById('modal-fecha-inicio').value;
    const fechaFin = document.getElementById('modal-fecha-fin').value;

    if (!this.esDocumentoValido(documentoBruto.trim())) {
        this._mostrarErrorDocumento(documentoBruto.trim()
          ? 'El documento solo puede contener números.'
          : 'El documento es obligatorio.');
        document.getElementById('modal-documento').focus();
        return;
    }

    if (!documento || !nombre || !salario || !fechaInicio || !fechaFin) {
        alert('Todos los campos son obligatorios.');
        return;
    }

    if (salario < this.salarioMinimo() && !confirm(`El salario ($ ${this._formatoPesos(salario)}) es menor al salario mínimo ($ ${this._formatoPesos(this.salarioMinimo())}). ¿Desea guardarlo así?`)) {
        document.getElementById('modal-salario').focus();
        return;
    }

    if (fechaInicio > fechaFin) {
        alert('La fecha de inicio del empleado debe ser anterior o igual a la fecha de fin.');
        return;
    }

    // Conservar lo que ya está programado en pantalla antes de redibujar
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));

    if (this.agregarEmpleado(documento, nombre, salario, fechaInicio, fechaFin)) {
        this.empleadosAgregados++;
        const guardarEnMaestro = document.getElementById('modal-guardar-maestro');
        if (guardarEnMaestro?.checked && typeof this.guardarEmpleadoMaestro === "function") {
          const previo = this.buscarEnMaestro(documento);
          this.guardarEmpleadoMaestro({ documento, nombre, salario, cargo: previo?.cargo || "" });
          this._actualizarListaSugerencias();
        }
        const ayuda = document.getElementById('ayuda-maestro');
        if (ayuda) ayuda.textContent = '';
        this._mostrarErrorDocumento('');
        this.mostrarFormularioTurnos(); // Redibuja toda la sección
        this.guardarEstadoProgramacion();
        document.getElementById('modal-agregar-empleado').style.display = 'none';
        // Limpiar modal
        document.getElementById('modal-documento').value = '';
        document.getElementById('modal-nombre').value = '';
        document.getElementById('modal-salario').value = '';
        document.getElementById('modal-fecha-inicio').value = '';
        document.getElementById('modal-fecha-fin').value = '';

        // Si no hemos completado el número definido, abrir modal nuevamente
        if (this.empleadosAgregados < this.numeroEmpleadosDefinido) {
            setTimeout(() => this.abrirModalEmpleado(), 100);
        } else {
            // Si completamos el número definido, permitir agregar más manualmente
            // El botón "Agregar Empleado" seguirá funcionando normalmente
        }
    }
  }

  abrirModalEditarEmpleado(documento) {
    const empleado = this.empleados.get(documento);
    if (!empleado) return;

    const tituloModal = document.querySelector('#modal-agregar-empleado .modal-header h2');
    tituloModal.textContent = "Editar empleado";

    document.getElementById('modal-documento').value = empleado.documento;
    document.getElementById('modal-documento').readOnly = true; // Prevent editing the document
    document.getElementById('modal-nombre').value = empleado.nombre;
    document.getElementById('modal-salario').value = new Intl.NumberFormat('es-CO').format(empleado.salario);
    document.getElementById('modal-fecha-inicio').value = empleado.fechaInicio;
    document.getElementById('modal-fecha-fin').value = empleado.fechaFin;

    const btnConfirmar = document.getElementById('btn-confirmar-agregar-empleado');
    btnConfirmar.textContent = 'Guardar cambios';

    // Clone and replace the button to remove old event listeners
    const newBtnConfirmar = btnConfirmar.cloneNode(true);
    btnConfirmar.parentNode.replaceChild(newBtnConfirmar, btnConfirmar);

    newBtnConfirmar.addEventListener('click', () => this.actualizarEmpleadoDesdeModal(documento));


    document.getElementById('modal-agregar-empleado').style.display = 'flex';
  }

  /**
   * Actualiza un empleado desde el modal de edición
   * CORREGIDO: NO borra los turnos preguardados al cambiar el período
   * La edición solo ajusta el rango visible, no reinicia los datos
   */
  actualizarEmpleadoDesdeModal(documento) {
    const empleado = this.empleados.get(documento);
    if (!empleado) return;

    const nombre = document.getElementById('modal-nombre').value.trim();
    const salarioStr = document.getElementById('modal-salario').value.replace(/\D/g, '');
    const salario = parseFloat(salarioStr) || 0;
    const fechaInicio = document.getElementById('modal-fecha-inicio').value;
    const fechaFin = document.getElementById('modal-fecha-fin').value;

    if (!nombre || !salario || !fechaInicio || !fechaFin) {
        alert('Todos los campos son obligatorios.');
        return;
    }

    if (salario < this.salarioMinimo() && !confirm(`El salario ($ ${this._formatoPesos(salario)}) es menor al salario mínimo ($ ${this._formatoPesos(this.salarioMinimo())}). ¿Desea guardarlo así?`)) {
        document.getElementById('modal-salario').focus();
        return;
    }

    if (fechaInicio > fechaFin) {
        alert('La fecha de inicio del empleado debe ser anterior o igual a la fecha de fin.');
        return;
    }

    // CRÍTICO: conservar todo lo programado (incluido lo que está en pantalla sin pre-guardar)
    // antes de regenerar las semanas
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    const turnosGuardadosBackup = new Map(empleado.turnosGuardados);

    // Actualizar datos básicos del empleado
    empleado.nombre = nombre;
    empleado.salario = salario;
    empleado.fechaInicio = fechaInicio;
    empleado.fechaFin = fechaFin;

    // Regenerar las semanas con el nuevo período
    const inicio = new Date(`${fechaInicio}T00:00:00`);
    const fin = new Date(`${fechaFin}T00:00:00`);
    empleado.semanas = this.generarSemanas(inicio, fin);

    // CRÍTICO: Restaurar los turnos guardados
    // Los turnos persistentes se mantienen intactos
    empleado.turnosGuardados = turnosGuardadosBackup;

    // Mantener el estado de pre-guardado si tenía turnos
    if (turnosGuardadosBackup.size > 0) {
      empleado.preGuardado = true;
    }

    this.mostrarFormularioTurnos(); // Redraw the entire section
    this.guardarEstadoProgramacion();
    document.getElementById('modal-agregar-empleado').style.display = 'none';

    // Restore the modal to its original state for adding new employees
    this._restablecerModalEmpleado();

    this.mostrarNotificacion(`Empleado ${empleado.nombre} actualizado exitosamente. Los turnos existentes se han preservado.`, "success");
  }

  /**
   * Muestra el formulario de turnos para todas las semanas
   */
  mostrarFormularioTurnos() {
    const contenedor = document.getElementById("contenedor-semanas");
    contenedor.innerHTML = ""; // Limpia el contenedor antes de dibujar.

    if (this.empleados.size === 0) {
        document.getElementById("info-periodo").innerHTML = `<p>No hay empleados para programar.</p>`;
        return;
    }

    // Información general del período (basado en el primer empleado)
    const primerEmpleado = this.empleados.values().next().value;
    if (primerEmpleado && primerEmpleado.semanas.length > 0) {
        const fechaInicioGeneral = document.getElementById("fecha-inicio").value;
        const fechaFinGeneral = document.getElementById("fecha-fin").value;
        document.getElementById("info-periodo").innerHTML = `
            <p><strong>Período General:</strong> ${new Date(fechaInicioGeneral + 'T00:00:00').toLocaleDateString('es-ES')} - ${new Date(fechaFinGeneral + 'T00:00:00').toLocaleDateString('es-ES')}</p>
            <p><strong>Total de empleados:</strong> ${this.empleados.size}</p>
        `;
    } else {
        document.getElementById("info-periodo").innerHTML = '';
    }

    // Mostrar lista de empleados
    this.mostrarListaEmpleados();

    const dynamicCodes = Object.keys(this.configuracion.turnosDinamicos || {})
      .filter((codigo) => this.tiposTurno[codigo]);

    const fixedBeforeSpecial = ["C", "M"].filter((codigo) => this.tiposTurno[codigo]);

    const specialCodes = Object.keys(this.configuracion.tiposTurnoEspeciales || {})
      .filter((codigo) => this.tiposTurno[codigo]);

    const remainingCodes = Object.keys(this.tiposTurno)
      .filter((codigo) => !dynamicCodes.includes(codigo) && !fixedBeforeSpecial.includes(codigo) && !specialCodes.includes(codigo));

    const orderedCodes = [
      ...dynamicCodes,
      ...fixedBeforeSpecial,
      ...remainingCodes,
      ...specialCodes,
    ];

    const opcionesTurno = orderedCodes
      .map((codigo) => {
        const tipo = this.tiposTurno[codigo];
        const color = tipo.color || (this.configuracion.turnosDinamicos && this.configuracion.turnosDinamicos[codigo] && this.configuracion.turnosDinamicos[codigo].color) || "#9e9e9e";
        const texto = `${codigo} - ${this.formatearNombreYHorarioTexto(codigo)}`.trim();
        const selectedAttr = codigo === 'C' ? ' selected' : '';
        const grupo = this.configuracion.tiposTurnoEspeciales?.[codigo] ? 'concepto' : 'turno';
        return `<option value="${codigo}" data-color="${color}" data-grupo="${grupo}"${selectedAttr}>${texto}</option>`;
      })
      .join("");

    // Itera sobre cada semana para crear su bloque HTML.
    this.empleados.forEach(empleado => {
        const seccionEmpleado = document.createElement('div');
        seccionEmpleado.className = 'empleado-seccion';
        seccionEmpleado.id = `seccion-empleado-${empleado.documento}`;

        seccionEmpleado.innerHTML = `
            <div class="empleado-header">
                <h3>${empleado.nombre} (${empleado.documento})</h3>
                <span class="toggle-icon">▼</span>
            </div>
            <div class="empleado-body"></div>
        `;
        contenedor.appendChild(seccionEmpleado);

        const bodyEmpleado = seccionEmpleado.querySelector('.empleado-body');

        empleado.semanas.forEach((semana) => {
            const divSemana = document.createElement("div");
            divSemana.className = "semana-container";
            const inicioSemana = semana.dias[0].fecha.toLocaleDateString("es-ES");
            const finSemana = semana.dias[semana.dias.length - 1].fecha.toLocaleDateString("es-ES");
            divSemana.innerHTML = `
        <h4>Semana ${semana.numero} (${inicioSemana} - ${finSemana})</h4>
        <div class="dias-semana">
          ${semana.dias
            // Itera sobre cada día de la semana para crear su tarjeta.
            .map(
              (dia, index) => `
            <div class="dia-turno ${!dia.enRango ? "fuera-rango" : ""} ${
                dia.esFestivo ? "festivo" : ""
              }"${dia.esFestivo
                ? ` data-etiqueta="${index === 0 ? "Domingo" : "Festivo"}" title="${
                    index === 0 ? "Domingo" : `Festivo: ${this._escaparHTML(this.nombreFestivo(dia.fecha) || "")}`
                  }"`
                : ""}>
              <label>${dia.nombreDia}<br><small>${dia.fecha.toLocaleDateString(
                "es-ES"
              )}</small></label>
              <div class="selector-wrapper">
                <span class="select-indicator" aria-hidden></span>
                <select class="selector-turno" data-empleado="${empleado.documento}" data-semana="${
                semana.numero
              }" data-dia="${index}" data-fuera-rango="${!dia.enRango}">${opcionesTurno}</select>
              </div>
              <div class="manual-time-inputs" id="manual-time-${empleado.documento}-${
                semana.numero
              }-${index}">
                <input type="time" class="manual-inicio" value="${dia.inicioManual || '07:00'}">
                <input type="time" class="manual-fin" value="${dia.finManual || '19:00'}">
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      `; // Fin innerHTML de divSemana
            bodyEmpleado.appendChild(divSemana);
        }); // Fin forEach semana

        // Acciones individuales: pre-guardar y ver resultados solo de este empleado
        const acciones = document.createElement("div");
        acciones.className = "empleado-acciones";
        acciones.innerHTML = `
            <span class="estado-guardado" id="estado-guardado-${empleado.documento}"></span>
            <div class="empleado-acciones-botones">
                <button type="button" class="btn-copiar-turnos" data-copiar-turnos="${this._escaparHTML(empleado.documento)}">Copiar turnos de…</button>
                <button type="button" class="btn-pre-guardar-individual">Pre-guardar</button>
                <button type="button" class="btn-ver-resultados-individual">Ver resultados de ${this._escaparHTML(empleado.nombre)}</button>
            </div>
        `;
        acciones.querySelector(".btn-pre-guardar-individual")
          .addEventListener("click", () => this.preGuardarTurnosEmpleado(empleado.documento));
        acciones.querySelector(".btn-ver-resultados-individual")
          .addEventListener("click", () => this.verResultadosEmpleado(empleado.documento));
        bodyEmpleado.appendChild(acciones);

        // Evento para colapsar/expandir
        const header = seccionEmpleado.querySelector('.empleado-header');
        header.addEventListener('click', () => {
            header.classList.toggle('collapsed');
            bodyEmpleado.classList.toggle('collapsed');
        });

    });



    // Asigna eventos a los nuevos selectores de turno creados.
    document.querySelectorAll(".selector-turno").forEach((selector) => {
      this.gestionarVisibilidadManual(selector);
      selector.addEventListener("change", (e) =>
        this.gestionarVisibilidadManual(e.target)
      );
    });

    // Inicializar reemplazo visual personalizado para selects (lista coloreada)
    this.inicializarCustomSelects();

    // Restaurar en pantalla lo guardado (todos los días de la semana, también los fuera de rango)
    this.empleados.forEach(empleado => {
      empleado.semanas.forEach((semana) => {
        semana.dias.forEach((dia, index) => {
          const fechaKey = this._fechaKey(dia.fecha);
          const turnoGuardado = empleado.turnosGuardados.get(fechaKey);
          const selector = document.querySelector(
            `[data-empleado="${empleado.documento}"][data-semana="${semana.numero}"][data-dia="${index}"]`
          );
          // Un turno que ya no existe (p. ej. eliminado) no se restaura
          if (selector && turnoGuardado && this.tiposTurno[turnoGuardado.turno]) {
            if (turnoGuardado.turno === 'M') {
              const manualInputs = document.querySelector(
                `#manual-time-${empleado.documento}-${semana.numero}-${index}`
              );
              if (manualInputs) {
                manualInputs.querySelector('.manual-inicio').value = turnoGuardado.inicioManual || '07:00';
                manualInputs.querySelector('.manual-fin').value = turnoGuardado.finManual || '19:00';
              }
            }
            selector.value = turnoGuardado.turno;
            // Notificar cambio para que tanto estilos como el selector visual se actualicen
            selector.dispatchEvent(new CustomEvent('change', { detail: { restauracion: true } }));
            this.gestionarVisibilidadManual(selector);
          }
        });
      });
      this._actualizarEstadoGuardado(empleado);
    });
  }
  // Muestra u oculta los campos de hora para el turno "Manual".
  gestionarVisibilidadManual(selector) {
    this.actualizarEstiloSelector(selector);
    const diaContainer = selector.closest(".dia-turno");
    const manualInputs = diaContainer.querySelector(".manual-time-inputs");
    manualInputs.style.display = selector.value === "M" ? "flex" : "none";
  }

  /**
   * Muestra la lista de empleados con indicadores de estado
   */
  mostrarListaEmpleados() {
    const contenedorLista = document.getElementById("lista-empleados");
    if (!contenedorLista) return;

    contenedorLista.innerHTML = this.empleados.size
      ? `<div class="emp-fila emp-fila-encabezado" aria-hidden="true">
           <span>Empleado</span><span>Período</span><span>Estado</span><span class="emp-col-acciones">Acciones</span>
         </div>`
      : `<p class="emp-vacio">Aún no hay empleados. Use “Agregar empleado”.</p>`;

    this.empleados.forEach(empleado => {
      const itemEmpleado = document.createElement("div");
      itemEmpleado.className = "item-empleado";
      itemEmpleado.dataset.documento = empleado.documento;

      // Verificar si el empleado tiene turnos asignados o pre-guardados
      const tieneTurnos = empleado.semanas.some(semana =>
        semana.dias.some(dia => {
          if (!dia.enRango) return false;
          const selector = document.querySelector(
            `[data-empleado="${empleado.documento}"][data-semana="${semana.numero}"][data-dia="${dia.fecha.getDay()}"]`
          );
          return selector && selector.value !== "";
        })
      );

      const preGuardado = empleado.preGuardado || false;

      if (preGuardado && !empleado.cambiosSinGuardar) {
        itemEmpleado.classList.add("empleado-pre-guardado");
      } else {
        itemEmpleado.classList.add(tieneTurnos ? "empleado-con-turnos" : "empleado-sin-turnos");
      }

      const [estado, claseEstado] = empleado.cambiosSinGuardar
        ? ["Cambios sin guardar", "estado-pendiente"]
        : (preGuardado ? ["Guardado", "estado-ok"] : (tieneTurnos ? ["Turnos asignados", "estado-info"] : ["Sin turnos", "estado-neutro"]));
      const formato = (f) => this._fechaCorta(new Date(`${f}T00:00:00`));

      itemEmpleado.classList.add("emp-fila", `emp-${claseEstado}`);
      itemEmpleado.innerHTML = `
        <div class="emp-col-nombre">
          <span class="emp-identidad">
            <span class="empleado-nombre">${this._escaparHTML(empleado.nombre)}</span>
            <span class="empleado-documento">Doc. ${empleado.documento}</span>
          </span>
        </div>
        <span class="empleado-fechas">${formato(empleado.fechaInicio)} – ${formato(empleado.fechaFin)}</span>
        <span class="estado-turnos"><span class="estado-pill ${claseEstado}">${estado}</span></span>
        <div class="emp-col-acciones">
          <button class="btn-accion btn-ver-resultados-lista" data-documento="${empleado.documento}">Resultados</button>
          <button class="btn-accion btn-editar-empleado" data-documento="${empleado.documento}">Editar</button>
          <button class="btn-accion btn-accion-peligro btn-eliminar-empleado" data-documento="${empleado.documento}">Eliminar</button>
        </div>
      `;

      contenedorLista.appendChild(itemEmpleado);

      itemEmpleado.querySelector('.btn-editar-empleado').addEventListener('click', (e) => {
        const documento = e.currentTarget.dataset.documento;
        this.abrirModalEditarEmpleado(documento);
      });
      itemEmpleado.querySelector('.btn-ver-resultados-lista').addEventListener('click', (e) => {
        this.verResultadosEmpleado(e.currentTarget.dataset.documento);
      });
      itemEmpleado.querySelector('.btn-eliminar-empleado').addEventListener('click', (e) => {
        this.eliminarEmpleado(e.currentTarget.dataset.documento);
      });
    });
  }

  /**
   * Pre-guarda los turnos actuales para un empleado específico
   */
  preGuardarTurnosEmpleado(documentoEmpleado, { silencioso = false } = {}) {
    const empleado = this.empleados.get(documentoEmpleado);
    if (!empleado) return false;

    this._sincronizarTurnosDesdeDOM(empleado);
    empleado.preGuardado = true;
    empleado.cambiosSinGuardar = false;
    empleado.guardadoEn = new Date().toISOString();

    const ok = this.guardarEstadoProgramacion();
    this.mostrarListaEmpleados(); // Actualizar la lista después de pre-guardar
    this._actualizarEstadoGuardado(empleado);
    if (!silencioso) {
      this.mostrarNotificacion(
        ok
          ? `Turnos pre-guardados para ${empleado.nombre}`
          : `No se pudo guardar en el navegador. Los turnos de ${empleado.nombre} solo quedan en esta sesión.`,
        ok ? "success" : "info"
      );
    }
    return ok;
  }

  /**
   * Copia a `turnosGuardados` lo que está en pantalla para TODOS los días de las semanas
   * del empleado (incluidos los días fuera de rango, que cuentan para el tope semanal).
   */
  _sincronizarTurnosDesdeDOM(empleado) {
    if (typeof document === "undefined" || !document.querySelector) return;
    empleado.semanas.forEach((semana) => {
      semana.dias.forEach((dia, index) => {
        const selector = document.querySelector(
          `[data-empleado="${empleado.documento}"][data-semana="${semana.numero}"][data-dia="${index}"]`
        );
        if (!selector || !selector.value) return;
        const turnoData = { turno: selector.value };
        if (selector.value === "M") {
          const horario = this._obtenerHorarioManual(empleado, semana.numero, index, null);
          if (horario) {
            turnoData.inicioManual = horario.inicio;
            turnoData.finManual = horario.fin;
          }
        }
        empleado.turnosGuardados.set(this._fechaKey(dia.fecha), turnoData);
      });
    });
  }

  _marcarCambiosSinGuardar(documento) {
    const empleado = this.empleados.get(documento);
    if (!empleado) return;
    const yaMarcado = empleado.cambiosSinGuardar;
    empleado.cambiosSinGuardar = true;
    this._actualizarEstadoGuardado(empleado);
    if (!yaMarcado) this.mostrarListaEmpleados();
  }

  _actualizarEstadoGuardado(empleado) {
    if (typeof document === "undefined") return;
    const el = document.getElementById(`estado-guardado-${empleado.documento}`);
    if (!el) return;
    if (empleado.cambiosSinGuardar) {
      el.className = "estado-guardado estado-pendiente";
      el.textContent = "● Cambios sin guardar";
    } else if (empleado.preGuardado) {
      const hora = empleado.guardadoEn
        ? new Date(empleado.guardadoEn).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })
        : "";
      el.className = "estado-guardado estado-ok";
      el.textContent = `Guardado${hora ? ` (${hora})` : ""}`;
    } else {
      el.className = "estado-guardado";
      el.textContent = "Sin guardar";
    }
  }

  /**
   * Elimina un empleado de la programación (y de lo guardado en el navegador).
   */
  eliminarEmpleado(documento, { confirmar = true } = {}) {
    const empleado = this.empleados.get(documento);
    if (!empleado) return false;
    if (confirmar && !confirm(`¿Eliminar a ${empleado.nombre} (${documento}) y toda su programación?`)) return false;
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    this.empleados.delete(documento);
    if (this.filtroResultados) this.filtroResultados = this.filtroResultados.filter((d) => d !== documento);
    this.empleadosAgregados = this.empleados.size;
    this.mostrarFormularioTurnos();
    this.guardarEstadoProgramacion();
    this.mostrarNotificacion(`Empleado ${empleado.nombre} eliminado.`, "success");
    return true;
  }

  /**
   * Pre-guarda y muestra los resultados exclusivamente de un empleado.
   */
  verResultadosEmpleado(documento) {
    if (!this.empleados.has(documento)) return;
    this.preGuardarTurnosEmpleado(documento, { silencioso: true });
    this.calcularTurnos([documento]);
  }

  _escaparHTML(texto) {
    return String(texto ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ─── Persistencia de la programación (localStorage) ────────────────────────

  actualizarEstiloSelector(selector) {
    // Aplica estilos inline basados en la configuración del turno (color, contraste, borde)
    const codigo = selector.value;
    // Preferir color declarado en el <option> (data-color) si existe, útil para opciones generadas dinámicamente
    const opt = selector.selectedOptions && selector.selectedOptions[0];
    let estilos = null;
    if (opt && opt.dataset && opt.dataset.color) {
      estilos = this.calcularEstilosDeColor(opt.dataset.color);
    } else {
      estilos = this.obtenerColorTurno(codigo);
    }
    selector.className = "selector-turno";
    // Limpiar estilos previos
    selector.style.background = "";
    selector.style.color = "";
    selector.style.borderColor = "";
    if (estilos) {
      selector.style.background = estilos.bg;
      selector.style.color = estilos.text;
      selector.style.borderColor = estilos.border;
    }
    // Pintar el indicador dentro del wrapper si existe
    try {
      const wrapper = selector.closest('.selector-wrapper');
      if (wrapper) {
        const indicator = wrapper.querySelector('.select-indicator');
        if (indicator) {
          indicator.style.background = estilos ? estilos.bg : '';
          indicator.style.border = estilos ? `1px solid ${estilos.border}` : '';
        }
      }
    } catch (e) {}
    // Aplicar estilo al contenedor del día para que el turno asignado se vea como una tarjeta
    try {
      const diaContainer = selector.closest('.dia-turno');
      if (diaContainer) {
        if (selector.value && selector.value !== '') {
          diaContainer.style.background = estilos ? estilos.bg : '';
          diaContainer.style.color = estilos ? estilos.text : '';
          this._aplicarBordeDia(diaContainer, estilos);
        } else {
          // Restaurar estilos por defecto
          diaContainer.style.background = '';
          diaContainer.style.color = '';
          diaContainer.style.border = '';
          diaContainer.style.boxShadow = '';
        }
      }
    } catch (e) {
      // No bloquear si no existe el DOM en modo headless
    }
  }

  /**
   * Calcula las horas de un turno específico con lógica mejorada
   */
  calcularTurnos(documentos = null) {
    if (this.empleados.size === 0) {
      alert("Primero debe generar el período de trabajo");
      return;
    }

    const seleccion = Array.isArray(documentos) && documentos.length
      ? documentos.filter((doc) => this.empleados.has(doc))
      : null;
    this.filtroResultados = seleccion;

    this._empleadosEnResultados().forEach((empleado) => {
      // Lo que está en pantalla queda guardado: el cálculo y la persistencia usan los mismos datos
      this._sincronizarTurnosDesdeDOM(empleado);
      empleado.resultados = this._calcularResultadosEmpleado(empleado);
    });
    this.guardarEstadoProgramacion();

    this.mostrarResultados();
    this.navegarA("seccion-resultados");
  }

  /**
   * Empleados visibles en resultados/exportación: todos, o solo los del filtro individual.
   */
  _empleadosEnResultados() {
    const todos = Array.from(this.empleados.values());
    if (!this.filtroResultados || !this.filtroResultados.length) return todos;
    return todos.filter((emp) => this.filtroResultados.includes(emp.documento));
  }

  limpiarTodo() {
    const hayDatos = this.empleados.size > 0 || this.leerEstadoProgramacion();
    if (hayDatos && !confirm("¿Borrar todos los empleados y la programación guardada? Esta acción no se puede deshacer.")) {
      return;
    }
    this.borrarEstadoProgramacion();
    this._ocultarAvisoProgramacionGuardada();
    this.filtroResultados = null;
    const nombreEmpleadoInput = document.getElementById("nombre-empleado");
    const documentoEmpleadoInput = document.getElementById("documento-empleado");
    const salarioInput = document.getElementById("salario-mensual");

    if (nombreEmpleadoInput) nombreEmpleadoInput.value = "";
    if (documentoEmpleadoInput) documentoEmpleadoInput.value = "";
    if (salarioInput) salarioInput.value = this._formatoPesos(this.salarioMinimo());

    this.empleados.clear();

    const contenedorSemanas = document.getElementById("contenedor-semanas");
    if (contenedorSemanas) contenedorSemanas.innerHTML = "";

    this.configurarFechasActuales(); // Restablece las fechas por defecto.
    this.navegarA("seccion-configuracion"); // Vuelve a la primera pantalla.
  }

  /**
   * Exporta a Excel exactamente los resultados calculados en pantalla
   * (todos los empleados, o solo el del resultado individual).
   */

  /**
   * Agrega a esta clase los métodos (y propiedades estáticas) de un módulo de
   * archivos/modulos/. Así el código queda separado por tema sin cambiar su uso.
   */
  static incorporar(Modulo) {
    Object.getOwnPropertyNames(Modulo.prototype).forEach((nombre) => {
      if (nombre !== "constructor") Object.defineProperty(this.prototype, nombre, Object.getOwnPropertyDescriptor(Modulo.prototype, nombre));
    });
    Object.getOwnPropertyNames(Modulo).forEach((nombre) => {
      if (!["length", "name", "prototype"].includes(nombre)) Object.defineProperty(this, nombre, Object.getOwnPropertyDescriptor(Modulo, nombre));
    });
  }
}

// Colores de fábrica de los conceptos base (editables en Configuración del sistema)
SistemaTurnosMejorado.COLORES_CONCEPTOS_FIJOS = Object.freeze({
  I: "#1E88E5",  // Incapacidad: azul
  SC: "#9E9E9E", // Sin contrato: gris
  PR: "#9CCC65", // Permiso remunerado: verde claro
  A: "#E53935",  // Ausencia: rojo
  V: "#2E7D32",  // Vacaciones: verde
});

// Colores por defecto de los turnos base (editables por el usuario)
SistemaTurnosMejorado.COLORES_TURNOS_BASE = Object.freeze({
  D: "#FDE68A",   // Día: amarillo claro
  N: "#3B82F6",   // Noche: azul
  "24T": "#8B5CF6", // 24 Horas: violeta
});

// Turnos base que no se pueden eliminar ni desactivar
SistemaTurnosMejorado.TURNOS_PROTEGIDOS = Object.freeze(["D", "N", "24T"]);

// Contraseña del módulo de configuración (solo frontend: no es seguridad real)
SistemaTurnosMejorado.CLAVE_CONFIGURACION = "Alejostone";

// Exponer la clase en `window` para entornos donde el scope no la establece automáticamente (tests, runners)
if (typeof window !== 'undefined') {
  window.SistemaTurnosMejorado = window.SistemaTurnosMejorado || SistemaTurnosMejorado;
}

// Auto-instanciar solo cuando la página parece ser la UI principal (evitar fallos en test runner)
document.addEventListener("DOMContentLoaded", () => {
  const hasUI = document.getElementById('seccion-configuracion') || document.getElementById('contenedor-semanas') || document.getElementById('app');
  if (hasUI) {
    try {
      // Instancia accesible para soporte y pruebas de extremo a extremo
      window.sistemaTurnos = new SistemaTurnosMejorado();
    } catch (e) {
      console.error('No se pudo inicializar la aplicación automáticamente:', e);
    }
  }
});

// Exportar la clase para entornos Node (tests automatizados)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SistemaTurnosMejorado;
  // En Node (pruebas) se cargan aquí los módulos; en el navegador los carga INICIO_TURNOS.html
  ["festivos", "motor", "vigencias", "config_sistema", "resultados", "persistencia", "excel", "empleados", "historial", "respaldo"].forEach((m) => require(`./modulos/${m}.js`));
}
