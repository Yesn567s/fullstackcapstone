const API_BASE = `${window.location.protocol}//${window.location.hostname}:4000`;

document.addEventListener("DOMContentLoaded", () => {
  const tableBody = document.getElementById("sjTableBody");
  const searchInput = document.getElementById("sjSearch");
  const statusFilter = document.getElementById("sjStatusFilter");
  const reportButton = document.getElementById("btnPrintSJ");
  const reportMenu = document.getElementById("sjReportMenu");
  const reportCustomer = document.getElementById("sjReportCustomer");
  const printCustomerButton = document.getElementById("btnPrintCustomerSJ");
  const totalCount = document.getElementById("sjTotal");
  const inTransitCount = document.getElementById("sjInTransit");
  const receivedCount = document.getElementById("sjReceived");
  const createModal = document.getElementById("sjModal");
  const detailModal = document.getElementById("sjDetailModal");
  const form = document.getElementById("sjForm");
  const orderSelect = document.getElementById("sjPO");
  const customerInput = document.getElementById("sjCustomer");
  const itemSelect = document.getElementById("sjItem");
  const quantityInput = document.getElementById("sjQty");
  const saveButton = document.getElementById("sjSave");
  const paymentBanner = document.getElementById("sjPaymentBanner");

  function formatRupiah(val) {
    return `Rp ${Math.round(Number(val || 0)).toLocaleString("id-ID")}`;
  }

  let deliveries = [];
  let deliveriesLoaded = false;
  let orders = [];
  let selectedOrder = null;
  let lastSuggestedSjNumber = "";
  let status = "all";

  const statusOptions = [
    { value: "all", label: "Semua Status" },
    { value: "in_transit", label: "Dalam Pengiriman" },
    { value: "received", label: "Diterima" },
  ];

  function notify(message) {
    if (typeof window.showToast === "function") {
      window.showToast(message);
    }
  }

  function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = String(value ?? "");
    return element.innerHTML;
  }

  function formatDate(value) {
    if (!value) return "-";
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? "-"
      : date.toLocaleDateString("id-ID");
  }

  async function request(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.headers || {}),
      },
    });

    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Server mengirim respons yang tidak valid.");
    }

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Permintaan tidak berhasil.");
    }
    return result.data;
  }

  function updateSummary() {
    const received = deliveries.filter(
      (delivery) => delivery.received_status,
    ).length;
    totalCount.textContent = `${deliveries.length} Dokumen`;
    inTransitCount.textContent = `${deliveries.length - received} Kiriman`;
    receivedCount.textContent = `${received} Dokumen`;
  }

  function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    for (const row of tableBody.querySelectorAll("tr[data-search]")) {
      const matchesSearch = row.dataset.search.includes(query);
      const matchesStatus = status === "all" || row.dataset.status === status;
      row.hidden = !matchesSearch || !matchesStatus;
    }
  }

  function renderDeliveries() {
    updateSummary();
    const customers = [...new Set(
      deliveries.map((delivery) => delivery.company_name).filter(Boolean),
    )].sort((customerA, customerB) => customerA.localeCompare(customerB, "id"));
    reportCustomer.innerHTML =
      '<option value="">Pilih customer</option>' +
      customers
        .map(
          (customer) =>
            `<option value="${escapeHtml(customer)}">${escapeHtml(customer)}</option>`,
        )
        .join("");

    if (deliveries.length === 0) {
      tableBody.innerHTML =
        '<tr><td colspan="7">Belum ada surat jalan.</td></tr>';
      return;
    }

    tableBody.innerHTML = deliveries
      .map((delivery) => {
        const received = Boolean(delivery.received_status);
        const statusValue = received ? "received" : "in_transit";
        const statusLabel = received ? "Diterima" : "Dalam Pengiriman";
        return `
          <tr data-status="${statusValue}" data-delivery-id="${Number(delivery.id)}">
            <td>${escapeHtml(delivery.delivery_note_number)}</td>
            <td>${escapeHtml(delivery.po_number)}</td>
            <td>${escapeHtml(delivery.company_name)}</td>
            <td>${formatDate(delivery.delivery_date)}</td>
            <td>${Number(delivery.quantity_shipped) || 0} pcs</td>
            <td><span class="sj-status ${statusValue}">${statusLabel}</span></td>
            <td>
              <button class="po-detail-button sj-detail" data-id="${Number(delivery.id)}" type="button">Detail</button>
              <button class="po-detail-button sj-print" data-id="${Number(delivery.id)}" type="button">Cetak</button>
            </td>
          </tr>
        `;
      })
      .join("");

    for (const row of tableBody.querySelectorAll("tr[data-delivery-id]")) {
      const delivery = deliveries.find(
        (item) => Number(item.id) === Number(row.dataset.deliveryId),
      );
      row.dataset.search = [
        delivery.delivery_note_number,
        delivery.order_number,
        delivery.po_number,
        delivery.company_name,
      ]
        .join(" ")
        .toLowerCase();
    }

    for (const button of tableBody.querySelectorAll(".sj-detail")) {
      button.addEventListener("click", () => showDetails(button.dataset.id));
    }
    for (const button of tableBody.querySelectorAll(".sj-print")) {
      button.addEventListener("click", () =>
        printReport({ deliveryId: button.dataset.id }),
      );
    }
    applyFilters();
  }

  async function loadDeliveries() {
    try {
      deliveries = await request("/api/admin/deliveries");
      deliveriesLoaded = true;
      renderDeliveries();
    } catch (error) {
      tableBody.innerHTML = `<tr><td colspan="7">${escapeHtml(error.message)}</td></tr>`;
      totalCount.textContent = "-";
      inTransitCount.textContent = "-";
      receivedCount.textContent = "-";
      notify(error.message || "Surat jalan tidak dapat dimuat.");
    }
  }

  async function printReport({ customerName = "", deliveryId = "" } = {}) {
    if (!deliveriesLoaded) {
      notify("Data surat jalan belum tersedia untuk dicetak.");
      return;
    }

    const selectedDeliveries = deliveries.filter((delivery) => {
      if (deliveryId) return Number(delivery.id) === Number(deliveryId);
      return !customerName || delivery.company_name === customerName;
    });
    if (selectedDeliveries.length === 0) {
      notify("Tidak ada surat jalan untuk dicetak.");
      return;
    }

    let deliveryDetails;
    try {
      deliveryDetails = await Promise.all(
        selectedDeliveries.map((delivery) =>
          request(`/api/admin/deliveries/${encodeURIComponent(delivery.id)}`),
        ),
      );
    } catch (error) {
      notify(error.message || "Detail surat jalan tidak dapat dimuat.");
      return;
    }

    const received = deliveryDetails.filter(
      (delivery) => delivery.received_status,
    ).length;
    const inTransit = deliveryDetails.length - received;
    const customerGroups = new Map();
    deliveryDetails.forEach((delivery) => {
      const customerName = delivery.company_name || "Customer tidak diketahui";
      const customerDeliveries = customerGroups.get(customerName) || [];
      customerDeliveries.push(delivery);
      customerGroups.set(customerName, customerDeliveries);
    });

    const rows = customerGroups.size
      ? [...customerGroups.entries()]
          .sort(([customerA], [customerB]) =>
            customerA.localeCompare(customerB, "id"),
          )
          .map(([customerName, customerDeliveries]) => {
            const shipmentRows = customerDeliveries
              .map((delivery, index) => {
                const statusLabel = delivery.received_status
                  ? "Selesai diterima"
                  : "Dalam pengiriman";
                const statusClass = delivery.received_status
                  ? "received"
                  : "in-transit";
                const items = delivery.items.length
                  ? delivery.items
                      .map(
                        (item) =>
                          `${escapeHtml(item.drawer_type_code)} — ${Number(item.quantity_shipped) || 0} pcs (${Number(item.finished_length_mm)} × ${Number(item.finished_width_mm)} × ${Number(item.finished_height_mm)} mm)`,
                      )
                      .join("<br>")
                  : "-";
                const sectionEnd =
                  index === customerDeliveries.length - 1
                    ? " customer-section-end"
                    : "";
                return `
                  <tr class="delivery-summary-row">
                    <td>${escapeHtml(delivery.delivery_note_number)}</td>
                    <td>${escapeHtml(delivery.po_number)}</td>
                    <td>${formatDate(delivery.delivery_date)}</td>
                    <td>${formatDate(delivery.received_date)}</td>
                    <td>${Number(delivery.quantity_shipped) || 0} pcs</td>
                    <td><span class="delivery-status ${statusClass}">${statusLabel}</span></td>
                  </tr>
                  <tr class="delivery-detail-row${sectionEnd}">
                    <td colspan="6">
                      <table class="delivery-details">
                        <thead>
                          <tr>
                            <th>Nomor Kendaraan</th>
                            <th>Pengemudi</th>
                            <th>Nomor QC</th>
                            <th>Rincian Barang</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>${escapeHtml(delivery.truck_plate_number || "-")}</td>
                            <td>${escapeHtml(delivery.driver_name || "-")}</td>
                            <td>${escapeHtml(delivery.inspection_number || "-")}</td>
                            <td>${items}</td>
                          </tr>
                        </tbody>
                      </table>
                    </td>
                  </tr>
                `;
              })
              .join("");

            return `
              <tr class="customer-section-heading">
                <th colspan="6">
                  Customer: ${escapeHtml(customerName)}
                  <span>${customerDeliveries.length} surat jalan</span>
                </th>
              </tr>
              ${shipmentRows}
            `;
          })
          .join("")
      : '<tr><td colspan="6">Belum ada surat jalan.</td></tr>';

    const report = document.getElementById("sjPrintReport");
    const isSingleDelivery = Boolean(deliveryId);
    const reportTitle = isSingleDelivery ? "Surat Jalan" : "Laporan Surat Jalan";
    const reportSubtitle = customerName
      ? `Rekap seluruh surat jalan untuk ${escapeHtml(customerName)}`
      : isSingleDelivery
        ? `Surat Jalan ${escapeHtml(deliveryDetails[0].delivery_note_number)}`
        : "Rekap pengiriman dan penerimaan barang";
    const reportSummary = isSingleDelivery
      ? ""
      : `
        <table class="sj-report-summary">
          <tbody>
            <tr>
              <td><span class="summary-label">Total Surat Jalan</span><strong class="summary-value">${deliveryDetails.length}</strong></td>
              <td><span class="summary-label">Dalam Pengiriman</span><strong class="summary-value">${inTransit}</strong></td>
              <td><span class="summary-label">Selesai Diterima</span><strong class="summary-value">${received}</strong></td>
            </tr>
          </tbody>
        </table>
      `;
    report.innerHTML = `
      <div class="print-report-header">
        <div>
          <p class="report-company">CV. SUMBER ARTHA</p>
          <h1>${reportTitle}</h1>
          <p class="report-subtitle">${reportSubtitle}</p>
        </div>
        <img src="../../assets/favicon.ico" alt="CV. Sumber Artha" />
      </div>
      <p class="sj-report-date">Dicetak ${new Date().toLocaleDateString("id-ID")}</p>
      ${reportSummary}
      <h2>Daftar Surat Jalan</h2>
      <table class="delivery-report-table">
        <thead>
          <tr>
            <th>No. Surat Jalan</th>
            <th>No. PO</th>
            <th>Tanggal Kirim</th>
            <th>Tanggal Diterima</th>
            <th>Jumlah</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
    try {
      await report.querySelector(".print-report-header img").decode();
    } catch {
      notify("Logo perusahaan tidak dapat dimuat untuk dicetak.");
      return;
    }
    window.print();
  }

  async function loadOrders() {
    orders = await request("/api/admin/deliveries/orders");
    orderSelect.innerHTML =
      '<option value="">Pilih PO</option>' +
      orders
        .map((order) => {
          const badgeText = order.is_paid_off
            ? "[LUNAS]"
            : `[BELUM LUNAS — Sisa ${formatRupiah(order.remaining_balance)}]`;
          return `<option value="${Number(order.id)}">${escapeHtml(order.po_number)} — ${escapeHtml(order.company_name)} ${badgeText}</option>`;
        })
        .join("");
    if (orders.length === 0) {
      orderSelect.options[0].textContent = "Tidak ada PO siap kirim";
    }
  }

  function updateQuantityLimit() {
    const selectedItem = selectedOrder?.items.find(
      (item) => Number(item.id) === Number(itemSelect.value),
    );
    if (!selectedItem) {
      quantityInput.max = "";
      quantityInput.value = "1";
      return;
    }
    const remaining = Number(selectedItem.remaining_quantity);
    quantityInput.max = String(remaining);
    quantityInput.value = String(remaining);
  }

  async function loadSelectedOrder() {
    selectedOrder = null;
    customerInput.value = "";
    itemSelect.innerHTML = '<option value="">Pilih item PO</option>';
    saveButton.disabled = true;
    if (paymentBanner) paymentBanner.style.display = "none";

    if (!orderSelect.value) {
      updateQuantityLimit();
      return;
    }

    try {
      selectedOrder = await request(
        `/api/admin/deliveries/orders/${encodeURIComponent(orderSelect.value)}`,
      );
      customerInput.value = selectedOrder.company_name;
      itemSelect.innerHTML =
        '<option value="">Pilih item PO</option>' +
        selectedOrder.items
          .map(
            (item) =>
              `<option value="${Number(item.id)}" data-remaining="${Number(item.remaining_quantity)}">${escapeHtml(item.drawer_type_code)} — sisa ${Number(item.remaining_quantity)}</option>`,
          )
          .join("");
      if (selectedOrder.items.length > 0) {
        itemSelect.value = String(selectedOrder.items[0].id);
      }
      updateQuantityLimit();

      const isPaidOff = Boolean(selectedOrder.is_paid_off);
      if (paymentBanner) {
        paymentBanner.style.display = "block";
        if (isPaidOff) {
          paymentBanner.style.background = "#ecfdf5";
          paymentBanner.style.color = "#065f46";
          paymentBanner.style.border = "1px solid #10b981";
          paymentBanner.textContent = "Status Pembayaran: LUNAS — Surat Jalan siap diterbitkan.";
        } else {
          paymentBanner.style.background = "#fef2f2";
          paymentBanner.style.color = "#991b1b";
          paymentBanner.style.border = "1px solid #ef4444";
          paymentBanner.textContent = `BELUM LUNAS (Sisa tagihan: ${formatRupiah(selectedOrder.remaining_balance)}). Surat Jalan tidak dapat diterbitkan sebelum PO dilunasi oleh Customer.`;
        }
      }

      saveButton.disabled = !isPaidOff || selectedOrder.items.length === 0;
    } catch (error) {
      notify(error.message || "Detail PO tidak dapat dimuat.");
    }
  }

  async function showDetails(id) {
    try {
      const delivery = await request(
        `/api/admin/deliveries/${encodeURIComponent(id)}`,
      );
      const items = delivery.items
        .map(
          (item) => `
            <tr>
              <td>${escapeHtml(item.drawer_type_code)}</td>
              <td>${Number(item.quantity_shipped)} pcs</td>
              <td>${Number(item.finished_length_mm)} × ${Number(item.finished_width_mm)} × ${Number(item.finished_height_mm)} mm</td>
            </tr>
          `,
        )
        .join("");
      document.getElementById("sjDetailBody").innerHTML = `
        <div class="sj-detail-grid">
          <p><strong>No. Surat Jalan</strong><br>${escapeHtml(delivery.delivery_note_number)}</p>
          <p><strong>No. PO</strong><br>${escapeHtml(delivery.po_number)}</p>
          <p><strong>Customer</strong><br>${escapeHtml(delivery.company_name)}</p>
          <p><strong>Tanggal Kirim</strong><br>${formatDate(delivery.delivery_date)}</p>
          <p><strong>Pengemudi</strong><br>${escapeHtml(delivery.driver_name || "-")}</p>
          <p><strong>Nomor Kendaraan</strong><br>${escapeHtml(delivery.truck_plate_number)}</p>
          <p><strong>Status</strong><br>${delivery.received_status ? "Diterima" : "Dalam Pengiriman"}</p>
          <p><strong>QC</strong><br>${escapeHtml(delivery.inspection_number)}</p>
        </div>
        <div class="po-table-wrap">
          <table class="po-table">
            <thead><tr><th>Nama Barang</th><th>Jumlah</th><th>Ukuran</th></tr></thead>
            <tbody>${items}</tbody>
          </table>
        </div>
      `;
      detailModal.classList.remove("hidden");
    } catch (error) {
      notify(error.message || "Detail surat jalan tidak dapat dimuat.");
    }
  }

  async function saveDelivery(event) {
    event.preventDefault();
    if (!form.reportValidity() || !selectedOrder) return;

    const sjNumVal = document.getElementById("sjNumber").value.trim();
    const payload = {
      order_id: Number(selectedOrder.id),
      ...(sjNumVal ? { delivery_note_number: sjNumVal } : {}),
      delivery_date: document.getElementById("sjDate").value,
      truck_plate_number: document.getElementById("sjVehicle").value.trim(),
      driver_name: document.getElementById("sjDriver").value.trim(),
      items: [
        {
          order_item_id: Number(itemSelect.value),
          quantity_shipped: Number(quantityInput.value),
        },
      ],
      rma_replacement: Boolean(selectedOrder.is_rma_replacement),
    };

    saveButton.disabled = true;
    try {
      const result = await request("/api/admin/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      form.reset();
      customerInput.value = "";
      itemSelect.innerHTML = '<option value="">Pilih item PO</option>';
      selectedOrder = null;
      createModal.classList.add("hidden");
      notify(result.message || "Surat jalan berhasil dibuat.");
      await Promise.all([loadDeliveries(), loadOrders()]);
    } catch (error) {
      notify(error.message || "Surat jalan tidak dapat disimpan.");
    } finally {
      saveButton.disabled = false;
    }
  }

  document.getElementById("btnCreateSJ").addEventListener("click", async () => {
    form.reset();
    lastSuggestedSjNumber = "";
    customerInput.value = "";
    selectedOrder = null;
    itemSelect.innerHTML = '<option value="">Pilih item PO</option>';
    saveButton.disabled = true;
    document.getElementById("sjDate").value = new Date()
      .toISOString()
      .slice(0, 10);
    try {
      await loadOrders();
      createModal.classList.remove("hidden");
    } catch (error) {
      notify(error.message || "PO siap kirim tidak dapat dimuat.");
    }
  });
  reportButton.addEventListener("click", () => {
    reportMenu.hidden = !reportMenu.hidden;
    reportButton.setAttribute("aria-expanded", String(!reportMenu.hidden));
    if (!reportMenu.hidden) reportCustomer.focus();
  });
  printCustomerButton.addEventListener("click", async () => {
    if (!reportCustomer.value) {
      reportCustomer.focus();
      notify("Pilih customer untuk mencetak laporan.");
      return;
    }
    reportMenu.hidden = true;
    reportButton.setAttribute("aria-expanded", "false");
    await printReport({ customerName: reportCustomer.value });
  });
  document.addEventListener("click", (event) => {
    if (!reportMenu.contains(event.target) && !reportButton.contains(event.target)) {
      reportMenu.hidden = true;
      reportButton.setAttribute("aria-expanded", "false");
    }
  });

  document.getElementById("sjModalClose").addEventListener("click", () => {
    createModal.classList.add("hidden");
  });
  document.getElementById("sjCancel").addEventListener("click", () => {
    createModal.classList.add("hidden");
  });
  createModal.addEventListener("click", (event) => {
    if (event.target === createModal) createModal.classList.add("hidden");
  });
  document.getElementById("sjDetailClose").addEventListener("click", () => {
    detailModal.classList.add("hidden");
  });
  detailModal.addEventListener("click", (event) => {
    if (event.target === detailModal) detailModal.classList.add("hidden");
  });
  orderSelect.addEventListener("change", loadSelectedOrder);
  itemSelect.addEventListener("change", updateQuantityLimit);
  form.addEventListener("submit", saveDelivery);
  searchInput.addEventListener("input", applyFilters);
  statusFilter.addEventListener("click", () => {
    const currentIndex = statusOptions.findIndex(
      (option) => option.value === status,
    );
    const next = statusOptions[(currentIndex + 1) % statusOptions.length];
    status = next.value;
    statusFilter.textContent = next.label;
    applyFilters();
  });

  loadDeliveries();
});
