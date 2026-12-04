// ================= CONFIGURACIÓN DE ENTORNO =================
let todasLasBitacoras = []; // Variable global para guardar los planeadores

// ================= CONFIGURACIÓN INICIAL =================
document.addEventListener('DOMContentLoaded', async () => {
    const tieneAcceso = await window.validarAccesoVista(['Mesa_Control', 'Admin', 'Administrador', 'Direccion']);
    if (!tieneAcceso) return;

    const nombreUsuario = localStorage.getItem('nombreUsuario') || 'Usuario';
    document.getElementById('nombre-usuario-nav').innerText = `Hola, ${nombreUsuario}`;

    // Iniciar con todos los meses visibles para permitir navegar arriba y abajo en el historial
    document.getElementById('filtro-mes').value = '';

    // Inicializar Calendario
    var calendarEl = document.getElementById('calendario');
    window.calendarioPrincipal = new FullCalendar.Calendar(calendarEl, {
        initialView: 'dayGridMonth',
        locale: 'es',
        buttonText: {
            today: 'Hoy',
            month: 'Mes',
            list: 'Lista'
        },
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,listWeek'
        },
        editable: true,
        eventDisplay: 'block',
        displayEventTime: true,
        nextDayThreshold: '09:00:00', // Evita que servicios nocturnos (ej. 23:30) que terminan pasada la medianoche se extiendan visualmente al día siguiente
        
        events: BASE_URL + '/api/agenda-general',
        
        // Intercepta los datos del backend para garantizar color azul a Confirmados y verde a Completados
        eventDataTransform: function(eventData) {
            const estatus = (eventData.extendedProps && eventData.extendedProps.estatus) || eventData.estatus;
            if (estatus === 'Confirmado') {
                eventData.color = '#0d6efd';
                eventData.backgroundColor = '#0d6efd';
                eventData.borderColor = '#0a58ca';
                eventData.textColor = '#ffffff';
            } else if (estatus === 'Completado') {
                eventData.color = '#198754';
                eventData.backgroundColor = '#198754';
                eventData.borderColor = '#146c43';
                eventData.textColor = '#ffffff';
            }
            return eventData;
        },

        // Asigna clase CSS especial para forzar el color por hoja de estilo
        eventClassNames: function(arg) {
            const estatus = (arg.event.extendedProps && arg.event.extendedProps.estatus) || arg.event.estatus;
            if (estatus === 'Confirmado') {
                return ['evento-confirmado'];
            } else if (estatus === 'Completado') {
                return ['evento-completado'];
            }
            return [];
        },
        
        eventDidMount: function(info) {
            const estatus = (info.event.extendedProps && info.event.extendedProps.estatus) || info.event.estatus;
            if (estatus === 'Confirmado') {
                info.el.style.setProperty('background-color', '#0d6efd', 'important');
                info.el.style.setProperty('border-color', '#0a58ca', 'important');
                info.el.style.setProperty('--fc-event-bg-color', '#0d6efd', 'important');
                info.el.style.setProperty('--fc-event-border-color', '#0a58ca', 'important');
                info.el.classList.add('evento-confirmado');
                const mainEl = info.el.querySelector('.fc-event-main');
                if (mainEl) {
                    mainEl.style.setProperty('background-color', '#0d6efd', 'important');
                }
            } else if (estatus === 'Completado') {
                info.el.style.setProperty('background-color', '#198754', 'important');
                info.el.style.setProperty('border-color', '#146c43', 'important');
                info.el.style.setProperty('--fc-event-bg-color', '#198754', 'important');
                info.el.style.setProperty('--fc-event-border-color', '#146c43', 'important');
                info.el.classList.add('evento-completado');
                const mainEl = info.el.querySelector('.fc-event-main');
                if (mainEl) {
                    mainEl.style.setProperty('background-color', '#198754', 'important');
                }
            }
        },
        
        eventDrop: async function(info) {
            const idOrden = info.event.id;
            const nuevaFechaObj = info.event.start;
            
            // ================= ESCUDO ANTI-MODIFICACIÓN DE REPORTES =================
            if (info.event.extendedProps.estatus === 'Completado') {
                alert("🔒 Este servicio ya está COMPLETADO.\n\nNo se puede mover de fecha para proteger la integridad del reporte generado por el técnico.");
                info.revert(); 
                return; 
            }
            // ========================================================================
            
            const diaVisual = nuevaFechaObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
            
            const nuevaHora = await new Promise((resolve) => {
                document.getElementById('dd-texto-folio').innerText = idOrden;
                document.getElementById('dd-texto-dia').innerText = capitalizarTexto(diaVisual);
                document.getElementById('dd-nueva-hora').value = '09:00';

                const modalEl = document.getElementById('modalConfirmarDragDrop');
                const modal = new bootstrap.Modal(modalEl);
                modal.show();

                const btnAceptar = document.getElementById('btn-aceptar-dd');
                const btnCancelar = document.getElementById('btn-cancelar-dd');

                btnAceptar.onclick = () => {
                    const horaSeleccionada = document.getElementById('dd-nueva-hora').value;
                    if(horaSeleccionada) {
                        modal.hide();
                        resolve(horaSeleccionada);
                    } else {
                        alert("Por favor selecciona una hora.");
                    }
                };

                btnCancelar.onclick = () => {
                    modal.hide();
                    resolve(null);
                };

                modalEl.addEventListener('hidden.bs.modal', function handler() {
                    modalEl.removeEventListener('hidden.bs.modal', handler);
                    resolve(null); 
                });
            });

            if (!nuevaHora) {
                info.revert(); 
                return;
            }

            const año = nuevaFechaObj.getFullYear();
            const mes = String(nuevaFechaObj.getMonth() + 1).padStart(2, '0');
            const dia = String(nuevaFechaObj.getDate()).padStart(2, '0');
            const fechaParaDB = `${año}-${mes}-${dia} ${nuevaHora}:00`;

            try {
                const respuesta = await fetch(BASE_URL + `/api/ordenes/${idOrden}/reagendar`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fecha_programada: fechaParaDB })
                });
                
                const datos = await respuesta.json();

                if (datos.exito) {
                    window.calendarioPrincipal.refetchEvents();
                    if (typeof window.cargarHistorial === 'function') window.cargarHistorial();
                } else {
                    alert("Error en el servidor: " + datos.error);
                    info.revert();
                }
            } catch(error) {
                alert("Error de conexión al reagendar el servicio.");
                info.revert();
            }
        },
        eventClick: function(info) {
            const idOrden = info.event.id;
            const tituloLimpio = info.event.title.replace('✔ ', '').replace('🕒 ', ''); 
            const estatusActual = info.event.extendedProps.estatus;
            const tipoServicio = info.event.extendedProps.tipo_servicio;
            const subtipo = info.event.extendedProps.subtipo_monitoreo || info.event.extendedProps.subtipo_servicio;
            
            const opcionesFecha = { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' };
            const fechaFormateada = info.event.start.toLocaleString('es-ES', opcionesFecha);

            document.getElementById('do-id-orden').value = idOrden;
            document.getElementById('do-cliente').innerText = tituloLimpio;
            document.getElementById('do-fecha').innerText = capitalizarTexto(fechaFormateada);
            
            // Mostrar Tipo de Servicio formateado (ej. Monitoreo - Reporte dispositivos de control)
            const elTipoServicioTexto = document.getElementById('do-tipo-servicio-texto');
            if (elTipoServicioTexto) {
                if (tipoServicio) {
                    elTipoServicioTexto.innerText = formatearTipoServicioTexto(tipoServicio, subtipo);
                } else {
                    elTipoServicioTexto.innerText = 'Cargando servicio...';
                    fetch(BASE_URL + `/api/orden/${idOrden}`)
                        .then(r => r.json())
                        .then(data => {
                            if (data.exito && data.orden) {
                                const o = data.orden;
                                const tipoFmt = formatearTipoServicioTexto(o.tipo_servicio, o.subtipo_monitoreo || o.subtipo_servicio);
                                elTipoServicioTexto.innerText = tipoFmt;
                                if (info.event && info.event.setExtendedProp) {
                                    info.event.setExtendedProp('tipo_servicio', o.tipo_servicio);
                                    info.event.setExtendedProp('subtipo_servicio', o.subtipo_servicio);
                                    info.event.setExtendedProp('subtipo_monitoreo', o.subtipo_monitoreo);
                                }
                            } else {
                                elTipoServicioTexto.innerText = 'Servicio';
                            }
                        })
                        .catch(() => {
                            elTipoServicioTexto.innerText = 'Servicio';
                        });
                }
            }
            
            const badgeEstatus = document.getElementById('do-estatus');
            badgeEstatus.innerText = estatusActual;
            let colorBadge = 'bg-secondary';
            if (estatusActual === 'Confirmado') colorBadge = 'bg-primary';
            if (estatusActual === 'Cancelado') colorBadge = 'bg-danger';
            if (estatusActual === 'Completado') colorBadge = 'bg-success';
            badgeEstatus.className = 'badge fs-6 px-3 py-2 ' + colorBadge;

            const cajaAcciones = document.getElementById('caja-acciones-servicio');
            const cajaBloqueo = document.getElementById('caja-bloqueo-completado');
            const btnEditar = document.getElementById('btn-editar-datos');
            const contenedorVerReporte = document.getElementById('do-contenedor-ver-reporte');

            if (estatusActual === 'Completado') {
                cajaAcciones.style.display = 'none';
                btnEditar.style.display = 'none'; 
                cajaBloqueo.style.display = 'block';
                badgeEstatus.className = 'badge fs-6 px-3 py-2 bg-success'; 
                if (contenedorVerReporte) {
                    if (tipoServicio) {
                        contenedorVerReporte.innerHTML = generarBotonesReporte(idOrden, tipoServicio, subtipo, true);
                    } else {
                        contenedorVerReporte.innerHTML = '<div class="text-center text-muted small">Cargando botón de reporte...</div>';
                        fetch(BASE_URL + `/api/orden/${idOrden}`)
                            .then(r => r.json())
                            .then(data => {
                                if (data.exito && data.orden) {
                                    const o = data.orden;
                                    contenedorVerReporte.innerHTML = generarBotonesReporte(idOrden, o.tipo_servicio, o.subtipo_monitoreo || o.subtipo_servicio, true);
                                } else {
                                    contenedorVerReporte.innerHTML = generarBotonesReporte(idOrden, '', '', true);
                                }
                            })
                            .catch(() => {
                                contenedorVerReporte.innerHTML = generarBotonesReporte(idOrden, '', '', true);
                            });
                    }
                }
            } else {
                cajaAcciones.style.display = 'block';
                btnEditar.style.display = 'inline-block';
                cajaBloqueo.style.display = 'none';
                if (contenedorVerReporte) contenedorVerReporte.innerHTML = '';

                const btnConfirmar = document.getElementById('btn-accion-confirmar');
                if (estatusActual === 'Confirmado') {
                    btnConfirmar.className = 'btn btn-warning fw-bold w-100 ms-2 text-dark';
                    btnConfirmar.innerHTML = '✖ Retirar confirmación';
                    btnConfirmar.onclick = function() { retirarConfirmacion(); };
                    badgeEstatus.className = 'badge fs-6 px-3 py-2 bg-primary';
                } else {
                    btnConfirmar.className = 'btn btn-primary fw-bold w-100 ms-2';
                    btnConfirmar.innerHTML = '✔ Marcar Confirmado';
                    btnConfirmar.onclick = function() { cambiarEstatusOrden('Confirmado'); };
                    badgeEstatus.className = 'badge fs-6 px-3 py-2 bg-secondary';
                }

                const btnCancelar = document.getElementById('btn-cancelar-orden');
                if (estatusActual === 'Cancelado') {
                    btnCancelar.className = 'btn btn-link text-success text-decoration-none p-0 fw-bold';
                    btnCancelar.innerHTML = '🔄 Reactivar este servicio y sus consecutivos';
                    btnCancelar.onclick = function() { cambiarEstatusOrden('Pendiente'); };
                    badgeEstatus.className = 'badge fs-6 px-3 py-2 bg-danger';
                } else {
                    btnCancelar.className = 'btn btn-link text-danger text-decoration-none p-0';
                    btnCancelar.innerHTML = 'Cancelar servicio definitivamente';
                    btnCancelar.onclick = function() { cambiarEstatusOrden('Cancelado'); };
                }
            }

            const modalEl = document.getElementById('modalDetalleOrden');
            const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
            modal.show();
        }
    });
    window.calendarioPrincipal.render();

    // Llenamos las listas desplegables al arrancar el sistema
    cargarFormularioAgenda();

    // Eventos para filtrar los planeadores en tiempo real
    document.getElementById('filtro-texto-planeador').addEventListener('input', filtrarPlaneadores);
    document.getElementById('filtro-estatus-planeador').addEventListener('change', filtrarPlaneadores);
});

// ================= NAVEGACIÓN =================
window.cambiarVista = function(vista, evento) {
    if(evento) evento.preventDefault();
    
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active', 'text-warning', 'text-info', 'text-success', 'fw-bold'));
    if(evento) {
        evento.target.classList.add('active');
        if (vista === 'planeadores') evento.target.classList.add('text-warning', 'fw-bold');
        if (vista === 'inventarios') evento.target.classList.add('text-info', 'fw-bold');
        if (vista === 'cobranza') evento.target.classList.add('text-success', 'fw-bold');
    }

    // Ocultar todas las vistas
    document.getElementById('seccion-clientes').style.display = 'none';
    document.getElementById('seccion-agenda').style.display = 'none';
    document.getElementById('seccion-historial').style.display = 'none';
    document.getElementById('seccion-planeadores').style.display = 'none';
    document.getElementById('seccion-inventarios').style.display = 'none'; 
    const secCobranza = document.getElementById('seccion-cobranza');
    if (secCobranza) secCobranza.style.display = 'none';
    
    // Mostrar la vista elegida
    if(vista === 'clientes') {
        document.getElementById('seccion-clientes').style.display = 'block';
        cargarClientes(); 
    } else if(vista === 'agenda') {
        document.getElementById('seccion-agenda').style.display = 'block';
        setTimeout(() => window.calendarioPrincipal.render(), 100); 
    } else if(vista === 'historial') {
        document.getElementById('seccion-historial').style.display = 'block';
        cargarHistorial(); 
    } else if(vista === 'planeadores') {
        document.getElementById('seccion-planeadores').style.display = 'block';
        cargarPlaneadores();
    } else if(vista === 'inventarios') { 
        document.getElementById('seccion-inventarios').style.display = 'block';
        cargarInventarioOficina();
        cargarCatalogoParaCompras(); 
        cargarInventarioTecnicos();
    } else if(vista === 'cobranza') {
        if (secCobranza) secCobranza.style.display = 'block';
        cargarCobranza();
    }
};

