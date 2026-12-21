# Manual de usuario
## Control de Turnos y Horas Extras · Versión 12

Este manual explica, paso a paso y sin términos técnicos, cómo programar los turnos de los empleados, revisar sus horas extras y recargos, y descargar el informe para nómina.

---

## 1. ¿Qué hace el sistema?

1. Usted indica el **período** (por ejemplo, del 1 al 30 de noviembre).
2. Agrega a los **empleados**.
3. Asigna a cada día un **turno** (Día, Noche, 24 horas…) o una **novedad** (incapacidad, vacaciones, permiso…).
4. El sistema calcula solo las **horas ordinarias, nocturnas, festivas y extras** de cada semana.
5. Usted descarga un **Excel** listo para nómina.

El trabajo se hace en tres pasos, que siempre verá en la parte superior de la pantalla:

**1 Configuración → 2 Programación → 3 Resultados**

---

## 2. Antes de empezar

- Abra el sistema con doble clic en **ABRIR SISTEMA DE TURNOS** (o en la dirección web que le hayan dado).
- Use **Chrome** o **Edge**.
- Funciona **sin internet**, también para descargar el Excel.
- Lo que guarda queda en **este navegador y este computador**. Descargue un **respaldo** con frecuencia (ver la sección 11): con él recupera todo si se borra el navegador o cambia de computador.

---

## 3. Paso 1 · Configuración

![Pantalla de configuración inicial](archivos/manual/01-configuracion.png)

### 3.1 Datos del período

| Campo | Qué hacer |
|---|---|
| Fechas a liquidar | Pulse el recuadro **Desde – Hasta** para abrir el calendario. |
| Empleados | Use **−** y **+** (o escriba el número). Después puede agregar más. |
| Salario mensual base | El salario que aparecerá por defecto al agregar cada empleado. Empieza con el salario mínimo configurado. |

Debajo del título verá un resumen del período: cuántos días tiene, cuántas semanas se calculan y cuántos festivos caen entre semana.

#### Elegir las fechas en el calendario

![Calendario para elegir el período](archivos/manual/10-calendario.png)

1. Pulse el **primer día** del período y luego el **último**.
2. O use un atajo: **Mes completo**, **1 al 15** o **16 a fin de mes** (del mes que está viendo).
3. Las flechas cambian de mes. Los domingos están en rojo y los festivos tienen un punto rojo.
4. Abajo verá el resumen de lo elegido. Pulse **Aplicar**.

> El sistema siempre trabaja con **semanas de domingo a sábado**. Si el período empieza un miércoles, igual verá esa semana completa, porque los días anteriores cuentan para saber cuándo empiezan las extras.

### 3.2 Turnos

Aquí están los turnos que podrá asignar. Vienen tres turnos base:

| Turno | Color |
|---|---|
| **D** · Día | Amarillo claro |
| **N** · Noche | Azul |
| **24T** · 24 Horas | Violeta |

Cada turno muestra su horario, cuántas **horas efectivas** tiene (ya descontada la alimentación) y una **regla de 24 horas**:

- La barra de color es el horario del turno.
- La franja gris azulada es el horario nocturno (por defecto de 7:00 p. m. a 6:00 a. m.).
- La marca oscura es la pausa de alimentación.

Así puede ver de un vistazo cuántas horas de cada turno son nocturnas.

#### Crear un turno nuevo

1. Pulse **+ Nuevo turno**.
2. Escriba el **nombre** (por ejemplo, "Tarde") y un **código** corto (por ejemplo, "TR").
3. Elija la **hora de inicio** y la **hora de fin**.
4. Elija un **color**.
5. Marque si se **descuenta alimentación** en ese turno.
6. Revise la vista previa de arriba (muestra las horas efectivas) y pulse **Guardar turno**.

![Ventana para crear un turno](archivos/manual/02-nuevo-turno.png)

> Si pulsa **Cancelar**, no se crea nada.

**Consejos:**
- Si el turno termina al día siguiente (por ejemplo, de 10:00 p. m. a 6:00 a. m.), escríbalo tal cual: el sistema entiende que pasa la medianoche.
- Si la hora de inicio y la de fin son iguales (por ejemplo, 7:00 a 7:00), es un turno de **24 horas**.

