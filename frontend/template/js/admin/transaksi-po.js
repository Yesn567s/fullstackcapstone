const API_BASE = `${window.location.protocol}//${window.location.hostname}:4000`;

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("poCreateForm");
  const customerSelect = document.getElementById("poCustomer");
  const tableBody = document.getElementById("poTableBody");
  const saveButton = document.getElementById("poSaveButton");
  const searchInput = document.getElementById("poSearch");
  const statusFilter = document.getElementById("poStatusFilter");
  const modal = document.getElementById("poDetailModal");
  const modalBody = document.getElementById("poDetailModalBody");
  const modalTitle = document.getElementById("modalPoTitle");
  const modalSubtitle = document.getElementById("modalPoSubtitle");

  let orders = [];

  const statuses = {
    draft: { label: "Draft", className: "" },
    waiting_for_material: { label: "Menunggu Bahan Susulan", className: "warn" },
    negotiating_admin_review: {
      label: "Perlu Review Admin",
      className: "warn",
    },
    negotiating_customer_review: { label: "Menunggu Buyer", className: "" },
    quote_agreed: { label: "Harga Sepakat", className: "approved" },
    contract_signed: { label: "Kontrak Terkunci", className: "approved" },
    dp_pending: { label: "Verifikasi DP", className: "warn" },
    ready_for_production: { label: "Siap Produksi", className: "approved" },
    in_production: { label: "Diproses", className: "approved" },
    partially_shipped: { label: "Dikirim Sebagian", className: "approved" },
    completed: { label: "Selesai", className: "success" },
    cancelled: { label: "Dibatalkan", className: "" },
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatRupiah(val) {
    return `Rp ${Math.round(Number(val || 0)).toLocaleString("id-ID")}`;
  }

  function toFileUrl(path) {
    if (!path) return null;
    return path.startsWith("http")
      ? path
      : `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
  }

  function notify(message) {
    if (typeof window.showToast === "function") window.showToast(message);
    else window.alert(message);
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons server PO tidak valid.");
    }
    if (!response.ok || !result.success) {
      throw new Error(result.message || "Permintaan transaksi PO gagal.");
    }
    return result;
  }

  function formatDate(value) {
    if (!value) return "-";
    const date =
      value instanceof Date ? value : new Date(String(value).slice(0, 10));
    return Number.isNaN(date.getTime())
      ? "-"
      : new Intl.DateTimeFormat("id-ID").format(date);
  }

  function todayForInput() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function addCell(row, value) {
    const cell = row.insertCell();
    cell.textContent = value;
    return cell;
  }

  function showTableMessage(message) {
    tableBody.replaceChildren();
    const row = tableBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 6;
    cell.textContent = message;
  }

  function closeModal() {
    if (modal) modal.style.display = "none";
  }

  document
    .getElementById("btnClosePoModal")
    ?.addEventListener("click", closeModal);
  modal?.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  function renderOrders() {
    const search = searchInput.value.trim().toLocaleLowerCase("id");
    const status = statusFilter.value;
    const filteredOrders = orders.filter((order) => {
      const matchesSearch =
        !search ||
        `${order.po_number} ${order.order_number} ${order.company_name}`
          .toLocaleLowerCase("id")
          .includes(search);
      return matchesSearch && (status === "all" || order.status === status);
    });

    tableBody.replaceChildren();
    if (!filteredOrders.length) {
      showTableMessage(
        orders.length
          ? "Tidak ada PO yang sesuai filter."
          : "Belum ada transaksi PO.",
      );
      return;
    }

    filteredOrders.forEach((order) => {
      const row = tableBody.insertRow();
      addCell(row, order.po_number || order.order_number);
      addCell(row, order.company_name);
      addCell(row, formatDate(order.order_date));
      addCell(
        row,
        `${Number(order.total_units || 0).toLocaleString("id-ID")} pcs`,
      );

      const statusCell = row.insertCell();
      const badge = document.createElement("span");
      const statusInfo = statuses[order.status] || {
        label: order.status,
        className: "",
      };
      badge.className = `po-status ${statusInfo.className}`.trim();
      badge.textContent = statusInfo.label;
      statusCell.appendChild(badge);

      // Badge deteksi PO penambah bahan (material_topup) + nomor PO induknya.
      if (order.po_category === "material_topup") {
        const topupBadge = document.createElement("span");
        topupBadge.className = "po-status";
        topupBadge.style.cssText = "background:#1d4ed8;color:#fff;margin-top:.3rem;display:inline-block";
        topupBadge.textContent = `PO Tambah Bahan${order.parent_po_number ? ` — induk: ${order.parent_po_number}` : ""}`;
        statusCell.appendChild(document.createElement("br"));
        statusCell.appendChild(topupBadge);
      }

      const actionCell = row.insertCell();
      const detailButton = document.createElement("button");
      detailButton.className = "po-detail-button";
      detailButton.type = "button";
      detailButton.textContent =
        order.status === "negotiating_admin_review"
          ? "Review Nego"
          : order.status === "dp_pending"
            ? "Verifikasi DP"
            : "Detail PO";
      detailButton.addEventListener("click", () => showOrderDetail(order.id));
      actionCell.appendChild(detailButton);
    });
  }

  async function loadCustomers() {
    const result = await request("/api/admin/orders/customers");
    customerSelect.replaceChildren(new Option("Pilih customer", ""));
    result.data.forEach((customer) => {
      customerSelect.add(
        new Option(customer.company_name, String(customer.id)),
      );
    });
  }

  async function loadOrders() {
    const result = await request("/api/admin/orders");
    orders = result.data;
    const summary = result.summary || {};
    document.getElementById("poActiveCount").textContent =
      `${Number(summary.active_orders || 0).toLocaleString("id-ID")} PO`;
    document.getElementById("poProductionCount").textContent =
      `${Number(summary.production_orders || 0).toLocaleString("id-ID")} Aktif`;
    document.getElementById("poProductionUnits").textContent =
      `${Number(summary.production_units || 0).toLocaleString("id-ID")} unit`;
    document.getElementById("poAverageTop").textContent =
      `TOP ${Number(summary.average_top_days || 0).toLocaleString("id-ID")} Hari`;
    const navCount = document.getElementById("poNavCount");
    if (navCount)
      navCount.textContent = Number(summary.active_orders || 0).toLocaleString(
        "id-ID",
      );
    renderOrders();
  }

  async function showOrderDetail(id) {
    try {
      const result = await request(
        `/api/admin/orders/${encodeURIComponent(id)}`,
      );
      const order = result.data;
      const items = order.items || [];
      const negotiations = order.negotiations || [];
      const latestNeg = negotiations[negotiations.length - 1];
      const dpPayments = order.dp_payments || [];
      const latestDp = dpPayments[0] || null;
      const isNegotiating = [
        "negotiating_admin_review",
        "negotiating_customer_review",
      ].includes(order.status);
      const contract = order.contract || order.contract_approval || null;
      const credit = order.credit || {};
      const defaultTop = Number(
        order.top_days ?? (credit.allow_top_90 ? 90 : 0),
      );
      const defaultDp = Number(
        order.required_dp_percent ?? credit.required_dp_percent ?? 30,
      );

      modalTitle.textContent = `${order.po_number || order.order_number} — ${order.company_name}`;
      modalSubtitle.textContent = `Status: ${statuses[order.status]?.label || order.status} • Tanggal: ${formatDate(order.order_date)} • Nilai: ${formatRupiah(order.total_order_value)}${order.po_category === "material_topup" ? ` • PO Tambah Bahan (induk: ${order.parent_po_number || "-"})` : ""}`;

      const drawingUrl = toFileUrl(order.drawing_file_url);

      modalBody.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; background: #f8fafc; padding: 0.85rem; border-radius: 10px; border: 1px solid #e2e8f0;">
          <div><strong>PIC:</strong> ${esc(order.contact_person || "-")} (${esc(order.phone || "-")})</div>
          <div><strong>Credit Score:</strong> ${credit.credit_score ?? "-"} &bull; TOP ${defaultTop} hari &bull; DP ${defaultDp}%</div>
          <div style="grid-column: 1 / -1;">
            <strong>Technical Drawing:</strong>
            ${drawingUrl ? `<a href="${esc(drawingUrl)}" target="_blank" rel="noopener" style="color: #b45309; font-weight: 700;">Buka File Drawing &rarr;</a>` : "Tidak dilampirkan"}
          </div>
        </div>

        <div>
          <h3 style="margin: 0 0 0.5rem; font-size: 0.9rem;">Item Pesanan</h3>
          <table class="po-table" style="width: 100%;">
            <thead><tr><th>Material / Tipe</th><th>Dimensi (mm)</th><th>Qty</th><th>Harga/Unit</th></tr></thead>
            <tbody>
              ${items
                .map((it) => {
                  const negItem = (latestNeg?.items || []).find(
                    (ni) => Number(ni.order_item_id) === Number(it.id),
                  );
                  const price = isNegotiating
                    ? Number(negItem?.proposed_unit_price || it.unit_price || 0)
                    : Number(it.unit_price || negItem?.proposed_unit_price || 0);
                  return `<tr><td>${esc(it.drawer_type_code)}</td><td>${it.finished_length_mm} × ${it.finished_width_mm} × ${it.finished_height_mm}</td><td>${it.quantity}</td><td>${formatRupiah(price)}</td></tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        ${
          negotiations.length
            ? `
          <div>
            <h3 style="margin: 0 0 0.5rem; font-size: 0.9rem;">Riwayat Negosiasi</h3>
            <div style="display: flex; flex-direction: column; gap: 0.45rem;">
              ${negotiations
                .map(
                  (n) => `
                <div style="padding: 0.6rem 0.8rem; border-radius: 8px; background: ${n.proposed_by_role === "customer" ? "#fffbeb" : "#f1f5f9"}; border: 1px solid #e2e8f0;">
                  <strong>Ronde #${n.round_number} (${n.proposed_by_role === "customer" ? "Buyer" : "Admin"})</strong> — ${formatRupiah(n.proposed_total_value)}
                  ${n.notes ? `<div style="color: #475569; margin-top: 2px;">"${esc(n.notes)}"</div>` : ""}
                </div>
              `,
                )
                .join("")}
            </div>
          </div>
        `
            : ""
        }

        ${
          order.status === "negotiating_admin_review"
            ? `
          <div style="border: 1.5px solid #f59e0b; background: #fffbeb; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.6rem; font-size: 0.92rem; color: #92400e;">Tindakan Negosiasi Admin</h3>
            <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.75rem;">
              ${items
                .map((it) => {
                  const negItem = (latestNeg?.items || []).find(
                    (ni) => Number(ni.order_item_id) === Number(it.id),
                  );
                  const curr = Number(
                    negItem?.proposed_unit_price || it.unit_price || 100000,
                  );
                  return `
                  <label style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;">
                    <span>${esc(it.drawer_type_code)} (${it.quantity} unit)</span>
                    <input type="number" class="admin-counter-price" data-item-id="${it.id}" value="${curr}" min="1000" step="500" style="width: 170px; padding: 0.35rem 0.5rem; border: 1px solid #cbd5e1; border-radius: 6px;" />
                  </label>
                `;
                })
                .join("")}
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin-bottom: 0.65rem;">
              <label style="font-size: 0.78rem;">TOP (Hari)<input id="adminNegoTop" type="number" value="${defaultTop}" min="0" max="365" style="width: 100%; padding: 0.35rem; border: 1px solid #cbd5e1; border-radius: 6px;" /></label>
              <label style="font-size: 0.78rem;">DP (%)<input id="adminNegoDp" type="number" value="${defaultDp}" min="0" max="100" step="1" style="width: 100%; padding: 0.35rem; border: 1px solid #cbd5e1; border-radius: 6px;" /></label>
            </div>
            <textarea id="adminNegoNotes" rows="2" placeholder="Catatan negosiasi untuk Buyer (opsional)" style="width: 100%; padding: 0.45rem; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 0.75rem;"></textarea>
            <div style="display: flex; gap: 0.65rem;">
              <button type="button" id="btnAdminAcceptOffer" style="flex: 1; background: #059669; color: #fff; border: none; border-radius: 8px; padding: 0.6rem; font-weight: 700; cursor: pointer;">✓ Terima Harga Buyer</button>
              <button type="button" id="btnAdminCounterOffer" style="flex: 1; background: #d97706; color: #fff; border: none; border-radius: 8px; padding: 0.6rem; font-weight: 700; cursor: pointer;">Kirim Counter-Offer</button>
            </div>
          </div>
        `
            : ""
        }

        ${
          order.status === "waiting_for_material"
            ? `
          <div style="border: 1.5px solid #ef4444; background: #fef2f2; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.5rem; font-size: 0.92rem; color: #b91c1c;">Kekurangan Bahan Baku — Menunggu Top-Up Customer</h3>
            <p style="margin: 0 0 0.5rem; font-size: 0.85rem;">${esc(order.material_shortage_note || "Saldo konsinyasi kurang.")} <strong>(-${Number(order.material_shortage_sheets || 0)} lembar)</strong></p>
            <a href="${API_BASE}/api/admin/orders/${order.id}/material-shortage-report" target="_blank" rel="noopener" style="font-size: 0.8rem; color: #b91c1c; font-weight: 700;">Unduh Bukti Kebutuhan Potong 2D &rarr;</a>
            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 0.6rem; margin-top: 0.75rem;">
              <label style="font-size: 0.78rem;">Material Susulan
                <input id="topupMaterialName" type="text" placeholder="Kode/nama material (sesuai catatan kekurangan)" style="width: 100%; padding: 0.35rem; border: 1px solid #fca5a5; border-radius: 6px;" />
              </label>
              <label style="font-size: 0.78rem;">Jumlah Lembar
                <input id="topupQty" type="number" min="1" value="${Number(order.material_shortage_sheets || 1)}" style="width: 100%; padding: 0.35rem; border: 1px solid #fca5a5; border-radius: 6px;" />
              </label>
            </div>
            <button type="button" id="btnConfirmTopUp" style="margin-top: 0.65rem; width: 100%; background: #059669; color: #fff; border: none; border-radius: 8px; padding: 0.6rem; font-weight: 700; cursor: pointer;">✓ Konfirmasi Terima Bahan Susulan (Buka Produksi)</button>
          </div>
        `
            : ""
        }

        ${
          order.status === "ready_for_production"
            ? `
          <div style="border: 1px dashed #94a3b8; background: #f8fafc; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.5rem; font-size: 0.92rem;">Cek Kecukupan Bahan Konsinyasi</h3>
            <div id="materialCheckResult" style="font-size: 0.84rem; color: #475569; margin-bottom: 0.5rem;">Mengecek saldo bahan&hellip;</div>
            <button type="button" id="btnMaterialCheck" style="background: #475569; color: #fff; border: none; border-radius: 8px; padding: 0.5rem 0.9rem; font-weight: 700; cursor: pointer;">Cek Ulang Kecukupan Bahan</button>
          </div>
        `
            : ""
        }

        ${
          contract
            ? `
          <div style="background: #f0fdf4; border: 1px solid #86efac; border-radius: 10px; padding: 0.85rem;">
            <strong>Kontrak Digital Ditandatangani:</strong> ${esc(contract.signer_name || "-")} (${esc(contract.signer_title || "-")})<br>
            <small>Hash SHA-256: <code>${esc(String(contract.digital_signature_hash || "").slice(0, 36))}...</code></small>
            ${contract.signature_image_url ? `<div style="margin-top: 6px;"><img src="${esc(toFileUrl(contract.signature_image_url))}" alt="Tanda tangan buyer" style="max-height: 70px; background: #fff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 4px;" /></div>` : ""}
          </div>
        `
            : ""
        }

        ${
          latestDp
            ? `
          <div style="border: 1.5px solid #3b82f6; background: #eff6ff; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.5rem; font-size: 0.92rem; color: #1e40af;">Pembayaran DP (${esc(latestDp.verification_status)})</h3>
            <div>Nominal Dibayar: <strong>${formatRupiah(latestDp.paid_amount)}</strong> / Wajib: ${formatRupiah(latestDp.required_dp_amount)}</div>
            ${latestDp.payment_proof_url ? `<div style="margin: 0.5rem 0;"><a href="${esc(toFileUrl(latestDp.payment_proof_url))}" target="_blank" rel="noopener" style="color: #1d4ed8; font-weight: 700;">Lihat Bukti Transfer DP &rarr;</a></div>` : ""}
            ${
              latestDp.verification_status === "pending"
                ? `
              <div style="display: flex; gap: 0.65rem; margin-top: 0.65rem;">
                <button type="button" id="btnAdminVerifyDp" style="flex: 1; background: #059669; color: #fff; border: none; border-radius: 8px; padding: 0.6rem; font-weight: 700; cursor: pointer;">✓ Verifikasi DP (Siap Produksi)</button>
                <button type="button" id="btnAdminRejectDp" style="flex: 1; background: #dc2626; color: #fff; border: none; border-radius: 8px; padding: 0.6rem; font-weight: 700; cursor: pointer;">✕ Tolak Bukti DP</button>
              </div>
            `
                : ""
            }
          </div>
        `
            : ""
        }

        ${
          order.invoice || (Array.isArray(order.invoice_payments) && order.invoice_payments.length)
            ? (() => {
                const inv = order.invoice;
                const invPays = Array.isArray(order.invoice_payments) ? order.invoice_payments : [];
                const remainingInv = inv
                  ? Math.max(Number(inv.total_amount || 0) - Number(inv.paid_amount || 0) - Number(inv.credit_note_deduction || 0), 0)
                  : 0;
                return `
          <div style="border: 1.5px solid #059669; background: #ecfdf5; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.5rem; font-size: 0.92rem; color: #065f46;">
              Pelunasan Tagihan / Invoice ${inv ? `(${esc(inv.invoice_number)} — ${esc(inv.status)})` : ""}
            </h3>
            ${
              inv
                ? `<div style="font-size: 0.85rem; margin-bottom: 0.5rem;">
                     Total: <strong>${formatRupiah(inv.total_amount)}</strong> |
                     Dibayar: <strong>${formatRupiah(inv.paid_amount)}</strong> |
                     Sisa: <strong>${formatRupiah(remainingInv)}</strong>
                   </div>`
                : ""
            }
            ${
              invPays.length
                ? invPays
                    .map(
                      (p) => `
                  <div style="background: #ffffff; border: 1px solid #a7f3d0; border-radius: 8px; padding: 0.75rem; margin-top: 0.5rem; font-size: 0.84rem;">
                    <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.35rem;">
                      <strong>${esc(p.payment_number)} — ${formatRupiah(p.amount_paid)}</strong>
                      <span style="font-weight: 700; color: ${p.verification_status === "verified" ? "#059669" : p.verification_status === "rejected" ? "#dc2626" : "#d97706"};">
                        ${esc(p.verification_status).toUpperCase()}
                      </span>
                    </div>
                    <div style="color: #475569; margin-top: 0.25rem;">
                      Tanggal: ${formatDate(p.payment_date)} | Metode: ${esc(p.payment_method || "-")}
                      ${p.notes ? `<br>Catatan: ${esc(p.notes)}` : ""}
                    </div>
                    ${
                      p.payment_proof_url
                        ? `<div style="margin-top: 0.45rem;"><a href="${esc(toFileUrl(p.payment_proof_url))}" target="_blank" rel="noopener" style="color: #1d4ed8; font-weight: 700;">Lihat Bukti Transfer Pelunasan &rarr;</a></div>`
                        : ""
                    }
                    ${
                      p.verification_status === "pending"
                        ? `<div style="display: flex; gap: 0.55rem; margin-top: 0.6rem;">
                             <button type="button" data-verify-inv-pay="${Number(p.id)}" style="flex: 1; background: #059669; color: #fff; border: none; border-radius: 8px; padding: 0.55rem; font-weight: 700; cursor: pointer;">✓ Verifikasi Pelunasan</button>
                             <button type="button" data-reject-inv-pay="${Number(p.id)}" style="flex: 1; background: #dc2626; color: #fff; border: none; border-radius: 8px; padding: 0.55rem; font-weight: 700; cursor: pointer;">✕ Tolak Bukti</button>
                           </div>`
                        : ""
                    }
                  </div>
                `,
                    )
                    .join("")
                : '<div style="font-size: 0.84rem; color: #047857;">Belum ada bukti pembayaran pelunasan yang diunggah customer.</div>'
            }
          </div>
        `;
              })()
            : ""
        }

        ${
          Array.isArray(order.site_visits) && order.site_visits.length
            ? `
          <div style="border: 1px solid #10b981; background: #ecfdf5; border-radius: 10px; padding: 1rem;">
            <h3 style="margin: 0 0 0.5rem; font-size: 0.92rem; color: #065f46;">Jadwal Kunjungan Cek Barang Customer</h3>
            <ul style="margin: 0; padding-left: 1.15rem; font-size: 0.84rem; color: #064e3b;">
              ${order.site_visits.map((sv) => `<li>${esc(sv.status_description)} <small style="color:#047857;">(${formatDate(sv.updated_at)})</small></li>`).join("")}
            </ul>
          </div>
        `
            : ""
        }
      `;

      // Wire Admin Actions
      document
        .getElementById("btnAdminAcceptOffer")
        ?.addEventListener("click", async () => {
          try {
            const res = await request(
              `/api/admin/orders/${order.id}/negotiations/accept`,
              {
                method: "POST",
                body: JSON.stringify({
                  top_days: Number(
                    document.getElementById("adminNegoTop").value,
                  ),
                  required_dp_percent: Number(
                    document.getElementById("adminNegoDp").value,
                  ),
                  notes: document.getElementById("adminNegoNotes").value.trim(),
                }),
              },
            );
            notify(res.message || "Harga penawaran Buyer diterima!");
            closeModal();
            await loadOrders();
          } catch (err) {
            notify(err.message);
          }
        });

      document
        .getElementById("btnAdminCounterOffer")
        ?.addEventListener("click", async () => {
          try {
            const counterItems = Array.from(
              modalBody.querySelectorAll(".admin-counter-price"),
            ).map((inp) => ({
              order_item_id: Number(inp.dataset.itemId),
              proposed_unit_price: Number(inp.value),
            }));
            const res = await request(
              `/api/admin/orders/${order.id}/negotiations/counter`,
              {
                method: "POST",
                body: JSON.stringify({
                  items: counterItems,
                  proposed_top_days: Number(
                    document.getElementById("adminNegoTop").value,
                  ),
                  proposed_dp_percent: Number(
                    document.getElementById("adminNegoDp").value,
                  ),
                  notes: document.getElementById("adminNegoNotes").value.trim(),
                }),
              },
            );
            notify(res.message || "Counter-offer berhasil dikirim ke Buyer.");
            closeModal();
            await loadOrders();
          } catch (err) {
            notify(err.message);
          }
        });

      document
        .getElementById("btnAdminVerifyDp")
        ?.addEventListener("click", async () => {
          try {
            const res = await request(
              `/api/admin/orders/${order.id}/verify-dp`,
              {
                method: "PATCH",
                body: JSON.stringify({ action: "verify", rejection_notes: "" }),
              },
            );
            notify(
              res.message || "DP terverifikasi! PO masuk antrean produksi.",
            );
            closeModal();
            await loadOrders();
          } catch (err) {
            notify(err.message);
          }
        });

      document
        .getElementById("btnAdminRejectDp")
        ?.addEventListener("click", () => {
          if (typeof window.openRejectionModal !== "function") {
            notify("Modal penolakan tidak tersedia.");
            return;
          }
          window.openRejectionModal({
            title: "Tolak Bukti Pembayaran DP",
            subtitle: `Masukkan alasan penolakan bukti transfer DP untuk PO ${order.order_number}.`,
            quickReasons: [
              "Nominal transfer tidak sesuai",
              "Bukti transfer buram/tidak terbaca",
              "Rekening tujuan salah",
            ],
            onConfirm: async (rejectionNotes) => {
              const res = await request(
                `/api/admin/orders/${order.id}/verify-dp`,
                {
                  method: "PATCH",
                  body: JSON.stringify({
                    action: "reject",
                    rejection_notes: rejectionNotes,
                  }),
                },
              );
              notify(res.message || "Bukti DP ditolak.");
              closeModal();
              await loadOrders();
            },
          });
        });

      modalBody
        .querySelectorAll("button[data-verify-inv-pay]")
        .forEach((btn) => {
          btn.addEventListener("click", async () => {
            const paymentId = Number(btn.dataset.verifyInvPay);
            btn.disabled = true;
            try {
              const res = await request(
                `/api/admin/invoices/payments/${paymentId}/verify`,
                {
                  method: "PATCH",
                  body: JSON.stringify({ action: "verify", rejection_notes: "" }),
                },
              );
              notify(res.message || "Bukti pelunasan berhasil diverifikasi.");
              await openOrderDetail(order.id);
              await loadOrders();
            } catch (err) {
              btn.disabled = false;
              notify(err.message);
            }
          });
        });

      modalBody
        .querySelectorAll("button[data-reject-inv-pay]")
        .forEach((btn) => {
          btn.addEventListener("click", () => {
            const paymentId = Number(btn.dataset.rejectInvPay);
            if (typeof window.openRejectionModal !== "function") {
              notify("Modal penolakan tidak tersedia.");
              return;
            }
            window.openRejectionModal({
              title: "Tolak Bukti Pelunasan Invoice",
              subtitle: `Masukkan alasan penolakan bukti transfer pelunasan untuk PO ${order.order_number}.`,
              quickReasons: [
                "Nominal transfer tidak sesuai",
                "Bukti transfer buram/tidak terbaca",
                "Rekening tujuan salah",
              ],
              onConfirm: async (rejectionNotes) => {
                const res = await request(
                  `/api/admin/invoices/payments/${paymentId}/verify`,
                  {
                    method: "PATCH",
                    body: JSON.stringify({
                      action: "reject",
                      rejection_notes: rejectionNotes,
                    }),
                  },
                );
                notify(res.message || "Bukti pelunasan ditolak.");
                await openOrderDetail(order.id);
                await loadOrders();
              },
            });
          });
        });

      // Top-up bahan susulan: buka kembali PO waiting_for_material.
      document
        .getElementById("btnConfirmTopUp")
        ?.addEventListener("click", async () => {
          try {
            const qty = Number(document.getElementById("topupQty").value);
            const materialName = document.getElementById("topupMaterialName").value.trim();
            if (!materialName) throw new Error("Isi material susulan terlebih dahulu.");
            if (!(qty > 0)) throw new Error("Jumlah lembar tidak valid.");
            const res = await request(`/api/admin/orders/${order.id}/material-topup`, {
              method: "POST",
              body: JSON.stringify({
                // ponytail: material dipetakan via material_id=0 saat nama bebas;
                // backend memvalidasi quantity, material dicatat di notes.
                material_id: 0,
                quantity: qty,
                notes: `Top-up ${materialName} — ${qty} lembar`,
              }),
            });
            notify(res.message || "Bahan susulan terkonfirmasi.");
            closeModal();
            await loadOrders();
          } catch (err) {
            notify(err.message);
          }
        });

      // Cek kecukupan bahan real-time untuk PO ready_for_production.
      async function runMaterialCheck() {
        try {
          const res = await request(`/api/admin/orders/${order.id}/material-check`);
          const { is_sufficient: ok, shortages = [] } = res.data || {};
          const el = document.getElementById("materialCheckResult");
          if (!el) return;
          if (ok) {
            el.innerHTML = '<strong style="color:#059669;">✓ Bahan cukup.</strong> Produksi dapat dimulai.';
          } else {
            el.innerHTML = shortages
              .map(
                (s) =>
                  `<div style="color:#b91c1c;">⚠ ${esc(s.material_name)}: butuh ${s.required_sheets} lembar, tersedia ${s.consignment_balance} lembar konsinyasi + ${s.available_offcuts} offcut → <strong>kurang ${s.deficit_sheets} lembar</strong></div>`,
              )
              .join("");
          }
        } catch (err) {
          const el = document.getElementById("materialCheckResult");
          if (el) el.textContent = err.message;
        }
      }
      document.getElementById("btnMaterialCheck")?.addEventListener("click", runMaterialCheck);
      if (order.status === "ready_for_production") runMaterialCheck();

      modal.style.display = "flex";
    } catch (error) {
      notify(error.message);
    }
  }

  document.getElementById("poOrderDate").value = todayForInput();
  document.getElementById("poNewButton").addEventListener("click", () => {
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    customerSelect.focus();
  });
  searchInput.addEventListener("input", renderOrders);
  statusFilter.addEventListener("change", renderOrders);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    try {
      const result = await request("/api/admin/orders", {
        method: "POST",
        body: JSON.stringify({
          customer_id: Number(customerSelect.value),
          po_number: document.getElementById("poNumber").value.trim(),
          order_date: document.getElementById("poOrderDate").value,
          top_days: Number(document.getElementById("poTopDays").value),
          drawer_type_code: document
            .getElementById("poDrawerType")
            .value.trim(),
          length_mm: Number(document.getElementById("poLength").value),
          width_mm: Number(document.getElementById("poWidth").value),
          height_mm: Number(document.getElementById("poHeight").value),
          quantity: Number(document.getElementById("poQuantity").value),
        }),
      });
      notify(result.message || "PO berhasil dibuat.");
      form.reset();
      document.getElementById("poOrderDate").value = todayForInput();
      document.getElementById("poTopDays").value = "90";
      document.getElementById("poDrawerType").value = "MTO";
      document.getElementById("poLength").value = "400";
      document.getElementById("poWidth").value = "150";
      document.getElementById("poHeight").value = "350";
      document.getElementById("poQuantity").value = "1";
      await loadOrders();
    } catch (error) {
      notify(error.message);
    } finally {
      saveButton.disabled = false;
    }
  });

  Promise.allSettled([loadCustomers(), loadOrders()]).then((results) => {
    results.forEach((result) => {
      if (result.status === "rejected") notify(result.reason.message);
    });
    if (results[0].status === "rejected") {
      customerSelect.replaceChildren(new Option("Customer gagal dimuat", ""));
      saveButton.disabled = true;
    }
    if (results[1].status === "rejected") {
      showTableMessage(results[1].reason.message);
    }
  });
});