window.cerrarSesion = function() {
    localStorage.clear();
    window.location.href = "../index.html";
};

// ================= LÓGICA DE CLIENTES (GLOBALES) =================
window.cargarClientes = async function() {
    const tbody = document.getElementById('tbody-clientes');
    try {
        const respuesta = await fetch(BASE_URL + '/api/clientes');
        const datos = await respuesta.json();

        if (datos.exito && datos.clientes.length > 0) {
            tbody.innerHTML = ''; 
            datos.clientes.forEach(cliente => {
                let telefonoStr = (cliente.telefono && cliente.telefono.length > 0) ? cliente.telefono[0] : 'N/A';
                tbody.innerHTML += `
                    <tr data-direcciones="${cliente.direcciones || ''}">
                        <td class="fw-bold text-primary">${cliente.nombre}</td>
                        <td>${telefonoStr}</td>
                        <td><span class="badge bg-secondary">${cliente.clase || 'Sin clase'}</span></td>
                        <td class="text-center">
                            <button class="btn btn-sm btn-outline-primary fw-bold" onclick="abrirModalEditar(${cliente.id_cliente})">Ver / Editar</button>
                        </td>
                    </tr>
                `;
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-4">No hay clientes registrados en el sistema.</td></tr>`;
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger py-4">Error al conectar con el servidor.</td></tr>`;
    }
};

window.abrirModalEditar = async function(idCliente) {
    try {
        const respuesta = await fetch(BASE_URL + `/api/clientes/${idCliente}`);
        const datos = await respuesta.json();

        if(datos.exito) {
            const cliente = datos.cliente;
            document.getElementById('ec-id').value = cliente.id_cliente;
            document.getElementById('ec-nombre').value = cliente.nombre;
            document.getElementById('ec-contacto').value = cliente.contacto || '';
            document.getElementById('ec-telefono').value = (cliente.telefono && cliente.telefono.length > 0) ? cliente.telefono[0] : '';
            document.getElementById('ec-clase').value = cliente.clase || 'No prioritario';
            document.getElementById('ec-frecuencia').value = cliente.frecuencia || 'Única vez';
            document.getElementById('ec-giro').value = cliente.giro || '';
            document.getElementById('ec-correo').value = cliente.correo || '';
            document.getElementById('ec-razonsocial').value = cliente.razon_social || '';
            document.getElementById('ec-rfc').value = cliente.rfc || '';
            document.getElementById('ec-domiciliofiscal').value = cliente.domicilio_fiscal || '';

            await recargarUbicacionesCliente(idCliente);

            const modal = new bootstrap.Modal(document.getElementById('modalEditarCliente'));
            modal.show();
        }
    } catch (error) {
        alert("Error al cargar los datos del cliente.");
    }
};

window.ubicacionesClienteActual = [];

window.recargarUbicacionesCliente = async function(idCliente) {
    const divUbicaciones = document.getElementById('lista-ubicaciones-cliente');
    if (!divUbicaciones) return;
    divUbicaciones.innerHTML = '<span class="text-muted small">Cargando ubicaciones...</span>';

    try {
        const resUbi = await fetch(BASE_URL + `/api/ubicaciones/${idCliente}`);
        const datosUbi = await resUbi.json();

        if (datosUbi.exito && datosUbi.ubicaciones.length > 0) {
            window.ubicacionesClienteActual = datosUbi.ubicaciones;
            let htmlUbi = '<ul class="list-group list-group-flush border shadow-sm rounded">';
            datosUbi.ubicaciones.forEach(u => {
                htmlUbi += `
                    <li class="list-group-item d-flex justify-content-between align-items-center py-2" style="font-size: 0.9rem;">
                        <div class="me-2">
                            <strong class="text-dark">${u.nombre_ubicacion}</strong><br>
                            <span class="text-muted">${u.domicilio}, ${u.colonia}, ${u.ciudad}</span>
                        </div>
                        <button type="button" class="btn btn-sm btn-outline-primary py-1 px-2 fw-semibold shadow-sm" onclick="abrirModalEditarUbicacion(${u.id_ubicacion})">
                            ✏️ Editar
                        </button>
                    </li>`;
            });
            htmlUbi += '</ul>';
            divUbicaciones.innerHTML = htmlUbi;
        } else {
            window.ubicacionesClienteActual = [];
            divUbicaciones.innerHTML = '<div class="alert alert-light text-center small border mb-0">No hay ubicaciones registradas.</div>';
        }
    } catch (e) {
        divUbicaciones.innerHTML = '<div class="alert alert-danger text-center small border mb-0">Error al cargar ubicaciones.</div>';
    }
};

function capitalizarTexto(texto) {
    if (!texto) return '';
    return texto.toLowerCase().split(' ').map(palabra => {
        return palabra.charAt(0).toUpperCase() + palabra.slice(1);
    }).join(' ');
}

// Formatea el tipo de servicio y subtipo para mostrar en vistas y modales (ej. Monitoreo - Reporte dispositivos de control)
function formatearTipoServicioTexto(tipo, subtipo) {
    if (!tipo) return 'Servicio General';
    const tipoNorm = tipo.toString().trim();
    const subtipoNorm = (subtipo || '').toString().trim();

    if (tipoNorm.toLowerCase().includes('monitoreo')) {
        let subtipoDesc = 'Reporte dispositivos de control';
        if (subtipoNorm.toLowerCase() === 'luz' || subtipoNorm.toLowerCase().includes('luz')) {
            subtipoDesc = 'Reporte dispositivos de luz';
        } else if (subtipoNorm.toLowerCase() === 'control' || subtipoNorm.toLowerCase().includes('control')) {
            subtipoDesc = 'Reporte dispositivos de control';
        } else if (subtipoNorm) {
            subtipoDesc = subtipoNorm;
        }
        return `Monitoreo - ${subtipoDesc}`;
    }

    if (tipoNorm.toLowerCase().includes('inspecc') || tipoNorm.toLowerCase().includes('diagnost')) {
        if (subtipoNorm.toLowerCase().includes('riesgo')) {
            return 'Inspección - Análisis de riesgos';
        }
        return 'Diagnóstico';
    }

    if (tipoNorm.toLowerCase().includes('aplicac')) {
        return 'Aplicación';
    }

    if (subtipoNorm) {
        return `${tipoNorm} - ${subtipoNorm}`;
    }

    return tipoNorm;
}

document.getElementById('nc-nombre').addEventListener('blur', function() {
    const esEmpresa = document.getElementById('nc-es-empresa')?.checked;
    if (!esEmpresa) {
        this.value = capitalizarTexto(this.value);
    }
});

document.getElementById('nc-es-empresa')?.addEventListener('change', function() {
    const inputNombre = document.getElementById('nc-nombre');
    if (!this.checked && inputNombre && inputNombre.value) {
        inputNombre.value = capitalizarTexto(inputNombre.value);
    }
});

document.getElementById('nc-contacto').addEventListener('blur', function() { this.value = capitalizarTexto(this.value); });
document.getElementById('ec-contacto').addEventListener('blur', function() { this.value = capitalizarTexto(this.value); });
document.getElementById('nc-rfc').addEventListener('input', function() { this.value = this.value.toUpperCase(); });
document.getElementById('ec-rfc').addEventListener('input', function() { this.value = this.value.toUpperCase(); });

document.getElementById('form-nuevo-cliente').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnGuardar = document.getElementById('btn-guardar-cliente');
    btnGuardar.innerText = "Guardando..."; btnGuardar.disabled = true;

    const esEmpresa = document.getElementById('nc-es-empresa')?.checked;
    const nombreValor = document.getElementById('nc-nombre').value.trim();
    const nombreFinal = esEmpresa ? nombreValor : capitalizarTexto(nombreValor);

    const nuevoCliente = {
        nombre: nombreFinal,
        contacto: capitalizarTexto(document.getElementById('nc-contacto').value),
        telefono: document.getElementById('nc-telefono').value,
        clase: document.getElementById('nc-clase').value,
        frecuencia: document.getElementById('nc-frecuencia').value,
        giro: document.getElementById('nc-giro').value,
        correo: document.getElementById('nc-correo').value.toLowerCase(),
        razonSocial: document.getElementById('nc-razonsocial').value,
        rfc: document.getElementById('nc-rfc').value.toUpperCase(),
        domicilioFiscal: document.getElementById('nc-domiciliofiscal').value,
        domicilio: document.getElementById('nc-domicilio').value,
        colonia: document.getElementById('nc-colonia').value,
        ciudad: document.getElementById('nc-ciudad').value
    };

    try {
        const respuesta = await fetch(BASE_URL + '/api/clientes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevoCliente)
        });

        if (!respuesta.ok) throw new Error("El servidor rechazó la petición.");

        const datos = await respuesta.json();
        if(datos.exito) {
            const modalElement = document.getElementById('modalNuevoCliente');
            let modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
            modal.hide();
            
            document.getElementById('form-nuevo-cliente').reset();
            cargarClientes();
            if (typeof window.cargarFormularioAgenda === 'function') window.cargarFormularioAgenda(); 
        }
    } catch (error) {
        alert("Atención: " + error.message);
    } finally {
        btnGuardar.innerText = "Guardar Cliente y Dirección"; btnGuardar.disabled = false;
    }
});

document.getElementById('form-editar-cliente').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnActualizar = document.getElementById('btn-actualizar-cliente');
    btnActualizar.innerText = "Actualizando..."; btnActualizar.disabled = true;

    const idCliente = document.getElementById('ec-id').value;
    const clienteActualizado = {
        contacto: capitalizarTexto(document.getElementById('ec-contacto').value),
        telefono: document.getElementById('ec-telefono').value,
        clase: document.getElementById('ec-clase').value,
        frecuencia: document.getElementById('ec-frecuencia').value,
        giro: document.getElementById('ec-giro').value,
        correo: document.getElementById('ec-correo').value.toLowerCase(),
        razonSocial: document.getElementById('ec-razonsocial').value,
        rfc: document.getElementById('ec-rfc').value.toUpperCase(),
        domicilioFiscal: document.getElementById('ec-domiciliofiscal').value
    };

    try {
        const respuesta = await fetch(BASE_URL + `/api/clientes/${idCliente}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(clienteActualizado)
        });

        if (!respuesta.ok) throw new Error("El servidor rechazó la petición.");

        const datos = await respuesta.json();
        if(datos.exito) {
            const modalElement = document.getElementById('modalEditarCliente');
            let modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
            modal.hide();
            cargarClientes();
        }
    } catch (error) {
        alert("Atención: " + error.message);
    } finally {
        btnActualizar.innerText = "Actualizar Datos"; btnActualizar.disabled = false;
    }
});

window.abrirModalNuevaUbicacion = function() {
    document.getElementById('form-nueva-ubicacion').reset();
    document.getElementById('nu-ciudad').value = 'León'; 
    const modalNuevaUbi = new bootstrap.Modal(document.getElementById('modalNuevaUbicacion'));
    modalNuevaUbi.show();
};

document.getElementById('form-nueva-ubicacion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnGuardar = document.getElementById('btn-guardar-ubicacion');
    btnGuardar.innerText = "Guardando..."; btnGuardar.disabled = true;

    const idCliente = document.getElementById('ec-id').value;
    const nuevaUbicacion = {
        id_cliente: idCliente,
        nombre_ubicacion: capitalizarTexto(document.getElementById('nu-nombre').value),
        domicilio: document.getElementById('nu-domicilio').value,
        colonia: document.getElementById('nu-colonia').value,
        ciudad: document.getElementById('nu-ciudad').value
    };

    try {
        const respuesta = await fetch(BASE_URL + '/api/ubicaciones', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevaUbicacion)
        });

        const datos = await respuesta.json();
        
        if (datos.exito) {
            const modalElement = document.getElementById('modalNuevaUbicacion');
            const modal = bootstrap.Modal.getInstance(modalElement);
            if (modal) modal.hide();
            
            await recargarUbicacionesCliente(idCliente);
            if (typeof window.cargarFormularioAgenda === 'function') window.cargarFormularioAgenda();
            if (typeof window.cargarClientes === 'function') window.cargarClientes();
        } else {
            alert("Error: " + datos.error);
        }
    } catch (error) {
        alert("Error de conexión al guardar la ubicación.");
    } finally {
        btnGuardar.innerText = "Guardar Ubicación"; btnGuardar.disabled = false;
    }
});

// ==========================================
// MODAL Y LÓGICA PARA EDITAR UBICACIÓN
// ==========================================
window.abrirModalEditarUbicacion = function(idUbicacion) {
    const u = (window.ubicacionesClienteActual || []).find(x => x.id_ubicacion == idUbicacion);
    if (!u) {
        alert("No se encontró la información de la ubicación.");
        return;
    }

    document.getElementById('eu-id').value = u.id_ubicacion;
    document.getElementById('eu-nombre').value = u.nombre_ubicacion || '';
    document.getElementById('eu-domicilio').value = u.domicilio || '';
    document.getElementById('eu-colonia').value = u.colonia || '';
    document.getElementById('eu-ciudad').value = u.ciudad || 'León';

    const modalEditarUbi = new bootstrap.Modal(document.getElementById('modalEditarUbicacion'));
    modalEditarUbi.show();
};

document.getElementById('form-editar-ubicacion')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnGuardar = document.getElementById('btn-actualizar-ubicacion');
    btnGuardar.innerText = "Guardando..."; btnGuardar.disabled = true;

    const idUbicacion = document.getElementById('eu-id').value;
    const idCliente = document.getElementById('ec-id').value;

    const datosEditados = {
        nombre_ubicacion: capitalizarTexto(document.getElementById('eu-nombre').value),
        domicilio: document.getElementById('eu-domicilio').value.trim(),
        colonia: document.getElementById('eu-colonia').value.trim(),
        ciudad: document.getElementById('eu-ciudad').value.trim()
    };

    try {
        const respuesta = await fetch(BASE_URL + `/api/ubicaciones/${idUbicacion}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosEditados)
        });

        const datos = await respuesta.json();

        if (datos.exito) {
            const modalElement = document.getElementById('modalEditarUbicacion');
            const modal = bootstrap.Modal.getInstance(modalElement);
            if (modal) modal.hide();

            await recargarUbicacionesCliente(idCliente);
            if (typeof window.cargarFormularioAgenda === 'function') window.cargarFormularioAgenda();
            if (typeof window.cargarClientes === 'function') window.cargarClientes();
        } else {
            alert("Error al actualizar ubicación: " + (datos.error || 'Desconocido'));
        }
    } catch (error) {
        alert("Error de conexión al actualizar la ubicación.");
    } finally {
        btnGuardar.innerText = "💾 Guardar Cambios en Domicilio"; btnGuardar.disabled = false;
    }
});

