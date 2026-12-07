const MESES_ES = [
    '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

let cacheCobranza = [];
let cacheSaldos = [];

document.addEventListener('DOMContentLoaded', async () => {
    const tieneAcceso = await window.validarAccesoVista(['Direccion', 'Admin', 'Administrador']);
    if (!tieneAcceso) return;

    const nombreUsuario = localStorage.getItem('nombreUsuario') || 'Dirección';
    const elNombre = document.getElementById('nombre-usuario-nav');
    if (elNombre) elNombre.innerText = `Hola, ${nombreUsuario}`;

    document.getElementById('btn-cerrar-sesion').addEventListener('click', () => {
        if (typeof window.cerrarSesion === 'function') {
            window.cerrarSesion();
        } else {
            localStorage.clear();
            window.location.href = '../index.html';
        }
    });

    // Inicializar filtros con fecha actual de México
    const ahora = obtenerFechaActualMexico();
    const selMes = document.getElementById('filtro-mes');
    const selAnio = document.getElementById('filtro-anio');
    const selAlcance = document.getElementById('filtro-alcance');

    selMes.value = String(ahora.mes);
    poblarAnios([ahora.year, ahora.year - 1], ahora.year);

    selMes.addEventListener('change', cargarResumenMensual);
    selAnio.addEventListener('change', cargarResumenMensual);
    selAlcance.addEventListener('change', cargarResumenMensual);
    document.getElementById('btn-actualizar-reporte').addEventListener('click', cargarResumenMensual);

    document.getElementById('buscar-cobranza').addEventListener('input', () => renderizarListaCobranza());
    document.getElementById('buscar-saldo').addEventListener('input', () => renderizarListaSaldo());

    await cargarResumenMensual();
});

function obtenerFechaActualMexico() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Mexico_City',
        year: 'numeric',
        month: '2-digit'
    }).formatToParts(new Date());

    return {
        year: parseInt(parts.find(p => p.type === 'year')?.value, 10) || new Date().getFullYear(),
        mes: parseInt(parts.find(p => p.type === 'month')?.value, 10) || (new Date().getMonth() + 1)
    };
}

function poblarAnios(anios, seleccionado) {
    const selAnio = document.getElementById('filtro-anio');
    const unicos = Array.from(new Set(anios)).sort((a, b) => b - a);
    selAnio.innerHTML = '';
    unicos.forEach(a => {
        const opt = document.createElement('option');
        opt.value = String(a);
        opt.textContent = String(a);
        if (a === seleccionado) opt.selected = true;
        selAnio.appendChild(opt);
    });
}