#### Cambiar, desactivar o eliminar un turno

- **Editar:** abre la misma ventana para cambiar nombre, horario, color o alimentación.
- **Desactivar:** el turno deja de aparecer para asignar, pero no se borra.
- **Eliminar:** lo borra definitivamente. Si estaba asignado a algún día, el sistema le avisa cuántos días son; esos días quedan como **Libre**.
- Los turnos base (Día, Noche y 24 Horas) se pueden editar, pero no eliminar.

### 3.3 Alimentación

Elija cómo se descuenta el tiempo de comida:

| Opción | Significa |
|---|---|
| Sin descuento | No se descuenta nada. |
| Tiempo fijo | Se descuentan **30 minutos** o **1 hora**. |
| Horario | Usted indica el rango (por ejemplo, de 12:00 a 1:00). |

La alimentación se descuenta **al inicio del turno**. Debajo de las opciones verá **cómo queda el turno Día** con la alimentación elegida, por ejemplo **11,5 h de 12 h**, y la lista de turnos se actualiza al momento.

En turnos de **24 horas** se descuentan **dos** pausas.

### 3.4 Continuar

Pulse **Continuar a programación**. Se abrirá la ventana para agregar al primer empleado.

---

## 4. Paso 2 · Agregar empleados

### Empleados guardados (para no escribirlos cada período)

En el Paso 1, el botón **Empleados** abre la lista de empleados guardados. Allí puede:

- **+ Nuevo empleado:** documento, nombre, salario y cargo.
- **Cargar desde Excel:** primero pulse **Descargar formato**, llene el archivo y luego cárguelo. Si un documento ya existe, se actualizan sus datos.
- **Descargar lista actual:** baja la lista en el mismo formato, para editarla en Excel y volver a cargarla.

![Empleados guardados](archivos/manual/12-empleados.png)

**Formato de carga** (hoja *Empleados*, una fila por persona, desde la fila 2):

| Documento | Nombre completo | Salario mensual | Cargo |
|---|---|---|---|
| 1012345678 | Ana María Pérez Gómez | 1750905 | Auxiliar de enfermería |
| 0098765432 | Luis Carlos Gómez Ruiz | 2500000 | Jefe de turno |

- **Documento:** solo números, sin puntos ni espacios. Si empieza por 0, el formato lo conserva.
- **Salario mensual:** solo el número, sin $ ni puntos.
- **Cargo:** opcional.
- Al cargar, el sistema le dice cuántos empleados son nuevos, cuántos se actualizaron y qué filas tienen errores (por ejemplo, "Fila 5: Falta el documento.").

### Agregar empleados al período

Si tiene empleados guardados, al pulsar **Continuar a programación** se abre la lista para **marcarlos**. Marque los que trabajan en el período y pulse **Agregar**. También puede abrirla luego con **Agregar de Empleados**.

![Agregar empleados al período](archivos/manual/13-agregar-de-empleados.png)

### Agregar un empleado escribiendo sus datos

![Ventana para agregar un empleado](archivos/manual/03-agregar-empleado.png)

1. **Documento:** solo números, sin puntos ni espacios. Si escribe una letra, el sistema la quita.
2. **Salario mensual:** viene del dato general; puede cambiarlo.
3. **Nombre completo.**
4. **Inicio y fin del período** de este empleado (vienen del período general).
5. Pulse **Agregar empleado**.

Si escribe un documento que ya está guardado, el sistema completa el nombre y el salario. La casilla **Guardar también en Empleados** (marcada) lo deja guardado para los próximos períodos.

Si indicó varios empleados, la ventana se abre de nuevo para el siguiente. Puede agregar más cuando quiera con **+ Agregar empleado**.

### Lista de empleados

![Lista de empleados](archivos/manual/05-lista-empleados.png)

Cada empleado muestra su período, su **estado** y tres botones:

| Estado | Significa |
|---|---|
| Sin turnos | Aún no tiene turnos asignados. |
| Turnos asignados | Tiene turnos, pero no se han guardado. |
| Cambios sin guardar | Cambió algo después de guardar. |
| Guardado | Todo está guardado. |

- **Resultados:** muestra solo los resultados de ese empleado.
- **Editar:** cambia nombre, salario o fechas **sin perder** los turnos ya puestos.
- **Eliminar:** borra al empleado y su programación (pide confirmación).

