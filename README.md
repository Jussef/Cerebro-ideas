# Cerebro

App local para descargar tus ideas de apps y darle **foco** a máximo **2 proyectos activos**.

## Cómo usarla

Es HTML, CSS y JavaScript puro: no hay dependencias, `package.json` ni build.

**Opción 1 — doble clic:** abre `index.html` en el navegador.

**Opción 2 — servidor local** (con Python), desde la carpeta del proyecto:

```powershell
python -m http.server 8000
```

Abre http://localhost:8000 y detén el servidor con `Ctrl + C`.
En Windows, si `python` no funciona, usa `py -m http.server 8000`.

> Los datos se guardan por separado según cómo la abras: lo que guardes con doble clic
> (`file://`) no aparece en `localhost:8000` y viceversa. Usa Exportar/Importar para moverlos.

## Qué hace

- **Inicio = foco**: solo se muestran tus 2 proyectos activos, con progreso y siguientes tareas.
  Si intentas activar un tercero, la app te pide cuál de los dos pasar a pausa.
- **Descarga tu cerebro**: un inbox para soltar ideas rápido (atajo `/`). Después las mueves a un
  proyecto o las conviertes en un proyecto nuevo con el botón del cohete.
- **Cada proyecto** tiene: Checklist, Docs (Markdown con vista previa), Ideas sueltas y Links.
- Estados: Activo · En pausa · Idea · Terminado.
- Pega una lista de varias líneas en cualquier campo de "agregar" para crear varios elementos de golpe.

## Tus datos

Se guardan en el `localStorage` del navegador (en esta compu, en ese navegador).
Usa **Exportar** en la barra superior para respaldar en un `.json`, e **Importar** para restaurar.
