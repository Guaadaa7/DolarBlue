console.log("JavaScript de Canela Blue está funcionando");

// DolarBlue - Etapa 8
// Cotización actual, último cambio, historial, gráfico y actualización automática.

const URL_COTIZACION = "https://monedapi.ar/api/v2/usd/blue";
const URL_HISTORIAL =
  "https://monedapi.ar/api/v2/history/usd/blue?limit=21";

const INTERVALO_ACTUALIZACION = 60 * 1000;
const INTERVALO_HISTORIAL = 5 * 60 * 1000;

const buyPrice = document.getElementById("buy-price");
const sellPrice = document.getElementById("sell-price");
const lastUpdate = document.getElementById("last-update");
const previousSellPrice = document.getElementById("previous-sell-price");
const changeCurrentPrice = document.getElementById("change-current-price");
const lastChangeAmount = document.getElementById("last-change-amount");
const lastChangePercent = document.getElementById("last-change-percent");
const lastChangeDate = document.getElementById("last-change-date");
const historyBody = document.getElementById("history-body");
const chartContainer = document.getElementById("chart-container");

let intervaloActualizacion = null;
let actualizacionEnCurso = false;
let ultimaFechaActualizacion = null;
let ultimaConsultaHistorial = 0;
let historialCargado = false;
let errorCotizacion = false;
let errorHistorial = false;

const formatoPesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const formatoPorcentaje = new Intl.NumberFormat("es-AR", {
  style: "percent",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const formatoFecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

const formatoFechaCorta = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});

const formatoPrecioEje = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 2,
});

function obtenerElementoAviso() {
  let aviso = document.getElementById("update-notice");

  if (aviso) {
    return aviso;
  }

  aviso = document.createElement("p");
  aviso.id = "update-notice";
  aviso.className = "is-down";
  aviso.setAttribute("role", "status");
  aviso.style.margin = "0";
  aviso.style.width = "100%";
  aviso.style.fontSize = "0.85rem";
  aviso.hidden = true;

  lastUpdate.after(aviso);

  return aviso;
}

function mostrarAvisoActualizacion(mensaje) {
  const aviso = obtenerElementoAviso();
  aviso.textContent = mensaje;
  aviso.hidden = false;
}

function ocultarAvisoActualizacion() {
  const aviso = document.getElementById("update-notice");

  if (!aviso) {
    return;
  }

  aviso.textContent = "";
  aviso.hidden = true;
}

function actualizarAviso() {
  if (!errorCotizacion && !errorHistorial) {
    ocultarAvisoActualizacion();
    return;
  }

  const mensajes = [];

  if (errorCotizacion) {
    mensajes.push("No se pudo actualizar la cotización.");
  }

  if (errorHistorial) {
    mensajes.push("No se pudo actualizar el historial.");
  }

  mostrarAvisoActualizacion(
    `${mensajes.join(" ")} Se muestran los últimos datos.`
  );
}

async function obtenerCotizacion() {
  try {
    const response = await fetch(URL_COTIZACION);

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const cotizacion = await response.json();

    if (
      typeof cotizacion.buy !== "number" ||
      typeof cotizacion.sell !== "number"
    ) {
      throw new Error("La API devolvió precios inválidos.");
    }

    const fechaActualizacion = new Date(cotizacion.updatedAt);

    if (Number.isNaN(fechaActualizacion.getTime())) {
      throw new Error("La API devolvió una fecha inválida.");
    }

    buyPrice.textContent = formatoPesos.format(cotizacion.buy);
    sellPrice.textContent = formatoPesos.format(cotizacion.sell);
    lastUpdate.textContent = formatoFecha.format(fechaActualizacion);

    console.log("Cotización actualizada:", cotizacion);

    errorCotizacion = false;
    actualizarAviso();

    return cotizacion;
  } catch (error) {
    console.error("No se pudo obtener la cotización:", error);

    if (ultimaFechaActualizacion === null) {
      buyPrice.textContent = "—";
      sellPrice.textContent = "—";
      lastUpdate.textContent =
        "No se pudo cargar la cotización. Revisá tu conexión e intentá nuevamente.";
    } else {
      errorCotizacion = true;
      actualizarAviso();
    }

    return null;
  }
}

