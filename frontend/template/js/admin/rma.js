const API_BASE = `${window.location.protocol}//${window.location.hostname}:4000`;

document.addEventListener("DOMContentLoaded", () => {
  const tableBody = document.getElementById("adminRmaTableBody");
  const totalEl = document.getElementById("rmaTotal");
  const pendingEl = document.getElementById("rmaPending");
  const verifiedEl = document.getElementById("rmaVerified");
  const refreshBtn = document.getElementById("btnRefreshRma");

  function notify(msg) {
    if (typeof window.showToast === "function") window.showToast(msg);
    else alert(msg);
  }

  function esc(val) {
    const el = document.createElement("span");
    el.textContent = String(val ?? "");
    return el.innerHTML;
  }

  function formatRupiah(value) {
    return `Rp ${Number(value || 0).toLocaleString("id-ID")}`;
  }

  async function request(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || "Permintaan RMA gagal.");
    }
    return json;
  }

  function statusBadge(row) {
    if (row.verification_status === "pending") {
      return `<span class="production-status waiting">Menunggu Verifikasi (Setujui/Tolak)</span>`;
    }
    if (row.verification_status === "rejected") {
      return `<span class="production-status" style="background:#fee2e2;color:#991b1b">Retur Ditolak</span>`;
    }
    if (row.rework_job_number) {
      return `<span class="production-status progress">Rework: ${esc(row.rework_job_number)} (${esc(row.rework_job_status)})</span>`;
    }
    return `<span class="production-status done">Disetujui (Menunggu Kirim ke Operator)</span>`;
  }

  function renderRows(rows) {
    totalEl.textContent = `${rows.length} Tiket`;
    pendingEl.textContent = `${rows.filter((r) => r.verification_status === "pending").length} Tiket`;
    verifiedEl.textContent = `${rows.filter((r) => r.verification_status === "verified").length} Tiket`;

    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="7">Belum ada tiket Retur Barang dari customer.</td></tr>';
      return;
    }

    tableBody.innerHTML = rows
      .map((r) => {
        const proofUrl = r.proof_media_url
          ? `${API_BASE}${r.proof_media_url.startsWith("/") ? "" : "/"}${r.proof_media_url}`
          : null;
        let actions = "";
        if (r.verification_status === "pending") {
          actions = `
            <div style="display:flex;gap:.4rem;flex-wrap:wrap">
              <button type="button" class="po-detail-button" data-ack="${r.id}" style="background:#065f46;color:#fff">Setujui Retur (Yes)</button>
              <button type="button" class="po-detail-button" data-reject="${r.id}" style="color:#ef4444">Tolak Retur (No)</button>
            </div>`;
        } else if (r.verification_status === "verified" && !r.resolution_type) {
          actions = `<button type="button" class="po-detail-button" data-resolve="${r.id}" style="background:#b45309;color:#fff">Tentukan Penanganan Retur</button>
            <small style="display:block;margin-top:.3rem;color:#64748b">Tentukan penanganan dulu sebelum kirim ke Operator.</small>`;
        } else if (
          r.verification_status === "verified" &&
          r.action_type === "replacement" &&
          !r.rework_job_number
        ) {
          actions = `<button type="button" class="po-detail-button" data-rework="${r.id}" style="background:#1e40af;color:#fff">Kirim ke Operator (Rework)</button>`;
        } else if (r.rework_job_number && r.rework_job_status === "completed") {
          actions = `<a href="surat-jalan.html" class="po-detail-button" style="text-decoration:none">Buat Surat Jalan Pengganti</a>`;
        } else {
          actions = `<small style="color:#64748b">-</small>`;
        }

        const resolutionLabel =
          r.resolution_type === "credit_note"
            ? `Potong Tagihan (Credit Note)<br><small style="color:#b91c1c;font-weight:700">-${formatRupiah(r.credit_note_amount)}</small>`
            : r.resolution_type === "replacement"
              ? `Produksi Ulang<br><small style="color:#065f46">Bahan: ${esc(
                  r.material_source === "internal_offcut"
                    ? "Offcut Internal"
                    : r.material_source === "customer_consignment"
                      ? "Bahan Titipan Customer"
                      : "Pengadaan Tanggungan Pabrik",
                )}</small>`
              : r.action_type === "credit_note"
                ? "Potong Tagihan (Credit Note)"
                : "Produksi Ulang";

        return `
          <tr>
            <td><strong>${esc(r.rma_number)}</strong></td>
            <td>
              <div>${esc(r.po_number || r.order_number)}</div>
              <small style="color:#64748b">SJ: ${esc(r.delivery_note_number)}</small>
            </td>
            <td>${esc(r.company_name)}</td>
            <td style="max-width:260px">
              <div style="white-space:pre-line;font-size:.8rem">${esc(r.claim_reason)}</div>
              ${proofUrl ? `<a href="${esc(proofUrl)}" target="_blank" rel="noopener" style="font-size:.75rem">Lihat Bukti Foto/Video</a>` : ""}
            </td>
            <td>${resolutionLabel}</td>
            <td>${statusBadge(r)}</td>
            <td>${actions}</td>
          </tr>`;
      })
      .join("");
  }

  async function loadRma() {
    try {
      const res = await request("/api/admin/rma");
      renderRows(res.data || []);
    } catch (err) {
      tableBody.innerHTML = `<tr><td colspan="7">${esc(err.message)}</td></tr>`;
      notify(err.message);
    }
  }

  // Modal verifikasi (Yes/No) dengan catatan wajib untuk penolakan.
  async function openVerifyModal(rmaId, action) {
    const isApprove = action === "acknowledge";
    const modal = document.createElement("div");
    modal.style.cssText =
      "position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:9999";
    modal.innerHTML = `
      <div style="background:#fff;border-radius:14px;max-width:520px;width:92%;max-height:88vh;overflow:auto;padding:1.5rem">
        <h3 style="margin:0 0 .4rem;font-size:1.05rem">${isApprove ? "Setujui Retur (Yes)" : "Tolak Retur (No)"}</h3>
        <p style="margin:0 0 1rem;font-size:.82rem;color:#475569">${isApprove
          ? "Retur disetujui &amp; customer diminta mengirim balik barang cacat untuk diproses ulang."
          : "Retur ditolak. Catatan penolakan <strong>wajib</strong> diisi sebagai dasar keputusan untuk customer."}</p>
        <label style="display:block;font-size:.78rem;font-weight:700;margin-bottom:.35rem">${isApprove ? "Catatan / Instruksi Pengembalian:" : "Catatan Penolakan (Wajib):"}</label>
        <textarea id="verifyNote" rows="4" style="width:100%;box-sizing:border-box;border:1px solid #e2e8f0;border-radius:8px;padding:.6rem;font-size:.82rem" placeholder="${isApprove ? "Klaim disetujui. Mohon kirim balik barang ke pabrik untuk diproses ulang." : "Contoh: Bukti foto tidak menunjukkan cacat produksi; kerusakan terjadi setelah barang diterima."}"></textarea>
        <p id="verifyNoteError" style="display:none;color:#b91c1c;font-size:.76rem;margin:.4rem 0 0">Catatan penolakan wajib diisi.</p>
        <div style="display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem">
          <button type="button" data-vopt="cancel" style="background:transparent;color:#64748b;border:none;cursor:pointer;padding:.5rem .8rem">Batal</button>
          <button type="button" data-vopt="${action}" style="background:${isApprove ? "#065f46" : "#b91c1c"};color:#fff;border:none;border-radius:8px;padding:.5rem 1rem;font-weight:700;cursor:pointer">${isApprove ? "Setujui (Yes)" : "Tolak (No)"}</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.addEventListener("click", async (ev) => {
      const opt = ev.target.closest("button[data-vopt]")?.dataset.vopt;
      if (!opt) return;
      if (opt === "cancel") return modal.remove();
      const note = modal.querySelector("#verifyNote").value.trim();
      if (!isApprove && !note) {
        modal.querySelector("#verifyNoteError").style.display = "block";
        return;
      }
      try {
        const res = await request(`/api/admin/rma/${rmaId}/acknowledge`, {
          method: "PATCH",
          body: JSON.stringify({ action, admin_notes: note }),
        });
        notify(res.message);
        modal.remove();
        await loadRma();
      } catch (err) {
        notify(err.message);
      }
    });
  }

  // Modal resolusi cerdas: stok real-time + pilihan penanganan retur.
  async function openResolveModal(rmaId) {
    let ctx;
    try {
      ctx = await request(`/api/admin/rma/${rmaId}/stock-context`);
      ctx = ctx.data;
    } catch (err) {
      notify(err.message);
      return;
    }

    const modal = document.createElement("div");
    modal.style.cssText =
      "position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:9999";
    modal.innerHTML = `
      <div style="background:#fff;border-radius:14px;max-width:560px;width:92%;max-height:88vh;overflow:auto;padding:1.5rem">
        <h3 style="margin:0 0 .4rem;font-size:1.05rem">Penanganan Retur ${esc(ctx.rma.rma_number)}</h3>
        <p style="margin:0 0 1rem;font-size:.82rem;color:#475569">PO ${esc(ctx.rma.order_number)} — ${esc(ctx.rma.material_name || "-")}</p>
        <div style="background:#f1f5f9;border-radius:10px;padding:.85rem;font-size:.84rem;margin-bottom:1rem">
          <strong>Cek Otomatis Ketersediaan Bahan</strong>
          <ul style="margin:.4rem 0 0;padding-left:1.1rem">
            ${ctx.consignment.map((c) => `<li>Bahan titipan customer ${esc(c.material_name)}: <strong>${c.balance} lembar</strong></li>`).join("") || "<li>Bahan titipan customer: <strong>0 lembar (habis)</strong></li>"}
            ${ctx.offcuts.map((o) => `<li>Stok offcut cocok ${esc(o.material_name)}: ${o.length_mm}×${o.width_mm} mm</li>`).join("") || "<li>Stok offcut cocok: <strong>tidak ada</strong></li>"}
          </ul>
          <p style="margin:.6rem 0 0;font-size:.78rem;color:#475569">Jika bahan customer tidak cukup untuk produksi ulang, pilih salah satu opsi di bawah.</p>
        </div>
        <div id="resolveErrorBox" style="display:none;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:.75rem .9rem;margin-bottom:1rem;font-size:.82rem;color:#991b1b"></div>
        <div style="display:flex;flex-direction:column;gap:.6rem">
          <button type="button" data-opt="internal_offcut" style="background:#065f46;color:#fff;border:none;border-radius:8px;padding:.6rem;font-weight:700;cursor:pointer">🔧 Produksi Ulang — Pakai Offcut Internal</button>
          <button type="button" data-opt="customer_consignment" style="background:#475569;color:#fff;border:none;border-radius:8px;padding:.6rem;font-weight:700;cursor:pointer">📦 Produksi Ulang — Pakai Bahan Titipan Customer</button>
          <button type="button" data-opt="credit_note" style="background:#b91c1c;color:#fff;border:none;border-radius:8px;padding:.6rem;font-weight:700;cursor:pointer">💸 Potong Tagihan (Credit Note) pada Invoice Terkait</button>
          <button type="button" data-opt="topup" style="background:#1d4ed8;color:#fff;border:none;border-radius:8px;padding:.6rem;font-weight:700;cursor:pointer">📝 Minta Customer Ajukan PO Baru Penambah Bahan</button>
          <button type="button" data-opt="company_expense" style="background:#1e40af;color:#fff;border:none;border-radius:8px;padding:.6rem;font-weight:700;cursor:pointer">🏭 Pengadaan Bahan Tanggungan Pabrik</button>
          <button type="button" data-opt="cancel" style="background:transparent;color:#64748b;border:none;cursor:pointer">Batal</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.addEventListener("click", async (ev) => {
      const opt = ev.target.closest("button[data-opt]")?.dataset.opt;
      if (!opt) return;
      if (opt === "cancel") return modal.remove();
      if (opt === "topup") {
        // PO Tambah Bahan dibuat customer lewat halaman Pengajuan PO.
        modal.remove();
        notify(
          "Silakan minta customer mengajukan PO baru dengan jenis 'PO Baru - Tambah Bahan / Susulan dari PO Sebelumnya' di halaman Pengajuan PO. PO tersebut akan muncul berbadge 'PO Tambah Bahan' di menu Transaksi PO.",
        );
        return;
      }
      try {
        const body =
          opt === "credit_note"
            ? { resolution_type: "credit_note", material_source: "none" }
            : { resolution_type: "replacement", material_source: opt };
        const res = await request(`/api/admin/rma/${rmaId}/resolve`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        notify(res.message || "Retur diselesaikan.");
        modal.remove();
        await loadRma();
      } catch (err) {
        // Tampilkan error 409 (stok kurang / offcut habis) langsung di dalam modal.
        const box = modal.querySelector("#resolveErrorBox");
        if (box) {
          box.innerHTML = `<strong>⚠️ Penanganan gagal:</strong> ${esc(err.message)}<br><small>Pilih opsi lain di bawah — tiket retur tetap terbuka.</small>`;
          box.style.display = "block";
          box.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          notify(err.message);
        }
      }
    });
  }

  tableBody.addEventListener("click", async (ev) => {
    const ackBtn = ev.target.closest("button[data-ack]");
    const rejectBtn = ev.target.closest("button[data-reject]");
    const reworkBtn = ev.target.closest("button[data-rework]");
    const resolveBtn = ev.target.closest("button[data-resolve]");

    if (resolveBtn) {
      await openResolveModal(Number(resolveBtn.dataset.resolve));
      return;
    }

    if (ackBtn) {
      await openVerifyModal(Number(ackBtn.dataset.ack), "acknowledge");
      return;
    }

    if (rejectBtn) {
      await openVerifyModal(Number(rejectBtn.dataset.reject), "reject");
      return;
    }

    if (reworkBtn) {
      reworkBtn.disabled = true;
      try {
        const res = await request(`/api/admin/rma/${reworkBtn.dataset.rework}/send-to-operator`, {
          method: "POST",
        });
        notify(res.message);
        await loadRma();
      } catch (err) {
        reworkBtn.disabled = false;
        notify(err.message);
      }
    }
  });

  if (refreshBtn) {
    refreshBtn.addEventListener("click", loadRma);
  }

  loadRma();
});
