// Utilidad compartida para confirmar el monto de dinero recibido antes de guardar cualquier reporte
(function () {
    function crearModalConfirmacionCobro() {
        if (document.getElementById('modalConfirmacionCobro')) return;

        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
            <div class="modal fade" id="modalConfirmacionCobro" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content border-0 shadow-lg">
                        <div class="modal-header bg-dark text-white border-0">
                            <h5 class="modal-title fw-bold">💰 Confirmar Pago Recibido</h5>
                        </div>
                        <div class="modal-body p-4 text-center">
                            <p class="fs-5 mb-0 text-dark">
                                Has llenado que recibes <strong class="text-success" id="lbl-confirmar-monto-valor">$0.00</strong>
                                <br>¿Es correcto?
                            </p>
                        </div>
                        <div class="modal-footer bg-light border-0 d-flex gap-2">
                            <button type="button" class="btn fw-bold flex-fill py-2" id="btn-cobro-editar"
                                style="background-color: #f59e0b; border-color: #d97706; color: #000;">
                                Editar
                            </button>
                            <button type="button" class="btn btn-success fw-bold flex-fill py-2" id="btn-cobro-aceptar">
                                Aceptar
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrapper.firstElementChild);
    }

    /**
     * Si el monto en `inputId` es mayor a 0, muestra una ventana emergente pidiendo confirmación.
     * @param {string} inputId - ID del campo numérico de dinero recibido.
     * @returns {Promise<boolean>} true si el técnico confirma (o monto <= 0); false si elige Editar.
     */
    window.confirmarMontoRecibido = function (inputId) {
        const input = document.getElementById(inputId);
        const monto = parseFloat(input && input.value) || 0;

        if (monto <= 0) {
            return Promise.resolve(true);
        }

        if (typeof bootstrap === 'undefined' || !bootstrap.Modal) {
            const montoTxt = typeof formatearMoneda === 'function' ? formatearMoneda(monto) : `$${monto.toFixed(2)}`;
            const ok = window.confirm(`Has llenado que recibes ${montoTxt} ¿Es correcto?`);
            if (!ok && input) {
                input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => { input.focus(); input.select && input.select(); }, 150);
            }
            return Promise.resolve(ok);
        }

        crearModalConfirmacionCobro();

        const modalEl = document.getElementById('modalConfirmacionCobro');
        const lblMonto = document.getElementById('lbl-confirmar-monto-valor');
        const btnAceptar = document.getElementById('btn-cobro-aceptar');
        const btnEditar = document.getElementById('btn-cobro-editar');

        if (lblMonto) {
            lblMonto.innerText = typeof formatearMoneda === 'function' ? formatearMoneda(monto) : `$${monto.toFixed(2)}`;
        }

        return new Promise((resolve) => {
            const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

            const limpiarEventos = () => {
                btnAceptar.removeEventListener('click', onAceptar);
                btnEditar.removeEventListener('click', onEditar);
            };

            const onAceptar = () => {
                limpiarEventos();
                modal.hide();
                resolve(true);
            };

            const onEditar = () => {
                limpiarEventos();
                modal.hide();
                if (input) {
                    setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        input.focus();
                        if (typeof input.select === 'function') input.select();
                    }, 250);
                }
                resolve(false);
            };

            btnAceptar.addEventListener('click', onAceptar);
            btnEditar.addEventListener('click', onEditar);
            modal.show();
        });
    };
})();