function formatoMoneda(val, mostrarGuionSiCero = false) {
    const num = Number(val) || 0;
    if (mostrarGuionSiCero && Math.abs(num) < 0.005) {
        return '<span class="text-muted">-</span>';
    }
    return '$ ' + num.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHTML(str) {
    return (str || '').toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

async function cargarResumenMensual() {
    const mes = parseInt(document.getElementById('filtro-mes').value, 10);
    const anio = parseInt(document.getElementById('filtro-anio').value, 10);
    const incluirProgramados = document.getElementById('filtro-alcance').value;

    const alertaErr = document.getElementById('alerta-error-direccion');
    alertaErr.classList.add('d-none');

    const tbodyServicios = document.getElementById('tbody-resumen-servicios');
    tbodyServicios.innerHTML = `
        <tr>
            <td colspan="5" class="text-center text-muted py-4">
                <span class="spinner-border spinner-border-sm me-2"></span>Cargando datos de ${MESES_ES[mes]} ${anio}...
            </td>
        </tr>
    `;

    try {
        const url = `${BASE_URL}/api/direccion/resumen-mensual?anio=${anio}&mes=${mes}&incluir_programados=${incluirProgramados}`;
        const res = await fetch(url);
        const data = await res.json();

        if (!res.ok || !data.exito) {
            throw new Error(data.error || `Error HTTP ${res.status}`);
        }

        if (Array.isArray(data.anios_disponibles) && data.anios_disponibles.length > 0) {
            poblarAnios(data.anios_disponibles, anio);
        }

        document.getElementById('titulo-periodo-activo').innerText =
            `Reporte Mensual: ${MESES_ES[mes]} ${anio}`;

        // 1. Tabla principal por servicio
        const filas = data.tabla_servicios || [];
        tbodyServicios.innerHTML = filas.map(f => `
            <tr>
                <td class="celda-cantidad text-tabular">${f.cantidad}</td>
                <td class="fw-semibold text-dark">${escapeHTML(f.servicio)}</td>
                <td class="text-end text-tabular">${formatoMoneda(f.venta, true)}</td>
                <td class="text-end text-tabular">${formatoMoneda(f.pago, true)}</td>
                <td class="text-end text-tabular">${formatoMoneda(f.saldo, true)}</td>
            </tr>
        `).join('');

        // 2. Totales e indicadores de cobranza
        const tot = data.totales || { cantidad: 0, venta: 0, pago: 0, saldo: 0 };
        document.getElementById('total-cantidad').innerText = String(tot.cantidad);
        document.getElementById('total-venta').innerHTML = formatoMoneda(tot.venta);
        document.getElementById('total-pago').innerHTML = formatoMoneda(tot.pago);
        document.getElementById('total-saldo').innerHTML = formatoMoneda(tot.saldo);

        const ind = data.indicadores || {};
        document.getElementById('kpi-cobranza-esperada').innerHTML = formatoMoneda(ind.cobranza_esperada_90);

        const elPct = document.getElementById('kpi-cobranza-efectiva');
        const pct = Number(ind.cobranza_efectiva_pct) || 0;
        elPct.innerText = `${pct}%`;
        elPct.className = 'badge fs-5 px-3 py-2 text-tabular ' +
            (pct >= 85 ? 'bg-success' : (pct >= 60 ? 'bg-warning text-dark' : 'bg-danger'));

        // 3. Bloque derecho: SALDO ANT / ABONO / SALDO ACTUAL
        document.getElementById('kpi-saldo-ant').innerHTML = formatoMoneda(ind.saldo_anterior);
        document.getElementById('kpi-abono').innerHTML = formatoMoneda(ind.abono);
        document.getElementById('kpi-saldo-actual').innerHTML = formatoMoneda(ind.saldo_actual);
        document.getElementById('detalle-formula-cartera').innerHTML =
            `Ant. (${formatoMoneda(ind.saldo_anterior)}) − Abono (${formatoMoneda(ind.abono)}) + Saldo Mes (${formatoMoneda(tot.saldo)}) = <strong>${formatoMoneda(ind.saldo_actual)}</strong>`;

        // 4. Listas inferiores: COBRANZA y SALDO ACTUAL
        cacheCobranza = data.cobranza_lista || [];
        cacheSaldos = data.saldo_actual_lista || [];

        document.getElementById('total-lista-cobranza').innerHTML = formatoMoneda(data.total_cobranza_lista);
        document.getElementById('total-lista-saldo').innerHTML = formatoMoneda(data.total_saldo_actual_lista);

        renderizarListaCobranza();
        renderizarListaSaldo();
    } catch (error) {
        console.error('Error al cargar reporte de Dirección:', error);
        alertaErr.innerText = `No se pudo cargar el reporte mensual: ${error.message}`;
        alertaErr.classList.remove('d-none');
        tbodyServicios.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-danger py-4">Error al obtener la información del servidor.</td>
            </tr>
        `;
    }
}

function renderizarListaCobranza() {
    const q = (document.getElementById('buscar-cobranza').value || '').trim().toLowerCase();
    const filtrados = q
        ? cacheCobranza.filter(item => item.nombre.toLowerCase().includes(q))
        : cacheCobranza;

    document.getElementById('count-cobranza').innerText = String(filtrados.length);

    const tbody = document.getElementById('tbody-cobranza');
    if (filtrados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="text-center text-muted py-4">Sin registros de cobranza en este periodo.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtrados.map(item => {
        const foliosTxt = item.folios && item.folios.length > 0 ? `Folios: #${item.folios.join(', #')}` : '';
        const metodosTxt = item.metodos && item.metodos.length > 0 ? item.metodos.join(' / ') : '';
        const abonoBadge = item.abono_anterior > 0
            ? `<span class="badge bg-info text-dark ms-1" title="Incluye abono de meses anteriores">Incluye abono ${formatoMoneda(item.abono_anterior)}</span>`
            : '';

        return `
            <tr>
                <td class="ps-3 py-2">
                    <div class="fw-semibold text-dark">${escapeHTML(item.nombre)} ${abonoBadge}</div>
                    ${(foliosTxt || metodosTxt) ? `<div class="small text-muted">${escapeHTML(foliosTxt)}${foliosTxt && metodosTxt ? ' · ' : ''}${escapeHTML(metodosTxt)}</div>` : ''}
                </td>
                <td class="text-end pe-3 fw-bold text-success text-tabular">${formatoMoneda(item.pago)}</td>
            </tr>
        `;
    }).join('');
}

function renderizarListaSaldo() {
    const q = (document.getElementById('buscar-saldo').value || '').trim().toLowerCase();
    const filtrados = q
        ? cacheSaldos.filter(item => item.nombre.toLowerCase().includes(q))
        : cacheSaldos;

    document.getElementById('count-saldo').innerText = String(filtrados.length);

    const tbody = document.getElementById('tbody-saldo-actual');
    if (filtrados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="text-center text-muted py-4">Sin saldos pendientes al cierre de este periodo.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtrados.map(item => {
        const foliosTxt = item.folios && item.folios.length > 0 ? `Folios: #${item.folios.join(', #')}` : '';
        return `
            <tr>
                <td class="ps-3 py-2">
                    <div class="fw-semibold text-dark">${escapeHTML(item.nombre)}</div>
                    ${foliosTxt ? `<div class="small text-muted">${escapeHTML(foliosTxt)}</div>` : ''}
                </td>
                <td class="text-end pe-3 fw-bold text-dark text-tabular">${formatoMoneda(item.saldo)}</td>
            </tr>
        `;
    }).join('');
}