window.cargarFormularioAgenda = async function() {
    try {
        const resTecnicos = await fetch(BASE_URL + '/api/tecnicos');
        const datosTecnicos = await resTecnicos.json();
        const selectTecnico = document.getElementById('no-tecnico');
        selectTecnico.innerHTML = '<option value="">Seleccione un técnico...</option>';
        if(datosTecnicos.exito) {
            datosTecnicos.tecnicos.forEach(t => {
                selectTecnico.innerHTML += `<option value="${t.id_usuario}">${t.nombre_completo}</option>`;
            });
        }

        const resClientes = await fetch(BASE_URL + '/api/clientes');
        const datosClientes = await resClientes.json();
        const selectCliente = document.getElementById('no-cliente');
        selectCliente.innerHTML = '<option value="">Seleccione un cliente...</option>';
        if(datosClientes.exito) {
            datosClientes.clientes.forEach(c => {
                selectCliente.innerHTML += `<option value="${c.id_cliente}">${c.nombre}</option>`;
            });
        }
    } catch (error) {
        console.error('Error al cargar datos del formulario:', error);
    }
};

document.getElementById('no-cliente').addEventListener('change', async function() {
    const idCliente = this.value;
    const selectUbicacion = document.getElementById('no-ubicacion');
    
    if(!idCliente) {
        selectUbicacion.innerHTML = '<option value="">Primero seleccione un cliente...</option>';
        selectUbicacion.disabled = true;
        return;
    }

    selectUbicacion.innerHTML = '<option value="">Buscando ubicaciones...</option>';
    selectUbicacion.disabled = true;

    try {
        const respuesta = await fetch(BASE_URL + `/api/ubicaciones/${idCliente}`);
        const datos = await respuesta.json();
        
        selectUbicacion.innerHTML = '<option value="">Seleccione la ubicación...</option>';
        if(datos.exito && datos.ubicaciones.length > 0) {
            datos.ubicaciones.forEach(u => {
                selectUbicacion.innerHTML += `<option value="${u.id_ubicacion}">${u.nombre_ubicacion} - ${u.domicilio}, ${u.colonia}</option>`;
            });
            selectUbicacion.disabled = false;
        } else {
            selectUbicacion.innerHTML = '<option value="">No hay ubicaciones registradas</option>';
        }
    } catch (error) {
        selectUbicacion.innerHTML = '<option value="">Error de conexión</option>';
    }
});

document.getElementById('p-otros').addEventListener('change', function() {
    const inputOtros = document.getElementById('p-otros-texto');
    inputOtros.disabled = !this.checked;
    if(!this.checked) inputOtros.value = ''; 
});

const inputTipoServicio = document.getElementById('no-tipo-servicio');
const inputNumTrat = document.getElementById('no-num-tratamiento');
const inputTotalTrat = document.getElementById('no-total-tratamientos');
const contFrecuencia = document.getElementById('contenedor-frecuencia');
const seccionPlagas = document.getElementById('seccion-plagas');

// Función auxiliar para configurar dinámicamente el selector de subtipos (Monitoreo e Inspección)
function configurarSelectorSubtipo(selectTipo, contFila, lblSubtipo, selectSubtipo, valorDefecto = '') {
    if (!selectTipo || !contFila || !lblSubtipo || !selectSubtipo) return;
    const tipo = selectTipo.value;
    selectSubtipo.innerHTML = '';

    if (tipo === 'Monitoreo') {
        contFila.classList.remove('d-none');
        lblSubtipo.innerText = 'Tipo de Reporte de Monitoreo *';
        selectSubtipo.required = true;
        selectSubtipo.innerHTML = `
            <option value="Control">Reporte dispositivos de control</option>
            <option value="Luz">Reporte dispositivos de luz</option>
        `;
        if (valorDefecto) selectSubtipo.value = valorDefecto;
    } else if (tipo === 'Inspección') {
        contFila.classList.remove('d-none');
        lblSubtipo.innerText = 'Tipo de Reporte de Inspección *';
        selectSubtipo.required = true;
        selectSubtipo.innerHTML = `
            <option value="Diagnostico">Diagnóstico</option>
            <option value="Analisis_Riesgos">Análisis de riesgos</option>
        `;
        if (valorDefecto) selectSubtipo.value = valorDefecto;
    } else {
        contFila.classList.add('d-none');
        selectSubtipo.required = false;
        selectSubtipo.innerHTML = '';
    }
}

inputTipoServicio.addEventListener('change', function() {
    configurarSelectorSubtipo(
        this,
        document.getElementById('fila-no-subtipo'),
        document.getElementById('lbl-no-subtipo'),
        document.getElementById('no-subtipo-servicio')
    );

    if (this.value === 'Diagnóstico' || this.value === 'Inspección') {
        inputNumTrat.value = 0;
        inputTotalTrat.value = 0;
        inputNumTrat.readOnly = true;
        inputTotalTrat.readOnly = true;
        contFrecuencia.style.display = 'none';
        seccionPlagas.style.display = 'none';
        document.querySelectorAll('.chk-plaga').forEach(chk => chk.checked = false);
    } else {
        inputNumTrat.value = 1;
        inputTotalTrat.value = 1;
        inputNumTrat.readOnly = false;
        inputTotalTrat.readOnly = false;
        seccionPlagas.style.display = 'block';
    }
});

inputTotalTrat.addEventListener('input', function() {
    if (parseInt(this.value) > 1 && inputTipoServicio.value === 'Aplicación') {
        contFrecuencia.style.display = 'block';
    } else {
        contFrecuencia.style.display = 'none';
    }
});

inputNumTrat.addEventListener('input', function() {
    if (this.value === '1' && inputTipoServicio.value === 'Aplicación') {
        seccionPlagas.style.display = 'block';
    } else {
        seccionPlagas.style.display = 'none';
        document.querySelectorAll('.chk-plaga').forEach(chk => chk.checked = false);
    }
});

document.getElementById('form-nueva-orden').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const fechaSeleccionada = document.getElementById('no-fecha').value;
    const añoIngresado = new Date(fechaSeleccionada).getFullYear();
    if (añoIngresado > 2099 || añoIngresado < 2024) {
        alert("⚠️ El año ingresado no es válido. Revisa que no hayas escrito dígitos de más (Ej. 20265).");
        return; 
    }

    const btnGuardar = document.getElementById('btn-guardar-orden');
    btnGuardar.innerText = "Agendando..."; 
    btnGuardar.disabled = true;

    let plagasSeleccionadas = [];
    document.querySelectorAll('.chk-plaga:checked').forEach(chk => {
        if(chk.value === 'Otros') {
            plagasSeleccionadas.push("Otros: " + document.getElementById('p-otros-texto').value);
        } else {
            plagasSeleccionadas.push(chk.value);
        }
    });

    const nuevaOrden = {
        id_ubicacion: document.getElementById('no-ubicacion').value,
        id_tecnico: document.getElementById('no-tecnico').value,
        fecha_programada: document.getElementById('no-fecha').value,
        tipo_servicio: inputTipoServicio.value,
        subtipo_servicio: document.getElementById('no-subtipo-servicio').value || null,
        subtipo_monitoreo: document.getElementById('no-subtipo-servicio').value || null,
        observaciones_mesa: document.getElementById('no-observaciones').value,
        costo: document.getElementById('no-costo').value || 0,
        num_tratamiento: inputNumTrat.value,
        total_tratamientos: inputTotalTrat.value,
        frecuencia: document.getElementById('no-frecuencia').value,
        plagas_a_tratar: JSON.stringify(plagasSeleccionadas)
    };

    try {
        const respuesta = await fetch(BASE_URL + '/api/ordenes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevaOrden)
        });

        if (!respuesta.ok) throw new Error("El servidor rechazó la petición.");

        const datos = await respuesta.json();
        
        if(datos.exito) {
            const modalElement = document.getElementById('modalNuevaOrden');
            let modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
            modal.hide();
            
            document.getElementById('form-nueva-orden').reset();
            const selectUbicacion = document.getElementById('no-ubicacion');
            selectUbicacion.innerHTML = '<option value="">Primero seleccione un cliente...</option>';
            selectUbicacion.disabled = true;
            
            window.calendarioPrincipal.refetchEvents();
        }
    } catch (error) {
        alert("Atención: " + error.message);
    } finally {
        btnGuardar.innerText = "Agendar Servicio"; 
        btnGuardar.disabled = false;
    }
});

window.cambiarEstatusOrden = async function(nuevoEstatus) {
    if (nuevoEstatus === 'Cancelado') {
        const confirmacion = confirm("⚠️ ATENCIÓN:\n\n¿Estás seguro de que deseas CANCELAR este servicio definitivamente?\n\nSi pertenece a una serie de tratamientos, las visitas futuras pendientes también se cancelarán.");
        if (!confirmacion) return; 
    }

    const idOrden = document.getElementById('do-id-orden').value;
    
    try {
        const respuesta = await fetch(BASE_URL + `/api/ordenes/${idOrden}/estatus`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estatus: nuevoEstatus })
        });

        if (respuesta.ok) {
            const modalElement = document.getElementById('modalDetalleOrden');
            const modal = bootstrap.Modal.getInstance(modalElement);
            modal.hide();
            window.calendarioPrincipal.refetchEvents();
        } else {
            alert('No se pudo actualizar el servicio.');
        }
    } catch (error) {
        alert('Error de conexión con el servidor.');
    }
};

window.reagendarOrden = function() {
    const modalDetalleElement = document.getElementById('modalDetalleOrden');
    const modalDetalle = bootstrap.Modal.getInstance(modalDetalleElement);
    modalDetalle.hide();
    
    const idOrden = document.getElementById('do-id-orden').value;
    document.getElementById('ro-id-orden').value = idOrden;
    document.getElementById('ro-nueva-fecha').value = ''; 
    
    const modalReagendar = new bootstrap.Modal(document.getElementById('modalReagendarOrden'));
    modalReagendar.show();
};

document.getElementById('form-reagendar-orden').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nuevaFecha = document.getElementById('ro-nueva-fecha').value;
    
    const añoIngresado = new Date(nuevaFecha).getFullYear();
    if (añoIngresado > 2099 || añoIngresado < 2024) {
        alert("⚠️ El año ingresado no es válido. Revisa que no hayas escrito dígitos de más (Ej. 20265).");
        return; 
    }

    const btnGuardar = document.getElementById('btn-guardar-reagendo');
    btnGuardar.innerText = "Guardando..."; 
    btnGuardar.disabled = true;
    const idOrden = document.getElementById('ro-id-orden').value;

    try {
        const respuesta = await fetch(BASE_URL + `/api/ordenes/${idOrden}/reagendar`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fecha_programada: nuevaFecha })
        });

        if (respuesta.ok) {
            const modalElement = document.getElementById('modalReagendarOrden');
            const modal = bootstrap.Modal.getInstance(modalElement);
            modal.hide();
            window.calendarioPrincipal.refetchEvents();
        } else {
            alert('No se pudo reagendar el servicio.');
        }
    } catch (error) {
        alert('Error de conexión con el servidor.');
    } finally {
        btnGuardar.innerText = "Confirmar Cambio"; 
        btnGuardar.disabled = false;
    }
});

window.retirarConfirmacion = function() {
    const mensajeAdvertencia = "¿Estás seguro que deseas retirar la confirmación de visita para este servicio?\n\nRecuerda que para esto requieres haber consultado de antemano al cliente.";
    const estaSeguro = confirm(mensajeAdvertencia);
    if (estaSeguro) cambiarEstatusOrden('Pendiente');
};

