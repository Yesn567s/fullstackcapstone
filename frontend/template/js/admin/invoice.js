const API_BASE = `${window.location.protocol}//${window.location.hostname}:4000`;

document.addEventListener("DOMContentLoaded", () => {
  const invoiceTableBody = document.getElementById("invoiceTableBody");
  const invoiceModal = document.getElementById("invoiceModal");
  const createInvoiceModal = document.getElementById("createInvoiceModal");
  const paymentModal = document.getElementById("paymentModal");
  const createInvoiceForm = document.getElementById("createInvoiceForm");
  const paymentForm = document.getElementById("paymentForm");
  const createPO = document.getElementById("createPO");
  const createDate = document.getElementById("createDate");
  const createDue = document.getElementById("createDue");
  const createTerm = document.getElementById("createTerm");
  const paymentDate = document.getElementById("paymentDate");
  const statusFilter = document.getElementById("invoiceStatusFilter");
  const filterButton = document.getElementById("btnPrintInvoice");
  const filterMenu = document.getElementById("invoiceFilterMenu");
  const reportStatusFilter = document.getElementById("invoiceFilterStatus");
  const dateOrderFilter = document.getElementById("invoiceFilterDateOrder");
  const statusOptions = [
    { value: "all", label: "Semua Status" },
    { value: "paid", label: "Lunas" },
    { value: "unpaid", label: "Belum Lunas" },
    { value: "partially_paid", label: "Sebagian" },
  ];
  const statusDetails = {
    unpaid: { label: "Belum Lunas", className: "pending" },
    partially_paid: { label: "Sebagian", className: "partial" },
    paid: { label: "Lunas", className: "" },
    overdue: { label: "Jatuh Tempo", className: "overdue" },
  };

  let invoices = [];
  let invoicesLoaded = false;
  let availableOrders = [];
  let selectedFilter = "all";
  let dateOrder = "desc";
  let activeInvoice = null;
  let lastSuggestedInvoiceNumber = "";

  function notify(message) {
    if (typeof window.showToast === "function") {
      window.showToast(message);
    }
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
      throw new Error("Respons server invoice tidak valid.");
    }

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Permintaan invoice gagal.");
    }
    return result;
  }

  function formatRupiah(value) {
    return `Rp ${Number(value || 0).toLocaleString("id-ID", {
      maximumFractionDigits: 2,
    })}`;
  }

  function formatDate(value) {
    if (!value) return "-";
    const isoDate =
      value instanceof Date
        ? value.toISOString().slice(0, 10)
        : String(value).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
    if (!match) return "-";
    const [, year, month, day] = match;
    const monthNames = [
      "Januari",
      "Februari",
      "Maret",
      "April",
      "Mei",
      "Juni",
      "Juli",
      "Agustus",
      "September",
      "Oktober",
      "November",
      "Desember",
    ];
    const monthIndex = Number(month) - 1;
    return monthIndex >= 0 && monthIndex < monthNames.length
      ? `${Number(day)} ${monthNames[monthIndex]} ${year}`
      : "-";
  }

  function toInputDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function dateAfterDays(dateValue, days) {
    const date = new Date(`${dateValue}T00:00:00`);
    date.setDate(date.getDate() + Number(days));
    return toInputDate(date);
  }

  function statusLabel(status) {
    return statusDetails[status]?.label || status;
  }

  function paymentCategory(invoice) {
    const total = Number(invoice.total_amount) || 0;
    const paid = Number(invoice.paid_amount) || 0;
    if (invoice.status === "paid" || paid >= total) return "paid";
    return paid > 0 ? "partially_paid" : "unpaid";
  }

  function invoiceDateKey(invoice) {
    const value = invoice.invoice_date;
    return value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value || "").slice(0, 10);
  }

  function addCell(row, value) {
    const cell = row.insertCell();
    cell.textContent = value;
    return cell;
  }

  function makeButton(label, className, onClick) {
    const button = document.createElement("button");
    button.className = className;
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function showTableMessage(message) {
    invoiceTableBody.replaceChildren();
    const row = invoiceTableBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 8;
    cell.textContent = message;
  }

  function updateSummary(summary = {}) {
    document.getElementById("activeReceivables").textContent = formatRupiah(
      summary.active_receivables,
    );
    document.getElementById("activeInvoiceCount").textContent =
      `${Number(summary.active_invoice_count || 0)} invoice berjalan`;
    document.getElementById("dueIn30Days").textContent = formatRupiah(
      summary.due_in_30_days,
    );
    document.getElementById("dueInvoiceCount").textContent =
      `${Number(summary.due_invoice_count || 0)} invoice perlu tindak lanjut`;
    document.getElementById("paidThisYear").textContent = formatRupiah(
      summary.paid_this_year,
    );
  }

  function toFileUrl(fileUrl) {
    if (!fileUrl) return "";
    if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
    return `${API_BASE}${fileUrl.startsWith("/") ? "" : "/"}${fileUrl}`;
  }

  async function showInvoiceDetails(invoice) {
    document.getElementById("detailNumber").textContent =
      invoice.invoice_number;
    document.getElementById("detailPO").textContent = invoice.po_number;
    document.getElementById("detailCustomer").textContent =
      invoice.company_name;
    document.getElementById("detailTerm").textContent =
      `TOP ${Number(invoice.top_days) || 90} Hari`;
    document.getElementById("detailDate").textContent = formatDate(
      invoice.invoice_date,
    );
    document.getElementById("detailDue").textContent = formatDate(
      invoice.due_date,
    );
    document.getElementById("detailTotal").textContent = formatRupiah(
      invoice.total_amount,
    );
    document.getElementById("detailPaid").textContent = formatRupiah(
      invoice.paid_amount,
    );
    document.getElementById("detailRemaining").textContent = formatRupiah(
      invoice.remaining_amount,
    );
    document.getElementById("detailStatus").textContent = statusLabel(
      invoice.status,
    );

    const paymentsContainer = document.getElementById("detailPaymentsSection");
    if (paymentsContainer) {
      paymentsContainer.innerHTML =
        '<div style="font-size:0.84rem;color:#64748b;">Memuat riwayat &amp; bukti pembayaran...</div>';
    }
    invoiceModal.classList.remove("hidden");

    if (!paymentsContainer) return;
    try {
      const res = await request(`/api/admin/invoices/${invoice.id}/payments`);
      const payments = Array.isArray(res.data) ? res.data : [];
      if (!payments.length) {
        paymentsContainer.innerHTML =
          '<div style="font-size:0.84rem;color:#64748b;">Belum ada bukti pembayaran yang diunggah untuk invoice ini.</div>';
        return;
      }

      paymentsContainer.replaceChildren();
      const heading = document.createElement("div");
      heading.style.cssText =
        "font-weight:700;font-size:0.88rem;color:#0f172a;margin-bottom:0.5rem;";
      heading.textContent = "Riwayat & Bukti Pelunasan Customer";
      paymentsContainer.appendChild(heading);

      payments.forEach((p) => {
        const card = document.createElement("div");
        card.style.cssText =
          "border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:0.7rem;margin-bottom:0.5rem;font-size:0.83rem;";

        const topRow = document.createElement("div");
        topRow.style.cssText =
          "display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;";
        const titleEl = document.createElement("strong");
        titleEl.textContent = `${p.payment_number} — ${formatRupiah(p.amount_paid)}`;
        const statusEl = document.createElement("span");
        statusEl.style.cssText = `font-weight:700;color:${
          p.verification_status === "verified"
            ? "#059669"
            : p.verification_status === "rejected"
              ? "#dc2626"
              : "#d97706"
        };`;
        statusEl.textContent = String(p.verification_status || "pending").toUpperCase();
        topRow.append(titleEl, statusEl);
        card.appendChild(topRow);

        const metaEl = document.createElement("div");
        metaEl.style.cssText = "color:#475569;margin-top:0.25rem;";
        metaEl.textContent = `Tanggal: ${formatDate(p.payment_date)} | Metode: ${p.payment_method || "-"}${p.notes ? ` | Catatan: ${p.notes}` : ""}`;
        card.appendChild(metaEl);

        if (p.payment_proof_url) {
          const proofWrap = document.createElement("div");
          proofWrap.style.marginTop = "0.4rem";
          const link = document.createElement("a");
          link.href = toFileUrl(p.payment_proof_url);
          link.target = "_blank";
          link.rel = "noopener";
          link.style.cssText = "color:#1d4ed8;font-weight:700;";
          link.textContent = "Lihat Bukti Transfer →";
          proofWrap.appendChild(link);
          card.appendChild(proofWrap);
        }

        if (p.verification_status === "pending") {
          const btnRow = document.createElement("div");
          btnRow.style.cssText = "display:flex;gap:0.5rem;margin-top:0.55rem;";

          const btnVerify = document.createElement("button");
          btnVerify.type = "button";
          btnVerify.textContent = "✓ Verifikasi Pelunasan";
          btnVerify.style.cssText =
            "flex:1;background:#059669;color:#fff;border:none;border-radius:6px;padding:0.45rem 0.6rem;font-weight:700;cursor:pointer;";
          btnVerify.addEventListener("click", async () => {
            btnVerify.disabled = true;
            try {
              const verifyRes = await request(
                `/api/admin/invoices/payments/${p.id}/verify`,
                {
                  method: "PATCH",
                  body: JSON.stringify({ action: "verify", rejection_notes: "" }),
                },
              );
              notify(verifyRes.message || "Bukti pelunasan berhasil diverifikasi.");
              await loadInvoices();
              const updatedInv = invoices.find((item) => item.id === invoice.id) || invoice;
              await showInvoiceDetails(updatedInv);
            } catch (err) {
              btnVerify.disabled = false;
              notify(err.message);
            }
          });

          const btnReject = document.createElement("button");
          btnReject.type = "button";
          btnReject.textContent = "✕ Tolak Bukti";
          btnReject.style.cssText =
            "flex:1;background:#dc2626;color:#fff;border:none;border-radius:6px;padding:0.45rem 0.6rem;font-weight:700;cursor:pointer;";
          btnReject.addEventListener("click", async () => {
            const reason = window.prompt(
              `Masukkan alasan penolakan bukti pelunasan ${p.payment_number}:`,
              "Nominal transfer tidak sesuai atau bukti kurang jelas.",
            );
            if (!reason || !reason.trim()) return;
            btnReject.disabled = true;
            try {
              const rejectRes = await request(
                `/api/admin/invoices/payments/${p.id}/verify`,
                {
                  method: "PATCH",
                  body: JSON.stringify({
                    action: "reject",
                    rejection_notes: reason.trim(),
                  }),
                },
              );
              notify(rejectRes.message || "Bukti pelunasan ditolak.");
              await loadInvoices();
              const updatedInv = invoices.find((item) => item.id === invoice.id) || invoice;
              await showInvoiceDetails(updatedInv);
            } catch (err) {
              btnReject.disabled = false;
              notify(err.message);
            }
          });

          btnRow.append(btnVerify, btnReject);
          card.appendChild(btnRow);
        }

        paymentsContainer.appendChild(card);
      });
    } catch (error) {
      paymentsContainer.innerHTML = `<div style="font-size:0.84rem;color:#dc2626;">Gagal memuat bukti pembayaran: ${error.message}</div>`;
    }
  }

  function openPayment(invoice) {
    activeInvoice = invoice;
    document.getElementById("paymentNumber").value = invoice.invoice_number;
    document.getElementById("paymentCustomer").value = invoice.company_name;
    document.getElementById("paymentRemaining").value = formatRupiah(
      invoice.remaining_amount,
    );
    const amountInput = document.getElementById("paymentAmount");
    amountInput.value = "";
    amountInput.max = String(invoice.remaining_amount);
    paymentDate.value = toInputDate();
    document.getElementById("paymentMethod").value = "";
    document.getElementById("paymentNote").value = "";
    paymentModal.classList.remove("hidden");
  }

  function renderInvoices() {
    invoiceTableBody.replaceChildren();
    if (!invoices.length) {
      showTableMessage("Belum ada data invoice di database.");
      return;
    }

    const searchTerm = document
      .getElementById("invoiceSearch")
      .value.trim()
      .toLocaleLowerCase("id");
    const filteredInvoices = invoices.filter((invoice) => {
      const matchesStatus =
        selectedFilter === "all" || paymentCategory(invoice) === selectedFilter;
      const searchableText = [
        invoice.invoice_number,
        invoice.order_number,
        invoice.po_number,
        invoice.company_name,
      ]
        .join(" ")
        .toLocaleLowerCase("id");
      return matchesStatus && searchableText.includes(searchTerm);
    }).sort((invoiceA, invoiceB) => {
      const dateComparison = invoiceDateKey(invoiceA).localeCompare(
        invoiceDateKey(invoiceB),
      );
      const idComparison = Number(invoiceA.id) - Number(invoiceB.id);
      const direction = dateOrder === "asc" ? 1 : -1;
      return direction * (dateComparison || idComparison);
    });

    if (!filteredInvoices.length) {
      showTableMessage("Tidak ada invoice yang cocok dengan pencarian.");
      return;
    }

    filteredInvoices.forEach((invoice) => {
      const row = invoiceTableBody.insertRow();
      row.dataset.status = invoice.status;
      addCell(row, invoice.invoice_number);
      addCell(row, invoice.po_number);
      addCell(row, invoice.company_name);
      addCell(row, formatDate(invoice.invoice_date));
      addCell(row, formatDate(invoice.due_date));
      addCell(row, formatRupiah(invoice.total_amount));

      const status = statusDetails[invoice.status] || {
        label: invoice.status,
        className: "",
      };
      const statusCell = row.insertCell();
      const badge = document.createElement("span");
      badge.className = `invoice-status ${status.className}`.trim();
      badge.textContent = status.label;
      statusCell.appendChild(badge);

      const pendingCount = Number(invoice.pending_payment_count || 0);
      const detailLabel =
        pendingCount > 0 ? `Detail (${pendingCount} Pending)` : "Detail";
      const actionsCell = row.insertCell();
      actionsCell.appendChild(
        makeButton(detailLabel, "invoice-action-button invoice-detail", () =>
          showInvoiceDetails(invoice),
        ),
      );
      actionsCell.append(" ");
      actionsCell.appendChild(
        makeButton("Cetak", "invoice-action-button invoice-print", () =>
          printInvoice(invoice),
        ),
      );
      if (invoice.status !== "paid") {
        actionsCell.append(" ");
        actionsCell.appendChild(
          makeButton("Bayar", "invoice-action-button primary", () =>
            openPayment(invoice),
          ),
        );
      }
    });
  }

  async function loadInvoices() {
    const result = await request("/api/admin/invoices");
    invoices = result.data;
    invoicesLoaded = true;
    updateSummary(result.summary);
    renderInvoices();
  }

  async function printInvoice(invoice) {
    if (!invoicesLoaded) {
      notify("Data invoice belum tersedia untuk dicetak.");
      return;
    }

    let order;
    try {
      const result = await request(
        `/api/admin/orders/${encodeURIComponent(invoice.order_id)}`,
      );
      order = result.data;
    } catch (error) {
      notify(`Detail PO untuk invoice tidak dapat dimuat: ${error.message}`);
      return;
    }

    const report = document.getElementById("invoicePrintReport");
    report.replaceChildren();

    const addText = (parent, tag, className, value) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      element.textContent = String(value ?? "-");
      parent.appendChild(element);
      return element;
    };
    const paper = addText(report, "div", "invoice-paper", "");

    const banner = document.createElement("header");
    banner.className = "invoice-print-banner";
    const brand = document.createElement("div");
    brand.className = "invoice-print-brand";
    const logo = document.createElement("img");
    logo.src = "../../assets/favicon.ico";
    logo.alt = "Logo CV. Sumber Artha";
    brand.appendChild(logo);
    addText(brand, "h1", "", "INVOICE");
    banner.appendChild(brand);
    addText(banner, "p", "invoice-print-number", `NO: ${invoice.invoice_number}`);
    paper.appendChild(banner);

    const parties = document.createElement("section");
    parties.className = "invoice-parties";
    const billTo = document.createElement("div");
    billTo.className = "invoice-party";
    addText(billTo, "h2", "", "Bill To:");
    addText(billTo, "p", "", invoice.company_name);
    if (order.contact_person) addText(billTo, "p", "", order.contact_person);
    if (order.phone) addText(billTo, "p", "", order.phone);
    if (order.email) addText(billTo, "p", "", order.email);

    const from = document.createElement("div");
    from.className = "invoice-party from";
    addText(from, "h2", "", "From:");
    addText(from, "p", "", "CV. SUMBER ARTHA");
    addText(from, "p", "", `No. PO: ${invoice.po_number}`);
    addText(from, "p", "", `No. Order: ${invoice.order_number}`);
    parties.append(billTo, from);
    paper.appendChild(parties);

    const meta = document.createElement("section");
    meta.className = "invoice-meta";
    addText(meta, "p", "", `Tanggal: ${formatDate(invoice.invoice_date)}`);
    addText(meta, "p", "", `Jatuh Tempo: ${formatDate(invoice.due_date)}`);
    addText(meta, "p", "", `Termin: TOP ${Number(invoice.top_days) || 90} Hari`);
    paper.appendChild(meta);

    const itemTable = document.createElement("table");
    itemTable.className = "invoice-items";
    const itemHead = itemTable.createTHead().insertRow();
    ["Description", "Qty", "Price", "Total"].forEach((label) => {
      const cell = document.createElement("th");
      cell.textContent = label;
      itemHead.appendChild(cell);
    });
    const itemBody = itemTable.createTBody();
    const orderItems = Array.isArray(order.items) ? order.items : [];
    const itemizedTotal = orderItems.reduce(
      (sum, item) =>
        sum +
        (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
      0,
    );
    const items =
      orderItems.length > 0 &&
      Math.abs(itemizedTotal - (Number(invoice.total_amount) || 0)) < 0.01
        ? orderItems
        : [null];
    (items.length ? items : [null]).forEach((item) => {
      const row = itemBody.insertRow();
      const descriptionCell = row.insertCell();
      const description = item
        ? item.drawer_type_code
        : `Tagihan Invoice ${invoice.invoice_number} — PO ${invoice.po_number}`;
      descriptionCell.textContent = String(description || "-");
      if (item) {
        const dimensions = [
          item.finished_length_mm,
          item.finished_width_mm,
          item.finished_height_mm,
        ]
          .map((dimension) => Number(dimension) || 0)
          .join(" × ");
        addText(descriptionCell, "span", "item-dimensions", `${dimensions} mm`);
      }
      const quantity = item ? Number(item.quantity) || 0 : 1;
      const unitPrice = item
        ? Number(item.unit_price) || 0
        : Number(invoice.total_amount) || 0;
      addCell(row, String(quantity));
      addCell(row, formatRupiah(unitPrice));
      addCell(row, formatRupiah(quantity * unitPrice));
    });

    const totalRow = itemTable.createTFoot().insertRow();
    const totalLabel = document.createElement("td");
    totalLabel.colSpan = 3;
    totalLabel.textContent = "Total";
    totalRow.appendChild(totalLabel);
    addCell(totalRow, formatRupiah(invoice.total_amount));
    paper.appendChild(itemTable);

    const note = document.createElement("section");
    note.className = "invoice-note";
    addText(note, "h2", "", "Note:");
    addText(note, "p", "", `No. PO: ${invoice.po_number}`);
    addText(note, "p", "", `Jatuh tempo: ${formatDate(invoice.due_date)}`);
    paper.appendChild(note);

    const footer = document.createElement("footer");
    footer.className = "invoice-footer";
    const payment = document.createElement("section");
    payment.className = "invoice-payment";
    addText(payment, "h2", "", "Payment Information:");
    addText(payment, "p", "", `Total Tagihan: ${formatRupiah(invoice.total_amount)}`);
    addText(payment, "p", "invoice-paid", `Sudah Dibayar: ${formatRupiah(invoice.paid_amount)}`);
    addText(payment, "p", "invoice-remaining", `Sisa Tagihan: ${formatRupiah(invoice.remaining_amount)}`);
    footer.append(payment);
    addText(footer, "p", "invoice-thanks", "Thank You!");
    paper.appendChild(footer);

    try {
      await logo.decode();
    } catch {
      notify("Logo perusahaan tidak dapat dimuat untuk dicetak.");
    }
    window.print();
  }

  async function loadAvailableOrders() {
    const result = await request("/api/admin/invoices/orders");
    availableOrders = result.data;
    while (createPO.options.length > 1) createPO.remove(1);

    availableOrders.forEach((order) => {
      const option = document.createElement("option");
      option.value = String(order.id);
      option.textContent = `${order.po_number} - ${order.company_name}`;
      createPO.appendChild(option);
    });
    document.getElementById("createInvoiceSave").disabled =
      availableOrders.length === 0;
  }

  function updateInvoiceDueDate() {
    if (createDate.value && createTerm.value) {
      createDue.value = dateAfterDays(createDate.value, createTerm.value);
      createDue.min = createDate.value;
    }
  }

  function closeCreateInvoice() {
    createInvoiceModal.classList.add("hidden");
  }

  function closePayment() {
    paymentModal.classList.add("hidden");
    activeInvoice = null;
  }

  async function refreshAfterMutation(actionMessage) {
    notify(actionMessage);
    try {
      await loadInvoices();
    } catch (error) {
      notify(
        `Perubahan tersimpan, tetapi daftar invoice gagal diperbarui: ${error.message}`,
      );
    }
  }

  document
    .getElementById("invoiceModalClose")
    .addEventListener("click", () => invoiceModal.classList.add("hidden"));
  invoiceModal.addEventListener("click", (event) => {
    if (event.target === invoiceModal) invoiceModal.classList.add("hidden");
  });

  document
    .getElementById("btnCreateInvoice")
    .addEventListener("click", async () => {
      createInvoiceForm.reset();
      lastSuggestedInvoiceNumber = "";
      document.getElementById("createInvoiceSave").disabled = false;
      createDate.value = toInputDate();
      createTerm.value = "90";
      updateInvoiceDueDate();
      createInvoiceModal.classList.remove("hidden");
      try {
        await loadAvailableOrders();
      } catch (error) {
        notify(error.message);
      }
    });
  document
    .getElementById("createInvoiceClose")
    .addEventListener("click", closeCreateInvoice);
  document
    .getElementById("createInvoiceCancel")
    .addEventListener("click", closeCreateInvoice);
  createInvoiceModal.addEventListener("click", (event) => {
    if (event.target === createInvoiceModal) closeCreateInvoice();
  });

  createPO.addEventListener("change", () => {
    const order = availableOrders.find(
      (item) => String(item.id) === createPO.value,
    );
    document.getElementById("createCustomer").value = order?.company_name || "";
    document.getElementById("createAmount").value = order
      ? Number(order.total_order_value) || ""
      : "";
    if (order && ["30", "60", "90"].includes(String(order.top_days))) {
      createTerm.value = String(order.top_days);
      updateInvoiceDueDate();
    }
  });
  createDate.addEventListener("change", updateInvoiceDueDate);
  createTerm.addEventListener("change", updateInvoiceDueDate);

  document
    .getElementById("createInvoiceSave")
    .addEventListener("click", async (event) => {
      if (!createInvoiceForm.reportValidity()) return;

      const button = event.currentTarget;
      button.disabled = true;
      const invNumVal = document.getElementById("createNumber").value.trim();
      try {
        const result = await request("/api/admin/invoices", {
          method: "POST",
          body: JSON.stringify({
            ...(invNumVal ? { invoice_number: invNumVal } : {}),
            order_id: Number(createPO.value),
            total_amount: Number(document.getElementById("createAmount").value),
            invoice_date: createDate.value,
            due_date: createDue.value,
          }),
        });
        closeCreateInvoice();
        await refreshAfterMutation(result.message);
      } catch (error) {
        notify(error.message);
      } finally {
        button.disabled = false;
      }
    });

  document
    .getElementById("paymentClose")
    .addEventListener("click", closePayment);
  document
    .getElementById("paymentCancel")
    .addEventListener("click", closePayment);
  paymentModal.addEventListener("click", (event) => {
    if (event.target === paymentModal) closePayment();
  });
  document
    .getElementById("paymentSave")
    .addEventListener("click", async (event) => {
      if (!paymentForm.reportValidity() || !activeInvoice) return;

      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await request(
          `/api/admin/invoices/${activeInvoice.id}/payments`,
          {
            method: "POST",
            body: JSON.stringify({
              amount_paid: Number(
                document.getElementById("paymentAmount").value,
              ),
              payment_date: paymentDate.value,
              payment_method: document.getElementById("paymentMethod").value,
              notes: document.getElementById("paymentNote").value.trim(),
            }),
          },
        );
        closePayment();
        await refreshAfterMutation(result.message);
      } catch (error) {
        notify(error.message);
      } finally {
        button.disabled = false;
      }
    });

  document
    .getElementById("invoiceSearch")
    .addEventListener("input", renderInvoices);
  filterButton.addEventListener("click", () => {
    filterMenu.hidden = !filterMenu.hidden;
    filterButton.setAttribute("aria-expanded", String(!filterMenu.hidden));
    if (!filterMenu.hidden) reportStatusFilter.focus();
  });
  reportStatusFilter.addEventListener("change", () => {
    selectedFilter = reportStatusFilter.value;
    statusFilter.textContent =
      statusOptions.find((option) => option.value === selectedFilter)?.label ||
      statusOptions[0].label;
    renderInvoices();
  });
  dateOrderFilter.addEventListener("change", () => {
    dateOrder = dateOrderFilter.value;
    renderInvoices();
  });
  document.addEventListener("click", (event) => {
    if (!filterMenu.contains(event.target) && !filterButton.contains(event.target)) {
      filterMenu.hidden = true;
      filterButton.setAttribute("aria-expanded", "false");
    }
  });
  statusFilter.addEventListener("click", () => {
    const currentIndex = statusOptions.findIndex(
      (option) => option.value === selectedFilter,
    );
    const nextOption = statusOptions[(currentIndex + 1) % statusOptions.length];
    selectedFilter = nextOption.value;
    reportStatusFilter.value = selectedFilter;
    statusFilter.textContent = nextOption.label;
    renderInvoices();
  });

  loadInvoices().catch((error) => {
    showTableMessage(`Data invoice gagal dimuat: ${error.message}`);
    notify(error.message);
  });
});
