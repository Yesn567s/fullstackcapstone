/** Shared browser UI utilities. */
window.SumberArthaUI = window.SumberArthaUI || {};

window.showToast = function (message, duration = 3000) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
};

window.openRejectionModal = function ({
  title = 'Konfirmasi Penolakan',
  subtitle = 'Masukkan alasan penolakan yang jelas agar pihak terkait dapat menindaklanjuti.',
  quickReasons = [
    'Nominal transfer tidak sesuai',
    'Bukti transfer buram/tidak terbaca',
    'Rekening tujuan salah',
  ],
  onConfirm,
}) {
  let modal = document.getElementById('rejectionModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'rejectionModal';
    modal.style.cssText =
      'position:fixed;inset:0;background:rgba(15,23,42,0.65);z-index:10050;display:none;align-items:center;justify-content:center;padding:1rem;';
    modal.innerHTML = `
      <div style="background:#ffffff;color:#0f172a;border-radius:0.85rem;padding:1.35rem;max-width:480px;width:100%;box-shadow:0 20px 45px rgba(15,23,42,0.28);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
          <h3 id="rejectionModalTitle" style="margin:0;font-size:1.05rem;">Konfirmasi Penolakan</h3>
          <button type="button" id="rejectionModalClose" aria-label="Tutup" style="background:none;border:none;font-size:1.35rem;cursor:pointer;color:#64748b;">&times;</button>
        </div>
        <p id="rejectionModalSubtitle" style="margin:0 0 0.85rem;font-size:0.84rem;color:#475569;"></p>
        <div id="rejectionQuickChips" style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.75rem;"></div>
        <label for="rejectionNotesInput" style="display:block;font-size:0.78rem;font-weight:700;color:#475569;margin-bottom:0.3rem;">ALASAN PENOLAKAN (WAJIB DIISI)</label>
        <textarea id="rejectionNotesInput" rows="3" style="width:100%;padding:0.6rem;border:1px solid #cbd5e1;border-radius:0.5rem;font-size:0.88rem;box-sizing:border-box;" placeholder="Tuliskan alasan penolakan secara spesifik..."></textarea>
        <div id="rejectionNotesError" style="display:none;color:#dc2626;font-size:0.8rem;font-weight:600;margin-top:0.35rem;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:1rem;">
          <button type="button" id="rejectionModalCancel" style="padding:0.5rem 1rem;border-radius:0.5rem;border:1px solid #cbd5e1;background:#f8fafc;color:#1e293b;font-weight:600;cursor:pointer;">Batal</button>
          <button type="button" id="rejectionModalConfirm" style="padding:0.5rem 1rem;border-radius:0.5rem;border:none;background:#dc2626;color:#ffffff;font-weight:600;cursor:pointer;">Konfirmasi Penolakan</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const titleEl = modal.querySelector('#rejectionModalTitle');
  const subtitleEl = modal.querySelector('#rejectionModalSubtitle');
  const chipsEl = modal.querySelector('#rejectionQuickChips');
  const inputEl = modal.querySelector('#rejectionNotesInput');
  const errEl = modal.querySelector('#rejectionNotesError');
  const confirmBtn = modal.querySelector('#rejectionModalConfirm');
  const cancelBtn = modal.querySelector('#rejectionModalCancel');
  const closeBtn = modal.querySelector('#rejectionModalClose');

  titleEl.textContent = title;
  subtitleEl.textContent = subtitle;
  inputEl.value = '';
  errEl.style.display = 'none';
  confirmBtn.disabled = false;

  chipsEl.replaceChildren();
  (quickReasons || []).forEach((reason) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = reason;
    chip.style.cssText =
      'padding:0.3rem 0.65rem;border-radius:999px;border:1px solid #cbd5e1;background:#f1f5f9;color:#334155;font-size:0.76rem;font-weight:600;cursor:pointer;';
    chip.addEventListener('click', () => {
      inputEl.value = reason;
      errEl.style.display = 'none';
      inputEl.focus();
    });
    chipsEl.appendChild(chip);
  });

  const close = () => {
    modal.style.display = 'none';
  };

  closeBtn.onclick = close;
  cancelBtn.onclick = close;
  modal.onclick = (ev) => {
    if (ev.target === modal) close();
  };

  confirmBtn.onclick = async () => {
    const notes = inputEl.value.trim();
    if (!notes) {
      errEl.textContent = 'Alasan penolakan wajib diisi sebelum melanjutkan.';
      errEl.style.display = 'block';
      inputEl.focus();
      return;
    }
    errEl.style.display = 'none';
    confirmBtn.disabled = true;
    try {
      if (typeof onConfirm === 'function') {
        await onConfirm(notes);
      }
      close();
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal memproses penolakan.';
      errEl.style.display = 'block';
    } finally {
      confirmBtn.disabled = false;
    }
  };

  modal.style.display = 'flex';
  inputEl.focus();
};