---

## 5. Programar los turnos

![Selector de turnos](archivos/manual/04-selector-turnos.png)

1. Pulse sobre cualquier día.
2. Se abre un panel con dos grupos:
   - **Turnos:** Día, Noche, 24 Horas, los que usted creó, **Libre** (C) y **Turno Manual** (M).
   - **Conceptos de nómina:** Incapacitado, Vacaciones, Permiso remunerado, Ausencia y Sin contrato.
3. Pulse la tarjeta que corresponde. El día toma el color del turno.

Los días **festivos** muestran la etiqueta **Festivo**.

### Colores de las novedades

Estos son los colores de fábrica. Se pueden cambiar en **Configuración del sistema → Conceptos de nómina**, y el color nuevo se usa en todo el sistema (selector, resultados y Excel).

| Novedad | Color |
|---|---|
| Incapacidad | Azul |
| Vacaciones | Verde |
| Permiso remunerado | Verde claro |
| Ausencia | Rojo |
| Sin contrato | Gris |

### Copiar los turnos de otro empleado

Si un empleado trabaja los mismos días y turnos que otro, no los escriba de nuevo. Debajo de sus semanas pulse **Copiar turnos de…**, elija de quién copiar y si copia **todo el período** o **una semana**. Los turnos que tenía en ese rango se reemplazan. Revise y pulse **Pre-guardar**.

![Copiar turnos](archivos/manual/14-copiar-turnos.png)

### Turno Manual

Úselo cuando un día el empleado trabaja un horario especial. Al elegir **M** aparecen dos campos de hora para ese día.

---

## 6. Guardar y recuperar

Al terminar la programación de un empleado, pulse **Pre-guardar** (debajo de sus semanas). Verá **Guardado** con la fecha y hora.

- Si cambia algo después, verá **● Cambios sin guardar**.
- Si intenta cerrar la página con cambios sin guardar, el navegador le pregunta antes de salir.
- Al calcular resultados, el sistema también guarda automáticamente.

### Recuperar una programación

La próxima vez que abra el sistema verá este aviso:

![Aviso de programación guardada](archivos/manual/07-recuperar.png)

- **Continuar programación:** recupera empleados, turnos y alimentación.
- **Descartar:** borra lo guardado (pide confirmación).

---

## 7. Paso 3 · Resultados

Hay dos formas de verlos:

- **Ver resultados de [nombre]** (o el botón **Resultados** en la lista): solo ese empleado.
- **Ver Resultados** (abajo de la programación): todos los empleados.

![Resultados de un empleado](archivos/manual/06-resultados.png)

Arriba aparece el **resumen del período en pesos**: total de extras y recargos de la nómina, horas extra, horas con recargo, valor por empleado y la comparación con el **período anterior cerrado** (por ejemplo, +12 %).

![Resumen del período en pesos](archivos/manual/15-resumen-pesos.png)

Tiene tres pestañas:

1. **Resultados Semanales:** el detalle de cada día. Arriba de cada semana verá el tope de 42 horas y, si hubo incapacidad o vacaciones, cuántas horas sumaron.
2. **Resumen Total del Período:** totales del período, incluidas las horas reconocidas por incapacidad y por vacaciones.
3. **Liquidación de Pago:** el valor en pesos de recargos y extras.

**← Atrás** lo devuelve a la programación sin perder nada.

### Cerrar el período

Cuando el período esté listo, pulse **Cerrar período**. El sistema guarda una copia fija con los turnos, los resultados y las reglas de ese momento (salario mínimo, porcentajes, conceptos). Aunque después cambie la configuración, ese período siempre da los mismos números.

En el Paso 1, **Períodos cerrados** muestra la lista. De cada uno puede **Ver detalle**, **Descargar Excel** (sale igual que el día del cierre) o **Eliminar**.

![Períodos cerrados](archivos/manual/16-periodos-cerrados.png)

---

## 8. Descargar el Excel

Pulse **Exportar Resultados** (o **Exportar resultados de [nombre]** si está viendo un solo empleado). El archivo trae estas hojas:

