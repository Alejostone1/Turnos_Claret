/**
 * Control de Turnos — Maestro de empleados (guardar una vez y reutilizar en cada
 * período, carga desde Excel) y copia de turnos entre empleados.
 * Estos métodos forman parte de SistemaTurnosMejorado (archivos/TURNOS.js).
 */
(function (SistemaTurnosMejorado) {
class MaestroDeEmpleados {
  static get CLAVE_MAESTRO() {
    return "empleadosMaestro_v1";
  }

  /** Columnas del formato de carga (en este orden). */
  static get COLUMNAS_MAESTRO() {
    return ["Documento", "Nombre completo", "Salario mensual", "Cargo"];
  }

  // ---------------------------------------------------------------- datos

  leerMaestro() {
    try {
      const lista = JSON.parse(localStorage.getItem(SistemaTurnosMejorado.CLAVE_MAESTRO) || "[]");
      return Array.isArray(lista) ? lista : [];
    } catch (e) {
      return [];
    }
  }

  guardarMaestro(lista) {
    const ordenada = [...lista].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
    localStorage.setItem(SistemaTurnosMejorado.CLAVE_MAESTRO, JSON.stringify(ordenada));
    return ordenada;
  }

  buscarEnMaestro(documento) {
    const doc = this.normalizarDocumento(documento);
    return this.leerMaestro().find((e) => e.documento === doc) || null;
  }

  /**
   * Revisa los datos de un empleado del maestro. Devuelve el empleado normalizado
   * o { error } con el motivo.
   */
  normalizarEmpleadoMaestro({ documento, nombre, salario, cargo }) {
    const docTexto = String(documento ?? "").trim();
    const doc = this.normalizarDocumento(docTexto);
    if (!doc) return { error: "Falta el documento." };
    if (!this.esDocumentoValido(docTexto.replace(/[.\s-]/g, ""))) return { error: `El documento "${docTexto}" solo puede tener números.` };
    const nom = String(nombre ?? "").trim().replace(/\s+/g, " ");
    if (!nom) return { error: "Falta el nombre." };
    const sal = typeof salario === "number" ? Math.round(salario) : Number(String(salario ?? "").replace(/[^\d]/g, ""));
    if (!Number.isFinite(sal) || sal <= 0) return { error: "Falta el salario o no es un número." };
    return { documento: doc, nombre: nom, salario: sal, cargo: String(cargo ?? "").trim() };
  }

  /** Crea o actualiza un empleado del maestro. Devuelve "nuevo", "actualizado" o { error }. */
  guardarEmpleadoMaestro(datos) {
    const emp = this.normalizarEmpleadoMaestro(datos);
    if (emp.error) return emp;
    const lista = this.leerMaestro();
    const i = lista.findIndex((e) => e.documento === emp.documento);
    if (i >= 0) lista[i] = { ...lista[i], ...emp };
    else lista.push(emp);
    this.guardarMaestro(lista);
    return i >= 0 ? "actualizado" : "nuevo";
  }

  eliminarEmpleadoMaestro(documento) {
    this.guardarMaestro(this.leerMaestro().filter((e) => e.documento !== documento));
  }

  /**
   * Carga filas leídas de un Excel o CSV (la primera fila con "Documento" es el encabezado).
   * @returns {{nuevos:number, actualizados:number, errores:Array<{fila:number, mensaje:string}>}}
   */
  importarMaestroDesdeFilas(filas) {
    const resultado = { nuevos: 0, actualizados: 0, errores: [] };
    const norm = (v) => this._normalizarTexto(v);
    const filaEncabezado = filas.findIndex((f) => Array.isArray(f) && f.some((c) => norm(c).startsWith("documento")));
    if (filaEncabezado < 0) {
      resultado.errores.push({ fila: 1, mensaje: "No se encontró la fila de títulos (Documento, Nombre completo, Salario mensual, Cargo)." });
      return resultado;
    }
    const titulos = filas[filaEncabezado].map(norm);
    const col = (...opciones) => titulos.findIndex((t) => opciones.some((o) => t.startsWith(o)));
    const cDoc = col("documento", "cedula");
    const cNom = col("nombre");
    const cSal = col("salario");
    const cCar = col("cargo");
    if (cDoc < 0 || cNom < 0 || cSal < 0) {
      resultado.errores.push({ fila: filaEncabezado + 1, mensaje: "Faltan columnas: se necesitan Documento, Nombre completo y Salario mensual." });
      return resultado;
    }
    const vistos = new Set();
    filas.slice(filaEncabezado + 1).forEach((f, k) => {
      const numeroFila = filaEncabezado + 2 + k;
      if (!Array.isArray(f) || f.every((c) => String(c ?? "").trim() === "")) return;
      const doc = typeof f[cDoc] === "number" ? String(Math.round(f[cDoc])) : f[cDoc];
      const emp = this.normalizarEmpleadoMaestro({ documento: doc, nombre: f[cNom], salario: f[cSal], cargo: cCar >= 0 ? f[cCar] : "" });
      if (emp.error) { resultado.errores.push({ fila: numeroFila, mensaje: emp.error }); return; }
      if (vistos.has(emp.documento)) { resultado.errores.push({ fila: numeroFila, mensaje: `El documento ${emp.documento} está repetido en el archivo.` }); return; }
      vistos.add(emp.documento);
      const r = this.guardarEmpleadoMaestro(emp);
      if (r === "nuevo") resultado.nuevos++;
      else if (r === "actualizado") resultado.actualizados++;
    });
    return resultado;
  }

  /** Hojas del formato de carga: ejemplo e instrucciones (o la lista actual). */
  construirFormatoMaestro(conEmpleados = false) {
    const filas = [SistemaTurnosMejorado.COLUMNAS_MAESTRO];
    const lista = conEmpleados ? this.leerMaestro() : [];
    if (lista.length) lista.forEach((e) => filas.push([e.documento, e.nombre, e.salario, e.cargo || ""]));
    else filas.push(["1012345678", "Ana María Pérez Gómez", this.salarioMinimo(), "Auxiliar de enfermería"], ["0098765432", "Luis Carlos Gómez Ruiz", 2500000, "Jefe de turno"]);
    const instrucciones = [
      ["Cómo llenar el formato"],
      ["1. Una fila por empleado, desde la fila 2 de la hoja Empleados. No cambie los títulos."],
      ["2. Documento: solo números, sin puntos ni espacios. Si empieza por 0, déjelo como texto (así está la columna)."],
      ["3. Nombre completo: nombres y apellidos."],
      [`4. Salario mensual: solo el número, sin $ ni puntos. Ejemplo: ${this.salarioMinimo()}.`],
      ["5. Cargo: opcional."],
      ["6. Si un documento ya existe en el sistema, se actualizan su nombre, salario y cargo."],
      ["7. Guarde el archivo y en el sistema use: Empleados → Cargar desde Excel."],
    ];
    return [
      { nombre: "Empleados", filas, cols: [18, 40, 18, 30], encabezados: [0], totales: [], formatos: { 2: '"$"#,##0' }, rellenos: [], congelarFilas: 1, columnasTexto: [0] },
      { nombre: "Instrucciones", filas: instrucciones, cols: [100], encabezados: [0], totales: [], formatos: {}, rellenos: [], sinBordes: instrucciones.map((_, i) => i).slice(1) },
    ];
  }

  descargarFormatoMaestro(conEmpleados = false) {
    if (typeof XLSX === "undefined") { this.mostrarNotificacion("No se pudo cargar la librería de Excel.", "error"); return; }
    const wb = XLSX.utils.book_new();
    this.construirFormatoMaestro(conEmpleados).forEach((h) => {
      const ws = this._crearHojaExcel(h);
      (h.columnasTexto || []).forEach((c) => {
        for (let r = 1; r < h.filas.length; r++) {
          const ref = XLSX.utils.encode_cell({ r, c });
          if (ws[ref]) { ws[ref].t = "s"; ws[ref].v = String(ws[ref].v); ws[ref].z = "@"; ws[ref].s = { ...(ws[ref].s || {}), numFmt: "@" }; }
        }
      });
      XLSX.utils.book_append_sheet(wb, ws, h.nombre);
    });
    XLSX.writeFile(wb, conEmpleados ? "Empleados Control de Turnos.xlsx" : "Formato carga de empleados.xlsx", { cellStyles: true });
  }

  /** Lee un .xlsx, .xls o .csv elegido por el usuario y lo carga al maestro. */
  async cargarMaestroDesdeArchivo(archivo) {
    if (!archivo) return null;
    if (typeof XLSX === "undefined") { this.mostrarNotificacion("No se pudo cargar la librería de Excel.", "error"); return null; }
    const datos = await archivo.arrayBuffer();
    const wb = XLSX.read(datos, { type: "array" });
    const hoja = wb.Sheets["Empleados"] || wb.Sheets[wb.SheetNames[0]];
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: "" });
    return this.importarMaestroDesdeFilas(filas);
  }

  // ---------------------------------------------------------------- pantalla del maestro

  abrirMaestroEmpleados() {
    this.navegarA("seccion-empleados");
    this.renderMaestroEmpleados();
  }

  renderMaestroEmpleados() {
    const cont = document.getElementById("maestro-lista");
    if (!cont) return;
    const filtro = this._normalizarTexto(document.getElementById("maestro-buscar")?.value || "");
    const lista = this.leerMaestro();
    const visibles = lista.filter((e) => !filtro || this._normalizarTexto(`${e.documento} ${e.nombre} ${e.cargo}`).includes(filtro));
    const contador = document.getElementById("maestro-contador");
    if (contador) contador.textContent = lista.length === 1 ? "1 empleado" : `${lista.length} empleados`;
    const esc = (v) => this._escaparHTML(v);
    cont.innerHTML = visibles.length ? `
      <div class="maestro-tabla" role="table" aria-label="Empleados guardados">
        <div class="maestro-fila maestro-fila-titulos" role="row">
          <span role="columnheader">Documento</span><span role="columnheader">Nombre</span><span role="columnheader">Cargo</span><span role="columnheader">Salario</span><span></span>
        </div>
        ${visibles.map((e) => `
        <div class="maestro-fila" role="row">
          <span class="maestro-doc" role="cell">${esc(e.documento)}</span>
          <span class="maestro-nombre" role="cell">${esc(e.nombre)}</span>
          <span class="maestro-cargo" role="cell">${esc(e.cargo || "")}</span>
          <span class="maestro-salario" role="cell">$ ${this._formatoPesos(e.salario)}</span>
          <span class="maestro-acciones" role="cell">
            <button type="button" class="btn-accion" data-maestro-editar="${esc(e.documento)}">Editar</button>
            <button type="button" class="btn-accion btn-accion-peligro" data-maestro-eliminar="${esc(e.documento)}">Eliminar</button>
          </span>
        </div>`).join("")}
      </div>`
      : `<p class="maestro-vacio">${lista.length ? "Ningún empleado coincide con la búsqueda." : "Aún no hay empleados guardados. Agréguelos uno a uno o cárguelos desde Excel con el formato."}</p>`;
  }

  _mostrarResultadoCarga(r) {
    const el = document.getElementById("maestro-resultado-carga");
    if (!el || !r) return;
    const partes = [`${r.nuevos} ${r.nuevos === 1 ? "nuevo" : "nuevos"}`, `${r.actualizados} ${r.actualizados === 1 ? "actualizado" : "actualizados"}`];
    if (r.errores.length) partes.push(`${r.errores.length} ${r.errores.length === 1 ? "fila con error" : "filas con error"}`);
    el.hidden = false;
    el.className = `maestro-resultado${r.errores.length ? " con-errores" : ""}`;
    el.innerHTML = `<strong>Carga terminada:</strong> ${partes.join(" · ")}.${r.errores.length
      ? `<ul>${r.errores.slice(0, 20).map((x) => `<li>Fila ${x.fila}: ${this._escaparHTML(x.mensaje)}</li>`).join("")}${r.errores.length > 20 ? `<li>y ${r.errores.length - 20} más.</li>` : ""}</ul>`
      : ""}`;
  }

  abrirModalMaestroEmpleado(documento = null) {
    const modal = document.getElementById("modal-maestro-empleado");
    if (!modal) return;
    const e = documento ? this.buscarEnMaestro(documento) : null;
    const campo = (id) => document.getElementById(id);
    campo("titulo-modal-maestro").textContent = e ? "Editar empleado" : "Nuevo empleado";
    campo("maestro-documento").value = e ? e.documento : "";
    campo("maestro-documento").readOnly = Boolean(e);
    campo("maestro-nombre").value = e ? e.nombre : "";
    campo("maestro-salario").value = this._formatoPesos(e ? e.salario : this.salarioMinimo());
    campo("maestro-cargo").value = e ? e.cargo || "" : "";
    campo("error-modal-maestro").textContent = "";
    modal.style.display = "flex";
    setTimeout(() => campo(e ? "maestro-nombre" : "maestro-documento").focus(), 50);
  }

  _guardarDesdeModalMaestro() {
    const campo = (id) => document.getElementById(id);
    const datos = {
      documento: campo("maestro-documento").value,
      nombre: campo("maestro-nombre").value,
      salario: campo("maestro-salario").value,
      cargo: campo("maestro-cargo").value,
    };
    const emp = this.normalizarEmpleadoMaestro(datos);
    if (emp.error) { campo("error-modal-maestro").textContent = emp.error; return; }
    if (emp.salario < this.salarioMinimo() && !confirm(`El salario ($ ${this._formatoPesos(emp.salario)}) es menor al salario mínimo ($ ${this._formatoPesos(this.salarioMinimo())}). ¿Desea guardarlo así?`)) return;
    const r = this.guardarEmpleadoMaestro(emp);
    document.getElementById("modal-maestro-empleado").style.display = "none";
    this.renderMaestroEmpleados();
    this._actualizarListaSugerencias();
    this.mostrarNotificacion(r === "nuevo" ? `${emp.nombre} quedó guardado.` : `Se actualizaron los datos de ${emp.nombre}.`, "success");
  }

  /** Sugerencias del campo Documento al agregar un empleado al período. */
  _actualizarListaSugerencias() {
    const lista = document.getElementById("lista-maestro-empleados");
    if (!lista) return;
    lista.innerHTML = this.leerMaestro().map((e) => `<option value="${this._escaparHTML(e.documento)}">${this._escaparHTML(e.nombre)}</option>`).join("");
  }

  /** Al escribir un documento conocido en el modal de empleado, completa nombre y salario. */
  _autocompletarDesdeMaestro() {
    const doc = document.getElementById("modal-documento");
    if (!doc || doc.readOnly) return;
    const e = this.buscarEnMaestro(doc.value);
    const ayuda = document.getElementById("ayuda-maestro");
    if (e) {
      document.getElementById("modal-nombre").value = e.nombre;
      document.getElementById("modal-salario").value = this._formatoPesos(e.salario);
    }
    if (ayuda) ayuda.textContent = e ? `Encontrado en Empleados: ${e.nombre}${e.cargo ? ` · ${e.cargo}` : ""}` : "";
  }

  // ---------------------------------------------------------------- agregar del maestro al período

  abrirModalElegirEmpleados() {
    const modal = document.getElementById("modal-elegir-empleados");
    if (!modal) return;
    const buscar = document.getElementById("elegir-buscar");
    if (buscar) buscar.value = "";
    this._renderElegirEmpleados();
    modal.style.display = "flex";
    setTimeout(() => buscar?.focus(), 50);
  }

  _renderElegirEmpleados() {
    const cont = document.getElementById("elegir-lista");
    if (!cont) return;
    const filtro = this._normalizarTexto(document.getElementById("elegir-buscar")?.value || "");
    const marcados = new Set([...cont.querySelectorAll("input[type=checkbox]:checked")].map((c) => c.value));
    const lista = this.leerMaestro().filter((e) => !filtro || this._normalizarTexto(`${e.documento} ${e.nombre} ${e.cargo}`).includes(filtro));
    const esc = (v) => this._escaparHTML(v);
    cont.innerHTML = lista.length ? lista.map((e) => {
      const yaEsta = this.empleados.has(e.documento);
      return `
        <label class="elegir-fila${yaEsta ? " ya-esta" : ""}">
          <input type="checkbox" value="${esc(e.documento)}"${yaEsta ? " disabled" : marcados.has(e.documento) ? " checked" : ""}>
          <span class="elegir-nombre">${esc(e.nombre)}<small>${esc(e.documento)}${e.cargo ? ` · ${esc(e.cargo)}` : ""}</small></span>
          <span class="elegir-salario">${yaEsta ? "Ya está en el período" : `$ ${this._formatoPesos(e.salario)}`}</span>
        </label>`;
    }).join("") : `<p class="maestro-vacio">${this.leerMaestro().length ? "Ningún empleado coincide." : "No hay empleados guardados. Agréguelos en Empleados."}</p>`;
    this._actualizarContadorElegidos();
  }

  _actualizarContadorElegidos() {
    const n = document.querySelectorAll("#elegir-lista input[type=checkbox]:checked").length;
    const boton = document.getElementById("btn-confirmar-elegir");
    if (boton) {
      boton.disabled = n === 0;
      boton.textContent = n ? `Agregar ${n} ${n === 1 ? "empleado" : "empleados"}` : "Agregar";
    }
  }

  /** Agrega al período a los empleados del maestro indicados. Devuelve cuántos se agregaron. */
  agregarEmpleadosDelMaestro(documentos) {
    const inicio = document.getElementById("fecha-inicio")?.value;
    const fin = document.getElementById("fecha-fin")?.value;
    if (!inicio || !fin) return 0;
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    let agregados = 0;
    documentos.forEach((doc) => {
      const e = this.buscarEnMaestro(doc);
      if (!e || this.empleados.has(e.documento)) return;
      if (this.agregarEmpleado(e.documento, e.nombre, e.salario, inicio, fin)) agregados++;
    });
    if (agregados) {
      this.empleadosAgregados = (this.empleadosAgregados || 0) + agregados;
      this.mostrarFormularioTurnos();
      this.guardarEstadoProgramacion();
    }
    return agregados;
  }

  // ---------------------------------------------------------------- copiar turnos

  /**
   * Copia los turnos de un empleado a otro: todo el período o una semana.
   * Copia también los días de otro período que se ven en la semana (sirven para el cálculo).
   * @returns {number} días copiados
   */
  copiarTurnosEntreEmpleados(origenDoc, destinoDoc, semanaNumero = null) {
    const origen = this.empleados.get(origenDoc);
    const destino = this.empleados.get(destinoDoc);
    if (!origen || !destino || origen === destino) return 0;
    this._sincronizarTurnosDesdeDOM(origen);
    this._sincronizarTurnosDesdeDOM(destino);
    let copiados = 0;
    destino.semanas.forEach((semana) => {
      if (semanaNumero !== null && semana.numero !== semanaNumero) return;
      semana.dias.forEach((dia) => {
        const clave = this._fechaKey(dia.fecha);
        const turno = origen.turnosGuardados.get(clave);
        if (turno && turno.turno) {
          destino.turnosGuardados.set(clave, JSON.parse(JSON.stringify(turno)));
          copiados++;
        } else {
          destino.turnosGuardados.delete(clave);
        }
      });
    });
    destino.resultados = null;
    destino.preGuardado = false;
    return copiados;
  }

  abrirModalCopiarTurnos(destinoDoc) {
    const modal = document.getElementById("modal-copiar-turnos");
    const destino = this.empleados.get(destinoDoc);
    if (!modal || !destino) return;
    const otros = [...this.empleados.values()].filter((e) => e.documento !== destinoDoc);
    const campo = (id) => document.getElementById(id);
    campo("copiar-destino").textContent = destino.nombre;
    campo("copiar-origen").innerHTML = otros.length
      ? otros.map((e) => `<option value="${this._escaparHTML(e.documento)}">${this._escaparHTML(e.nombre)} (${this._escaparHTML(e.documento)})</option>`).join("")
      : '<option value="">No hay otros empleados en el período</option>';
    campo("copiar-semana").innerHTML = destino.semanas.map((s) =>
      `<option value="${s.numero}">Semana ${s.numero}: ${s.inicioSemana.toLocaleDateString("es-CO")} a ${s.finSemana.toLocaleDateString("es-CO")}</option>`).join("");
    const todo = document.querySelector('input[name="copiar-alcance"][value="todo"]');
    if (todo) todo.checked = true;
    campo("copiar-semana").disabled = true;
    campo("btn-confirmar-copiar").disabled = !otros.length;
    modal.dataset.destino = destinoDoc;
    modal.style.display = "flex";
  }

  _confirmarCopiaTurnos() {
    const modal = document.getElementById("modal-copiar-turnos");
    const destinoDoc = modal.dataset.destino;
    const origenDoc = document.getElementById("copiar-origen").value;
    const porSemana = document.querySelector('input[name="copiar-alcance"]:checked')?.value === "semana";
    const semana = porSemana ? Number(document.getElementById("copiar-semana").value) : null;
    const origen = this.empleados.get(origenDoc);
    const destino = this.empleados.get(destinoDoc);
    if (!origen || !destino) return;
    const alcance = porSemana ? `la semana ${semana}` : "todo el período";
    if (!confirm(`Se reemplazarán los turnos de ${destino.nombre} en ${alcance} por los de ${origen.nombre}. ¿Continuar?`)) return;
    this.empleados.forEach((emp) => this._sincronizarTurnosDesdeDOM(emp));
    const dias = this.copiarTurnosEntreEmpleados(origenDoc, destinoDoc, semana);
    modal.style.display = "none";
    this.mostrarFormularioTurnos();
    this.guardarEstadoProgramacion();
    this.mostrarNotificacion(`Se copiaron ${dias} ${dias === 1 ? "día" : "días"} de ${origen.nombre} a ${destino.nombre}. Revise y pre-guarde.`, "success");
  }

  // ---------------------------------------------------------------- eventos

  configurarEventosEmpleados() {
    if (typeof document === "undefined" || this._eventosEmpleados) return;
    this._eventosEmpleados = true;
    const $ = (id) => document.getElementById(id);
    const enClic = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };

    enClic("btn-maestro-empleados", () => this.abrirMaestroEmpleados());
    enClic("btn-maestro-volver", () => this.navegarA("seccion-configuracion"));
    enClic("btn-maestro-nuevo", () => this.abrirModalMaestroEmpleado());
    enClic("btn-maestro-formato", () => this.descargarFormatoMaestro(false));
    enClic("btn-maestro-descargar", () => this.descargarFormatoMaestro(true));
    enClic("btn-maestro-cargar", () => $("maestro-archivo")?.click());
    const archivo = $("maestro-archivo");
    if (archivo) {
      archivo.addEventListener("change", async () => {
        const f = archivo.files?.[0];
        archivo.value = "";
        if (!f) return;
        try {
          const r = await this.cargarMaestroDesdeArchivo(f);
          this._mostrarResultadoCarga(r);
          this.renderMaestroEmpleados();
          this._actualizarListaSugerencias();
        } catch (e) {
          this.mostrarNotificacion("No se pudo leer el archivo. Use el formato de carga (.xlsx).", "error");
        }
      });
    }
    const buscar = $("maestro-buscar");
    if (buscar) buscar.addEventListener("input", () => this.renderMaestroEmpleados());
    const lista = $("maestro-lista");
    if (lista) {
      lista.addEventListener("click", (e) => {
        const editar = e.target.closest("[data-maestro-editar]");
        const eliminar = e.target.closest("[data-maestro-eliminar]");
        if (editar) this.abrirModalMaestroEmpleado(editar.dataset.maestroEditar);
        if (eliminar) {
          const emp = this.buscarEnMaestro(eliminar.dataset.maestroEliminar);
          if (emp && confirm(`¿Eliminar a ${emp.nombre} de Empleados? No afecta los períodos ya programados.`)) {
            this.eliminarEmpleadoMaestro(emp.documento);
            this.renderMaestroEmpleados();
            this._actualizarListaSugerencias();
          }
        }
      });
    }
    // Modal del maestro
    enClic("btn-guardar-maestro", () => this._guardarDesdeModalMaestro());
    const cerrarMaestro = () => { $("modal-maestro-empleado").style.display = "none"; };
    enClic("btn-cancelar-maestro", cerrarMaestro);
    enClic("btn-cerrar-modal-maestro", cerrarMaestro);
    const salario = $("maestro-salario");
    if (salario) salario.addEventListener("input", () => { const d = salario.value.replace(/\D/g, ""); salario.value = d ? this._formatoPesos(d) : ""; });
    const docMaestro = $("maestro-documento");
    if (docMaestro) docMaestro.addEventListener("input", () => { docMaestro.value = docMaestro.value.replace(/\D/g, ""); });

    // Agregar del maestro al período
    enClic("btn-agregar-del-maestro", () => this.abrirModalElegirEmpleados());
    const cerrarElegir = () => { $("modal-elegir-empleados").style.display = "none"; };
    enClic("btn-cancelar-elegir", cerrarElegir);
    enClic("btn-cerrar-modal-elegir", cerrarElegir);
    enClic("btn-elegir-manual", () => { cerrarElegir(); this.abrirModalEmpleado(); });
    const elegirBuscar = $("elegir-buscar");
    if (elegirBuscar) elegirBuscar.addEventListener("input", () => this._renderElegirEmpleados());
    const elegirLista = $("elegir-lista");
    if (elegirLista) elegirLista.addEventListener("change", () => this._actualizarContadorElegidos());
    enClic("btn-elegir-todos", () => {
      document.querySelectorAll("#elegir-lista input[type=checkbox]:not(:disabled)").forEach((c) => { c.checked = true; });
      this._actualizarContadorElegidos();
    });
    enClic("btn-confirmar-elegir", () => {
      const docs = [...document.querySelectorAll("#elegir-lista input[type=checkbox]:checked")].map((c) => c.value);
      const n = this.agregarEmpleadosDelMaestro(docs);
      cerrarElegir();
      if (n) this.mostrarNotificacion(`${n} ${n === 1 ? "empleado agregado" : "empleados agregados"} al período.`, "success");
    });

    // Modal de empleado del período: sugerencias y autocompletar
    const modalDoc = $("modal-documento");
    if (modalDoc) modalDoc.addEventListener("input", () => this._autocompletarDesdeMaestro());

    // Copiar turnos
    const contenedor = $("contenedor-semanas");
    if (contenedor) {
      contenedor.addEventListener("click", (e) => {
        const b = e.target.closest("[data-copiar-turnos]");
        if (b) this.abrirModalCopiarTurnos(b.dataset.copiarTurnos);
      });
    }
    document.querySelectorAll('input[name="copiar-alcance"]').forEach((r) => {
      r.addEventListener("change", () => { $("copiar-semana").disabled = r.value !== "semana" || !r.checked; });
    });
    enClic("btn-confirmar-copiar", () => this._confirmarCopiaTurnos());
    const cerrarCopiar = () => { $("modal-copiar-turnos").style.display = "none"; };
    enClic("btn-cancelar-copiar", cerrarCopiar);
    enClic("btn-cerrar-modal-copiar", cerrarCopiar);

    this._actualizarListaSugerencias();
  }
}

SistemaTurnosMejorado.incorporar(MaestroDeEmpleados);
})(typeof SistemaTurnosMejorado !== "undefined" ? SistemaTurnosMejorado : require("../TURNOS.js"));