function generarBotonesReporte(idOrden, tipoServicio, subtipo, enModal = false) {
    const tipoServ = (tipoServicio || '').toLowerCase();
    const sub = subtipo || '';
    const claseBtn = enModal ? 'btn fw-bold shadow-sm' : 'btn btn-sm fw-bold';
    const wrapClass = enModal ? 'd-grid gap-2' : 'mt-2';

    if (tipoServ === 'monitoreo') {
        if (sub === 'Luz') {
            return `<div class="${wrapClass}"><a class="${claseBtn} ${enModal ? 'btn-info text-dark' : 'btn-outline-info'}" href="../documentosclientes/reporte_luz.html?folio=${idOrden}" target="_blank">💡 ${enModal ? 'Ver Reporte de Luz' : 'Reporte de Luz'}</a></div>`;
        }
        return `<div class="${wrapClass}"><a class="${claseBtn} ${enModal ? 'btn-primary' : 'btn-outline-primary'}" href="../documentosclientes/reporte_control.html?folio=${idOrden}" target="_blank">📋 ${enModal ? 'Ver Reporte de Control' : 'Reporte de Control'}</a></div>`;
    }

    if (tipoServ === 'inspección' && sub === 'Analisis_Riesgos') {
        return `<div class="${wrapClass}"><a class="${claseBtn} ${enModal ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'}" href="../documentosclientes/analisis_riesgos.html?folio=${idOrden}" target="_blank">⚠️ ${enModal ? 'Ver Análisis de Riesgos' : 'Análisis de Riesgos'}</a></div>`;
    }

    if (tipoServ === 'inspección' || tipoServ === 'diagnóstico') {
        if (enModal) {
            return `
                <div class="d-grid gap-2">
                    <a class="btn btn-primary fw-bold shadow-sm" href="../documentosclientes/inspeccion_diagnostico.html?folio=${idOrden}" target="_blank" title="Diagnóstico y Presupuesto">📋 Ver Diagnóstico</a>
                    <a class="btn btn-success fw-bold shadow-sm" href="../documentosclientes/recomendaciones_seguimiento.html?folio=${idOrden}" target="_blank" title="Recomendaciones y Seguimiento">📄 Ver Seguimiento</a>
                </div>
            `;
        }
        return `
            <div class="btn-group mt-2">
                <a class="btn btn-sm btn-outline-primary fw-bold" href="../documentosclientes/inspeccion_diagnostico.html?folio=${idOrden}" target="_blank" title="Diagnóstico y Presupuesto">📋 Diagnóstico</a>
                <a class="btn btn-sm btn-outline-success fw-bold" href="../documentosclientes/recomendaciones_seguimiento.html?folio=${idOrden}" target="_blank" title="Recomendaciones y Seguimiento">📄 Seguimiento</a>
            </div>
        `;
    }

    return `<div class="${wrapClass}"><a class="${claseBtn} ${enModal ? 'btn-info text-dark' : 'btn-outline-info'}" href="../documentosclientes/reportecliente.html?folio=${idOrden}&modo=consulta" target="_blank">📄 Ver Reporte</a></div>`;
}