| Hoja | Para qué sirve |
|---|---|
| Informe Horas Extras | El formato para cargar a nómina, con los códigos de cada concepto. Incluye los días de incapacidad, vacaciones y permisos. |
| Novedades de Nómina | Todas las fechas de incapacidad, vacaciones, permisos, ausencias y sin contrato, y si contaron para la jornada. |
| Reglas aplicadas | Salario mínimo, jornada, divisor, porcentajes, horario nocturno, regla de festivos y cómo cuenta cada concepto en el momento de exportar. Sirve de respaldo de la liquidación. |
| Liquidación de Pago | Valores en pesos por concepto. |
| Resumen Total Horas | Totales del período por empleado. |
| Semana 1, Semana 2… | El detalle de cada día. |
| Resumen de Turnos | Cuántos turnos de cada tipo hubo por semana. |

En **Informe Horas Extras** y **Novedades de Nómina**, una línea oscura separa cada semana (de domingo a sábado) y una línea más gruesa separa a cada empleado.

> En el Informe, los días de **incapacidad o vacaciones** muestran **7** en "Horas Trabajadas" solo cuando esas horas contaron para la jornada de la semana. Es informativo: no se suma a extras ni recargos.

---

## 9. Cómo se cuentan las horas (en palabras simples)

- Cada semana (domingo a sábado) tiene un tope de **42 horas ordinarias**.
- El sistema va sumando las horas **en el orden en que ocurren**. Lo que pase de 42 horas es **extra**.
- **Horario nocturno:** de **7:00 p. m. a 6:00 a. m.** (se puede cambiar en Configuración del sistema).
- **Domingos y festivos** generan recargo festivo.
- **Festivo entre semana trabajado:** si en esa semana (domingo a sábado) hay al menos un día **libre**, las horas del festivo **solo llevan recargo festivo**: no cuentan para las 42 horas ni son extras. Si la semana **no tiene días libres**, el festivo cuenta como cualquier día y sus horas pueden ser extras festivas.
- **Festivo no trabajado:** es descanso remunerado. No deja horas faltantes y **no baja** el tope de 42 horas para las extras.
- Un turno que empieza el sábado y termina el domingo: la parte del domingo cuenta como festiva.

Ejemplo: si el viernes, a las 3:00 p. m., el empleado completa 42 horas en la semana, todo lo que trabaje después de esa hora es extra, y será diurna o nocturna según la hora.

---

## 10. Casos especiales

### Incapacidad o vacaciones con turnos en la semana
Cada día de incapacidad o vacaciones cuenta **7 horas** para la **jornada de 42 horas** (así la semana no queda con horas faltantes), y esas horas se ven en el Excel.

Pero **no cuentan para las extras**: las horas extras salen **solo de los turnos trabajados**. Si los turnos de la semana no pasan de 42 horas, no hay extras, aunque haya incapacidad o vacaciones.

*Ejemplo:* domingo y lunes incapacitado, martes a jueves turnos de 11 horas.  
Horas trabajadas: 33. Incapacidad: 7 (solo el lunes; el domingo no cuenta).  
Extras: **0**, porque los turnos (33 h) no pasan de 42.

*Otro ejemplo:* domingo a martes incapacitado y miércoles a sábado turnos de 11 horas (44 h).  
Incapacidad: 7 el lunes y 7 el martes.  
Extras: **2 horas** (44 − 42), el sábado. La incapacidad no aumenta las extras.

### Incapacidad o vacaciones en domingo o festivo
Ese día **no cuenta** horas para la jornada.

### Toda la semana incapacitado o de vacaciones
Si en la semana **no trabajó ningún turno**, las incapacidades o vacaciones no muestran horas. Las fechas sí aparecen en el Excel.

### Permiso remunerado
Por defecto **aplica para jornada**: evita que la semana aparezca con "horas faltantes", pero no cuenta para extras.

### Ausencia
Por defecto **no aplica**: el día queda registrado y no se paga, y las horas trabajadas en la semana que pasen de 42 sí son extras.

### Semana con festivo
*Ejemplo:* domingo libre, lunes festivo trabajado (10 h) y martes a sábado turnos de 10 h.
Las 10 h del festivo llevan **recargo festivo**. Como hay un día libre, no cuentan para las 42 h.
Extras: **8 horas** (50 h de martes a sábado − 42).

Si esa misma semana no tuviera días libres, el festivo sí contaría para las extras.

