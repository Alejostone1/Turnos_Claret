/**
 * Control de Turnos — Pantalla de resultados: semanas, resumen total y liquidación.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js) y se
 * incorporan a la clase al cargar el archivo.
 */
(function (SistemaTurnosMejorado) {
class PantallaDeResultados {
  mostrarResultados() {
    const lista = this._empleadosEnResultados();
    if (lista.length === 0) {
        document.getElementById("info-empleado").innerHTML = `<p>No hay resultados para mostrar.</p>`;
        return;
    }

    const individual = Boolean(this.filtroResultados && this.filtroResultados.length);
    const formato = (f) => new Date(`${f}T00:00:00`).toLocaleDateString("es-CO");

    // Muestra la información del empleado y el período en la cabecera de resultados.
    if (individual && lista.length === 1) {
      const emp = lista[0];
      document.getElementById("info-empleado").innerHTML = `
        <div class="info-resultado-individual">
          <div>
            <span class="etiqueta-modo">Resultado individual</span>
            <h4>${this._escaparHTML(emp.nombre)} <small>(Documento ${emp.documento})</small></h4>
            <p>Período: ${formato(emp.fechaInicio)} – ${formato(emp.fechaFin)}</p>
          </div>
          <button type="button" class="boton-secundario" id="btn-ver-todos-resultados">Ver resultados de todos</button>
        </div>
      `;
      document.getElementById("btn-ver-todos-resultados")
        .addEventListener("click", () => this.calcularTurnos(null));
    } else {
      const fechaInicioGeneral = document.getElementById("fecha-inicio").value;
      const fechaFinGeneral = document.getElementById("fecha-fin").value;
      document.getElementById("info-empleado").innerHTML = `
        <h4>Resultados para ${lista.length} empleado(s)</h4>
        <p>Período General: ${formato(fechaInicioGeneral)} – ${formato(fechaFinGeneral)}</p>
      `;
    }
    const btnExportar = document.getElementById("btn-exportar");
    if (btnExportar) {
      btnExportar.textContent = individual && lista.length === 1
        ? `Exportar resultados de ${lista[0].nombre}`
        : "Exportar Resultados";
    }

    if (typeof this.renderResumenEnPesos === "function") this.renderResumenEnPesos();
    this.mostrarResultadosSemanales(); // Dibuja la tabla de resultados por semana.
    this.mostrarResumenTotal(); // Dibuja el resumen total del período.
    this.mostrarLiquidacion(); // Dibuja la tabla de liquidación de pago.
  }

  /**
   * Muestra los resultados semanales
   */
  mostrarResultadosSemanales() {
    const contenedor = document.getElementById("resultados-semanales");
    contenedor.innerHTML = "";

    this._empleadosEnResultados().forEach((empleado) => {
      // Itera sobre cada semana en los resultados.
      if (!empleado.resultados) return;

      const seccionEmpleado = document.createElement("div");
      seccionEmpleado.className = "empleado-seccion";
      seccionEmpleado.innerHTML = `
        <div class="empleado-header">
            <h3>${empleado.nombre} (${empleado.documento})</h3>
            <span class="toggle-icon">▼</span>
        </div>
        <div class="empleado-body"></div>
      `;
      contenedor.appendChild(seccionEmpleado);
      const bodyEmpleado = seccionEmpleado.querySelector(".empleado-body");

        if (!empleado.resultados) return;
        empleado.resultados.forEach((semana) => {
      const horasEquivalentesTope = semana.horasEquivalentesTope || 0;
      const horasEquivalentesNegativas = semana.horasEquivalentesNegativas || 0;
      const ajusteTopeSC = semana.ajusteTope || 0;
      const detalleEquivalentes = Object.entries(
        semana.detalleHorasEquivalentesTope || {}
      ).map(([codigo, horas]) => {
        const nombre = this.tiposTurno[codigo]?.nombre || codigo;
        return `${codigo} (${nombre}): ${Number(horas).toFixed(2)}h`;
      });
      const tooltipEquivalentes = detalleEquivalentes.length
        ? `Horas justificadas que cubren la deuda semanal: ${detalleEquivalentes.join(", ")}`
        : "No hay horas justificadas por conceptos especiales en esta semana.";
      const detalleVisible = detalleEquivalentes.length
        ? ` (${detalleEquivalentes.join(" · ")})`
        : "";
      const porConcepto = {};
      semana.turnos.forEach((t) => {
        if (t.horasReconocidas > 0) porConcepto[t.turno] = (porConcepto[t.turno] || 0) + t.horasReconocidas;
      });
      const etiquetaEfecto = { jornada: "jornada", jornada_extras: "jornada y extras" };
      const partesReconocidas = Object.entries(porConcepto).map(([codigo, horas]) =>
        `${this._escaparHTML(this.tiposTurno[codigo]?.nombre || codigo)} ${Number(horas).toFixed(2)}h (${etiquetaEfecto[this._obtenerComportamientoConceptoEspecial(codigo)] || "registro"})`);
      const indicadorReconocidas = partesReconocidas.length
        ? ` <span class="tope-equivalentes tope-reconocidas" title="Horas de conceptos que se informan; no son horas trabajadas">• Conceptos: ${partesReconocidas.join(" · ")}</span>`
        : "";
      const festivoSinExtras = semana.turnos.reduce((s, t) => s + (t.horasFestivoSinExtras || 0), 0);
      const indicadorFestivo = festivoSinExtras > 0
        ? ` <span class="tope-equivalentes" title="Semana con día libre: las horas del festivo solo llevan recargo festivo y no cuentan para las extras">• Festivo con solo recargo: ${festivoSinExtras.toFixed(2)}h</span>`
        : "";

      const indicadorNegativo = horasEquivalentesNegativas > 0
        ? ` <span class="tope-equivalentes tope-negativo" title="Ausencias descuentan del acumulado semanal">• Ausencias: −${horasEquivalentesNegativas.toFixed(2)}h</span>`
        : "";
      const indicadorFueraPeriodo = semana.horasFueraDelPeriodo > 0
        ? ` <span class="tope-equivalentes" title="Estos días cuentan para el tope de la semana, pero se pagan en el otro período">• Días de otro período: ${semana.horasFueraDelPeriodo.toFixed(2)}h (cuentan para la semana, no se pagan aquí)</span>`
        : "";
      const indicadorTopeAjuste = ajusteTopeSC < 0
        ? ` <span class="tope-equivalentes tope-sc" title="Sin Contrato reduce el tope semanal (solo lunes–sábado)">• SC: tope −${Math.abs(ajusteTopeSC).toFixed(2)}h</span>`
        : "";

      const divSemana = document.createElement("div");
      divSemana.className = "resultado-semana";
      divSemana.innerHTML = `
        <!-- Cabecera de la semana con su tope de horas -->
        <h4>Semana ${semana.numero} (${semana.inicioSemana.toLocaleDateString(
        "es-ES"
      )} - ${semana.finSemana.toLocaleDateString("es-ES")})</h4>
        <p class="tope-horas">Tope de horas para esta semana: ${
          semana.horasMaximas
        } horas
        ${indicadorReconocidas}${indicadorFestivo}
        <span class="tope-equivalentes" title="${tooltipEquivalentes.replace(/"/g, "&quot;")}">• Cubren la jornada: ${horasEquivalentesTope.toFixed(2)}h${detalleVisible}</span>${indicadorNegativo}${indicadorTopeAjuste}${indicadorFueraPeriodo}
        </p>
        <div class="tabla-contenedor">
          <table class="tabla-turnos">
            <thead>
              <tr>
                <th>Día</th>
                <th>Turno</th>
                <th class="horas-ord">Horas<br>Ordinarias</th>
                <th class="horas-noc">Horas<br>Nocturnas</th>
                <th class="horas-fest">Horas<br>Festivas</th>
                <th class="horas-noc-fest">Horas<br>Noc. Festivas</th>
                <th class="extras-ord">Extras<br>Ordinarias</th>
                <th class="extras-noc">Extras<br>Nocturnas</th>
                <th class="extras-fest">Extras<br>Festivas</th>
                <th class="extras-noc-fest">Extras<br>Noc. Festivas</th>
                <th class="horas-turno">Horas<br>x Turno</th>
              </tr>
            </thead>
            <tbody>
              <!-- Itera sobre los turnos de la semana para crear las filas de la tabla -->
              ${semana.turnos
                .map((turno) => {
                  // Función auxiliar para dar estilo a las celdas con valores.
                  const celda = (valor, clase) => {
                    const val = parseFloat(valor);
                    const claseValor =
                      val > 0 ? "valor-positivo" : "valor-cero";
                    return `<td class="${clase} ${claseValor}">${val.toFixed(2)}</td>`;
                  };

                  const descripcionTurno = this.formatearNombreYHorarioTurno(
                    turno.turno
                  );
                  // Usar helper para generar badge consistente
                  const badgeHTML = this.crearBadgeTurnoHTML(turno.turno, descripcionTurno);

                  const totalHorasTurno =
                    (turno.horasOrdinarias || 0) +
                    (turno.horasNocturnas || 0) +
                    (turno.horasFestivas || 0) +
                    (turno.horasNocturnasFestivas || 0) +
                    (turno.extrasOrdinarias || 0) +
                    (turno.extrasNocturnas || 0) +
                    (turno.extrasFestivas || 0) +
                    (turno.extrasNocturnasFestivas || 0);

                  return `
                    <tr class="${turno.esFestivo ? "fila-festivo" : ""}">
                      <td><strong>${
                        turno.dia
                      }</strong><br><small>${turno.fecha.toLocaleDateString(
                    "es-ES"
                  )}</small></td>
                      <td>${badgeHTML}</td>
                      ${celda(turno.horasOrdinarias, "horas-ord")}
                      ${celda(turno.horasNocturnas, "horas-noc")}
                      ${celda(turno.horasFestivas, "horas-fest")}
                      ${celda(turno.horasNocturnasFestivas, "horas-noc-fest")}
                      ${celda(turno.extrasOrdinarias, "extras-ord")}
                      ${celda(turno.extrasNocturnas, "extras-noc")}
                      ${celda(turno.extrasFestivas, "extras-fest")}
                      ${celda(turno.extrasNocturnasFestivas, "extras-noc-fest")}
                      ${celda(totalHorasTurno, "horas-turno")}
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
            <!-- Pie de tabla con los totales de la semana -->
            <tfoot>
              <tr class="fila-total">
                <td colspan="2"><strong>TOTAL SEMANA</strong></td>
                <td class="horas-ord"><strong>${semana.resumen.horasOrdinarias.toFixed(2)}</strong></td>
                <td class="horas-noc"><strong>${semana.resumen.horasNocturnas.toFixed(2)}</strong></td>
                <td class="horas-fest"><strong>${semana.resumen.horasFestivas.toFixed(2)}</strong></td>
                <td class="horas-noc-fest"><strong>${semana.resumen.horasNocturnasFestivas.toFixed(2)}</strong></td>
                <td class="extras-ord"><strong>${semana.resumen.extrasOrdinarias.toFixed(2)}</strong></td>
                <td class="extras-noc"><strong>${semana.resumen.extrasNocturnas.toFixed(2)}</strong></td>
                <td class="extras-fest"><strong>${semana.resumen.extrasFestivas.toFixed(2)}</strong></td>
                <td class="extras-noc-fest"><strong>${semana.resumen.extrasNocturnasFestivas.toFixed(2)}</strong></td>
                <td class="horas-turno"><strong>${(
                  semana.resumen.horasOrdinarias +
                  semana.resumen.horasNocturnas +
                  semana.resumen.horasFestivas +
                  semana.resumen.horasNocturnasFestivas +
                  semana.resumen.extrasOrdinarias +
                  semana.resumen.extrasNocturnas +
                  semana.resumen.extrasFestivas +
                  semana.resumen.extrasNocturnasFestivas
                ).toFixed(2)}</strong></td>
              </tr>
              ${
                semana.resumen.horasDeuda > 0
                  ? `
              <tr class="fila-deuda">
                <td colspan="10"><strong>Horas Faltantes en la Semana</strong></td>
                <td><strong>${semana.resumen.horasDeuda.toFixed(2)}</strong></td>
              </tr>
              `
                  : ""
              }
            </tfoot>
          </table>
        </div>
      `;
      // Añade el bloque de la semana al contenedor principal.
      bodyEmpleado.appendChild(divSemana);
    });

      // Evento para colapsar/expandir
      const header = seccionEmpleado.querySelector(".empleado-header");
      header.addEventListener("click", () => {
        header.classList.toggle("collapsed");
        bodyEmpleado.classList.toggle("collapsed");
      });
    });

  }

  /**
   * Muestra el resumen total del período
   */
  /**
   * Suma de todos los resúmenes semanales de un empleado (misma fuente para pantalla y Excel).
   */
  mostrarResumenTotal() {
    // Acumula los resúmenes de todas las semanas en un solo objeto.
    const resumenesPorEmpleado = [];

    this._empleadosEnResultados().forEach(empleado => {
        if (!empleado.resultados) return;

        const resumenTotalEmpleado = this.calcularResumenPeriodo(empleado);

        resumenesPorEmpleado.push({
            empleado: empleado,
            resumen: resumenTotalEmpleado
      });
    });

    const conf = this.configuracion;

    // Dibuja la grilla con el resumen total de cada tipo de hora.
    const contenedor = document.getElementById("grid-resumen-total");
    contenedor.innerHTML = "";

    resumenesPorEmpleado.forEach(({ empleado, resumen }) => {
        const divEmpleado = document.createElement('div');
        divEmpleado.className = 'empleado-seccion';
        divEmpleado.innerHTML = `
            <div class="empleado-header"><h3>${empleado.nombre}</h3> <span class="toggle-icon">▼</span></div>
            <div class="empleado-body">
                <div class="grid-resumen">
                    <div class="item-resumen">
                        <span class="etiqueta">Total Horas Trabajadas:</span>
                        <span class="valor">${resumen.totalHoras.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen">
                        <span class="etiqueta">Horas Ordinarias:</span>
                        <span class="valor">${resumen.horasOrdinarias.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen reconocida-incapacidad">
                        <span class="etiqueta">Horas reconocidas por incapacidad:</span>
                        <span class="valor">${resumen.horasIncapacidad.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen reconocida-vacaciones">
                        <span class="etiqueta">Horas reconocidas por vacaciones:</span>
                        <span class="valor">${resumen.horasVacaciones.toFixed(2)}</span>
                    </div>
                    ${resumen.horasReconocidas - resumen.horasIncapacidad - resumen.horasVacaciones > 0.004 ? `
                    <div class="item-resumen">
                        <span class="etiqueta">Horas reconocidas por otros conceptos:</span>
                        <span class="valor">${(resumen.horasReconocidas - resumen.horasIncapacidad - resumen.horasVacaciones).toFixed(2)}</span>
                    </div>` : ""}
                    <div class="item-resumen recargo-nocturno">
                        <span class="etiqueta">Recargo Nocturno (${this.textoPorcentajePeriodo(empleado, "recargoNocturno")}):</span>
                        <span class="valor">${resumen.horasNocturnas.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen recargo-festivo">
                        <span class="etiqueta">Recargo Festivo (${this.textoPorcentajePeriodo(empleado, "recargoFestivo")}):</span>
                        <span class="valor">${resumen.horasFestivas.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen recargo-noc-festivo">
                        <span class="etiqueta">Recargo Noc. Festivo (${this.textoPorcentajePeriodo(empleado, "recargoNocturnoFestivo")}):</span>
                        <span class="valor">${resumen.horasNocturnasFestivas.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen extra-ordinaria">
                        <span class="etiqueta">Extra Ordinaria (${this.textoPorcentajePeriodo(empleado, "extraDiurna")}):</span>
                        <span class="valor">${resumen.extrasOrdinarias.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen extra-nocturna">
                        <span class="etiqueta">Extra Nocturna (${this.textoPorcentajePeriodo(empleado, "extraNocturna")}):</span>
                        <span class="valor">${resumen.extrasNocturnas.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen extra-festiva">
                        <span class="etiqueta">Extra Festiva (${this.textoPorcentajePeriodo(empleado, "extraDiurnaFestiva")}):</span>
                        <span class="valor">${resumen.extrasFestivas.toFixed(2)}</span>
                    </div>
                    <div class="item-resumen extra-noc-festiva">
                        <span class="etiqueta">Extra Noc. Festiva (${this.textoPorcentajePeriodo(empleado, "extraNocturnaFestiva")}):</span>
                        <span class="valor">${resumen.extrasNocturnasFestivas.toFixed(2)}</span>
                    </div>
                    ${resumen.horasDeuda > 0 ? `
                    <div class="item-resumen deuda">
                        <span class="etiqueta">Total Horas Faltantes:</span>
                        <span class="valor">${resumen.horasDeuda.toFixed(2)}</span>
                    </div>` : ""}
                </div>
            </div>
        `;
        contenedor.appendChild(divEmpleado);

        const header = divEmpleado.querySelector('.empleado-header');
        const body = divEmpleado.querySelector('.empleado-body');
        header.addEventListener('click', () => {
            header.classList.toggle('collapsed');
            body.classList.toggle('collapsed');
        });
    });
  }

  /**
   * Muestra la liquidación de pago basada en el salario.
   */
  mostrarLiquidacion() {
    const contenedor = document.getElementById("liquidacion-pago");
    contenedor.innerHTML = "";

    this._empleadosEnResultados().forEach(empleado => {
        if (!empleado.resultados || !empleado.salario || empleado.salario <= 0) {
            return; // No muestra liquidación si no hay datos o salario
        }

        const salarioMensual = empleado.salario;
        const nombreEmpleado = empleado.nombre;
        const documentoEmpleado = empleado.documento;

        // Misma fuente que la hoja "Liquidación de Pago" del Excel
        const liquidacion = this.calcularLiquidacionEmpleado(empleado);
        const valorHoraOrdinaria = liquidacion.valorHoraOrdinaria;
        const totalAPagar = liquidacion.total;
        const moneda = (v) => v.toLocaleString("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

        const filasTabla = liquidacion.conceptos.map((c) => `
                <tr>
                    <td>${c.etiqueta}</td>
                    <td>${c.horas.toFixed(2)}</td>
                    <td class="col-moneda">${moneda(c.valorUnitario)}</td>
                    <td class="col-moneda">${moneda(c.subtotal)}</td>
                </tr>
            `).join("");

        const opcionesMoneda = { style: "currency", currency: "COP", maximumFractionDigits: 0 };

        const divLiquidacion = document.createElement('div');
        divLiquidacion.className = 'liquidacion-contenedor';
        divLiquidacion.innerHTML = `
            <h3>Liquidación de Pago - ${nombreEmpleado} (${documentoEmpleado})</h3>
            <p class="info-salario">
                Salario Base: <strong>${salarioMensual.toLocaleString("es-CO", opcionesMoneda)}</strong> |
                Valor Hora Ordinaria: <strong>${valorHoraOrdinaria.toLocaleString("es-CO", opcionesMoneda)}</strong>
            </p>
            <div class="tabla-contenedor">
                <table class="tabla-turnos tabla-liquidacion">
                    <thead><tr><th>Concepto</th><th>Cantidad Horas</th><th class="col-moneda">Valor Unitario</th><th class="col-moneda">Subtotal</th></tr></thead>
                    <tbody>${filasTabla}</tbody>
                    <tfoot>
                        <tr class="fila-total-liquidacion">
                            <td colspan="3">TOTAL ADICIONALES A PAGAR</td>
                            <td class="col-moneda">${totalAPagar.toLocaleString("es-CO", opcionesMoneda)}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        `;
        contenedor.appendChild(divLiquidacion);
      });
  }

  /**
   * Cambia entre pestañas de resultados
   */
  cambiarPestana(pestana) {
    // Quita la clase 'activa' de todas las pestañas y contenidos.
    document
      .querySelectorAll(".pestana")
      .forEach((p) => p.classList.remove("activa"));
    document
      .querySelectorAll(".contenido-pestana")
      .forEach((c) => c.classList.remove("activo"));

    // Añade la clase 'activa' a la pestaña y contenido seleccionados.
    document
      .querySelector(`[data-pestana="${pestana}"]`)
      .classList.add("activa");
    document.getElementById(`contenido-${pestana}`).classList.add("activo");
  }

  /**
   * Limpia todo el formulario
   */
}

SistemaTurnosMejorado.incorporar(PantallaDeResultados);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