function aplicarTendencia(elemento, variacion) {
  const item = elemento.closest(".last-change-item");

  if (!item) {
    return;
  }

  item.classList.remove("is-up", "is-down", "is-neutral");

  if (variacion > 0) {
    item.classList.add("is-up");
  } else if (variacion < 0) {
    item.classList.add("is-down");
  }
}

function mostrarMensajeUltimoCambio(mensaje) {
  previousSellPrice.textContent = "—";
  changeCurrentPrice.textContent = "—";
  lastChangeAmount.textContent = "—";
  lastChangePercent.textContent = "—";
  lastChangeDate.textContent = mensaje;

  aplicarTendencia(lastChangeAmount, 0);
  aplicarTendencia(lastChangePercent, 0);
}

function mostrarUltimoCambio(historial, cotizacionActual) {
  if (!Array.isArray(historial) || historial.length === 0) {
    mostrarMensajeUltimoCambio(
      "No hay datos suficientes para calcular el último cambio."
    );
    return;
  }

  const registroHistorial = historial[0];
  const fechaHistorial = new Date(registroHistorial.createdAt);

  if (Number.isNaN(fechaHistorial.getTime())) {
    mostrarMensajeUltimoCambio("El historial tiene una fecha inválida.");
    return;
  }

  let registroNuevo = registroHistorial;
  let registroAnterior = historial[1] ?? null;

  if (cotizacionActual) {
    const fechaCotizacion = new Date(cotizacionActual.updatedAt);
    const cotizacionEsMasNueva =
      !Number.isNaN(fechaCotizacion.getTime()) &&
      fechaCotizacion >= fechaHistorial;
    const cambioElPrecioDeVenta =
      cotizacionActual.sell !== registroHistorial.sell;

    if (cotizacionEsMasNueva && cambioElPrecioDeVenta) {
      registroNuevo = {
        sell: cotizacionActual.sell,
        createdAt: cotizacionActual.updatedAt,
      };
      registroAnterior = registroHistorial;
    }
  }

  if (
    !registroAnterior ||
    typeof registroNuevo.sell !== "number" ||
    typeof registroAnterior.sell !== "number"
  ) {
    mostrarMensajeUltimoCambio(
      "No hay datos suficientes para calcular el último cambio."
    );
    return;
  }

  const variacion = registroNuevo.sell - registroAnterior.sell;
  const porcentaje =
    registroAnterior.sell === 0
      ? null
      : (variacion / registroAnterior.sell) * 100;

  const signoVariacion = variacion > 0 ? "+" : "";
  const signoPorcentaje = porcentaje !== null && porcentaje > 0 ? "+" : "";

  previousSellPrice.textContent = formatoPesos.format(registroAnterior.sell);
  changeCurrentPrice.textContent = formatoPesos.format(registroNuevo.sell);
  lastChangeAmount.textContent =
    `${signoVariacion}${formatoPesos.format(variacion)}`;
  lastChangePercent.textContent =
    porcentaje === null
      ? "—"
      : `${signoPorcentaje}${formatoPorcentaje.format(porcentaje / 100)}`;
  lastChangeDate.textContent = formatoFecha.format(
    new Date(registroNuevo.createdAt)
  );

  aplicarTendencia(lastChangeAmount, variacion);
  aplicarTendencia(lastChangePercent, variacion);
}

function crearCeldaHistorial(texto) {
  const celda = document.createElement("td");
  celda.textContent = texto;
  return celda;
}

function mostrarMensajeHistorial(mensaje) {
  const fila = document.createElement("tr");
  const celda = document.createElement("td");
  celda.colSpan = 4;
  celda.textContent = mensaje;

  fila.appendChild(celda);
  historyBody.replaceChildren(fila);
}