// ================= LÓGICA DEL HISTORIAL DE SERVICIOS =================
window.cargarHistorial = async function() {
    const tbody = document.getElementById('tbody-historial');
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Cargando historial...</td></tr>';
    
    try {
        const respuesta = await fetch(BASE_URL + '/api/historial-ordenes');
        const datos = await respuesta.json();

        if (datos.exito && datos.historial.length > 0) {
            tbody.innerHTML = ''; 

            const hoyObj = new Date();
            const hoyYMD = `${hoyObj.getFullYear()}-${String(hoyObj.getMonth() + 1).padStart(2, '0')}-${String(hoyObj.getDate()).padStart(2, '0')}`;

            let idFilaHoyObjetivo = null;
            let idFilaProximaObjetivo = null;

            datos.historial.forEach((orden, index) => {
                const dateObj = new Date(orden.fecha_programada);
                const fecha = dateObj.toLocaleString('es-ES', { 
                    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute:'2-digit' 
                });
                
                let colorBadge = 'bg-secondary';
                if (orden.estatus === 'Confirmado') colorBadge = 'bg-primary';
                if (orden.estatus === 'Cancelado') colorBadge = 'bg-danger';
                if (orden.estatus === 'Completado') colorBadge = 'bg-success'; 

                const direccionCompleta = `${orden.domicilio || ''} ${orden.colonia || ''} ${orden.ciudad || ''}`;
                const ordenYMD = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
                const mesOculto = dateObj.getFullYear() + "-" + (dateObj.getMonth() + 1).toString().padStart(2, '0');

                const esHoy = (ordenYMD === hoyYMD);
                const rowId = `fila-historial-${orden.id_orden || index}`;

                if (esHoy && !idFilaHoyObjetivo) {
                    idFilaHoyObjetivo = rowId;
                }
                if (!idFilaProximaObjetivo && ordenYMD >= hoyYMD) {
                    idFilaProximaObjetivo = rowId;
                }

                let botonesAccion = '';
                const subtipo = (orden.subtipo_monitoreo || orden.subtipo_servicio || '');

                if (orden.estatus === 'Completado') {
                    botonesAccion = generarBotonesReporte(orden.id_orden, orden.tipo_servicio, subtipo, false);
                } else {
                    botonesAccion = `<br><button class="btn btn-sm btn-outline-secondary fw-bold mt-2" onclick="abrirModalEditarOrden(${orden.id_orden})">✏️ Editar Datos</button>`;
                }

                const claseHoy = esHoy ? 'fila-hoy-historial' : '';
                const badgeHoy = esHoy ? '<span class="badge bg-primary ms-1" style="font-size: 0.65rem;">HOY</span>' : '';

                tbody.innerHTML += `
                    <tr id="${rowId}" class="${claseHoy}" data-direccion="${direccionCompleta}" data-mes="${mesOculto}" data-ymd="${ordenYMD}" data-es-hoy="${esHoy}">
                        <td class="text-muted fw-bold">${fecha} ${badgeHoy}</td>
                        <td class="fw-bold text-primary">${orden.nombre_cliente}</td>
                        <td>${orden.nombre_tecnico || 'Sin asignar'}</td>
                        <td>${orden.tipo_servicio} ${botonesAccion}</td>
                        <td><span class="badge ${colorBadge}">${orden.estatus}</span></td>
                    </tr>
                `;
            });

            // Si hay filtros escritos, aplicarlos
            if (document.getElementById('buscador-historial').value || 
                document.getElementById('filtro-estatus').value || 
                document.getElementById('filtro-mes').value) {
                filtrarHistorial();
            }

            // Desplazar automáticamente la tabla a la fila del día de hoy
            window.irAHoyHistorial(idFilaHoyObjetivo || idFilaProximaObjetivo);

        } else {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">No hay servicios registrados en el historial.</td></tr>`;
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">Error al conectar con el servidor.</td></tr>`;
    }
};

// Desplaza la vista interna de la tabla a la fecha de hoy
window.irAHoyHistorial = function(idFilaObjetivo) {
    setTimeout(() => {
        const contenedor = document.getElementById('contenedor-tabla-historial');
        if (!contenedor) return;

        let fila = null;
        if (idFilaObjetivo) {
            fila = document.getElementById(idFilaObjetivo);
        }

        if (!fila) {
            const hoyObj = new Date();
            const hoyYMD = `${hoyObj.getFullYear()}-${String(hoyObj.getMonth() + 1).padStart(2, '0')}-${String(hoyObj.getDate()).padStart(2, '0')}`;
            
            // 1. Buscar fila visible de hoy
            fila = contenedor.querySelector('tr[data-es-hoy="true"]:not([style*="display: none"])');
            
            // 2. Si no hay de hoy, buscar la primera fecha >= hoy visible
            if (!fila) {
                const filasVisibles = Array.from(contenedor.querySelectorAll('tbody tr[data-ymd]')).filter(f => f.style.display !== 'none');
                fila = filasVisibles.find(f => f.getAttribute('data-ymd') >= hoyYMD);
            }
            
            // 3. Si todas son pasadas, ir a la última visible
            if (!fila) {
                const filasVisibles = Array.from(contenedor.querySelectorAll('tbody tr')).filter(f => f.style.display !== 'none');
                if (filasVisibles.length > 0) {
                    fila = filasVisibles[filasVisibles.length - 1];
                }
            }
        }

        if (fila) {
            const filaRect = fila.getBoundingClientRect();
            const contRect = contenedor.getBoundingClientRect();
            const targetScrollTop = contenedor.scrollTop + (filaRect.top - contRect.top) - 45;
            contenedor.scrollTo({
                top: Math.max(0, targetScrollTop),
                behavior: 'smooth'
            });
        }
    }, 150);
};

function normalizarTexto(texto) {
    if (!texto) return '';
    return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

window.filtrarClientes = function() {
    const textoBuscado = normalizarTexto(document.getElementById('buscador-clientes').value);
    const filas = document.querySelectorAll('#tbody-clientes tr'); 

    filas.forEach(fila => {
        const contenidoVisible = fila.innerText; 
        const direccionesOcultas = fila.getAttribute('data-direcciones') || "";
        const contenidoTotal = normalizarTexto(contenidoVisible + " " + direccionesOcultas);
        
        if (contenidoTotal.includes(textoBuscado)) fila.style.display = ''; 
        else fila.style.display = 'none'; 
    });
};

window.filtrarHistorial = function() {
    const textoBuscado = normalizarTexto(document.getElementById('buscador-historial').value);
    const estatusSeleccionado = normalizarTexto(document.getElementById('filtro-estatus').value);
    const mesSeleccionado = document.getElementById('filtro-mes').value; 
    const filas = document.querySelectorAll('#tbody-historial tr');

    filas.forEach(fila => {
        const contenidoVisible = fila.innerText;
        const direccionOculta = fila.getAttribute('data-direccion') || "";
        const contenidoFila = normalizarTexto(contenidoVisible + " " + direccionOculta);
        
        const textoEstatusFila = normalizarTexto(fila.querySelector('td:nth-child(5)')?.innerText || ""); 
        const mesFila = fila.getAttribute('data-mes') || ""; 

        const coincideConTexto = contenidoFila.includes(textoBuscado);
        const coincideConEstatus = (estatusSeleccionado === "" || textoEstatusFila.includes(estatusSeleccionado));
        const coincideConMes = (mesSeleccionado === "" || mesFila === mesSeleccionado);

        if (coincideConTexto && coincideConEstatus && coincideConMes) fila.style.display = '';
        else fila.style.display = 'none';
    });
};

window.abrirModalEditarOrden = async function(idOrdenDirecto) {
    const modalDetalleEl = document.getElementById('modalDetalleOrden');
    if (modalDetalleEl) {
        const modalDetalle = bootstrap.Modal.getInstance(modalDetalleEl);
        if (modalDetalle) modalDetalle.hide();
    }
    
    const idOrden = idOrdenDirecto || document.getElementById('do-id-orden').value;
    document.getElementById('eo-id-orden').value = idOrden;

    try {
        const resOrden = await fetch(BASE_URL + `/api/orden/${idOrden}`);
        const datosOrden = await resOrden.json();
        
        if (datosOrden.exito) {
            const o = datosOrden.orden;
            
            let fechaFormateada = '';
            if (o.fecha_programada) {
                const d = new Date(o.fecha_programada);
                fechaFormateada = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
            }

            document.getElementById('eo-fecha').value = fechaFormateada;
            document.getElementById('eo-tipo-servicio').value = o.tipo_servicio || '';
            configurarSelectorSubtipo(
                document.getElementById('eo-tipo-servicio'),
                document.getElementById('fila-eo-subtipo'),
                document.getElementById('lbl-eo-subtipo'),
                document.getElementById('eo-subtipo-servicio'),
                o.subtipo_monitoreo || o.subtipo_servicio || ''
            );
            document.getElementById('eo-costo').value = o.costo || 0;
            document.getElementById('eo-observaciones').value = o.observaciones_mesa || '';
            
            const resTecnicos = await fetch(BASE_URL + '/api/tecnicos');
            const datosTecnicos = await resTecnicos.json();
            const selectTecnico = document.getElementById('eo-tecnico');
            selectTecnico.innerHTML = '<option value="">Seleccione un técnico...</option>';
            if (datosTecnicos.exito) {
                datosTecnicos.tecnicos.forEach(t => {
                    selectTecnico.innerHTML += `<option value="${t.id_usuario}">${t.nombre_completo}</option>`;
                });
                if (o.id_tecnico) selectTecnico.value = o.id_tecnico;
            }

            const selectUbicacion = document.getElementById('eo-ubicacion');
            selectUbicacion.innerHTML = '<option value="">Cargando ubicaciones...</option>';
            if (o.id_cliente) {
                const resUbicaciones = await fetch(BASE_URL + `/api/ubicaciones/${o.id_cliente}`);
                const datosUbicaciones = await resUbicaciones.json();
                selectUbicacion.innerHTML = '';
                if (datosUbicaciones.exito && datosUbicaciones.ubicaciones.length > 0) {
                    datosUbicaciones.ubicaciones.forEach(u => {
                        selectUbicacion.innerHTML += `<option value="${u.id_ubicacion}">${u.nombre_ubicacion} - ${u.domicilio}, ${u.colonia}</option>`;
                    });
                    selectUbicacion.value = o.id_ubicacion;
                } else {
                    selectUbicacion.innerHTML = '<option value="">No hay ubicaciones extra</option>';
                }
            } else {
                selectUbicacion.innerHTML = `<option value="${o.id_ubicacion}">Ubicación actual (No se pudo cargar la lista)</option>`;
            }
            
            const alertaAnterior = document.getElementById('alerta-bloqueo-ubi');
            if (alertaAnterior) alertaAnterior.remove();

            if (o.total_tratamientos > 1) {
                selectUbicacion.disabled = true; 
                const mensajeAlerta = document.createElement('small');
                mensajeAlerta.id = 'alerta-bloqueo-ubi';
                mensajeAlerta.className = 'text-danger fw-bold d-block mt-2';
                mensajeAlerta.innerHTML = '🔒 Ubicación bloqueada. Al ser una serie de servicios, el domicilio no puede cambiarse para proteger la validez del certificado. Si el cliente cambió de sede, cancele las visitas restantes y agende una nueva orden.';
                selectUbicacion.parentElement.appendChild(mensajeAlerta);
            } else {
                selectUbicacion.disabled = false;
            }
            
            const modalEditar = new bootstrap.Modal(document.getElementById('modalEditarOrden'));
            modalEditar.show();
        } else {
            alert('No se encontró la información de la orden.');
        }
    } catch (error) {
        alert('Error de conexión al cargar datos.');
    }
};

document.getElementById('eo-tipo-servicio').addEventListener('change', function() {
    configurarSelectorSubtipo(
        this,
        document.getElementById('fila-eo-subtipo'),
        document.getElementById('lbl-eo-subtipo'),
        document.getElementById('eo-subtipo-servicio')
    );
});

document.getElementById('form-editar-orden').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const fechaSeleccionada = document.getElementById('eo-fecha').value;
    const añoIngresado = new Date(fechaSeleccionada).getFullYear();
    if (añoIngresado > 2099 || añoIngresado < 2024) {
        alert("⚠️ El año ingresado no es válido. Verifica no tener dígitos extra.");
        return; 
    }

    const btnGuardar = document.getElementById('btn-guardar-edicion-orden');
    btnGuardar.innerText = "Guardando..."; 
    btnGuardar.disabled = true;

    const idOrden = document.getElementById('eo-id-orden').value;
    const datosEditados = {
        id_ubicacion: document.getElementById('eo-ubicacion').value,
        fecha_programada: fechaSeleccionada,
        id_tecnico: document.getElementById('eo-tecnico').value,
        tipo_servicio: document.getElementById('eo-tipo-servicio').value,
        subtipo_servicio: document.getElementById('eo-subtipo-servicio').value || null,
        subtipo_monitoreo: document.getElementById('eo-subtipo-servicio').value || null,
        costo: document.getElementById('eo-costo').value || 0,
        observaciones_mesa: document.getElementById('eo-observaciones').value
    };

    try {
        const respuesta = await fetch(BASE_URL + `/api/ordenes/${idOrden}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosEditados)
        });

        if (respuesta.ok) {
            const modalElement = document.getElementById('modalEditarOrden');
            const modal = bootstrap.Modal.getInstance(modalElement);
            modal.hide();
            
            window.calendarioPrincipal.refetchEvents();
            if (document.getElementById('seccion-historial').style.display === 'block') {
                window.cargarHistorial();
            }
        } else {
            alert('No se pudo guardar la edición.');
        }
    } catch (error) {
        alert('Error de conexión con el servidor.');
    } finally {
        btnGuardar.innerText = "Guardar Cambios y Actualizar Consecutivos"; 
        btnGuardar.disabled = false;
    }
});


// ================= HISTORIAL: VISOR DE REPORTE MIP =================
window.abrirVisorReporte = async function(idOrden) {
    const modal = new bootstrap.Modal(document.getElementById('modalVisorReporte'));
    modal.show();
    
    const contenedor = document.getElementById('vr-contenido');
    contenedor.className = "p-0 bg-light"; 
    contenedor.innerHTML = '<p class="text-center text-muted my-5">Generando formato de impresión...</p>';

    try {
        const resReporte = await fetch(BASE_URL + `/api/reportes-mip/${idOrden}`);
        const datosRep = await resReporte.json();

        const resOrden = await fetch(BASE_URL + `/api/orden/${idOrden}`);
        const datosOrd = await resOrden.json();

        if (datosRep.exito && datosRep.reporte && datosOrd.exito && datosOrd.orden) {
            const r = datosRep.reporte;
            const o = datosOrd.orden;

            let detalles = {};
            if (r.detalles_ejecucion) detalles = typeof r.detalles_ejecucion === 'string' ? JSON.parse(r.detalles_ejecucion) : r.detalles_ejecucion;
            
            let plagas = [];
            if (o.plagas_a_tratar) plagas = typeof o.plagas_a_tratar === 'string' ? JSON.parse(o.plagas_a_tratar) : o.plagas_a_tratar;

            const fechaServ = new Date(o.fecha_programada).toLocaleDateString('es-ES', {day: '2-digit', month: '2-digit', year: 'numeric'});
            const horaInicio = r.hora_inicio ? new Date(r.hora_inicio).toLocaleTimeString('es-ES', {hour: '2-digit', minute:'2-digit', hour12:true}) : '---';
            let fechaAnt = (parseInt(o.num_tratamiento) > 1) ? 'Sin registro previo' : '---';
            if (o.fecha_servicio_anterior) {
                const fStr = String(o.fecha_servicio_anterior);
                if (fStr.length >= 10 && fStr.includes('-')) {
                    const partes = fStr.substring(0, 10).split('-');
                    fechaAnt = `${partes[2]}/${partes[1]}/${partes[0]}`;
                } else {
                    const d = new Date(o.fecha_servicio_anterior);
                    fechaAnt = !isNaN(d.getTime()) ? d.toLocaleDateString('es-ES') : '---';
                }
            } else if (parseInt(o.num_tratamiento) <= 1) {
                fechaAnt = 'Primer servicio';
            }
            const telCliente = o.telefono && o.telefono.length > 0 ? o.telefono[0] : '';
            const costoFormat = o.ingresos_cobrados ? parseFloat(o.ingresos_cobrados).toFixed(0) : '0';

            const listaPlagas = [
                { id: "Cucarachas", col: 1 }, { id: "Alacranes", col: 2 }, { id: "Chinches", col: 3 },
                { id: "Hormigas", col: 1 },   { id: "Arañas", col: 2 },    { id: "Termitas", col: 3 },
                { id: "Grillos", col: 1 },    { id: "Tijerillas", col: 2 },{ id: "Pulgas", col: 3 },
                { id: "Garrapatas", col: 1 }, { id: "Ratones", col: 2 },   { id: "Roedores", col: 3 },
                { id: "Murciélagos", col: 1 },{ id: "Aves", col: 2 },      { id: "Otros", col: 3 }
            ];
            
            let col1 = '', col2 = '', col3 = '';
            listaPlagas.forEach(p => {
                const seleccionada = plagas.includes(p.id) || (p.id === 'Otros' && plagas.some(x => x.startsWith('Otros'))) ? 'background-color: #900; border-color: #900; box-shadow: inset 0 0 0 2px white;' : 'background-color: white;';
                const checkHTML = `<div style="margin-bottom: 3px; font-size: 11px;">
                    <span style="display:inline-block; width:18px; height:10px; border:2px solid black; border-radius: 4px; ${seleccionada} margin-right:5px; vertical-align:middle; -webkit-print-color-adjust: exact; print-color-adjust: exact;"></span>
                    ${p.id.toUpperCase()}
                </div>`;
                if (p.col === 1) col1 += checkHTML;
                if (p.col === 2) col2 += checkHTML;
                if (p.col === 3) col3 += checkHTML;
            });

            let tablaQuimicosHTML = '';
            const maxFilas = 4; 
            const letras = ['A', 'B', 'C', 'D'];
            
            for (let i = 0; i < maxFilas; i++) {
                const prod = (detalles.tabla_productos && detalles.tabla_productos[i]) ? detalles.tabla_productos[i] : {};
                tablaQuimicosHTML += `
                    <tr>
                        <td style="border: 1px solid black; padding: 3px; font-weight: bold; text-align: center;">${letras[i]}</td>
                        <td style="border: 1px solid black; padding: 3px;">${prod.ingrediente_activo || prod.nombre_comercial || ''}</td>
                        <td style="border: 1px solid black; padding: 3px; text-align: center;">${prod.dosis || ''}</td>
                        <td style="border: 1px solid black; padding: 3px;"></td>
                        <td style="border: 1px solid black; padding: 3px;"></td>
                        <td style="border: 1px solid black; padding: 3px; text-align: center;">${prod.gasto_real || ''}</td>
                        <td style="border: 1px solid black; padding: 3px;"></td>
                    </tr>
                `;
            }

            contenedor.innerHTML = `
                <div style="font-family: Arial, Helvetica, sans-serif; color: black; background-color: white; padding: 20px 30px; max-width: 800px; margin: 0 auto; box-sizing: border-box;">
                    <div style="position: relative; text-align: center; margin-bottom: 10px;">
                        <img src="../img/logo-SOS-Plagas.webp" alt="SOS Plagas" style="height: 80px; object-fit: contain;">
                        <div style="position: absolute; top: 5px; right: 0; text-align: center; font-size: 11px; font-weight: bold;">
                            TIPO DE SERVICIO:<br>
                            <span style="font-family: 'Brush Script MT', 'Segoe Print', cursive; font-size: 24px; font-weight: normal; text-decoration: underline;">${o.tipo_servicio}</span>
                        </div>
                        <h5 style="font-weight: 900; margin: 5px 0 0 0; font-size: 15px; letter-spacing: 0.5px;">ORDEN DE SERVICIO</h5>
                        <p style="margin: 0; font-size: 11px; font-weight: bold;">ORD.SERV.- ${String(idOrden).padStart(3, '0')}</p>
                    </div>

                    <table style="width: 100%; font-size: 11px; font-weight: bold; margin-bottom: 8px; border-collapse: collapse;">
                        <tr>
                            <td style="width: 60px; padding-bottom: 3px;">FECHA:</td>
                            <td style="border-bottom: 1px solid black; text-align: center;">${fechaServ}</td>
                            <td style="width: 100px;"></td>
                            <td style="width: 50px; text-align: right; padding-right: 10px;">FOLIO:</td>
                            <td style="border-bottom: 1px solid black; text-align: center; width: 120px;">${idOrden}</td>
                        </tr>
                        <tr>
                            <td colspan="3"></td>
                            <td style="text-align: right; padding-right: 10px; padding-top: 3px;">HORARIO:</td>
                            <td style="border-bottom: 1px solid black; text-align: center; padding-top: 3px;">${horaInicio}</td>
                        </tr>
                    </table>

                    <table style="width: 100%; font-size: 11px; font-weight: bold; margin-bottom: 10px; border-collapse: collapse;">
                        <tr>
                            <td style="width: 70px; padding: 3px 0;">NOMBRE:</td>
                            <td colspan="3" style="border-bottom: 1px solid black;">${o.nombre_cliente.toUpperCase()}</td>
                        </tr>
                        <tr>
                            <td style="padding: 3px 0;">DIRECCIÓN:</td>
                            <td colspan="3" style="border-bottom: 1px solid black;">${o.domicilio.toUpperCase()}</td>
                        </tr>
                        <tr>
                            <td style="padding: 3px 0;">COLONIA:</td>
                            <td colspan="3" style="border-bottom: 1px solid black;">${(o.colonia || '').toUpperCase()}</td>
                        </tr>
                        <tr>
                            <td style="padding: 3px 0;">CIUDAD:</td>
                            <td style="border-bottom: 1px solid black; width: 45%;">${(o.ciudad || '').toUpperCase()}</td>
                            <td style="text-align: right; padding-right: 10px; width: 50px;">TEL:</td>
                            <td style="border-bottom: 1px solid black; text-align: center;">${telCliente}</td>
                        </tr>
                    </table>

                    <div style="background-color: #f2f4f4; border: 1px solid #ccc; padding: 8px; margin-bottom: 8px; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
                        <div style="text-align: center; font-weight: 900; font-size: 12px; margin-bottom: 5px; color: #1a5276;">PLAGAS A TRATAR</div>
                        <div style="display: flex; justify-content: space-between; font-weight: bold;">
                            <div style="width: 33%;">${col1}</div>
                            <div style="width: 33%;">${col2}</div>
                            <div style="width: 33%;">${col3}</div>
                        </div>
                    </div>

                    <div style="font-size: 11px; font-weight: bold; text-align: center; margin-bottom: 3px;">COMENTARIOS E INDICACIONES:</div>
                    <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: bold; margin-bottom: 3px; padding: 0 10px;">
                        <div>Fecha servicio anterior: <span style="margin-left: 20px;">${fechaAnt}</span></div>
                        <div>Tratamiento: <span style="margin: 0 15px;">${o.num_tratamiento || 1}</span> de <span style="margin-left: 15px;">${o.total_tratamientos || 1}</span></div>
                    </div>

                    <div style="background-color: #f1c40f; color: #c0392b; font-weight: bold; font-size: 11px; padding: 6px; margin-bottom: 10px; border-bottom: 2px solid black; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
                        ANTECEDENTES: <span style="font-weight: normal;">${o.observaciones_mesa || 'Se realiza aplicación preventiva.'}</span>
                    </div>

                    <div style="font-size: 11px; font-weight: 900; color: #1a5276; margin-bottom: 3px; -webkit-print-color-adjust: exact; print-color-adjust: exact;">ACCIONES E INDICACIONES CORRECTIVAS:</div>
                    <div style="border-bottom: 1px solid black; min-height: 16px; margin-bottom: 5px; font-size: 11px; padding-left: 5px;">${detalles.acciones_correctivas || ''}</div>
                    <div style="border-bottom: 1px solid black; min-height: 16px; margin-bottom: 10px;"></div>

                    <div style="font-size: 11px; font-weight: 900; color: #1a5276; margin-bottom: 3px; -webkit-print-color-adjust: exact; print-color-adjust: exact;">INDICACIONES PROX SERVICIO:</div>
                    <div style="border-bottom: 1px solid black; min-height: 16px; margin-bottom: 5px; font-size: 11px; padding-left: 5px;">${detalles.indicaciones_proximas || ''}</div>
                    
                    <div style="text-align: right; margin-bottom: 5px;">
                        <div style="display: inline-block; border: 2px solid black; padding: 3px 15px; font-weight: bold; font-size: 14px;">
                            COSTO: <span style="font-family: 'Brush Script MT', cursive; font-size: 20px;">$ ${costoFormat}</span>
                        </div>
                    </div>

                    <table style="width: 100%; border-collapse: collapse; font-size: 10px; text-align: center; margin-bottom: 10px;">
                        <thead>
                            <tr style="background-color: #e5e7e9; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">TIPO DE<br>PRODUCTO</th>
                                <th style="border: 1px solid black; padding: 4px;">NOMBRE COMERCIAL</th>
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">Dosis<br>Ml / Lt</th>
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">ANTERIOR</th>
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">ENTRADA</th>
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">SALIDA</th>
                                <th style="border: 1px solid black; padding: 4px; width: 60px;">SOBRANTE</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tablaQuimicosHTML}
                        </tbody>
                    </table>

                    <div style="display: flex; justify-content: space-between; text-align: center; font-size: 9px; font-weight: bold; margin-bottom: 5px;">
                        <div style="width: 25%; border: 2px solid black; border-radius: 10px; height: 60px; position: relative;">
                            <div style="position: absolute; bottom: 3px; width: 100%; border-top: 1px solid black; padding-top: 2px;">NOMBRE-FIRMA GERENTE</div>
                        </div>
                        <div style="width: 30%; text-align: center; color: #1a5276; font-size: 14px; font-weight: 900; display: flex; flex-direction: column; justify-content: flex-end; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
                            <div style="margin-bottom: 5px;">PRÓXIMO<br>SERVICIO</div>
                            <div style="border: 2px solid black; border-radius: 8px; height: 25px;"></div>
                        </div>
                        <div style="width: 25%; border: 2px solid black; border-radius: 10px; height: 60px; position: relative;">
                            <div style="position: absolute; bottom: 3px; width: 100%; border-top: 1px solid black; padding-top: 2px;">NOMBRE-FIRMA DEL TÉCNICO</div>
                        </div>
                    </div>

                    <div style="text-align: center; font-size: 9px; font-weight: bold; border-top: 1px solid black; padding-top: 5px;">
                        TIPO DE SERVICIO: Aplicación, Garantía, Inspección, Presupuesto, Refuerzo, Complemento, Monitoreo.
                    </div>
                </div>
            `;
        } else {
            contenedor.innerHTML = `
                <div class="alert alert-warning text-center fw-bold border-0 shadow-sm m-3">
                    ⚠️ Aún no se ha sincronizado el reporte MIP para este servicio.<br>
                    <small class="fw-normal">Pide al técnico que cierre la orden desde su aplicación.</small>
                </div>
            `;
        }
    } catch (error) {
        contenedor.innerHTML = `<div class="alert alert-danger text-center">Error de conexión con el servidor.</div>`;
    }
};

// ================= FUNCIONES DE LA SECCIÓN PLANEADORES =================
window.cargarPlaneadores = async function() {
    const tbody = document.getElementById('tabla-planeadores-body');
    tbody.innerHTML = '<tr><td colspan="7" class="text-muted py-4">Cargando información...</td></tr>';

    try {
        const respuesta = await fetch(BASE_URL + '/api/bitacoras/historial');
        const datos = await respuesta.json();

        if (datos.exito) {
            todasLasBitacoras = datos.bitacoras;
            filtrarPlaneadores(); 
        } else {
            tbody.innerHTML = `<tr><td colspan="7" class="text-danger py-4">Error: ${datos.error}</td></tr>`;
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-danger py-4">Error de conexión con el servidor.</td></tr>`;
    }
};

window.filtrarPlaneadores = function() {
    const textoBusqueda = document.getElementById('filtro-texto-planeador').value.toLowerCase();
    const estatusBusqueda = document.getElementById('filtro-estatus-planeador').value;
    const tbody = document.getElementById('tabla-planeadores-body');
    
    let htmlFilas = '';

    const bitacorasFiltradas = todasLasBitacoras.filter(b => {
        const coincideTexto = b.tecnico.toLowerCase().includes(textoBusqueda) || b.id_bitacora.toString().includes(textoBusqueda);
        const coincideEstatus = estatusBusqueda === 'TODOS' || b.estatus === estatusBusqueda;
        return coincideTexto && coincideEstatus;
    });

    if (bitacorasFiltradas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-muted py-4">No se encontraron registros con esos filtros.</td></tr>';
        return;
    }

    bitacorasFiltradas.forEach(b => {
        const fecha = new Date(b.fecha_jornada).toLocaleDateString('es-MX');
        const kmRecorridos = (b.km_final && b.km_inicial) ? (b.km_final - b.km_inicial) + ' km' : 'En proceso';
        const efectivo = b.total_efectivo_entregado ? `$${parseFloat(b.total_efectivo_entregado).toFixed(2)}` : 'Pendiente';
        
        let badgeEstatus = '';
        if (b.estatus === 'En_Ruta') badgeEstatus = '<span class="badge bg-warning text-dark"> En Ruta</span>';
        else if (b.estatus === 'Cerrada_Ruta') badgeEstatus = '<span class="badge bg-danger"> Cerrada</span>';
        else if (b.estatus === 'Entregada') badgeEstatus = '<span class="badge bg-success"> Liquidada</span>';

        htmlFilas += `
            <tr>
                <td class="fw-bold">${b.id_bitacora}</td>
                <td>${fecha}</td>
                <td class="fw-bold text-primary">${b.tecnico}</td>
                <td>${kmRecorridos}</td>
                <td class="fw-bold text-success">${efectivo}</td>
                <td>${badgeEstatus}</td>
                <td>
                    <a href="planeadoractividadestecnico/imprimir_planeador.html?id=${b.id_bitacora}" class="btn btn-outline-primary btn-sm fw-bold">
                        🖨️ Ver Formato
                    </a>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = htmlFilas;
};

// =====================================================================
// MÓDULO DE INVENTARIOS Y ALMACENES
// =====================================================================

window.cargarCatalogoParaCompras = async function() {
    try {
        const respuesta = await fetch(BASE_URL + '/api/admin/productos');
        const datos = await respuesta.json();
        
        const selectProducto = document.getElementById('ingreso-producto');
        if (!selectProducto) return;
        selectProducto.innerHTML = '<option value="">Seleccione un producto...</option>';

        if(datos.exito && Array.isArray(datos.productos)) {
            const productosActivos = datos.productos.filter(p => p.activo !== false);
            productosActivos.forEach(prod => {
                const nombreAMostrar = (prod.ingrediente_activo && prod.ingrediente_activo !== 'N/A') ? prod.ingrediente_activo : prod.nombre_comercial;
                const opcion = `<option value="${prod.id_producto}" data-categoria="${prod.categoria}">
                                    ${prod.clave_producto} - ${nombreAMostrar}
                                </option>`;
                selectProducto.innerHTML += opcion;
            });
        } else {
            console.warn("No se pudieron cargar productos:", datos.error);
        }
    } catch (error) {
        console.error("Error al cargar catálogo:", error);
    }
};

// Recargar catálogo cada vez que se abra el modal de ingreso de compra
document.getElementById('modalIngresoStock')?.addEventListener('show.bs.modal', () => {
    cargarCatalogoParaCompras();
});

document.getElementById('ingreso-producto')?.addEventListener('change', function() {
    const opcionSeleccionada = this.options[this.selectedIndex];
    const categoria = opcionSeleccionada.getAttribute('data-categoria');
    
    const seccionCaducidad = document.getElementById('seccion-caducidad-ingreso');
    const inputCaducidad = document.getElementById('ingreso-caducidad');

    if (categoria === 'Quimico') {
        seccionCaducidad.style.display = 'flex'; 
        inputCaducidad.required = true;
    } else {
        seccionCaducidad.style.display = 'none'; 
        inputCaducidad.required = false;
        inputCaducidad.value = ''; 
    }
});

document.getElementById('form-ingreso-stock')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const btnGuardar = document.getElementById('btn-guardar-ingreso');
    btnGuardar.innerText = "Registrando..."; btnGuardar.disabled = true;

    const datosIngreso = {
        id_producto: document.getElementById('ingreso-producto').value,
        cantidad_comprada: document.getElementById('ingreso-cantidad').value,
        proveedor: document.getElementById('ingreso-proveedor').value,
        costo_unitario: document.getElementById('ingreso-costo').value,
        fecha_caducidad: document.getElementById('ingreso-caducidad').value || null,
        id_usuario_registra: localStorage.getItem('idUsuario') 
    };

    try {
        const respuesta = await fetch(BASE_URL + '/api/inventario/entrada', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosIngreso)
        });
        
        const datos = await respuesta.json();
        
        if (datos.exito) {
            const modalEl = document.getElementById('modalIngresoStock');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            
            this.reset();
            cargarInventarioOficina(); 
            alert("¡Entrada de stock registrada correctamente!");
        } else {
            alert("Error al registrar: " + datos.error);
        }
    } catch (error) {
        alert("Hubo un problema de conexión al guardar la entrada.");
    } finally {
        btnGuardar.innerText = "Confirmar Ingreso a Oficina"; btnGuardar.disabled = false;
    }
});

// =====================================================================
// INVENTARIO DE ALMACEN (Oficina)
// =====================================================================


window.cargarInventarioOficina = async function() {
    const tbody = document.getElementById('tabla-almacen-general');
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Sincronizando inventario con la base de datos...</td></tr>';

    try {
        const respuesta = await fetch(BASE_URL + '/api/inventario/general');
        const datos = await respuesta.json();

        if (datos.exito) {
            if (datos.inventario.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">El almacén está vacío. Registra una compra para comenzar.</td></tr>';
                return;
            }

            tbody.innerHTML = ''; // Limpiamos el mensaje de carga
            
            datos.inventario.forEach(item => {
                // Lógica inteligente para mostrar Stock
                let stockTexto = '';
                const capacidad = parseFloat(item.capacidad_presentacion) || 1;
                const cantDisp = parseFloat(item.cantidad_disponible) || 0;
                if (capacidad > 1) {
                    const envases = (cantDisp / capacidad);
                    const envasesFmt = (envases % 1 === 0) ? envases.toString() : envases.toFixed(2);
                    stockTexto = `${cantDisp} ${item.unidad_medida} <br><small class="text-muted">(${envasesFmt} envases)</small>`;
                } else {
                    stockTexto = `${cantDisp} ${item.unidad_medida}`;
                }

                // Damos formato a la fecha de caducidad
                const caducidad = item.fecha_caducidad ? new Date(item.fecha_caducidad).toLocaleDateString('es-MX') : '<span class="text-muted">N/A</span>';
                
                // Formato de moneda
                const costo = parseFloat(item.costo_promedio).toFixed(2);

                const nombreAMostrar = (item.ingrediente_activo && item.ingrediente_activo !== 'N/A') ? item.ingrediente_activo : item.nombre_comercial;

                const fila = `
                    <tr>
                        <td class="fw-bold text-secondary">${item.clave_producto}</td>
                        <td class="text-primary fw-bold">${nombreAMostrar}</td>
                        <td class="align-middle">${stockTexto}</td>
                        <td class="text-success fw-bold align-middle">$${costo}</td>
                        <td class="align-middle">${caducidad}</td>
                    </tr>
                `;
                tbody.innerHTML += fila;
            });
        } else {
            tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">Error: ${datos.error}</td></tr>`;
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">Error de conexión al cargar inventario.</td></tr>`;
    }
};

// =====================================================================
// INVENTARIO DE TÉCNICOS (CAMIONETAS)
// =====================================================================

window.cargarInventarioTecnicos = async function() {
    const tbody = document.getElementById('tabla-almacen-tecnicos');
    const selectFiltro = document.getElementById('filtro-tecnico-inv');
    
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-4">Sincronizando con camionetas...</td></tr>';

    try {
        const respuesta = await fetch(BASE_URL + '/api/inventario/tecnicos');
        const datos = await respuesta.json();

        if (datos.exito) {
            if (datos.inventario.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-4">Aún no hay material asignado a ninguna camioneta.</td></tr>';
                return;
            }

            tbody.innerHTML = '';
            
            // Usamos un "Set" para guardar los nombres de los técnicos sin repetirlos (para el filtro)
            const tecnicosUnicos = new Set();

            datos.inventario.forEach(item => {
                tecnicosUnicos.add(item.nombre_almacen);
                
                // Lógica de envases vs unidades base
                let stockTexto = '';
                const capacidadTec = parseFloat(item.capacidad_presentacion) || 1;
                const cantDispTec = parseFloat(item.cantidad_disponible) || 0;
                if (capacidadTec > 1) {
                    const envases = (cantDispTec / capacidadTec);
                    const envasesFmt = (envases % 1 === 0) ? envases.toString() : envases.toFixed(2);
                    stockTexto = `${cantDispTec} ${item.unidad_medida} <span class="text-muted small">(${envasesFmt} envases)</span>`;
                } else {
                    stockTexto = `${cantDispTec} ${item.unidad_medida}`;
                }

                const nombreAMostrar = (item.ingrediente_activo && item.ingrediente_activo !== 'N/A') ? item.ingrediente_activo : item.nombre_comercial;

                // Agregamos un data-atributo a la fila para poder filtrarla fácilmente
                const fila = `
                    <tr class="fila-inv-tecnico" data-tecnico="${item.nombre_almacen}">
                        <td class="fw-bold text-secondary align-middle">${item.nombre_almacen}</td>
                        <td class="text-primary fw-bold align-middle">${nombreAMostrar}</td>
                        <td class="align-middle">${stockTexto}</td>
                    </tr>
                `;
                tbody.innerHTML += fila;
            });

            // Llenamos el select del filtro con los nombres únicos que encontramos
            selectFiltro.innerHTML = '<option value="todos">Ver todos los técnicos</option>';
            tecnicosUnicos.forEach(tecnico => {
                selectFiltro.innerHTML += `<option value="${tecnico}">${tecnico}</option>`;
            });

        } else {
            tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">Error: ${datos.error}</td></tr>`;
        }
    } catch (error) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">Error de conexión con las camionetas.</td></tr>`;
    }
};

// Evento para hacer que el filtro funcione en tiempo real
document.getElementById('filtro-tecnico-inv')?.addEventListener('change', function() {
    const seleccionado = this.value;
    const filas = document.querySelectorAll('.fila-inv-tecnico');
    
    filas.forEach(fila => {
        if (seleccionado === 'todos' || fila.getAttribute('data-tecnico') === seleccionado) {
            fila.style.display = ''; // Lo mostramos
        } else {
            fila.style.display = 'none'; // Lo ocultamos
        }
    });
});

// =====================================================================
// TRASPASOS (DE OFICINA A CAMIONETAS)
// =====================================================================

// 1. Abrir modal de traspaso y cargar datos
document.getElementById('btn-traspasar-stock')?.addEventListener('click', async () => {
    const modal = new bootstrap.Modal(document.getElementById('modalTraspasoStock'));
    document.getElementById('form-traspaso-stock').reset();
    document.getElementById('ayuda-stock-maximo').innerText = '';
    document.getElementById('traspaso-tipo-unidad').disabled = false;
    document.getElementById('opt-unidad-base').innerText = 'ml / g';
    modal.show();

    // Cargar Técnicos
    try {
        const resTecnicos = await fetch(BASE_URL + '/api/tecnicos');
        const datosTec = await resTecnicos.json();
        const selectTecnico = document.getElementById('traspaso-tecnico');
        selectTecnico.innerHTML = '<option value="">Seleccione un técnico...</option>';
        if (datosTec.exito) {
            datosTec.tecnicos.forEach(t => {
                selectTecnico.innerHTML += `<option value="${t.id_usuario}" data-nombre="${t.nombre_completo}">${t.nombre_completo}</option>`;
            });
        }
    } catch (e) {
        console.error("Error al cargar técnicos:", e);
    }

    // Cargar Inventario Disponible
    try {
        const resInv = await fetch(BASE_URL + '/api/inventario/general');
        const datosInv = await resInv.json();
        const selectProd = document.getElementById('traspaso-producto');
        selectProd.innerHTML = '<option value="">Seleccione qué va a entregar...</option>';
        
        if (datosInv.exito) {
            const disponibles = datosInv.inventario.filter(item => parseFloat(item.cantidad_disponible) > 0);
            
            disponibles.forEach(item => {
                const stockBase = parseFloat(item.cantidad_disponible) || 0;
                const capacidad = parseFloat(item.capacidad_presentacion) || 1;
                
                const stockEnvases = (stockBase / capacidad);
                const stockEnvasesFmt = (stockEnvases % 1 === 0) ? stockEnvases.toString() : stockEnvases.toFixed(2);
                
                let textoDisp = '';
                if (capacidad > 1) {
                    textoDisp = `${stockEnvasesFmt} env. (${stockBase} ${item.unidad_medida})`;
                } else {
                    textoDisp = `${stockBase} ${item.unidad_medida}`;
                }
                
                const nombreAMostrar = (item.ingrediente_activo && item.ingrediente_activo !== 'N/A') ? item.ingrediente_activo : item.nombre_comercial;

                selectProd.innerHTML += `
                    <option value="${item.clave_producto}" 
                            data-unidad="${item.unidad_medida}"
                            data-capacidad="${capacidad}"
                            data-stock-base="${stockBase}"
                            data-stock-envases="${stockEnvasesFmt}"
                            data-nombre="${nombreAMostrar}">
                        ${item.clave_producto} - ${nombreAMostrar} (Disp: ${textoDisp})
                    </option>`;
            });
        }
    } catch (e) {
        console.error("Error al cargar inventario:", e);
    }
});

// 2. Función para recalcular los topes según lo que se elija
function actualizarMaximosTraspaso() {
    const selectProd = document.getElementById('traspaso-producto');
    const selectUnidad = document.getElementById('traspaso-tipo-unidad');
    const opcion = selectProd.options[selectProd.selectedIndex];

    if (opcion && opcion.value) {
        const unidad = opcion.getAttribute('data-unidad') || 'pz';
        const stockBase = parseFloat(opcion.getAttribute('data-stock-base')) || 0;
        const stockEnvases = parseFloat(opcion.getAttribute('data-stock-envases')) || 0;
        const capacidad = parseFloat(opcion.getAttribute('data-capacidad')) || 1;

        // Mostramos la unidad real (Piezas, ml, g)
        const optBase = document.getElementById('opt-unidad-base');
        let nombreUnidadBase = unidad;
        if (unidad === 'pz') nombreUnidadBase = 'Piezas (pz)';
        else if (unidad === 'ml') nombreUnidadBase = 'Mililitros (ml)';
        else if (unidad === 'g') nombreUnidadBase = 'Gramos (g)';
        
        if (optBase) optBase.innerText = nombreUnidadBase;

        // Siempre habilitado para que el usuario pueda elegir envases o piezas sueltas
        selectUnidad.disabled = false;

        // Ajustamos la etiqueta visual y el validador HTML (max)
        if (selectUnidad.value === 'envase') {
            document.getElementById('ayuda-stock-maximo').innerText = `Stock disponible: ${stockEnvases} envases (${stockBase} ${unidad} totales)`;
            document.getElementById('traspaso-cantidad').max = stockEnvases;
            document.getElementById('traspaso-cantidad').placeholder = "Ej. 1";
        } else {
            document.getElementById('ayuda-stock-maximo').innerText = `Stock disponible: ${stockBase} ${nombreUnidadBase}`;
            document.getElementById('traspaso-cantidad').max = stockBase;
            document.getElementById('traspaso-cantidad').placeholder = "Ej. 50";
        }
    } else {
        document.getElementById('ayuda-stock-maximo').innerText = '';
        document.getElementById('traspaso-cantidad').removeAttribute('max');
        selectUnidad.disabled = false;
    }
}

// Escuchar cambios en el producto y en el selector de unidad
document.getElementById('traspaso-producto')?.addEventListener('change', actualizarMaximosTraspaso);
document.getElementById('traspaso-tipo-unidad')?.addEventListener('change', actualizarMaximosTraspaso);

// 3. Enviar el traspaso al servidor
document.getElementById('form-traspaso-stock')?.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const btnGuardar = document.getElementById('btn-guardar-traspaso');
    btnGuardar.innerText = "Procesando traspaso..."; 
    btnGuardar.disabled = true;

    const selectTecnico = document.getElementById('traspaso-tecnico');
    const selectProd = document.getElementById('traspaso-producto');
    const opcionProd = selectProd.options[selectProd.selectedIndex];
    
    const nombreTecnico = selectTecnico.options[selectTecnico.selectedIndex].getAttribute('data-nombre');
    
    // Matemática: Siempre le enviamos al Backend la unidad base pura (ml/g/pz)
    const cantidadCapturada = parseFloat(document.getElementById('traspaso-cantidad').value);
    const tipoUnidadElige = document.getElementById('traspaso-tipo-unidad').value;
    const capacidadPresentacion = parseFloat(opcionProd.getAttribute('data-capacidad'));

    let cantidadBaseParaBD = cantidadCapturada;
    if (tipoUnidadElige === 'envase') {
        cantidadBaseParaBD = cantidadCapturada * capacidadPresentacion;
    }

    const datosTraspaso = {
        clave_producto: selectProd.value,
        id_tecnico: selectTecnico.value,
        nombre_tecnico: nombreTecnico, 
        cantidad_entregada_base: cantidadBaseParaBD, // Aquí va el número transformado
        notas: document.getElementById('traspaso-notas').value,
        id_usuario_registra: localStorage.getItem('idUsuario')
    };

    try {
        const respuesta = await fetch(BASE_URL + '/api/inventario/traspaso', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datosTraspaso)
        });
        
        const datos = await respuesta.json();
        
        if (datos.exito) {
            const modalEl = document.getElementById('modalTraspasoStock');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            
            this.reset();
            cargarInventarioOficina(); 
            cargarInventarioTecnicos();
            alert("¡Traspaso exitoso! Material asignado a la camioneta.");
        } else {
            alert("Error al traspasar: " + datos.error);
        }
    } catch (error) {
        alert("Hubo un problema de conexión al procesar el traspaso.");
    } finally {
        btnGuardar.innerText = "Confirmar Entrega"; 
        btnGuardar.disabled = false;
    }
});

