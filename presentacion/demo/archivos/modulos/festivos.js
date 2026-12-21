/**
 * Control de Turnos — Festivos de Colombia (Ley 51 de 1983, Ley Emiliani y fiestas según la Pascua).
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class Festivos {
  esFestivo(fecha) {
    if (fecha.getDay() === 0) {
      return true; // Los domingos siempre son festivos.
    }
    return this._festivosDelAnio(fecha.getFullYear()).has(this._fechaKey(fecha));
  }

  /**
   * Nombre del festivo de una fecha (null si no es festivo nacional).
   */
  nombreFestivo(fecha) {
    return this._festivosDelAnio(fecha.getFullYear()).get(this._fechaKey(fecha)) || null;
  }

  /**
   * Festivos de un año como Map("YYYY-MM-DD" → nombre), con caché.
   */
  _festivosDelAnio(anio) {
    if (!this._festivosPorAnio) this._festivosPorAnio = new Map();
    if (!this._festivosPorAnio.has(anio)) {
      const mapa = new Map();
      this.calcularFestivosColombia(anio).forEach(({ fecha, nombre }) => {
        const key = this._fechaKey(fecha);
        mapa.set(key, mapa.has(key) ? `${mapa.get(key)} / ${nombre}` : nombre);
      });
      this._festivosPorAnio.set(anio, mapa);
    }
    return this._festivosPorAnio.get(anio);
  }

  /**
   * Domingo de Pascua (algoritmo gregoriano anónimo de Meeus/Jones/Butcher).
   */
  _domingoDePascua(anio) {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(anio, mes - 1, dia);
  }

  /**
   * Festivos nacionales de Colombia para un año.
   * - Fijos: se celebran el mismo día.
   * - Ley Emiliani: se trasladan al lunes siguiente si no caen en lunes.
   * - Movibles según la Pascua (algunos también se trasladan al lunes).
   */
  calcularFestivosColombia(anio) {
    const fecha = (mes, dia) => new Date(anio, mes - 1, dia);
    const alLunes = (d) => {
      const r = new Date(d);
      const dia = r.getDay();
      if (dia !== 1) r.setDate(r.getDate() + ((8 - dia) % 7));
      return r;
    };
    const desdePascua = (dias) => {
      const r = this._domingoDePascua(anio);
      r.setDate(r.getDate() + dias);
      return r;
    };

    const festivos = [
      { fecha: fecha(1, 1), nombre: "Año Nuevo" },
      { fecha: alLunes(fecha(1, 6)), nombre: "Reyes Magos" },
      { fecha: alLunes(fecha(3, 19)), nombre: "San José" },
      { fecha: desdePascua(-3), nombre: "Jueves Santo" },
      { fecha: desdePascua(-2), nombre: "Viernes Santo" },
      { fecha: fecha(5, 1), nombre: "Día del Trabajo" },
      { fecha: alLunes(desdePascua(39)), nombre: "Ascensión del Señor" },
      { fecha: alLunes(desdePascua(60)), nombre: "Corpus Christi" },
      { fecha: alLunes(desdePascua(68)), nombre: "Sagrado Corazón de Jesús" },
      { fecha: alLunes(fecha(6, 29)), nombre: "San Pedro y San Pablo" },
      { fecha: fecha(7, 20), nombre: "Día de la Independencia" },
      { fecha: fecha(8, 7), nombre: "Batalla de Boyacá" },
      { fecha: alLunes(fecha(8, 15)), nombre: "Asunción de la Virgen" },
      { fecha: alLunes(fecha(10, 12)), nombre: "Día de la Raza" },
      { fecha: alLunes(fecha(11, 1)), nombre: "Todos los Santos" },
      { fecha: alLunes(fecha(11, 11)), nombre: "Independencia de Cartagena" },
      { fecha: fecha(12, 8), nombre: "Inmaculada Concepción" },
      { fecha: fecha(12, 25), nombre: "Navidad" },
    ];
    // Día de la Virgen de Chiquinquirá (9 de julio, trasladable al lunes): festivo desde 2026
    if (anio >= 2026) festivos.push({ fecha: alLunes(fecha(7, 9)), nombre: "Virgen de Chiquinquirá" });
    return festivos.sort((x, y) => x.fecha - y.fecha);
  }


  /**
   * Agrega un empleado a la estructura de datos y genera su calendario.
   */
}

SistemaTurnosMejorado.incorporar(Festivos);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