function mostrarHistorial(historial) {
  if (!Array.isArray(historial) || historial.length === 0) {
    mostrarMensajeHistorial("No hay datos de historial disponibles.");
    return;
  }

  // Copia ordenada del más reciente al más antiguo, sin tocar el array original
  // que usa el cálculo del último cambio.
  const registros = [...historial].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );

  const filas = registros.map((registro, indice) => {
    const anterior = registros[indice + 1];
    const fecha = new Date(registro.createdAt);
    const fila = document.createElement("tr");

    fila.appendChild(
      crearCeldaHistorial(
        Number.isNaN(fecha.getTime()) ? "—" : formatoFecha.format(fecha)
      )
    );
    fila.appendChild(
      crearCeldaHistorial(
        typeof registro.buy === "number"
          ? formatoPesos.format(registro.buy)
          : "—"
      )
    );
    fila.appendChild(
      crearCeldaHistorial(
        typeof registro.sell === "number"
          ? formatoPesos.format(registro.sell)
          : "—"
      )
    );

    const celdaVariacion = crearCeldaHistorial("—");

    if (
      anterior &&
      typeof registro.sell === "number" &&
      typeof anterior.sell === "number"
    ) {
      const variacion = registro.sell - anterior.sell;
      const signo = variacion > 0 ? "+" : "";

      celdaVariacion.textContent = `${signo}${formatoPesos.format(variacion)}`;

      if (variacion > 0) {
        celdaVariacion.classList.add("is-up");
      } else if (variacion < 0) {
        celdaVariacion.classList.add("is-down");
      }
    }

    fila.appendChild(celdaVariacion);
    return fila;
  });

  historyBody.replaceChildren(...filas);
}

// --- Gráfico de líneas con Canvas nativo ---

let datosGrafico = [];
let canvasGrafico = null;
let observadorGrafico = null;
let anchoGraficoDibujado = 0;

function calcularPaso(valor) {
  if (!Number.isFinite(valor) || valor <= 0) {
    return 1;
  }

  const magnitud = 10 ** Math.floor(Math.log10(valor));
  const normalizado = valor / magnitud;
  let factor = 10;

  if (normalizado <= 1) {
    factor = 1;
  } else if (normalizado <= 2) {
    factor = 2;
  } else if (normalizado <= 5) {
    factor = 5;
  }

  return factor * magnitud;
}

function convertirHexARgba(hex, alfa) {
  const limpio = String(hex).replace("#", "");

  if (!/^[0-9a-f]{6}$/i.test(limpio)) {
    return `rgba(29, 78, 216, ${alfa})`;
  }

  const rojo = parseInt(limpio.slice(0, 2), 16);
  const verde = parseInt(limpio.slice(2, 4), 16);
  const azul = parseInt(limpio.slice(4, 6), 16);

  return `rgba(${rojo}, ${verde}, ${azul}, ${alfa})`;
}

function elegirIndicesEtiquetas(puntos, separacionMinima) {
  const indices = [0];
  let ultimaX = puntos[0].x;

  for (let i = 1; i < puntos.length; i += 1) {
    if (puntos[i].x - ultimaX >= separacionMinima) {
      indices.push(i);
      ultimaX = puntos[i].x;
    }
  }

  const ultimoIndice = puntos.length - 1;

  if (indices[indices.length - 1] !== ultimoIndice) {
    if (
      indices.length > 1 &&
      puntos[ultimoIndice].x - puntos[indices[indices.length - 1]].x <
        separacionMinima
    ) {
      indices.pop();
    }

    indices.push(ultimoIndice);
  }

  return indices;
}

function mostrarMensajeGrafico(mensaje) {
  if (observadorGrafico) {
    observadorGrafico.disconnect();
    observadorGrafico = null;
  }

  datosGrafico = [];
  canvasGrafico = null;
  anchoGraficoDibujado = 0;
  chartContainer.classList.remove("is-ready");

  const texto = document.createElement("p");
  texto.className = "chart-message";
  texto.textContent = mensaje;

  chartContainer.replaceChildren(texto);
}