// ====================================================================
// MÓDULO DE CONTROL DE PAGOS Y COBRANZA (MESA DE CONTROL)
// ====================================================================
window.datosCobranza = null;
window.subvistaCobranzaActual = 'urgentes';

// Cambiar subvista de cobranza (pestañas: urgentes, pendientes, historial, todos)
window.cambiarSubvistaCobranza = function(subvista) {
    window.subvistaCobranzaActual = subvista;

    // Actualizar estilo de pills
    const pills = ['urgentes', 'pendientes', 'historial', 'todos'];
    pills.forEach(p => {
        const btn = document.getElementById(`pill-${p}`);
        if (btn) {
            btn.classList.remove('active');
            if (p === subvista) btn.classList.add('active');
        }
    });

    const vistaServicios = document.getElementById('vista-tabla-servicios');
    const vistaPagos = document.getElementById('vista-tabla-historial-pagos');

    if (subvista === 'historial') {
        if (vistaServicios) vistaServicios.style.display = 'none';
        if (vistaPagos) vistaPagos.style.display = 'block';
    } else {
        if (vistaServicios) vistaServicios.style.display = 'block';
        if (vistaPagos) vistaPagos.style.display = 'none';
    }

    filtrarCobranza();
};

// Cargar todos los datos de cobranza del backend
window.cargarCobranza = async function() {
    const tbodyServ = document.getElementById('tbody-cobranza-servicios');
    const tbodyPagos = document.getElementById('tbody-cobranza-pagos');
    if (tbodyServ) tbodyServ.innerHTML = '<tr><td colspan="10" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando datos de cobranza...</td></tr>';
    if (tbodyPagos) tbodyPagos.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando historial de pagos...</td></tr>';

    try {
        const res = await fetch(`${BASE_URL}/api/cobranza/resumen`);
        const data = await res.json();

        if (!data.exito) {
            if (tbodyServ) tbodyServ.innerHTML = `<tr><td colspan="10" class="text-center text-danger py-4">Error: ${data.error}</td></tr>`;
            return;
        }

        window.datosCobranza = data;

        // Actualizar KPIs superiores
        const kpis = data.kpis || {};
        const fmtDinero = (num) => `$${(parseFloat(num) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

        document.getElementById('kpi-urgente-monto').innerText = fmtDinero(kpis.total_urgente_monto);
        document.getElementById('kpi-urgente-conteo').innerText = `${kpis.total_urgente_conteo || 0} servicio(s) concluidos sin pago`;
        document.getElementById('kpi-pendiente-monto').innerText = fmtDinero(kpis.total_pendiente_monto);
        document.getElementById('kpi-pendiente-conteo').innerText = `${kpis.total_pendiente_conteo || 0} servicio(s) agendados por cobrar`;
        document.getElementById('kpi-cobrado-monto').innerText = fmtDinero(kpis.total_cobrado_monto);
        document.getElementById('kpi-pagos-conteo').innerText = `${kpis.total_pagos_conteo || 0} pago(s) registrados`;
        document.getElementById('badge-conteo-urgentes').innerText = kpis.total_urgente_conteo || 0;

        // Llenar selector de órdenes del modal de registro de pago
        actualizarSelectOrdenesPago(data.servicios || []);

        // Filtrar y renderizar según la subvista activa
        filtrarCobranza();

    } catch (err) {
        console.error("Error al cargar cobranza:", err);
        if (tbodyServ) tbodyServ.innerHTML = '<tr><td colspan="10" class="text-center text-danger py-4">Error de conexión al cargar cobranza.</td></tr>';
    }
};

// Filtrar en tiempo real la subvista actual
window.filtrarCobranza = function() {
    if (!window.datosCobranza) return;

    const texto = (document.getElementById('buscador-cobranza')?.value || '').toLowerCase().trim();
    const filtroMetodo = (document.getElementById('filtro-metodo-cobranza')?.value || '').toLowerCase().trim();

    if (window.subvistaCobranzaActual === 'historial') {
        // Filtrar pagos individuales
        const pagos = (window.datosCobranza.pagos || []).filter(p => {
            const coincideTexto = !texto || 
                (p.nombre_cliente && p.nombre_cliente.toLowerCase().includes(texto)) ||
                (p.id_orden && p.id_orden.toString().includes(texto)) ||
                (p.tipo_servicio && p.tipo_servicio.toLowerCase().includes(texto)) ||
                (p.referencia && p.referencia.toLowerCase().includes(texto)) ||
                (p.notas && p.notas.toLowerCase().includes(texto));

            const coincideMetodo = !filtroMetodo || 
                (p.metodo_pago && p.metodo_pago.toLowerCase().includes(filtroMetodo));

            return coincideTexto && coincideMetodo;
        });

        renderizarTablaPagosCobranza(pagos);

    } else {
        // Filtrar servicios
        const servicios = (window.datosCobranza.servicios || []).filter(s => {
            // Filtro por subvista
            if (window.subvistaCobranzaActual === 'urgentes' && !s.es_urgente) return false;
            if (window.subvistaCobranzaActual === 'pendientes' && (s.estatus !== 'Pendiente' && s.estatus !== 'Confirmado' || s.saldo_pendiente <= 0)) return false;

            // Filtro por texto
            const coincideTexto = !texto ||
                (s.nombre_cliente && s.nombre_cliente.toLowerCase().includes(texto)) ||
                (s.id_orden && s.id_orden.toString().includes(texto)) ||
                (s.folio_display && s.folio_display.includes(texto)) ||
                (s.telefono && s.telefono.toLowerCase().includes(texto)) ||
                (s.nombre_tecnico && s.nombre_tecnico.toLowerCase().includes(texto)) ||
                (s.tipo_servicio && s.tipo_servicio.toLowerCase().includes(texto)) ||
                (s.domicilio && s.domicilio.toLowerCase().includes(texto));

            // Filtro por método de pago último
            const coincideMetodo = !filtroMetodo ||
                (s.ultimo_pago_metodo && s.ultimo_pago_metodo.toLowerCase().includes(filtroMetodo));

            return coincideTexto && coincideMetodo;
        });

        renderizarTablaServiciosCobranza(servicios);
    }
};

// Renderizar tabla de servicios (Urgentes, Pendientes, Todos)
window.renderizarTablaServiciosCobranza = function(lista) {
    const tbody = document.getElementById('tbody-cobranza-servicios');
    if (!tbody) return;

    if (!lista || lista.length === 0) {
        let msg = "No hay servicios para mostrar en esta categoría.";
        if (window.subvistaCobranzaActual === 'urgentes') {
            msg = "🎉 ¡Excelente! No hay servicios concluidos con adeudo pendiente.";
        }
        tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted py-5 fs-6">${msg}</td></tr>`;
        return;
    }

    const fmtDinero = (num) => `$${(parseFloat(num) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    let html = '';
    lista.forEach(s => {
        // Formato de fecha
        let fechaTxt = 'N/A';
        if (s.fecha_servicio || s.fecha_programada) {
            const f = new Date(s.fecha_servicio || s.fecha_programada);
            fechaTxt = f.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }

        // Folio e info de tratamiento
        let tratBadge = '';
        if (s.es_multitratamiento) {
            tratBadge = `<span class="badge bg-light text-dark border ms-1" style="font-size: 0.68rem;">Visita ${s.num_tratamiento}/${s.total_tratamientos}</span>`;
        }

        // Estado del servicio
        let estatusServBadge = `<span class="badge bg-secondary">${s.estatus}</span>`;
        if (s.estatus === 'Completado') estatusServBadge = `<span class="badge bg-success">✔ Concluido</span>`;
        if (s.estatus === 'Confirmado') estatusServBadge = `<span class="badge bg-primary">✔ Confirmado</span>`;
        if (s.estatus === 'Cancelado') estatusServBadge = `<span class="badge bg-danger">✖ Cancelado</span>`;

        // SALDO PENDIENTE (CON ROJO LLAMATIVO PARA CONCLUIDOS SIN PAGO - URGENTES)
        let celdaSaldo = '';
        let badgeEstadoPago = '';
        let claseFila = '';

        if (s.es_urgente) {
            // ¡URGENTE COBRARLES! Número en rojo llamativo y badge rojo con pulso
            claseFila = 'table-danger bg-opacity-25';
            celdaSaldo = `
                <div class="fw-bolder text-danger" style="font-size: 1.25rem; letter-spacing: 0.3px; color: #dc3545 !important;">
                    ${fmtDinero(s.saldo_pendiente)}
                </div>
                <span class="badge bg-danger text-white py-1 px-2 fw-bold alerta-cobro-urgente" style="font-size: 0.72rem;">
                    🚨 URGENTE COBRAR
                </span>
            `;
            badgeEstadoPago = `<span class="badge bg-danger py-1 px-2 fw-bold">Por Cobrar</span>`;
        } else if (s.costo_total === 0) {
            celdaSaldo = `
                <div class="fw-bold text-secondary fs-6">$0.00</div>
                <small class="text-muted">Sin costo</small>
            `;
            badgeEstadoPago = `<span class="badge bg-light text-secondary border py-1 px-2">Sin costo</span>`;
        } else if (s.costo_total > 0 && s.saldo_pendiente <= 0 && s.total_cobrado > 0) {
            celdaSaldo = `
                <div class="fw-bold text-success fs-6">$0.00</div>
                <small class="text-muted">Totalmente cubierto</small>
            `;
            badgeEstadoPago = `<span class="badge bg-success py-1 px-2">✔ Liquidado</span>`;
        } else if (s.total_cobrado > 0 && s.saldo_pendiente > 0) {
            celdaSaldo = `
                <div class="fw-bold text-warning-emphasis fs-6">${fmtDinero(s.saldo_pendiente)}</div>
                <small class="text-muted">Abonado: ${fmtDinero(s.total_cobrado)}</small>
            `;
            badgeEstadoPago = `<span class="badge bg-warning text-dark py-1 px-2">Abono Parcial</span>`;
        } else {
            celdaSaldo = `
                <div class="fw-bold text-secondary fs-6">${fmtDinero(s.saldo_pendiente)}</div>
                <small class="text-muted">Por realizar</small>
            `;
            const txtEst = s.estatus === 'Confirmado' ? 'Confirmado' : 'Agendado';
            const colorEst = s.estatus === 'Confirmado' ? 'bg-primary' : 'bg-secondary';
            badgeEstadoPago = `<span class="badge ${colorEst} py-1 px-2">${txtEst}</span>`;
        }

        // Botones de acción
        let btnCobrar = '';
        if (s.saldo_pendiente > 0 && s.estatus !== 'Cancelado') {
            btnCobrar = `
                <button class="btn btn-sm btn-success fw-bold px-2 py-1 shadow-sm text-nowrap" onclick="abrirModalRegistrarPago(${s.id_orden})">
                    💳 Cobrar
                </button>
            `;
        }

        let subtipoStr = s.subtipo ? ` <span class="text-muted small">(${s.subtipo})</span>` : '';

        html += `
            <tr class="${claseFila}">
                <td>
                    <div class="fw-bold text-primary">#${s.folio_display}</div>
                    <div class="small fw-semibold text-secondary">${s.tipo_servicio}${subtipoStr} ${tratBadge}</div>
                </td>
                <td>
                    <div class="fw-bold text-dark">${s.nombre_cliente}</div>
                    <div class="small text-muted"><i class="fa fa-phone me-1"></i>${s.telefono}</div>
                    <div class="small text-muted text-truncate" style="max-width: 200px;">${s.domicilio}</div>
                </td>
                <td class="small fw-semibold text-secondary">${fechaTxt}</td>
                <td class="small">${s.nombre_tecnico}</td>
                <td>${estatusServBadge}</td>
                <td class="text-end fw-bold">${fmtDinero(s.costo_total)}</td>
                <td class="text-end fw-bold text-success">${fmtDinero(s.total_cobrado)}</td>
                <td class="text-end">${celdaSaldo}</td>
                <td class="text-center">${badgeEstadoPago}</td>
                <td class="text-center">
                    <div class="btn-group">
                        ${btnCobrar}
                        <button class="btn btn-sm btn-outline-primary px-2 py-1 ms-1" onclick="abrirModalEditarOrden(${s.id_orden})" title="Ver detalles">
                            ✏️
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
};