### Sin contrato (ingresó o se retiró a mitad de semana)
Marque con **SC** los días en que no tenía contrato. Cada día de lunes a sábado con SC **baja el tope** de la semana en 7 horas. El domingo con SC no lo baja.

### Trabajó el domingo y no tuvo ningún día libre en la semana
Las horas de ese domingo se pagan como **extras festivas**.

### El período empieza o termina a mitad de semana
Las 42 horas siempre se cuentan de **domingo a sábado**. Si el período empieza un miércoles, los días domingo a martes de esa semana se ven más claros: son del período anterior. **Asígnelos igual** (los turnos que trabajó): el sistema los usa para saber cuándo empiezan las extras de esa semana, pero **no los paga en este período**, porque se pagaron en el anterior.

*Ejemplo:* turnos de 10 h de lunes a sábado (60 h, 18 extras en la semana). Período 1 (domingo a miércoles): paga 30 h y 0 extras. Período 2 (desde el jueves): paga el jueves, viernes y sábado, con las 18 extras de esa semana. Entre los dos se pagan 18 extras, no 36.

En resultados, la semana muestra "Días de otro período". En el Excel esos días aparecen como "En período: No" y no entran en el Informe para nómina.

### Cambié la alimentación después de programar
Vuelva al Paso 1, cambie la alimentación y pulse **Continuar a programación**. Cuando le pregunte, elija **Cancelar** para **conservar** la programación actual. Luego vuelva a calcular resultados.

### Me equivoqué en el nombre, salario o fechas de un empleado
Use **Editar** en la lista de empleados. Los turnos ya puestos se conservan.

### Eliminé un turno que estaba asignado
Los días que lo tenían quedan como **Libre**. Revíselos y asígneles otro turno.

---

## 11. Configuración del sistema (administrador)

El botón **Configuración del sistema** pide una contraseña.

![Contraseña de configuración](archivos/manual/08-clave.png)

La pantalla tiene tres pestañas:

| Pestaña | Qué se cambia |
|---|---|
| **Salario, recargos y extras** | El **salario mínimo** y, debajo, el porcentaje de cada recargo y de cada hora extra con su código para el Excel. Al lado se ve cuánto vale la hora con ese porcentaje. |
| **Horario nocturno** | La hora en que empieza y termina el horario nocturno (de ley: **7:00 p. m. a 6:00 a. m.**). Debajo se ve cómo queda cada turno (horas diurnas y nocturnas). Revise **a. m.** y **p. m.**: el sistema no deja guardar un horario nocturno "de día" (por ejemplo, de 7:00 a. m. a 7:00 p. m.), y el botón **Usar 7:00 pm a 6:00 am** lo deja como manda la ley. Si encuentra uno así guardado, lo corrige solo y avisa. |
| **Conceptos de nómina** | Para cada concepto (incapacidad, vacaciones, permiso, ausencia, sin contrato y los propios): nombre, horas por día, **cómo cuenta**, si se **informa en el Excel** y su **color**. Con **Nuevo concepto** se crea uno propio. |

![Configuración del sistema](archivos/manual/09-configuracion-sistema.png)

Los cambios **no se aplican hasta oprimir Guardar cambios**. La barra de abajo avisa cuando hay cambios sin guardar; **Descartar cambios** los deshace. Si un dato está mal (por ejemplo, un código de Excel repetido), el campo se marca en rojo y no se guarda.

Al guardar, el sistema recalcula a todos los empleados con los valores nuevos.

**Restaurar valores** carga los valores originales del sistema; se aplican al oprimir **Guardar cambios**.

### Cómo cuenta cada concepto

En cada tarjeta de concepto elija una opción:

| Opción | Qué hace |
|---|---|
| **No aplica** | Solo se registra el día. No cuenta para la jornada ni para extras. |
| **Aplica para jornada** | Sus horas cubren la jornada de 42 h (la semana no queda con horas faltantes). No cuenta para extras: las extras salen solo de las horas trabajadas. |
| **Jornada y extras** | Sus horas cuentan hacia las 42 h como si se hubieran trabajado: lo trabajado después en la semana se paga como extra. |
| **Reduce el tope** | Baja el tope de 42 h por cada día de lunes a sábado. Es la opción de *Sin contrato* (semana parcial). |

