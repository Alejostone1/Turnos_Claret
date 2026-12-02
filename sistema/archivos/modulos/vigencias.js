/**
 * Control de Turnos — Porcentajes por fecha de vigencia.
 * Los porcentajes actuales están en la configuración; los cambios programados
 * ("desde tal fecha") se aplican solo a los días desde esa fecha.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js).
 */
(function (SistemaTurnosMejorado) {
class PorcentajesPorVigencia {
  /** Campos de horas del resultado → porcentaje de la configuración que los paga. */
  static get CATEGORIAS_LIQUIDACION() {
    return [
      { campo: "horasNocturnas", key: "recargoNocturno", etiqueta: "Recargo Nocturno", tipo: "recargo" },
      { campo: "horasFestivas", key: "recargoFestivo", etiqueta: "Recargo Festivo", tipo: "recargo" },
      { campo: "horasNocturnasFestivas", key: "recargoNocturnoFestivo", etiqueta: "Recargo Nocturno Festivo", tipo: "recargo" },
      { campo: "extrasOrdinarias", key: "extraDiurna", etiqueta: "Horas Extras Ordinarias", tipo: "extra" },
      { campo: "extrasNocturnas", key: "extraNocturna", etiqueta: "Horas Extras Nocturnas", tipo: "extra" },
      { campo: "extrasFestivas", key: "extraDiurnaFestiva", etiqueta: "Horas Extras Festivas", tipo: "extra" },
      { campo: "extrasNocturnasFestivas", key: "extraNocturnaFestiva", etiqueta: "Horas Extras Nocturnas Festivas", tipo: "extra" },
    ];
  }

  /**
   * Cambios ya previstos por la ley. Ley 2466 de 2025: el recargo dominical y festivo
   * sube a 100 % el 1 de julio de 2027 (los porcentajes combinados suben igual).
   */
  static get PORCENTAJES_PROGRAMADOS_POR_DEFECTO() {
    return [
      {
        desde: "2027-07-01",
        nota: "Ley 2466 de 2025: recargo dominical y festivo al 100 %",
        porcentajes: {
          recargoNocturno: 35, recargoFestivo: 100, recargoNocturnoFestivo: 135,
          extraDiurna: 25, extraNocturna: 75, extraDiurnaFestiva: 125, extraNocturnaFestiva: 175,
        },
      },
    ];
  }

  /** Cambios programados, ordenados por fecha. */
  porcentajesProgramados() {
    const lista = Array.isArray(this.configuracion?.porcentajesProgramados) ? this.configuracion.porcentajesProgramados : [];
    return [...lista].sort((a, b) => String(a.desde).localeCompare(String(b.desde)));
  }

  /** Porcentajes que rigen en una fecha: los actuales, cambiados por los programados ya vigentes. */
  porcentajesEn(fecha) {
    const c = this.configuracion;
    const vigentes = Object.fromEntries(
      PorcentajesPorVigencia.CATEGORIAS_LIQUIDACION.map(({ key }) => [key, Number(c[key]?.porcentaje) || 0])
    );
    const dia = typeof fecha === "string" ? fecha : this._fechaKey(fecha);
    this.porcentajesProgramados().forEach((p) => {
      if (p.desde && p.desde <= dia) {
        Object.entries(p.porcentajes || {}).forEach(([key, valor]) => {
          if (key in vigentes && Number.isFinite(Number(valor))) vigentes[key] = Number(valor);
        });
      }
    });
    return vigentes;
  }

  /**
   * Porcentajes distintos que se aplican a un concepto en los días del período de un empleado
   * (ej. "90 %" o "90 % y 100 %"). Sirve para las etiquetas de pantalla y Excel.
   */
  textoPorcentajePeriodo(empleado, key) {
    const vistos = [];
    (empleado?.resultados || []).forEach((semana) => {
      semana.turnos.forEach((t) => {
        if (t.enRango === false) return;
        const p = this.porcentajesEn(t.fecha)[key];
        if (!vistos.includes(p)) vistos.push(p);
      });
    });
    if (!vistos.length) vistos.push(Number(this.configuracion[key]?.porcentaje) || 0);
    return vistos.map((p) => `${p}%`).join(" y ");
  }
}

SistemaTurnosMejorado.incorporar(PorcentajesPorVigencia);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
