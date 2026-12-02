/**
 * Control de Turnos — Motor de cálculo: alimentación, conceptos de nómina, tope semanal, clasificación de horas, resúmenes y liquidación.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class MotorDeCalculo {
  _toMinutes(time) {
    const [h, m] = String(time || "00:00").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  _duracionRangoMinutos(inicioStr, finStr) {
    const inicio = this._toMinutes(inicioStr);
    let fin = this._toMinutes(finStr);
    if (fin <= inicio) fin += 24 * 60;
    return Math.max(0, fin - inicio);
  }

  _obtenerMinutosAlimentacion(confAlm) {
    if (!confAlm || confAlm.tipo === "sin-almuerzo") return 0;
    if (confAlm.tipo === "predefinido") {
      return Math.max(0, Math.round((confAlm.tiempoEnHoras || 0) * 60));
    }
    if (confAlm.tipo === "personalizado") {
      if (!confAlm.inicio || !confAlm.fin) return 0;
      return this._duracionRangoMinutos(confAlm.inicio, confAlm.fin);
    }
    return 0;
  }

  _normalizarVentanas(ventanas, min, max) {
    const clipped = (ventanas || [])
      .map((w) => ({
        start: Math.max(min, Number(w.start)),
        end: Math.min(max, Number(w.end)),
      }))
      .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start)
      .sort((a, b) => a.start - b.start);

    if (clipped.length <= 1) return clipped;

    const merged = [clipped[0]];
    for (let i = 1; i < clipped.length; i++) {
      const last = merged[merged.length - 1];
      const current = clipped[i];
      if (current.start <= last.end) {
        last.end = Math.max(last.end, current.end);
      } else {
        merged.push(current);
      }
    }
    return merged;
  }

  _obtenerContextoAlimentacionTurno(inicioTurnoStr, finTurnoStr, confAlm, es24h = false) {
    const inicioProgramado = this._toMinutes(inicioTurnoStr);
    let finProgramado = this._toMinutes(finTurnoStr);
    if (finProgramado <= inicioProgramado) finProgramado += 24 * 60;

    const duracionTurno = Math.max(0, finProgramado - inicioProgramado);
    const minutosAlimentacion = Math.min(
      this._obtenerMinutosAlimentacion(confAlm),
      duracionTurno
    );

    const inicioEfectivo = inicioProgramado + minutosAlimentacion;
    const ventanasNoLaboradas = [];

    // Mantiene la regla especial histórica para 24H:
    // una segunda pausa con la misma duración, 12 horas después del inicio programado.
    if (es24h && minutosAlimentacion > 0) {
      const segundaInicio = inicioProgramado + 12 * 60;
      ventanasNoLaboradas.push({
        start: segundaInicio,
        end: segundaInicio + minutosAlimentacion,
      });
    }

    const ventanas = this._normalizarVentanas(
      ventanasNoLaboradas,
      inicioEfectivo,
      finProgramado
    );

    return {
      inicioProgramado,
      finProgramado,
      inicioEfectivo,
      ventanasNoLaboradas: ventanas,
    };
  }

  /**
   * Cuenta minutos efectivos dentro del turno excluyendo alimentación.
   */
  contarMinutosEfectivos(inicioTurnoStr, finTurnoStr, confAlm, es24h) {
    const ctx = this._obtenerContextoAlimentacionTurno(
      inicioTurnoStr,
      finTurnoStr,
      confAlm,
      es24h
    );
    if (ctx.inicioEfectivo >= ctx.finProgramado) return 0;

    let minutosLaborados = ctx.finProgramado - ctx.inicioEfectivo;
    for (const w of ctx.ventanasNoLaboradas) {
      minutosLaborados -= w.end - w.start;
    }
    return Math.max(0, minutosLaborados);
  }

  _completarConceptosBase(config) {
    const esp = config && config.tiposTurnoEspeciales;
    if (!esp) return false;
    let cambio = false;
    Object.entries(esp).forEach(([codigo, tipo]) => {
      if (!tipo || typeof tipo !== "object") return;
      if (!/^#[0-9a-fA-F]{6}$/.test(tipo.color || "")) {
        tipo.color = SistemaTurnosMejorado.COLORES_CONCEPTOS_FIJOS[codigo] || "#7E57C2";
        cambio = true;
      }
      if (!SistemaTurnosMejorado.VALORES_EFECTO.includes(tipo.comportamiento)) {
        tipo.comportamiento = this._efectoInicialConcepto(codigo, tipo);
        cambio = true;
      }
      if (typeof tipo.informarExcel !== "boolean") {
        tipo.informarExcel = SistemaTurnosMejorado.EFECTOS_CONCEPTOS_BASE[codigo]?.informarExcel
          ?? ["incapacidad", "vacaciones"].includes(this._categoriaPorTexto(codigo, tipo));
        cambio = true;
      }
    });
    return cambio;
  }

  /**
   * Efecto de un concepto que aún no lo tiene guardado: el de fábrica para los base,
   * la traducción del efecto anterior o, en último caso, una deducción por el nombre.
   */
  _efectoInicialConcepto(codigo, tipo) {
    const base = SistemaTurnosMejorado.EFECTOS_CONCEPTOS_BASE[codigo];
    if (base) return base.comportamiento;
    const anterior = { suma_tope: "jornada", cubre_deuda: "jornada", resta: "ninguno", reduce_tope: "reduce_tope", ninguno: "ninguno" }[tipo?.comportamiento];
    if (anterior) return anterior;
    const texto = `${this._normalizarTexto(tipo?.nombre)} ${this._normalizarTexto(tipo?.descripcion)}`;
    if (texto.includes("sincontrato")) return "reduce_tope";
    if (texto.includes("incapac") || texto.includes("vacacion")) return "jornada";
    if (texto.includes("permiso") && texto.includes("remuner") && !texto.includes("noremuner")) return "jornada";
    return "ninguno";
  }

  _categoriaPorTexto(codigo, tipo) {
    const codigoNorm = this._normalizarTexto(codigo);
    const texto = `${this._normalizarTexto(tipo?.nombre)} ${this._normalizarTexto(tipo?.descripcion)}`;
    if (codigoNorm === "i" || texto.includes("incapac")) return "incapacidad";
    if (codigoNorm === "v" || texto.includes("vacacion")) return "vacaciones";
    if (codigoNorm === "pr" || (texto.includes("permiso") && texto.includes("remuner") && !texto.includes("noremuner"))) return "permiso";
    return null;
  }

  _describirReglaConcepto(codigo, efecto = null) {
    const tope = this.horasMaximasSemanalesNormal;
    switch (efecto || this._obtenerComportamientoConceptoEspecial(codigo)) {
      case "jornada":
        return `Cubre la jornada de ${tope} h con sus horas, para que la semana no quede con horas faltantes. No cuenta para extras: las extras salen solo de las horas trabajadas. No aplica en domingo ni festivo.`;
      case "jornada_extras":
        return `Sus horas cuentan hacia las ${tope} h como si se hubieran trabajado: lo trabajado después en la semana se paga como extra. No aplica en domingo ni festivo, ni en semanas sin turnos.`;
      case "reduce_tope":
        return `Baja el tope de ${tope} h en sus horas por cada día de lunes a sábado (semana parcial).`;
      default:
        return "Solo se registra el día. No cuenta para la jornada ni para extras.";
    }
  }

  /** Conceptos base del sistema (no se pueden eliminar). */
  _esConceptoConColorFijo(codigo) {
    return Object.prototype.hasOwnProperty.call(SistemaTurnosMejorado.COLORES_CONCEPTOS_FIJOS, codigo);
  }

  _obtenerComportamientoConceptoEspecial(codigo) {
    const tipoConfig = this.configuracion?.tiposTurnoEspeciales?.[codigo];
    if (!tipoConfig) return "ninguno";
    // El efecto lo elige el usuario en la configuración; los datos viejos se traducen.
    if (SistemaTurnosMejorado.VALORES_EFECTO.includes(tipoConfig.comportamiento)) return tipoConfig.comportamiento;
    return this._efectoInicialConcepto(codigo, tipoConfig);
  }

  /** true si las horas reconocidas del concepto se informan en el Excel y en resultados. */
  _conceptoSeInforma(codigo) {
    const tipo = this.configuracion?.tiposTurnoEspeciales?.[codigo];
    if (!tipo) return false;
    if (typeof tipo.informarExcel === "boolean") return tipo.informarExcel;
    return ["incapacidad", "vacaciones"].includes(this._categoriaPorTexto(codigo, tipo));
  }

  /**
   * Tipo de concepto reconocido para reportes: 'incapacidad', 'vacaciones', 'permiso' o null.
   */
  _obtenerCategoriaConcepto(codigo) {
    const tipoConfig = this.configuracion?.tiposTurnoEspeciales?.[codigo];
    if (!tipoConfig) return null;
    return this._categoriaPorTexto(codigo, tipoConfig);
  }

  /**
   * Retorna { ajusteAcumulador, ajusteTope, horasCubreDeuda, horasReconocidas } para un concepto.
   * - ajusteAcumulador: variación al acumulador de horas para extras (<0 A; I/V no lo cambian)
   * - ajusteTope:       variación al tope semanal (<0 para SC, 0 para el resto)
   * - horasCubreDeuda:  horas justificadas que descuentan la deuda semanal (I/PR/V)
   * - horasReconocidas: horas de I/V que cuentan para la jornada (se informan, no generan extras)
   * @param {string}  codigo  Código del concepto
   * @param {boolean} esDomingo  true si el día es domingo (SC no reduce tope en domingo)
   * @param {object}  [contexto]  { esFestivo, semanaConTurnoReal } para I/V
   */
  _obtenerAjusteConceptoEspecial(codigo, esDomingo = false, contexto = {}) {
    const comportamiento = this._obtenerComportamientoConceptoEspecial(codigo);
    const tipoConfig = this.configuracion?.tiposTurnoEspeciales?.[codigo];
    const horas = tipoConfig ? (parseFloat(tipoConfig.horas) || 0) : 0;
    const esDiaNoHabil = esDomingo || Boolean(contexto.esFestivo);

    switch (comportamiento) {
      case "jornada":
      case "jornada_extras": {
        // Domingo y festivo nunca aportan. Sin turno real en la semana tampoco se informan.
        const cuenta = !esDiaNoHabil && contexto.semanaConTurnoReal !== false;
        return {
          // "jornada y extras": sus horas avanzan el acumulado hacia el tope semanal
          ajusteAcumulador: comportamiento === "jornada_extras" && cuenta ? horas : 0,
          ajusteTope: 0,
          horasCubreDeuda: esDiaNoHabil ? 0 : horas,
          horasReconocidas: cuenta && this._conceptoSeInforma(codigo) ? horas : 0,
        };
      }
      case "reduce_tope":
        return { ajusteAcumulador: 0, ajusteTope: esDomingo ? 0 : -horas, horasCubreDeuda: 0, horasReconocidas: 0 };
      default:
        return { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 };
    }
  }

  /**
   * Turno asignado a un día. Lo que está en pantalla manda; si el selector no existe
   * (por ejemplo al restaurar o en pruebas) se usa lo guardado.
   */
  _obtenerTurnoAsignadoParaDia(empleado, semanaNumero, indexDia, fechaDia) {
    const fechaKey = this._fechaKey(fechaDia);
    const turnoGuardado = empleado.turnosGuardados.get(fechaKey) || null;

    // En modo "solo datos" (períodos cerrados) nunca se lee la pantalla
    const selector = !this._options?.soloDatos && typeof document !== "undefined" && document.querySelector
      ? document.querySelector(
          `[data-empleado="${empleado.documento}"][data-semana="${semanaNumero}"][data-dia="${indexDia}"]`
        )
      : null;
    if (selector && selector.value) {
      const coincide = turnoGuardado && turnoGuardado.turno === selector.value;
      return { turno: selector.value, turnoGuardado: coincide ? turnoGuardado : null };
    }

    if (turnoGuardado && turnoGuardado.turno) {
      return { turno: turnoGuardado.turno, turnoGuardado };
    }
    return { turno: null, turnoGuardado: null };
  }

  static get EFECTOS_CONCEPTO() {
    return [
      { valor: "ninguno", nombre: "No aplica", detalle: "Solo se registra el día." },
      { valor: "jornada", nombre: "Aplica para jornada", detalle: "Cubre la jornada de 42 h. No cuenta para extras." },
      { valor: "jornada_extras", nombre: "Jornada y extras", detalle: "Cuenta hacia las 42 h: lo trabajado después es extra." },
      { valor: "reduce_tope", nombre: "Reduce el tope", detalle: "Baja el tope de 42 h (semana parcial)." },
    ];
  }

  static get VALORES_EFECTO() {
    return ["ninguno", "jornada", "jornada_extras", "reduce_tope"];
  }

  /** Efecto de fábrica de los conceptos base. */
  static get EFECTOS_CONCEPTOS_BASE() {
    return {
      I: { comportamiento: "jornada", informarExcel: true },
      V: { comportamiento: "jornada", informarExcel: true },
      PR: { comportamiento: "jornada", informarExcel: false },
      A: { comportamiento: "ninguno", informarExcel: false },
      SC: { comportamiento: "reduce_tope", informarExcel: false },
    };
  }

  horasMensualesOrdinarias() {
    return (this.horasMaximasSemanalesNormal / 6) * 30;
  }

  /** Salario mínimo de 2026. Solo se usa si la configuración no tiene uno guardado. */
  static get SALARIO_MINIMO_POR_DEFECTO() {
    return 1750905;
  }

  /** Salario mínimo vigente, tomado de la configuración del sistema. */
  salarioMinimo() {
    const valor = Number(this.configuracion?.salarioMinimo);
    return Number.isFinite(valor) && valor > 0 ? valor : SistemaTurnosMejorado.SALARIO_MINIMO_POR_DEFECTO;
  }

  calcularHorasTurno(tipoTurno, fecha, horasAcumuladasParaExtras = 0, horasMaximas, opciones = {}) {
    const resultado = {
      horasOrdinarias: 0,
      horasNocturnas: 0,
      horasFestivas: 0,
      horasNocturnasFestivas: 0,
      extrasOrdinarias: 0,
      extrasNocturnas: 0,
      extrasFestivas: 0,
      extrasNocturnasFestivas: 0,
      totalHoras: 0,
      horasEfectivasParaExtras: 0,
      horasEquivalentesTope: 0,
      horasDeuda: 0,
    };

    const turnoConfig = this.tiposTurno[tipoTurno];
    if (!turnoConfig || turnoConfig.horas === 0) return resultado;

    const esFestivo = this.esFestivo(fecha);
    // Calcular horas del turno asegurando que el descuento de alimentación se aplique
    let horasTurno = turnoConfig.horas;
    try {
      const turnoOrig = this.tiposTurno[tipoTurno] || this.configuracion.turnosDinamicos[tipoTurno];
      const es24h = turnoOrig && turnoOrig.inicio === turnoOrig.fin;
      const descontar = turnoOrig ? (turnoOrig.descontarAlimentacion !== false) : true;
      const confAlm = this.configuracionAlmuerzo || (typeof this.obtenerConfiguracionAlmuerzo === 'function' ? this.obtenerConfiguracionAlmuerzo() : { tipo: 'predefinido', tiempoEnHoras: 0.5 });
      if (turnoOrig && descontar) {
        horasTurno = this.calcularHorasTurnoConAlmuerzo(turnoOrig.inicio, turnoOrig.fin, confAlm, es24h);
      } else if (turnoOrig && !descontar) {
        horasTurno = this.calcularHorasDesdeTiempos(turnoOrig.inicio, turnoOrig.fin, false, 0);
      }
    } catch (e) {
      // En caso de error, fallback a lo que esté guardado
      horasTurno = turnoConfig.horas;
    }

    if (this.configuracion.tiposTurnoEspeciales[tipoTurno]) {
      // Los conceptos especiales NO son horas trabajadas: no generan ordinarias,
      // extras ni recargos. I/PR/V solo informan las horas que cubren la deuda semanal.
      const ajusteEspecial = this._obtenerAjusteConceptoEspecial(tipoTurno, fecha.getDay() === 0);
      resultado.horasEquivalentesTope = ajusteEspecial.horasCubreDeuda || 0;
      return resultado;
    }

    const turnosEfectivos = Object.keys(this.configuracion.turnosDinamicos || {}).concat(["M"]);
    if (turnosEfectivos.includes(tipoTurno)) {
      resultado.horasEfectivasParaExtras = horasTurno;
      resultado.totalHoras = horasTurno;
    }

    const turnoDinamico = this.configuracion.turnosDinamicos[tipoTurno];
    if (turnoDinamico) {
      this._procesarTurnoDetallado(
        resultado,
        fecha,
        horasTurno,
        turnoDinamico.inicio,
        turnoDinamico.fin,
        horasAcumuladasParaExtras,
        horasMaximas,
        turnoDinamico.descontarAlimentacion !== false,
        opciones
      );
    }

    return resultado;
  }

  _distribuirHoras(
    horas,
    esNocturno,
    esFestivo,
    resultado,
    horasAcumuladas,
    horasMaximas
  ) {
    const horasDisponibles = Math.max(0, horasMaximas - horasAcumuladas);
    const horasOrdinarias = Math.min(horas, horasDisponibles);
    const horasExtras = horas - horasOrdinarias;

    if (horasOrdinarias > 0) {
      if (esNocturno && esFestivo)
        resultado.horasNocturnasFestivas += horasOrdinarias;
      else if (esNocturno) resultado.horasNocturnas += horasOrdinarias;
      else if (esFestivo) resultado.horasFestivas += horasOrdinarias;
      else resultado.horasOrdinarias += horasOrdinarias;
    }

    if (horasExtras > 0) {
      if (esNocturno && esFestivo)
        resultado.extrasNocturnasFestivas += horasExtras;
      else if (esNocturno) resultado.extrasNocturnas += horasExtras;
      else if (esFestivo) resultado.extrasFestivas += horasExtras;
      else resultado.extrasOrdinarias += horasExtras;
    }
  }

  /**
   * Procesa turno de día con acumulado correcto
   */
  procesarTurnoDia(resultado, fecha, horasTurno, horasAcumuladas, horasMaximas) {
    // Mantener compatibilidad: delega al método genérico por tipo
    this.procesarTurnoPorTipo("D", resultado, fecha, horasTurno, horasAcumuladas, horasMaximas);
  }

  /**
   * Lógica centralizada para procesar turnos complejos (Noche, 24H) que pueden cruzar la medianoche.
   * Itera minuto a minuto para clasificar cada hora correctamente.
   */
  _procesarTurnoDetallado(
    resultado,
    fecha,
    horasTurno,
    inicioTurnoStr,
    finTurnoStr,
    horasAcumuladas,
    horasMaximas,
    descontarAlimentacion = true,
    opciones = {}
  ) {
    const esFestivoInicio = this.esFestivo(fecha);
    const fechaSiguiente = new Date(fecha);
    fechaSiguiente.setDate(fecha.getDate() + 1);

    // El día siguiente es festivo si es domingo o está en nuestra lista de festivos.
    const esFestivoSiguiente = this.esFestivo(fechaSiguiente);

    const { inicio: inicioNocturnoStr, fin: finNocturnoStr } =
      this.configuracion.recargoNocturno;

    const timeToMinutes = (time) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };

    // Determinar configuración de alimentación final para este cálculo
    let confAlm = this.configuracionAlmuerzo || (typeof this.obtenerConfiguracionAlmuerzo === 'function' ? this.obtenerConfiguracionAlmuerzo() : { tipo: 'predefinido', tiempoEnHoras: 0.5 });
    if (descontarAlimentacion === false) {
      confAlm = { tipo: 'sin-almuerzo', tiempoEnHoras: 0 };
    }
    const es24h = (inicioTurnoStr === finTurnoStr);

    const ctxTurno = this._obtenerContextoAlimentacionTurno(
      inicioTurnoStr,
      finTurnoStr,
      confAlm,
      es24h
    );

    if (ctxTurno.inicioEfectivo >= ctxTurno.finProgramado) return;

    const isInLunchAbs = (absMinute) => {
      for (const w of ctxTurno.ventanasNoLaboradas) {
        if (absMinute >= w.start && absMinute < w.end) return true;
      }
      return false;
    };

    const inicioNocturnoMin = timeToMinutes(inicioNocturnoStr);
    const finNocturnoMin = timeToMinutes(finNocturnoStr);

    // Agrupar los minutos trabajados en tramos CRONOLÓGICOS de igual naturaleza
    // (día del calendario + diurno/nocturno). Así, al cruzar el tope semanal, solo
    // el tiempo posterior a ese instante exacto se clasifica como extra.
    const tramos = [];
    for (let minuto = ctxTurno.inicioEfectivo; minuto < ctxTurno.finProgramado; minuto++) {
      // Saltar minutos de almuerzo usando ventanas absolutas (ajustadas)
      if (isInLunchAbs(minuto)) continue;
      // minutoDelDia: minuto del día 0..1439
      const minutoDelDia = minuto % (24 * 60);
      let esNocturno;
      if (inicioNocturnoMin < finNocturnoMin) {
        esNocturno = minutoDelDia >= inicioNocturnoMin && minutoDelDia < finNocturnoMin;
      } else {
        esNocturno = minutoDelDia >= inicioNocturnoMin || minutoDelDia < finNocturnoMin;
      }
      const esDiaSiguiente = minuto >= 24 * 60;
      const ultimo = tramos[tramos.length - 1];
      if (ultimo && ultimo.esNocturno === esNocturno && ultimo.esDiaSiguiente === esDiaSiguiente) {
        ultimo.minutos++;
      } else {
        tramos.push({ esNocturno, esDiaSiguiente, minutos: 1 });
      }
    }

    let horasAcumuladasLocal = horasAcumuladas;
    tramos.forEach((tramo) => {
      const horas = tramo.minutos / 60;
      const fechaTramo = tramo.esDiaSiguiente ? fechaSiguiente : fecha;
      const esFestivoTramo = tramo.esDiaSiguiente ? esFestivoSiguiente : esFestivoInicio;
      if (opciones.festivoSinExtras && esFestivoTramo && fechaTramo.getDay() !== 0) {
        // Festivo entre semana en una semana con día libre: solo se reconoce el recargo
        // festivo. Estas horas no cuentan para las 42 h ni pueden ser extras.
        this._distribuirHoras(horas, tramo.esNocturno, true, resultado, 0, Infinity);
        resultado.horasFestivoSinExtras = (resultado.horasFestivoSinExtras || 0) + horas;
        return;
      }
      this._distribuirHoras(
        horas,
        tramo.esNocturno,
        tramo.esDiaSiguiente ? esFestivoSiguiente : esFestivoInicio,
        resultado,
        horasAcumuladasLocal,
        horasMaximas
      );
      horasAcumuladasLocal += horas;
    });
  }

  procesarTurnoNoche(resultado, fecha, horasTurno, horasAcumuladas, horasMaximas) {
    this.procesarTurnoPorTipo("N", resultado, fecha, horasTurno, horasAcumuladas, horasMaximas);
  }

  procesarTurno24Horas(resultado, fecha, horasTurno, horasAcumuladas, horasMaximas) {
    this.procesarTurnoPorTipo("24T", resultado, fecha, horasTurno, horasAcumuladas, horasMaximas);
  }

  /**
   * Procesa un turno a partir de su código/tipo consultando `this.tiposTurno`.
   * Esto elimina la dependencia a códigos rígidos y unifica el flujo de cálculo.
   */
  procesarTurnoPorTipo(tipoTurno, resultado, fecha, horasTurno, horasAcumuladas, horasMaximas) {
    const config = this.tiposTurno[tipoTurno];
    if (!config) return;
    const inicio = config.inicio || null;
    const fin = config.fin || null;
    // Si no hay inicio/fin, no procesamos minuto a minuto; sumar horas directamente
    if (!inicio || !fin) return;
    this._procesarTurnoDetallado(
      resultado,
      fecha,
      horasTurno,
      inicio,
      fin,
      horasAcumuladas,
      horasMaximas
    );
  }

  /**
   * Calcula los turnos del período y muestra los resultados.
   * La semana siempre se evalúa COMPLETA (domingo a sábado), aunque el período
   * seleccionado no cubra todos sus días.
   * @param {string[]|null} documentos  Empleados a calcular; null = todos.
   */
  _redondearHoras(valor) {
    return Math.round((Number(valor) || 0) * 1e6) / 1e6;
  }

  /**
   * Horario real (inicio/fin) de un turno manual: pantalla primero, luego lo guardado.
   */
  _obtenerHorarioManual(empleado, semanaNumero, index, turnoGuardado) {
    const contenedor = typeof document !== "undefined" && document.querySelector
      ? document.querySelector(`#manual-time-${empleado.documento}-${semanaNumero}-${index}`)
      : null;
    if (contenedor) {
      const inicio = contenedor.querySelector(".manual-inicio")?.value;
      const fin = contenedor.querySelector(".manual-fin")?.value;
      if (inicio && fin) return { inicio, fin };
    }
    if (turnoGuardado && turnoGuardado.inicioManual && turnoGuardado.finManual) {
      return { inicio: turnoGuardado.inicioManual, fin: turnoGuardado.finManual };
    }
    return null;
  }

  /**
   * Motor de cálculo de un empleado. Devuelve un arreglo de resultados por semana.
   *
   * Reglas del acumulado semanal (se reinicia cada domingo):
   * - Turnos trabajados (dinámicos y manual) suman sus horas reales.
   * - I y V cuentan sus horas configuradas para la jornada (cubren horas faltantes),
   *   excepto domingo y festivo y solo si la semana tiene turnos. No son horas
   *   trabajadas y NO suman al acumulado de extras: las extras salen solo de los turnos.
   * - A resta sus horas del acumulado; SC reduce el tope (lunes a sábado).
   * - PR no suma para extras; solo cubre la deuda.
   * - Las horas de cada turno se clasifican cronológicamente contra el acumulado.
   */
  _calcularResultadosEmpleado(empleado) {
    const resultadosSemanas = [];
    const turnosConsideradosTrabajados = Object.keys(this.configuracion.turnosDinamicos || {}).concat(["M"]);

    empleado.semanas.forEach((semana) => {
      // --- PASO 1: ANÁLISIS PREVIO DE LA SEMANA COMPLETA ---
      // Turnos de TODA la semana, incluyendo días fuera de rango (opacos)
      const asignaciones = semana.dias.map((dia, index) =>
        this._obtenerTurnoAsignadoParaDia(empleado, semana.numero, index, dia.fecha)
      );
      const turnosDeLaSemanaCompleta = asignaciones.map((a) => a.turno);

      const semanaConTurnoReal = turnosDeLaSemanaCompleta.some(
        (t) => t && turnosConsideradosTrabajados.includes(t)
      );
      let diasLibresCount = turnosDeLaSemanaCompleta.filter((t) => t === "C").length;
      // Regla de festivos entre semana (lunes a sábado):
      // - Si la semana tiene al menos un día libre, las horas trabajadas en el festivo
      //   solo reciben el recargo festivo: no suman para las 42 h ni generan extras.
      // - Si la semana no tiene días libres, suman como cualquier día (pueden ser extras festivas).
      // - Un festivo no trabajado (libre) es descanso remunerado: cubre la jornada de ese
      //   día en las horas faltantes, pero no baja el tope de 42 h para las extras.
      const semanaConLibre = diasLibresCount > 0;
      const opcionesFestivo = { festivoSinExtras: semanaConLibre };
      const horasJornadaDiaria = this.horasMaximasSemanalesNormal / 6;

      // --- PASO 2: TOPE DE HORAS SEMANALES ---
      // El tope base es 42 h. SC (Sin Contrato) lo reduce por cada día lunes–sábado.
      const horasMaximasSemanales = this.horasMaximasSemanalesNormal;
      let ajusteTope = 0;
      semana.dias.forEach((dia, index) => {
        if (index === 0) return; // domingo: SC no reduce tope
        const turno = turnosDeLaSemanaCompleta[index];
        if (!turno) return;
        ajusteTope += this._obtenerAjusteConceptoEspecial(turno, false).ajusteTope || 0;
      });
      const horasMaximasAjustadas = Math.max(0, horasMaximasSemanales + ajusteTope);

      // --- PASO 3: ACUMULAR EN ORDEN CRONOLÓGICO ---
      const turnosSemana = [];
      let horasTrabajadasSemana = 0;
      let horasCubreDeudaSemana = 0; // I, PR, V: horas justificadas para la deuda
      let horasEquivalentesNegativasSemana = 0; // A: restan del acumulador
      let horasReconocidasTopeSemana = 0; // I, V: horas que sí suman al acumulado
      const detalleHorasEquivalentesSemana = {};
      let horasAcumuladasParaExtras = 0;

      semana.dias.forEach((dia, index) => {
        const { turno, turnoGuardado } = asignaciones[index];
        const esFestivoDia = this.esFestivo(dia.fecha);
        // Acumulado ANTES de este día
        const acumuladoAntesDelDia = horasAcumuladasParaExtras;

        let resultadoDelTurno = {
          horasOrdinarias: 0,
          horasNocturnas: 0,
          horasFestivas: 0,
          horasNocturnasFestivas: 0,
          extrasOrdinarias: 0,
          extrasNocturnas: 0,
          extrasFestivas: 0,
          extrasNocturnasFestivas: 0,
          totalHoras: 0,
          horasEfectivasParaExtras: 0,
          horasEquivalentesTope: 0,
          horasIncapacidad: 0,
          horasVacaciones: 0,
          horasDeuda: 0,
          inicio: null,
          fin: null,
        };

        const ajusteConcepto = turno
          ? this._obtenerAjusteConceptoEspecial(turno, index === 0, { esFestivo: esFestivoDia, semanaConTurnoReal })
          : { ajusteAcumulador: 0, ajusteTope: 0, horasCubreDeuda: 0, horasReconocidas: 0 };

        if (turno && turnosConsideradosTrabajados.includes(turno)) {
          // Domingo trabajado sin ningún día libre en la semana: sus horas son extras
          const esDomingoTrabajado = index === 0;
          const forzarExtrasDomingo = esDomingoTrabajado && diasLibresCount === 0;
          if (esDomingoTrabajado && diasLibresCount > 0) diasLibresCount--;

          const acumuladorDelDia = forzarExtrasDomingo ? horasMaximasAjustadas : acumuladoAntesDelDia;

          if (turno === "M") {
            const horario = this._obtenerHorarioManual(empleado, semana.numero, index, turnoGuardado);
            if (horario) {
              const horasCalculadas = this.calcularHorasTurnoConAlmuerzo(
                horario.inicio,
                horario.fin,
                this.configuracionAlmuerzo
              );
              resultadoDelTurno.totalHoras = horasCalculadas;
              resultadoDelTurno.horasEfectivasParaExtras = horasCalculadas;
              this._procesarTurnoDetallado(
                resultadoDelTurno,
                dia.fecha,
                horasCalculadas,
                horario.inicio,
                horario.fin,
                acumuladorDelDia,
                horasMaximasAjustadas,
                true,
                opcionesFestivo
              );
              resultadoDelTurno.inicio = horario.inicio;
              resultadoDelTurno.fin = horario.fin;
            }
          } else {
            resultadoDelTurno = {
              ...resultadoDelTurno,
              ...this.calcularHorasTurno(turno, dia.fecha, acumuladorDelDia, horasMaximasAjustadas, opcionesFestivo),
              inicio: this.tiposTurno[turno]?.inicio || null,
              fin: this.tiposTurno[turno]?.fin || null,
            };
          }

          // Las horas de festivo con solo recargo no avanzan el acumulado de extras,
          // pero sí son horas trabajadas (cubren la jornada).
          horasAcumuladasParaExtras += resultadoDelTurno.totalHoras - (resultadoDelTurno.horasFestivoSinExtras || 0);
          horasTrabajadasSemana += resultadoDelTurno.totalHoras;
        } else if (turno) {
          // Día no trabajado: libre o concepto de nómina. Nunca genera horas trabajadas.
          resultadoDelTurno.inicio = this.tiposTurno[turno]?.inicio || null;
          resultadoDelTurno.fin = this.tiposTurno[turno]?.fin || null;
        }

        // Conceptos de nómina sobre el acumulado y la deuda
        const festivoDescanso = index > 0 && esFestivoDia && (!turno || turno === "C");
        const horasCubreDeuda = festivoDescanso ? horasJornadaDiaria : (ajusteConcepto.horasCubreDeuda || 0);
        if (festivoDescanso) resultadoDelTurno.festivoDescanso = true;
        const horasReconocidas = ajusteConcepto.horasReconocidas || 0;
        resultadoDelTurno.horasEquivalentesTope = horasCubreDeuda;
        if (horasCubreDeuda > 0) {
          horasCubreDeudaSemana += horasCubreDeuda;
          detalleHorasEquivalentesSemana[turno] =
            (detalleHorasEquivalentesSemana[turno] || 0) + horasCubreDeuda;
        }
        if (horasReconocidas > 0) {
          // Horas de concepto que se informan (Excel y resultados). No son horas trabajadas.
          horasReconocidasTopeSemana += horasReconocidas;
          resultadoDelTurno.horasReconocidas = horasReconocidas;
          const categoria = this._obtenerCategoriaConcepto(turno);
          if (categoria === "incapacidad") resultadoDelTurno.horasIncapacidad = horasReconocidas;
          if (categoria === "vacaciones") resultadoDelTurno.horasVacaciones = horasReconocidas;
        }
        if (ajusteConcepto.ajusteAcumulador > 0) {
          // "Jornada y extras": las horas del concepto cuentan hacia el tope semanal
          horasAcumuladasParaExtras += ajusteConcepto.ajusteAcumulador;
          resultadoDelTurno.horasConceptoParaExtras = ajusteConcepto.ajusteAcumulador;
        }

        [
          "horasOrdinarias", "horasNocturnas", "horasFestivas", "horasNocturnasFestivas",
          "extrasOrdinarias", "extrasNocturnas", "extrasFestivas", "extrasNocturnasFestivas",
          "totalHoras", "horasEfectivasParaExtras", "horasEquivalentesTope",
          "horasIncapacidad", "horasVacaciones", "horasFestivoSinExtras", "horasReconocidas",
        ].forEach((key) => {
          resultadoDelTurno[key] = this._redondearHoras(resultadoDelTurno[key]);
        });

        turnosSemana.push({
          dia: dia.nombreDia,
          fecha: dia.fecha,
          turno: turno || "C",
          esFestivo: esFestivoDia,
          esDomingo: index === 0,
          enRango: dia.enRango !== false,
          ...resultadoDelTurno,
        });
      });

      // La semana se calcula completa (domingo a sábado) para saber cuándo empiezan las
      // extras, incluidos los días que pertenecen a otro período. Pero lo que se paga en
      // este período son solo sus días: así una semana partida no se paga dos veces.
      const resumenSemana = this.calcularResumenSemana(turnosSemana.filter((d) => d.enRango));
      const resumenSemanaCompleta = this.calcularResumenSemana(turnosSemana);
      const horasFueraDelPeriodo = this._redondearHoras(
        turnosSemana.filter((d) => !d.enRango).reduce((s, d) => s + (d.totalHoras || 0), 0)
      );
      // Deuda: trabajadas + justificadas (I/PR/V) - ausencias (A), nunca menor a 0
      const horasAcumuladasParaTope = Math.max(
        0,
        horasTrabajadasSemana + horasCubreDeudaSemana - horasEquivalentesNegativasSemana
      );
      resumenSemana.horasDeuda = this._redondearHoras(Math.max(0, horasMaximasAjustadas - horasAcumuladasParaTope));
      resultadosSemanas.push({
        numero: semana.numero,
        inicioSemana: semana.inicioSemana,
        finSemana: semana.finSemana,
        turnos: turnosSemana,
        resumen: resumenSemana,
        horasMaximas: horasMaximasAjustadas,
        horasEquivalentesTope: this._redondearHoras(horasCubreDeudaSemana),
        horasReconocidasTope: this._redondearHoras(horasReconocidasTopeSemana),
        horasEquivalentesNegativas: horasEquivalentesNegativasSemana,
        semanaConTurnoReal,
        ajusteTope,
        horasAcumuladasParaTope: this._redondearHoras(horasAcumuladasParaTope),
        detalleHorasEquivalentesTope: detalleHorasEquivalentesSemana,
        resumenSemanaCompleta,
        horasFueraDelPeriodo,
      });
    });

    return resultadosSemanas;
  }

  /**
   * Calcula el resumen de una semana
   */
  calcularResumenSemana(turnos) {
    // Objeto para acumular los totales de la semana.
    const resumen = {
      totalHoras: 0,
      horasOrdinarias: 0,
      horasNocturnas: 0,
      horasFestivas: 0,
      horasNocturnasFestivas: 0,
      extrasOrdinarias: 0,
      extrasNocturnas: 0,
      extrasFestivas: 0,
      extrasNocturnasFestivas: 0,
      horasIncapacidad: 0,
      horasVacaciones: 0,
      horasReconocidas: 0,
      horasDeuda: 0,
    };

    // Suma los valores de cada día al resumen de la semana.
    turnos.forEach((turno) => {
      Object.keys(resumen).forEach((key) => {
        resumen[key] += turno[key] || 0;
      });
    });
    Object.keys(resumen).forEach((key) => {
      resumen[key] = this._redondearHoras(resumen[key]);
    });

    return resumen;
  }

  /**
   * Muestra los resultados calculados
   */
  calcularResumenPeriodo(empleado) {
    const total = {
      totalHoras: 0, horasOrdinarias: 0, horasNocturnas: 0, horasFestivas: 0,
      horasNocturnasFestivas: 0, extrasOrdinarias: 0, extrasNocturnas: 0,
      extrasFestivas: 0, extrasNocturnasFestivas: 0, horasIncapacidad: 0,
      horasVacaciones: 0, horasReconocidas: 0, horasDeuda: 0,
    };
    (empleado.resultados || []).forEach((semana) => {
      Object.keys(total).forEach((key) => {
        total[key] += semana.resumen[key] || 0;
      });
    });
    Object.keys(total).forEach((key) => { total[key] = this._redondearHoras(total[key]); });
    return total;
  }

  /**
   * Conceptos de liquidación (recargos y extras) con valor unitario y subtotal.
   * Recargo: valor hora × %. Extra: valor hora × (1 + %).
   */
  calcularLiquidacionEmpleado(empleado) {
    const valorHoraOrdinaria = (empleado.salario || 0) / this.horasMensualesOrdinarias();
    // Cada día se paga con el porcentaje vigente en su fecha. Si en el período hubo un
    // cambio de porcentaje, el concepto sale en dos líneas (una por porcentaje).
    const grupos = new Map();
    (empleado.resultados || []).forEach((semana) => {
      semana.turnos.forEach((t) => {
        if (t.enRango === false) return;
        const vigentes = this.porcentajesEn(t.fecha);
        SistemaTurnosMejorado.CATEGORIAS_LIQUIDACION.forEach((cat) => {
          const horas = t[cat.campo] || 0;
          if (horas <= 0) return;
          const porcentaje = vigentes[cat.key];
          const clave = `${cat.key}|${porcentaje}`;
          const g = grupos.get(clave) || { etiqueta: cat.etiqueta, key: cat.key, tipo: cat.tipo, porcentaje, horas: 0 };
          g.horas += horas;
          grupos.set(clave, g);
        });
      });
    });
    const orden = SistemaTurnosMejorado.CATEGORIAS_LIQUIDACION.map((c) => c.key);
    const conceptos = [...grupos.values()]
      .sort((a, b) => orden.indexOf(a.key) - orden.indexOf(b.key) || a.porcentaje - b.porcentaje)
      .map((x) => {
        const horas = this._redondearHoras(x.horas);
        const valorUnitario = x.tipo === "recargo"
          ? valorHoraOrdinaria * (x.porcentaje / 100)
          : valorHoraOrdinaria * (1 + x.porcentaje / 100);
        return { etiqueta: x.etiqueta, horas, porcentaje: x.porcentaje, tipo: x.tipo, valorUnitario, subtotal: horas * valorUnitario };
      });
    const total = conceptos.reduce((acc, x) => acc + x.subtotal, 0);
    return { valorHoraOrdinaria, conceptos, total };
  }

}

SistemaTurnosMejorado.incorporar(MotorDeCalculo);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
