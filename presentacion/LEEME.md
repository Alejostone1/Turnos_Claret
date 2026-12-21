# Presentación del Sistema de Control de Turnos

Abra **PRESENTACION.html** con doble clic, en Chrome o Edge.

## Controles

| Tecla | Acción |
|---|---|
| → · Espacio · Av Pág | Siguiente diapositiva (funciona con presentador inalámbrico) |
| ← · Re Pág | Diapositiva anterior |
| **N** | Mostrar u ocultar las notas para el expositor |
| **I** | Índice: saltar a cualquier diapositiva |
| **F** | Pantalla completa |
| **L** | Modo ligero para equipos lentos: quita las animaciones y deja solo un cambio suave entre diapositivas. Se recuerda en ese equipo |
| ↓ · Enter / ↑ | En las diapositivas 18 y 19 (lectura de resultados): paso siguiente / anterior |

Clic en cualquier captura de pantalla para verla ampliada. Esc la cierra.

## Antes de presentar

1. Cambie en la portada `[Su nombre] · [Cargo]` y `[Área / Sede] · [Fecha]`.
2. Ensaye una vez con las notas abiertas (tecla **N**).
3. La demostración en vivo ya va dentro de la presentación (diapositiva 17). Si prefiere, también puede abrir el sistema publicado: https://turnos-claret.vercel.app
4. Para imprimir el guion con notas: Ctrl + P (sale una diapositiva por página con sus notas debajo).

## El caso real (diapositivas 16 a 20)

Ana María Pérez, salario mínimo 2026, alimentación de 30 minutos, del 6 al 19 de diciembre de 2026.

- Semana 1 (6–12 dic): Libre, Día, Día (festivo), Noche, Libre, Día, Noche
- Semana 2 (13–19 dic): Día, Día, Noche, Noche, Libre, Día, Libre
- Resultado: 19,5 h extra y **$ 558.414** en recargos y extras.

| Diapositiva | Qué muestra |
|---|---|
| 16 | La programación tal como se ve en el sistema |
| 17 | **El sistema real en vivo** con el caso cargado: puede cambiar turnos, ver resultados, la liquidación y exportar el Excel |
| 18 y 19 | Lectura de la tabla de resultados paso a paso, con la línea de tiempo y el tope de 42 h |
| 20 | La liquidación final |

En la diapositiva 17 el sistema funciona en **modo demostración**: nada de lo que cambie se guarda ni toca los datos reales del navegador. "Reiniciar caso" lo deja como al principio. Para volver a mover la presentación con el teclado, haga clic fuera del recuadro (en el título, por ejemplo).

## Si el sistema cambia

La demostración es una copia del sistema. Después de modificar el sistema, actualícela desde la carpeta *Turnos V11*:

```powershell
node presentacion/actualizar_demo.js
```

## Notas

- Las tipografías se cargan de internet; sin conexión se usan las del sistema y todo funciona igual.
- El botón "Abrir versión local" funciona si esta carpeta sigue dentro de la carpeta *Turnos V11*.