En domingo y festivo los conceptos nunca aportan horas. **Informar sus horas en el Excel** decide si esas horas aparecen en el Informe y en los resultados.

Valores de fábrica: Incapacidad, Vacaciones y Permiso remunerado **aplican para jornada**; Ausencia **no aplica**; Sin contrato **reduce el tope**.

> **Jornada y extras** es una interpretación de la empresa: confírmela con su asesor laboral o contador antes de usarla.

![Conceptos de nómina](archivos/manual/11-conceptos-nomina.png)

El color se escoge de la paleta o con **Otro**. Si se parece al de un turno o al de otro concepto, el sistema le avisa para que no se confundan.

### Cambios de porcentaje programados

En **Salario, recargos y extras**, la sección **Cambios programados** guarda los cambios que fija la ley con su fecha. Ya viene el del **1 de julio de 2027** (Ley 2466 de 2025: dominical y festivo al 100 %; festivo nocturno 135 %; extra festiva diurna 125 %; extra festiva nocturna 175 %).

Cada día se paga con el porcentaje vigente en su fecha. Si un período cruza la fecha del cambio, la liquidación muestra las dos tarifas (por ejemplo, "Recargo festivo 90 %" y "Recargo festivo 100 %"). Con **+ Programar cambio** agrega otro.

### Respaldo de datos

En la pestaña **Datos y respaldo**:

- **Descargar respaldo:** baja un archivo con la configuración, la programación, los empleados guardados y los períodos cerrados. Guárdelo fuera del computador (correo o memoria USB).
- **Restaurar desde archivo:** recupera un respaldo en este navegador o en otro computador. Antes de reemplazar, el sistema descarga un respaldo de lo que había.

Si pasan 7 días sin respaldo, la pantalla principal le recuerda descargarlo.

![Datos y respaldo](archivos/manual/17-respaldo.png)

### Cambiar el salario mínimo cada año
Cuando el Gobierno fije el salario mínimo del nuevo año:
1. Entre a **Configuración del sistema**.
2. En **Salario mínimo mensual** escriba el valor nuevo. Debajo se ve la hora ordinaria y el valor de cada recargo y extra con ese salario.
3. Oprima **Guardar cambios**.

Al guardar:
- El **salario base del período** y los **empleados que ganaban el mínimo anterior** pasan al nuevo. Los empleados con otro salario no cambian.
- Todos los cálculos, la liquidación y el Excel usan el valor nuevo.
- Si agrega un empleado con un salario menor al mínimo, el sistema le pregunta antes de guardarlo.

La hora ordinaria es el salario mensual dividido entre **210** (jornada de 42 horas).

> Incapacidad y vacaciones valen **7 horas** por día.

> Mientras la pestaña siga abierta, no vuelve a pedir la contraseña.

---

## 12. Problemas frecuentes

| Problema | Solución |
|---|---|
| No descarga el Excel | Verifique que el navegador permite descargas. |
| Se borraron mis datos | Restaure su último respaldo en **Configuración del sistema → Datos y respaldo**. |
| Un empleado ya no aparece en la lista para agregar | Búsquelo en **Empleados**; si no está, agréguelo o vuelva a cargar el Excel. |
| No veo un cambio que hice | Recargue con **Ctrl + F5**. |
| No aparece un turno al asignar | Revise en el Paso 1 que esté activo (no "Inactivo"). |
| Perdí la programación | Si la había guardado, use **Continuar programación** al abrir. Debe ser el mismo navegador y computador. |
| El documento no acepta letras | Es correcto: solo se permiten números. |

---

## 13. Palabras clave

| Palabra | Significado |
|---|---|
| Tope semanal | 42 horas ordinarias por semana. |
| Hora extra | Hora trabajada después de completar el tope. |
| Recargo nocturno | Pago adicional por trabajar entre 7:00 p. m. y 6:00 a. m. |
| Recargo festivo | Pago adicional por trabajar en domingo o festivo. |
| Horas faltantes | Horas que le faltaron a la semana para llegar al tope. |
| Novedad | Incapacidad, vacaciones, permiso, ausencia o sin contrato. |

---

*Control de Turnos v5.0 · © 2026 Alejostone · Para detalles técnicos consulte el Manual del desarrollador.*
