const urlParams = new URLSearchParams(window.location.search);
const idOrden = urlParams.get('folio');
const modoConsulta = urlParams.get('modo') === 'consulta' || ['Mesa_Control', 'Admin', 'Administrador'].includes(localStorage.getItem('rolUsuario'));

// Variable global para la firma
let signaturePad;

document.addEventListener('DOMContentLoaded', async () => {
    const zonaBotonFirmar = document.getElementById('zona-boton-firmar');
    if (modoConsulta && zonaBotonFirmar) {
        zonaBotonFirmar.style.display = 'none';
    }
    // Inicializa el lienzo de firma (apuntando al canvas del modal)
    const canvas = document.getElementById('pizarra-firma');
    signaturePad = new SignaturePad(canvas, { 
        backgroundColor: 'rgb(255, 255, 255)',
        minWidth: 5,  // Grosor mínimo (cuando el trazo es rápido)
        maxWidth: 10   // Grosor máximo (cuando el trazo es lento)
    });

    // Función para ajustar el tamaño del canvas (indispensable para celulares)
    function redimensionarCanvas() {
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        canvas.width = canvas.offsetWidth * ratio;
        canvas.height = canvas.offsetHeight * ratio;
        canvas.getContext("2d").scale(ratio, ratio);
        signaturePad.clear();
    }

    // Controladores del Modal de Firma
    const modalFirma = document.getElementById('modal-firma');
    const btnAbrirFirma = document.getElementById('btn-abrir-firma');
    const btnCerrarFirma = document.getElementById('btn-cerrar-firma');
    const btnBorrarFirma = document.getElementById('btn-borrar-firma');
    const btnGuardarFirma = document.getElementById('btn-guardar-firma');

    // Abrir el panel
    btnAbrirFirma.addEventListener('click', () => {
        modalFirma.classList.remove('d-none');
        document.body.style.overflow = 'hidden'; // Congela el fondo de la pantalla
        setTimeout(redimensionarCanvas, 100); // Redimensiona cuando ya es visible
    });

    // Cerrar el panel
    btnCerrarFirma.addEventListener('click', () => {
        modalFirma.classList.add('d-none');
        document.body.style.overflow = 'auto'; // Descongela el fondo
    });

    // Limpiar firma
    btnBorrarFirma.addEventListener('click', () => {
        signaturePad.clear();
    });

    // Reajustar si giran el celular
    window.addEventListener("resize", () => {
        if (!modalFirma.classList.contains('d-none')) {
            redimensionarCanvas();
        }
    });

    // Asignar el evento para generar PDF al botón de guardar del modal
    btnGuardarFirma.addEventListener('click', generarPDF);

    // Cargar los datos de la orden de la Base de Datos
    if (idOrden) {
        await cargarDatosReporte(idOrden);
    }
});