function dibujarCanvasGrafico(canvas, datos, ancho) {
  const alto = Math.round(Math.min(320, Math.max(190, ancho * 0.42)));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(ancho * dpr);
  canvas.height = Math.round(alto * dpr);
  canvas.style.width = "100%";
  canvas.style.height = `${alto}px`;
  canvas.style.display = "block";

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, ancho, alto);

  const estilos = getComputedStyle(document.documentElement);
  const colorLinea = estilos.getPropertyValue("--primary").trim() || "#1d4ed8";
  const colorTexto =
    estilos.getPropertyValue("--text-muted").trim() || "#64748b";
  const colorGrilla =
    estilos.getPropertyValue("--border").trim() || "#e2e8f0";
  const familiaTexto = getComputedStyle(document.body).fontFamily;
  const compacto = ancho < 480;

  const margen = {
    top: 22,
    right: compacto ? 12 : 18,
    bottom: compacto ? 28 : 32,
    left: compacto ? 48 : 60,
  };
  const anchoPlot = ancho - margen.left - margen.right;
  const altoPlot = alto - margen.top - margen.bottom;

  const precios = datos.map((registro) => registro.precio);
  let minimo = Math.min(...precios);
  let maximo = Math.max(...precios);

  if (minimo === maximo) {
    const delta = Math.abs(minimo) * 0.01 || 1;
    minimo -= delta;
    maximo += delta;
  }

  const paso = calcularPaso((maximo - minimo) / 4);
  const inicio = Math.floor(minimo / paso) * paso;
  const fin = Math.ceil(maximo / paso) * paso;
  const cantidadTicks = Math.max(1, Math.round((fin - inicio) / paso));

  const escalaY = (precio) =>
    margen.top + ((fin - precio) / (fin - inicio)) * altoPlot;

  const tiempos = datos.map((registro) => registro.fecha.getTime());
  const tiempoInicial = tiempos[0];
  const tiempoFinal = tiempos[tiempos.length - 1];

  const escalaX = (indice) => {
    if (tiempoFinal === tiempoInicial) {
      return margen.left + (indice / (datos.length - 1)) * anchoPlot;
    }

    return (
      margen.left +
      ((tiempos[indice] - tiempoInicial) / (tiempoFinal - tiempoInicial)) *
        anchoPlot
    );
  };

  const puntos = datos.map((registro, indice) => ({
    x: escalaX(indice),
    y: escalaY(registro.precio),
    precio: registro.precio,
    fecha: registro.fecha,
  }));

  const fuenteEtiquetas = `${compacto ? 10 : 11}px ${familiaTexto}`;
  const baseEjeY = margen.top + altoPlot;

  // Grilla horizontal y etiquetas de precio.
  ctx.font = fuenteEtiquetas;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = colorTexto;
  ctx.strokeStyle = colorGrilla;
  ctx.lineWidth = 1;

  for (let i = 0; i <= cantidadTicks; i += 1) {
    const valor = inicio + i * paso;
    const y = escalaY(valor);

    ctx.beginPath();
    ctx.moveTo(margen.left, y);
    ctx.lineTo(ancho - margen.right, y);
    ctx.stroke();

    ctx.fillText(
      `$ ${formatoPrecioEje.format(valor)}`,
      margen.left - 8,
      y
    );
  }

  // Etiquetas de fecha sobre el eje horizontal.
  const indicesEtiquetas = elegirIndicesEtiquetas(
    puntos,
    compacto ? 58 : 76
  );

  ctx.textBaseline = "top";

  indicesEtiquetas.forEach((indice) => {
    const punto = puntos[indice];

    if (indice === 0) {
      ctx.textAlign = "left";
    } else if (indice === puntos.length - 1) {
      ctx.textAlign = "right";
    } else {
      ctx.textAlign = "center";
    }

    ctx.fillText(formatoFechaCorta.format(punto.fecha), punto.x, baseEjeY + 9);
  });

  // Área bajo la línea.
  if (puntos.length > 1) {
    const gradiente = ctx.createLinearGradient(
      0,
      margen.top,
      0,
      margen.top + altoPlot
    );
    gradiente.addColorStop(0, convertirHexARgba(colorLinea, 0.22));
    gradiente.addColorStop(1, convertirHexARgba(colorLinea, 0));

    ctx.beginPath();
    puntos.forEach((punto, indice) => {
      if (indice === 0) {
        ctx.moveTo(punto.x, punto.y);
      } else {
        ctx.lineTo(punto.x, punto.y);
      }
    });
    ctx.lineTo(puntos[puntos.length - 1].x, baseEjeY);
    ctx.lineTo(puntos[0].x, baseEjeY);
    ctx.closePath();
    ctx.fillStyle = gradiente;
    ctx.fill();
  }

  // Línea del precio.
  ctx.beginPath();
  puntos.forEach((punto, indice) => {
    if (indice === 0) {
      ctx.moveTo(punto.x, punto.y);
    } else {
      ctx.lineTo(punto.x, punto.y);
    }
  });
  ctx.strokeStyle = colorLinea;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  // Puntos de cada registro.
  puntos.forEach((punto) => {
    ctx.beginPath();
    ctx.arc(punto.x, punto.y, compacto ? 2.5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = colorLinea;
    ctx.lineWidth = 1.75;
    ctx.stroke();
  });

  // Último punto destacado y su valor.
  const ultimo = puntos[puntos.length - 1];

  ctx.beginPath();
  ctx.arc(ultimo.x, ultimo.y, compacto ? 4 : 4.5, 0, Math.PI * 2);
  ctx.fillStyle = colorLinea;
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `700 ${compacto ? 10 : 11}px ${familiaTexto}`;
  ctx.fillStyle = colorLinea;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(
    formatoPesos.format(ultimo.precio),
    ancho - margen.right,
    Math.max(margen.top + 4, ultimo.y - 10)
  );
}