// Renderizar tabla del historial de pagos individuales
window.renderizarTablaPagosCobranza = function(lista) {
    const tbody = document.getElementById('tbody-cobranza-pagos');
    if (!tbody) return;

    if (!lista || lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-5 fs-6">No hay pagos registrados para este filtro.</td></tr>`;
        return;
    }

    const fmtDinero = (num) => `$${(parseFloat(num) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    let html = '';
    lista.forEach(p => {
        let fechaTxt = 'N/A';
        if (p.fecha_pago) {
            const f = new Date(p.fecha_pago);
            fechaTxt = f.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        }

        let tratStr = '';
        if (p.total_tratamientos && parseInt(p.total_tratamientos) > 1) {
            tratStr = ` (Tratamiento ${p.num_tratamiento}/${p.total_tratamientos})`;
        }

        let metodoColor = 'bg-primary';
        if (p.metodo_pago.includes('Transferencia')) metodoColor = 'bg-info text-dark';
        if (p.metodo_pago.includes('Oficina')) metodoColor = 'bg-success';
        if (p.metodo_pago.includes('Tarjeta')) metodoColor = 'bg-warning text-dark';

        html += `
            <tr>
                <td class="fw-semibold small">${fechaTxt}</td>
                <td>
                    <span class="fw-bold text-primary">#${(p.id_orden || '').toString().padStart(5, '0')}</span>
                    <div class="small text-muted">${p.tipo_servicio || 'Servicio'}${tratStr}</div>
                </td>
                <td class="fw-bold">${p.nombre_cliente || 'N/A'}</td>
                <td class="text-end fw-bolder text-success fs-6">${fmtDinero(p.monto)}</td>
                <td><span class="badge ${metodoColor}">${p.metodo_pago || 'Pago'}</span></td>
                <td class="small fw-semibold text-secondary">${p.referencia || '-'}</td>
                <td class="small">${p.usuario_registra || 'Sistema'}</td>
                <td class="small text-muted" style="max-width: 220px;">${p.notas || '-'}</td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
};