// Función para obtener los datos del servidor
async function cargarDatosReporte(id) {
    try {
        const respuesta = await fetch(BASE_URL + `/api/ordenes/${id}/reporte-final`);
        const datos = await respuesta.json();

        if (datos.exito) {
            const orden = datos.orden;
            console.log("DATOS DE LA ORDEN:", orden);
            // Función auxiliar para horas en formato 24 horas (Ajuste UTC-6 para zona horaria de México)
            const formatHora = (fecha) => {
                if (!fecha) return '';
                let d = new Date(fecha);
                d.setHours(d.getHours() - 6);
                return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
            };
            
            document.getElementById('rep-folio').innerText = orden.id_orden.toString().padStart(5, '0');
            document.getElementById('rep-fecha').innerText = new Date(orden.fecha_servicio).toLocaleDateString('es-MX');

            // Título fijo para Aplicación y Garantía
            const tipoServicioNorm = (orden.tipo_servicio || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const elTituloServicio = document.getElementById('rep-titulo-servicio');
            if (elTituloServicio) {
                elTituloServicio.innerText = 'REPORTE DE SERVICIO APLICACIÓN';
            }

            document.getElementById('rep-cliente').innerText = (orden.nombre_cliente || 'N/A').toUpperCase();
            const domParts = [orden.direccion_completa, orden.colonia].filter(Boolean);
            document.getElementById('rep-domicilio').innerText = (domParts.join(', ') || '---').toUpperCase();
            document.getElementById('rep-giro').innerText = (orden.giro_comercial || 'Comercial').toUpperCase();
            document.getElementById('rep-ciudad').innerText = (orden.ciudad || 'León, GTO').toUpperCase();
            document.getElementById('rep-contacto').innerText = (orden.persona_contacto || orden.nombre_cliente || 'N/A').toUpperCase();
            document.getElementById('rep-hora-ent').innerText = formatHora(orden.hora_llegada);
            document.getElementById('rep-hora-sal').innerText = formatHora(orden.hora_salida);
            const jsonDetalles = orden.detalles_completos || {};
            document.getElementById('rep-nombre-tecnico').innerText = orden.nombre_tecnico;
            const elLineaCliente = document.getElementById('linea-firma-cliente');
            if (elLineaCliente) {
                elLineaCliente.innerText = orden.persona_contacto || orden.nombre_cliente || '';
            }
            const firmaTecnico = jsonDetalles.firma_inspector || orden.firma_tecnico;
            if (firmaTecnico) {
                const imgFirmaTecnico = document.getElementById('img-firma-tecnico');
                if (imgFirmaTecnico) {
                    imgFirmaTecnico.src = firmaTecnico;
                    imgFirmaTecnico.style.display = 'block';
                }
            }
            if (jsonDetalles.firma_cliente) {
                const imgFirmaCliente = document.getElementById('img-firma-cliente');
                if (imgFirmaCliente) {
                    imgFirmaCliente.src = jsonDetalles.firma_cliente;
                    imgFirmaCliente.style.display = 'block';
                }
                const btnAbrirFirma = document.getElementById('btn-abrir-firma');
                if (btnAbrirFirma) {
                    btnAbrirFirma.innerHTML = `<i class="fas fa-check-circle me-2"></i> Reporte Firmado (Modificar)`;
                    btnAbrirFirma.classList.remove('btn-success');
                    btnAbrirFirma.classList.add('btn-outline-success');
                }
            }

            // Lógica para Hora de Reingreso en formato 24 horas (+2 horas sobre la hora real de México)
            let textoReingreso = "";
            if (orden.hora_salida) {
                let fechaSalida = new Date(orden.hora_salida);
                fechaSalida.setHours(fechaSalida.getHours() - 6 + 2); 
                textoReingreso = fechaSalida.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
            }
            document.getElementById('rep-hora-reingreso').innerText = textoReingreso;

            // Llenado de Productos (4 filas fijas 1, 2, 3, 4 para coincidir con la tabla inferior)
            const tbodyProductos = document.getElementById('rep-tabla-productos');
            tbodyProductos.innerHTML = '';
            
            for (let i = 0; i < 4; i++) {
                let prod = (datos.productos_utilizados && datos.productos_utilizados[i]) ? datos.productos_utilizados[i] : null;
                let textoDosis = '';
                if (prod) {
                    const d = (prod.dosis || prod.cantidad_usada || '').toString().trim();
                    if (d) {
                        textoDosis = /[a-zA-Z/]/.test(d) ? d : (d + ' ' + (prod.unidad_medida || ''));
                    }
                }
                tbodyProductos.innerHTML += `
                    <tr>
                        <td class="fw-bold text-center">${i + 1}</td>
                        <td>${prod ? (prod.ingrediente_activo || prod.nombre_comercial) : ''}</td>
                        <td>${prod ? (prod.registro_sanitario || 'N/A') : ''}</td>
                        <td class="text-center">${textoDosis}</td>
                    </tr>
                `;
            }

            // ==========================================================
            // LLENADO DINÁMICO DE ÁREAS TRATADAS Y DETALLES JSON
            // ==========================================================
            const tablaAreas = jsonDetalles.tabla_areas || jsonDetalles.areas || [];
            const tbodyAreas = document.getElementById('rep-tabla-areas');
            tbodyAreas.innerHTML = '';
            
            for (let i = 0; i < 8; i++) {
                if (tablaAreas[i]) {
                    const area = tablaAreas[i];
                    const actSi = (area.actividad === 'SI' || area.actividad === true) ? 'X' : '';
                    const actNo = (area.actividad === 'NO' || area.actividad === false) ? 'X' : '';
                    const plagasStr = Array.isArray(area.plagas) ? area.plagas.join(', ') : (area.plagas || '');
                     
                    tbodyAreas.innerHTML += `
                        <tr>
                            <td style="height: 12px;" class="fw-bold">${area.nombre || area.area || ''}</td>
                            <td class="text-center fw-bold">${actSi}</td>
                            <td class="text-center fw-bold">${actNo}</td>
                            <td class="text-center fw-bold">${plagasStr}</td>
                            <td class="text-center fw-bold">${area.productos_num || area.producto || ''}</td>
                            <td class="text-center fw-bold">${area.metodo || area.metodo_aplicacion || ''}</td>
                            <td class="text-center">${area.observaciones || ''}</td>
                        </tr>
                    `;
                } else {
                    // Generar filas en blanco para que el PDF no pierda su tamaño (7 columnas)
                    tbodyAreas.innerHTML += `
                        <tr>
                            <td style="height: 12px;"></td>
                            <td></td><td></td><td></td><td></td><td></td><td></td>
                        </tr>
                    `;
                }
            }

            // ==========================================================
            // LLENADO DE CHECKBOXES, COSTOS Y TRATAMIENTOS
            // ==========================================================
            // 1. Grado de infestación
            const grado = (jsonDetalles.grado_infestacion || '').toUpperCase();
            if(grado === 'ALTO') document.getElementById('chk-alto').innerText = 'X';
            if(grado === 'MODERADO') document.getElementById('chk-moderado').innerText = 'X';
            if(grado === 'BAJO') document.getElementById('chk-bajo').innerText = 'X';

            // 2. Factura
            if (orden.requiere_factura === true || jsonDetalles.requiere_factura === true) {
                document.getElementById('chk-factura-si').innerText = 'X';
                document.getElementById('chk-factura-no').innerText = '';
            } else {
                document.getElementById('chk-factura-si').innerText = '';
                document.getElementById('chk-factura-no').innerText = 'X';
            }

            // 3. Tratamientos y Costos definidos por Mesa de Control
            const numTrat = parseInt(orden.num_tratamiento) || 1;
            const totTrat = parseInt(orden.total_tratamientos) || 1;

            const contTratamiento = document.getElementById('rep-tratamiento-contenedor');
            if (tipoServicioNorm.includes('garant')) {
                if (contTratamiento) {
                    contTratamiento.innerHTML = '<strong>TRATAMIENTO DE REFUERZO</strong>';
                }
            } else {
                const elActual = document.getElementById('rep-tratamiento-actual');
                const elTotal = document.getElementById('rep-tratamiento-total');
                if (elActual) elActual.innerText = orden.num_tratamiento || '1';
                if (elTotal) elTotal.innerText = orden.total_tratamientos || '1';
            }
            
            let costoMostrar = 0;

            // Si son varias aplicaciones/tratamientos, el costo va solo en el primer servicio
            if (totTrat > 1) {
                if (numTrat === 1) {
                    costoMostrar = (orden.costo_con_iva !== null && orden.costo_con_iva !== undefined && orden.costo_con_iva !== '') 
                        ? orden.costo_con_iva 
                        : ((orden.costo_sin_iva !== null && orden.costo_sin_iva !== undefined && orden.costo_sin_iva !== '') 
                            ? orden.costo_sin_iva 
                            : (orden.costo_total_tratamiento || orden.costo_mesa || orden.costo || 0));
                } else {
                    // En los servicios 2, 3, etc. no se coloca costo (ya fue establecido en el 1)
                    costoMostrar = 0;
                }
            } else {
                // Servicio único
                costoMostrar = (orden.costo_con_iva !== null && orden.costo_con_iva !== undefined && orden.costo_con_iva !== '') 
                    ? orden.costo_con_iva 
                    : ((orden.costo_sin_iva !== null && orden.costo_sin_iva !== undefined && orden.costo_sin_iva !== '') 
                        ? orden.costo_sin_iva 
                        : (orden.costo_mesa !== null && orden.costo_mesa !== undefined && orden.costo_mesa !== '' ? orden.costo_mesa : (orden.costo || orden.costo_total_tratamiento || 0)));
            }

            let costoNum = parseFloat(costoMostrar) || 0;
            document.getElementById('rep-costo').innerText = `$${costoNum.toFixed(2)}`;
            document.getElementById('rep-costo-letra').innerText = `Importe con letra: (${numeroALetras(costoNum)} M.N.)`;

            // Pago Recibido en Sitio y Tipo / Forma de Pago
            const pagoRecibidoVal = parseFloat(orden.ingresos_cobrados) || parseFloat(jsonDetalles.monto_cobrado) || 0;
            document.getElementById('rep-pago-recibido').innerText = `$${pagoRecibidoVal.toFixed(2)}`;
            document.getElementById('rep-pago-letra').innerText = `Importe con letra: (${numeroALetras(pagoRecibidoVal)} M.N.)`;

            const tipoPagoTexto = jsonDetalles.tipo_pago || jsonDetalles.metodo_pago || (pagoRecibidoVal > 0 ? 'Efectivo' : 'Sin Cobro / Pendiente');
            document.getElementById('rep-tipo-pago').innerText = tipoPagoTexto;

            // 4. Acciones y Seguimiento (Áreas de Oportunidad)
            document.getElementById('rep-acciones').innerText = orden.acciones_realizadas || jsonDetalles.acciones_correctivas || '';
            document.getElementById('rep-seguimiento').innerText = orden.recomendaciones_seguimiento || jsonDetalles.indicaciones_proximas || '';

            // 5. Próximo Servicio
            const elProx = document.getElementById('rep-proximo-servicio');
            if (elProx) {
                const fechaProxVal = orden.fecha_proximo_servicio || (jsonDetalles && jsonDetalles.fecha_proxima);
                if (fechaProxVal) {
                    let textoFechaProx = '';
                    if (typeof fechaProxVal === 'string' && /^\d{4}-\d{2}-\d{2}/.test(fechaProxVal)) {
                        const p = fechaProxVal.slice(0, 10).split('-');
                        textoFechaProx = `${p[2]}/${p[1]}/${p[0]}`;
                    } else {
                        const dProx = new Date(fechaProxVal);
                        if (!isNaN(dProx.getTime())) {
                            textoFechaProx = `${String(dProx.getDate()).padStart(2, '0')}/${String(dProx.getMonth() + 1).padStart(2, '0')}/${dProx.getFullYear()}`;
                        } else {
                            textoFechaProx = fechaProxVal;
                        }
                    }
                    elProx.innerText = textoFechaProx;
                } else {
                    elProx.innerText = 'N/A';
                }
            }
        }
    } catch (error) {
        console.error("Error al cargar el reporte del cliente:", error);
    }
}

function obtenerOpcionesPDF() {
    return {
        margin: [0, 0.4, 0, 0.4],
        filename: `Reporte_${idOrden || 'Servicio'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'cm', format: 'letter', orientation: 'portrait' }
    };
}

window.descargarPDF = async function() {
    const elementoHoja = document.getElementById('documento-reporte');
    if (!elementoHoja || typeof html2pdf === 'undefined') {
        window.print();
        return;
    }
    window.scrollTo(0, 0);
    await html2pdf().set(obtenerOpcionesPDF()).from(elementoHoja).save();
};

// 4. Función para guardar firma, generar PDF y enviar al Backend
async function generarPDF() {
    if (signaturePad.isEmpty()) {
        alert("El cliente debe firmar el documento antes de guardar."); 
        return;
    }

    // A. Ocultar el modal de firma y restaurar el scroll
    const modalFirma = document.getElementById('modal-firma');
    modalFirma.classList.add('d-none');
    document.body.style.overflow = 'auto';

    // B. Cambiar el botón inferior a estado de carga y ocultar su contenedor
    const btnAbrirFirma = document.getElementById('btn-abrir-firma');
    const zonaBotonFirmar = document.getElementById('zona-boton-firmar');
    btnAbrirFirma.innerHTML = `<i class="fas fa-spinner fa-spin me-2"></i> Generando y guardando...`;
    btnAbrirFirma.disabled = true;
    zonaBotonFirmar.style.display = 'none';

    // C. Recortar los bordes vacíos del canvas y pegar la firma en la hoja
    const canvasPizarra = document.getElementById('pizarra-firma');
    const imagenFirma = recortarFirma(canvasPizarra);
    const imgElement = document.getElementById('img-firma-cliente');
    const lineaFirma = document.getElementById('linea-firma-cliente');
    
    imgElement.src = imagenFirma;
    imgElement.style.display = 'block'; 
    if (lineaFirma) lineaFirma.style.display = 'block';  

    // PAUSA ESTRATÉGICA: Damos 500ms al procesador del celular para pintar la imagen en el DOM
    setTimeout(async () => {
        // D. Opciones de PDF
        const elementoHoja = document.getElementById('documento-reporte');
        window.scrollTo(0, 0);
        const opciones = obtenerOpcionesPDF();

        try {
            const pdfBase64 = await html2pdf().set(opciones).from(elementoHoja).output('datauristring');
            
            const respuesta = await fetch(BASE_URL + '/api/reportes/guardar-pdf', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folio: idOrden, pdfBase64: pdfBase64, firma_cliente: imagenFirma })
            });

            const datos = await respuesta.json();

            if (datos.exito) {
                alert("¡Documento guardado con éxito en el servidor de la oficina!");
                window.location.href = "../viewtecnico/tecnico.html"; 
            } else {
                alert("Error del servidor: " + datos.error);
                restaurarVistaBotones();
            }
        } catch (error) {
            console.error(error);
            alert("Error de conexión al generar el PDF.");
            restaurarVistaBotones();
        }
    }, 500); // 500 milisegundos de espera
}

// Restaura la vista si algo falla al guardar
function restaurarVistaBotones() {
    const zonaBotonFirmar = document.getElementById('zona-boton-firmar');
    const btnAbrirFirma = document.getElementById('btn-abrir-firma');
    const imgElement = document.getElementById('img-firma-cliente');
    const lineaFirma = document.getElementById('linea-firma-cliente');

    zonaBotonFirmar.style.display = 'block'; // Volvemos a mostrar la zona del botón
    btnAbrirFirma.innerHTML = `<i class="fas fa-pen me-2"></i> Firmar Orden`;
    btnAbrirFirma.disabled = false;
    
    imgElement.style.display = 'none'; // Ocultamos la firma si falló
    if (lineaFirma) lineaFirma.style.display = 'block'; // Mantenemos la línea visible
}

// Recorta automáticamente todo el espacio en blanco alrededor de los trazos de la firma
function recortarFirma(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    // Extraemos los pixeles del lienzo
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let minX = w, minY = h, maxX = 0, maxY = 0;
    let hayTrazo = false;

    // Muestreo con paso 2 para máximo rendimiento en pantallas móviles de alta resolución
    for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
            const index = (y * w + x) * 4;
            const r = data[index];
            const g = data[index + 1];
            const b = data[index + 2];
            const a = data[index + 3];

            // Detectar tinta (no blanco y no transparente)
            if (a > 30 && (r < 225 || g < 225 || b < 225)) {
                hayTrazo = true;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    if (!hayTrazo) {
        return canvas.toDataURL("image/png");
    }

    // Margen de seguridad estético (padding)
    const padding = Math.max(15, Math.round(w * 0.02));
    minX = Math.max(0, minX - padding);
    minY = Math.max(0, minY - padding);
    maxX = Math.min(w, maxX + padding);
    maxY = Math.min(h, maxY + padding);

    const cropWidth = maxX - minX;
    const cropHeight = maxY - minY;

    // Crear lienzo temporal ajustado al tamaño real de la firma
    const croppedCanvas = document.createElement('canvas');
    croppedCanvas.width = cropWidth;
    croppedCanvas.height = cropHeight;
    const croppedCtx = croppedCanvas.getContext('2d');

    // Fondo blanco limpio
    croppedCtx.fillStyle = '#ffffff';
    croppedCtx.fillRect(0, 0, cropWidth, cropHeight);

    // Dibujar únicamente el área del trazo
    croppedCtx.drawImage(
        canvas,
        minX, minY, cropWidth, cropHeight,
        0, 0, cropWidth, cropHeight
    );

    return croppedCanvas.toDataURL("image/png");
}

// Función para convertir números a letras (Pesos Mexicanos)
function numeroALetras(num) {
    if (!num || num === 0) return "CERO PESOS 00/100"; 
    const centavos = Math.round((num - Math.floor(num)) * 100).toString().padStart(2, '0');
    
    function decenar(n) {
        if (n < 10) return ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE"][n];
        if (n >= 10 && n < 20) return ["DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE"][n - 10];
        if (n === 20) return "VEINTE";
        if (n > 20 && n < 30) return "VEINTI" + decenar(n - 20);
        const decs = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
        const d = Math.floor(n / 10);
        const u = n % 10;
        return decs[d] + (u > 0 ? " Y " + decenar(u) : "");
    }
    
    function centenar(n) {
        if (n === 100) return "CIEN";
        const cents = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];
        const c = Math.floor(n / 100);
        const resto = n % 100;
        return cents[c] + (resto > 0 ? " " + decenar(resto) : "");
    }
    
    function millar(n) {
        if (n === 0) return "";
        if (n === 1) return "UN MIL";
        return centenar(n) + " MIL";
    }
    
    const miles = Math.floor(num / 1000);
    const resto = Math.floor(num % 1000);
    
    let letras = "";
    if (miles > 0) letras += millar(miles) + " ";
    if (resto > 0) letras += centenar(resto);
    if (letras.trim() === "UN") letras = "UN";
    
    return (letras.trim() + " PESOS " + centavos + "/100").toUpperCase();
}