function actualizarGrafico() {
  if (!canvasGrafico || datosGrafico.length < 2) {
    return;
  }

  const ancho = Math.floor(chartContainer.clientWidth);

  if (ancho < 80 || ancho === anchoGraficoDibujado) {
    return;
  }

  dibujarCanvasGrafico(canvasGrafico, datosGrafico, ancho);
  anchoGraficoDibujado = ancho;
}

function mostrarGrafico(historial) {
  const datos = (Array.isArray(historial) ? historial : [])
    .map((registro) => ({
      precio: registro.sell,
      fecha: new Date(registro.createdAt),
    }))
    .filter(
      (registro) =>
        typeof registro.precio === "number" &&
        Number.isFinite(registro.precio) &&
        !Number.isNaN(registro.fecha.getTime())
    )
    .sort((a, b) => a.fecha - b.fecha);

  if (datos.length < 2) {
    mostrarMensajeGrafico(
      "Todavía no hay datos suficientes para mostrar la evolución del precio."
    );
    return;
  }

  if (observadorGrafico) {
    observadorGrafico.disconnect();
    observadorGrafico = null;
  }

  const canvas = document.createElement("canvas");
  canvas.id = "price-chart";
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    `Evolución del precio de venta del dólar blue desde el ${formatoFecha.format(
      datos[0].fecha
    )} hasta el ${formatoFecha.format(datos[datos.length - 1].fecha)}`
  );

  datosGrafico = datos;
  canvasGrafico = canvas;
  anchoGraficoDibujado = 0;
  chartContainer.classList.add("is-ready");
  chartContainer.replaceChildren(canvas);

  if (typeof ResizeObserver === "function") {
    observadorGrafico = new ResizeObserver(actualizarGrafico);
    observadorGrafico.observe(chartContainer);
  } else {
    window.addEventListener("resize", actualizarGrafico);
  }

  actualizarGrafico();
}

async function obtenerHistorial(cotizacionActual) {
  try {
    const response = await fetch(URL_HISTORIAL);

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status}`);
    }

    const historial = await response.json();

    if (!Array.isArray(historial)) {
      throw new Error("La API no devolvió un array de historial.");
    }

    mostrarHistorial(historial);
    mostrarUltimoCambio(historial, cotizacionActual);
    mostrarGrafico(historial);

    historialCargado = true;
    ultimaConsultaHistorial = Date.now();
    errorHistorial = false;
    actualizarAviso();
  } catch (error) {
    console.error("No se pudo obtener el historial:", error);

    if (historialCargado) {
      errorHistorial = true;
      actualizarAviso();
      return;
    }

    mostrarMensajeHistorial(
      "No se pudo cargar el historial. Intentá nuevamente."
    );
    mostrarMensajeUltimoCambio(
      "No se pudo cargar el historial. Intentá nuevamente."
    );
    mostrarMensajeGrafico(
      "No se pudo cargar el gráfico. Intentá nuevamente."
    );
  }
}

async function actualizarDatos() {
  if (actualizacionEnCurso) {
    return;
  }

  actualizacionEnCurso = true;

  try {
    const cotizacion = await obtenerCotizacion();

    const cambioDeCotizacion =
      cotizacion !== null && cotizacion.updatedAt !== ultimaFechaActualizacion;

    if (cotizacion) {
      ultimaFechaActualizacion = cotizacion.updatedAt;
    }

    const pasaronCincoMinutos =
      Date.now() - ultimaConsultaHistorial >= INTERVALO_HISTORIAL;

    if (cambioDeCotizacion || pasaronCincoMinutos) {
      await obtenerHistorial(cotizacion);
    }
  } catch (error) {
    console.error("No se pudo actualizar la información:", error);
  } finally {
    actualizacionEnCurso = false;
  }
}

async function iniciar() {
  await actualizarDatos();

  if (intervaloActualizacion === null) {
    intervaloActualizacion = setInterval(
      actualizarDatos,
      INTERVALO_ACTUALIZACION
    );
  }
}

iniciar();