// Actualizar lista desplegable de servicios en el modal de cobro
window.actualizarSelectOrdenesPago = function(servicios) {
    const select = document.getElementById('pago-id-orden');
    if (!select) return;

    select.innerHTML = '<option value="">Seleccione el servicio a cobrar...</option>';
    
    // Priorizar servicios con adeudo
    const conAdeudo = servicios.filter(s => s.saldo_pendiente > 0 && s.estatus !== 'Cancelado');
    const liquidados = servicios.filter(s => s.saldo_pendiente <= 0 && s.estatus !== 'Cancelado');

    if (conAdeudo.length > 0) {
        const optgroupAdeudo = document.createElement('optgroup');
        optgroupAdeudo.label = "⚠️ SERVICIOS CON SALDO PENDIENTE";
        conAdeudo.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id_orden;
            opt.setAttribute('data-cliente', s.nombre_cliente);
            opt.setAttribute('data-servicio', `${s.tipo_servicio} (Folio #${s.folio_display})`);
            opt.setAttribute('data-saldo', s.saldo_pendiente);
            opt.textContent = `Folio #${s.folio_display} - ${s.nombre_cliente} | Saldo: $${s.saldo_pendiente.toFixed(2)}`;
            optgroupAdeudo.appendChild(opt);
        });
        select.appendChild(optgroupAdeudo);
    }

    if (liquidados.length > 0) {
        const optgroupLiq = document.createElement('optgroup');
        optgroupLiq.label = "SERVICIOS YA LIQUIDADOS / OTROS";
        liquidados.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id_orden;
            opt.setAttribute('data-cliente', s.nombre_cliente);
            opt.setAttribute('data-servicio', `${s.tipo_servicio} (Folio #${s.folio_display})`);
            opt.setAttribute('data-saldo', s.saldo_pendiente);
            opt.textContent = `Folio #${s.folio_display} - ${s.nombre_cliente} (Liquidado)`;
            optgroupLiq.appendChild(opt);
        });
        select.appendChild(optgroupLiq);
    }
};

// Abrir modal de cobro (opcionalmente preseleccionando una orden)
window.abrirModalRegistrarPago = function(idOrdenPreseleccionado) {
    const form = document.getElementById('form-registrar-pago');
    if (form) form.reset();

    // Fecha actual local en formato datetime-local
    const ahora = new Date();
    const ahoraIso = new Date(ahora.getTime() - (ahora.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
    const inputFecha = document.getElementById('pago-fecha');
    if (inputFecha) inputFecha.value = ahoraIso;

    const selectOrden = document.getElementById('pago-id-orden');
    const boxInfo = document.getElementById('box-info-pago');

    if (idOrdenPreseleccionado && selectOrden) {
        selectOrden.value = idOrdenPreseleccionado;
    }

    // Disparar evento de actualización de caja informativa
    if (selectOrden) {
        selectOrden.dispatchEvent(new Event('change'));
    }

    const modalEl = document.getElementById('modalRegistrarPago');
    const modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
    modal.show();
};

// Evento al cambiar la orden seleccionada en el modal de cobro
document.getElementById('pago-id-orden')?.addEventListener('change', function() {
    const opt = this.options[this.selectedIndex];
    const boxInfo = document.getElementById('box-info-pago');
    const inputMonto = document.getElementById('pago-monto');

    if (opt && opt.value) {
        const cliente = opt.getAttribute('data-cliente') || 'N/A';
        const servicio = opt.getAttribute('data-servicio') || 'N/A';
        const saldo = parseFloat(opt.getAttribute('data-saldo')) || 0;

        document.getElementById('pago-txt-cliente').innerText = `Cliente: ${cliente}`;
        document.getElementById('pago-txt-servicio').innerText = `Servicio: ${servicio}`;
        document.getElementById('pago-txt-saldo').innerText = `$${saldo.toFixed(2)}`;

        if (inputMonto && saldo > 0) {
            inputMonto.value = saldo.toFixed(2);
        }

        if (boxInfo) boxInfo.style.display = 'block';
    } else {
        if (boxInfo) boxInfo.style.display = 'none';
        if (inputMonto) inputMonto.value = '';
    }
});

// Guardar el pago de cobranza
document.getElementById('form-registrar-pago')?.addEventListener('submit', async function(e) {
    e.preventDefault();

    const idOrden = document.getElementById('pago-id-orden').value;
    const monto = parseFloat(document.getElementById('pago-monto').value);
    const metodo = document.getElementById('pago-metodo').value;
    const fecha = document.getElementById('pago-fecha').value;
    const ref = document.getElementById('pago-referencia').value;
    const notas = document.getElementById('pago-notas').value;

    if (!idOrden || isNaN(monto) || monto <= 0) {
        alert("Por favor ingrese un monto válido mayor a $0.00.");
        return;
    }

    const btn = document.getElementById('btn-guardar-pago');
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Registrando pago...`;

    try {
        const payload = {
            id_orden: idOrden,
            monto: monto,
            metodo_pago: metodo,
            referencia: ref,
            fecha_pago: fecha,
            notas: notas,
            id_usuario: localStorage.getItem('idUsuario')
        };

        const res = await fetch(`${BASE_URL}/api/cobranza/registrar-pago`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (data.exito) {
            const modalEl = document.getElementById('modalRegistrarPago');
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();

            alert("¡Pago registrado y balance del servicio actualizado exitosamente!");
            await cargarCobranza();

            if (window.calendarioPrincipal) {
                window.calendarioPrincipal.refetchEvents();
            }
        } else {
            alert("Error al registrar pago: " + (data.error || 'Error desconocido'));
        }
    } catch (err) {
        console.error("Error al registrar pago:", err);
        alert("Error de conexión al registrar el pago.");
    } finally {
        btn.disabled = false;
        btn.innerHTML = `💾 Guardar y Aplicar Pago`;
    }
});

// Listeners para filtros en tiempo real
document.getElementById('buscador-cobranza')?.addEventListener('input', () => {
    if (typeof window.filtrarCobranza === 'function') window.filtrarCobranza();
});
document.getElementById('filtro-metodo-cobranza')?.addEventListener('change', () => {
    if (typeof window.filtrarCobranza === 'function') window.filtrarCobranza();
});