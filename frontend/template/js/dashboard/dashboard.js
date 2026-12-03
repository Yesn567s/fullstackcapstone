document.addEventListener("DOMContentLoaded", () => {
  const authStageView = document.getElementById("authStageView");
  const adminDashboardView = document.getElementById("adminDashboardView");
  const btnAdminLogout = document.getElementById("btnAdminLogout");
  const btnMobileLogout = document.getElementById("btnMobileLogout");
  const btnSidebarToggle = document.getElementById("btnSidebarToggle");
  const btnPrintReport = document.getElementById("btnPrintReport");
  const adminSidebar = document.getElementById("adminSidebar");
  const sidebarAdminUser = document.getElementById("sidebarAdminUser");
  const btnPeriodDropdown = document.getElementById("btnPeriodDropdown");
  const periodMenu = document.getElementById("periodMenu");
  const currentPeriodLabel = document.getElementById("currentPeriodLabel");
  const kpiTotalPO = document.getElementById("kpiTotalPO");
  const kpiPOSub = document.getElementById("kpiPOSub");
  const kpiEfisiensi = document.getElementById("kpiEfisiensi");
  const kpiEfisiensiSub = document.getElementById("kpiEfisiensiSub");
  const kpiWaste = document.getElementById("kpiWaste");
  const kpiWasteSub = document.getElementById("kpiWasteSub");
  const kpiPiutang = document.getElementById("kpiPiutang");
  const kpiPiutangSub = document.getElementById("kpiPiutangSub");
  const dashboardOrderNavCount = document.getElementById("dashboardOrderNavCount");
  const dashboardInvoiceNavCount = document.getElementById("dashboardInvoiceNavCount");
  const distYieldVal = document.getElementById("distYieldVal");
  const distYieldBar = document.getElementById("distYieldBar");
  const distOffcutVal = document.getElementById("distOffcutVal");
  const distOffcutBar = document.getElementById("distOffcutBar");
  const distWasteVal = document.getElementById("distWasteVal");
  const distWasteBar = document.getElementById("distWasteBar");
  const chartBarsContainer = document.getElementById("chartBarsContainer");
  const chartAverageYield = document.getElementById("chartAverageYield");
  const invoiceTableBody = document.getElementById("dashboardInvoiceTableBody");

  // 10. Admin Dashboard Routing & UX Interactions (Analitik & Monitoring)
  // ----------------------------------------------------------------------------
  function navigateToAdminDashboard(adminName = "Administrator") {
    document.body.classList.add("view-admin-dashboard");

    if (authStageView) authStageView.classList.add("hidden");
    if (adminDashboardView) adminDashboardView.classList.remove("hidden");
    if (sidebarAdminUser) sidebarAdminUser.textContent = adminName;

    window.location.hash = "#dashboard";
    window.scrollTo({ top: 0, behavior: "smooth" });

    animateDashboardStats();
  }

  async function logoutAdmin() {
    try {
      const response = await fetch(
        `${window.location.protocol}//${window.location.hostname}:4000/api/auth/logout`,
        {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json" },
        },
      );
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Logout tidak berhasil.");
      }

      sessionStorage.removeItem("adminName");
      window.location.href = "../auth/login.html";
    } catch (error) {
      showToast(error.message || "Tidak dapat menghubungi server logout.");
    }
  }

  // Logout Handlers
  if (btnAdminLogout) {
    btnAdminLogout.addEventListener("click", () => {
      logoutAdmin();
    });
  }

  if (btnMobileLogout) {
    btnMobileLogout.addEventListener("click", () => {
      logoutAdmin();
    });
  }

  // Mobile Sidebar Toggle
  if (btnSidebarToggle && adminSidebar) {
    btnSidebarToggle.addEventListener("click", () => {
      adminSidebar.classList.toggle("mobile-open");
    });
  }

  // Sidebar Menu Clicks
  // Sidebar Menu Clicks
  const adminNavItems = document.querySelectorAll(".admin-nav .nav-item");
  adminNavItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      const navTarget = item.dataset.nav;
      const isDashboardPage =
        window.location.pathname.endsWith("dashboard.html");

      if (navTarget === "dashboard") {
        if (!isDashboardPage) {
          // If on another page (e.g. transaksi-po.html), let the link navigate normally to dashboard.html
          return;
        }
        // If already on dashboard.html, handle local SPA view toggle
        e.preventDefault();
        adminNavItems.forEach((navItem) => navItem.classList.remove("active"));
        item.classList.add("active");
        document.getElementById("dashboardView")?.classList.remove("hidden");
        document.getElementById("poView")?.classList.add("hidden");
        window.location.hash = "#dashboard";
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      // For other links pointing to .html pages, let default browser navigation handle it
      const href = item.getAttribute("href");
      if (href && href !== "#" && href.endsWith(".html")) {
        return;
      }

      e.preventDefault();
      const title = item.querySelector(".nav-text")
        ? item.querySelector(".nav-text").textContent
        : navTarget;
      showToast(`Membuka Modul: ${title}...`);
    });
  });

  // Period Selector (Pemilihan Periode via Date Range Picker)
  const periodItems = [];
  const periodData = {};
  let selectedPeriodKey = "custom";
  let dashboardRequestId = 0;

  const toLocalDateStr = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };
  const todayStr = toLocalDateStr(new Date());

  // State default: Hari Ini Saja (belum ada rentang kustom yang di-apply).
  let customRangeState = { start: todayStr, end: todayStr, isCustomApplied: false };

  function getPeriodLabel(periodKey) {
    if (periodKey === "custom" && customRangeState.start && customRangeState.end) {
      if (customRangeState.start === customRangeState.end) {
        return customRangeState.start === todayStr
          ? `Hari Ini (${todayStr})`
          : `Tanggal ${customRangeState.start}`;
      }
      return `${customRangeState.start} s/d ${customRangeState.end}`;
    }

    const now = new Date();
    const monthName = (date) =>
      new Intl.DateTimeFormat("id-ID", {
        month: "short",
        year: "numeric",
      }).format(date);
    const month = now.getMonth();
    if (periodKey === "this-month") return `Bulan Ini (${monthName(now)})`;
    if (periodKey === "last-month") {
      return `Bulan Lalu (${monthName(new Date(now.getFullYear(), month - 1, 1))})`;
    }
    if (periodKey === "this-quarter") {
      const quarter = Math.floor(month / 3);
      const quarterStart = new Date(now.getFullYear(), quarter * 3, 1);
      const quarterEnd = new Date(now.getFullYear(), quarter * 3 + 2, 1);
      return `Kuartal ${quarter + 1} (${monthName(quarterStart)} - ${monthName(quarterEnd)})`;
    }
    if (periodKey === "this-year") return `Tahun Berjalan (${now.getFullYear()})`;
    return `Pemilihan Periode (${customRangeState.start} s/d ${customRangeState.end})`;
  }

  // Nama file PDF dinamis & bersih dari karakter ilegal.
  function getReportPdfFilename() {
    const { start, end } = customRangeState;
    let name;
    if (start === end) {
      name =
        start === todayStr
          ? `Laporan-Dashboard-Admin_Hari-Ini_${todayStr}`
          : `Laporan-Dashboard-Admin_${start}`;
    } else {
      name = `Laporan-Dashboard-Admin_${start}_sd_${end}`;
    }
    return `${name.replace(/[^A-Za-z0-9._-]+/g, "-")}.pdf`;
  }

  function updatePeriodLabels() {
    if (currentPeriodLabel) {
      currentPeriodLabel.textContent = `Periode: ${getPeriodLabel(selectedPeriodKey)}`;
    }
  }

  function formatPercent(value) {
    const number = Number(value);
    return `${Number.isFinite(number) ? number.toLocaleString("id-ID", { maximumFractionDigits: 1 }) : "0"}%`;
  }

  function formatRupiah(value) {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  }

  function setPercentBar(element, value) {
    if (!element) return;
    const percent = Math.max(0, Math.min(100, Number(value) || 0));
    element.style.width = `${percent}%`;
  }

  function renderProductionTrend(trend) {
    if (!chartBarsContainer) return;
    chartBarsContainer.replaceChildren();

    if (!Array.isArray(trend) || !trend.length) {
      chartBarsContainer.textContent = "Belum ada data produksi pada enam bulan terakhir.";
      if (chartAverageYield) chartAverageYield.textContent = "-";
      return;
    }

    const trendAverage =
      trend.reduce((sum, row) => sum + (Number(row.average_yield) || 0), 0) /
      trend.length;
    if (chartAverageYield) {
      chartAverageYield.textContent = formatPercent(trendAverage);
    }

    trend.forEach((row) => {
      const monthDate = new Date(`${row.month}-01T00:00:00`);
      const monthLabel = Number.isNaN(monthDate.getTime())
        ? row.month
        : new Intl.DateTimeFormat("id-ID", { month: "short" }).format(monthDate);
      const yieldRate = Number(row.average_yield) || 0;
      const bar = document.createElement("div");
      bar.className = "bar-col";
      bar.dataset.month = monthLabel;
      bar.dataset.val = formatPercent(yieldRate);
      bar.title = `${monthLabel}: ${formatPercent(yieldRate)}`;

      const valueLabel = document.createElement("span");
      valueLabel.className = "bar-val-label";
      valueLabel.textContent = formatPercent(yieldRate);
      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.height = `${Math.max(0, Math.min(100, yieldRate))}%`;
      track.appendChild(fill);
      const label = document.createElement("span");
      label.className = "bar-month-label";
      label.textContent = monthLabel;

      bar.append(valueLabel, track, label);
      bar.addEventListener("click", () => {
        showToast(`Bulan ${monthLabel}: Efisiensi Bahan ${formatPercent(yieldRate)}`);
      });
      chartBarsContainer.appendChild(bar);
    });
  }

  function renderDashboardInvoices(invoices) {
    if (!invoiceTableBody) return;
    invoiceTableBody.replaceChildren();

    if (!Array.isArray(invoices) || !invoices.length) {
      const row = invoiceTableBody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 6;
      cell.textContent = "Tidak ada tagihan aktif.";
      return;
    }

    const statusLabels = {
      overdue: "Jatuh Tempo",
      partially_paid: "Cicilan",
      unpaid: "Belum Lunas",
    };

    invoices.forEach((invoice) => {
      const row = invoiceTableBody.insertRow();
      const invoiceCell = row.insertCell();
      invoiceCell.className = "cell-invoice";
      invoiceCell.textContent = invoice.invoice_number || "-";

      const customerCell = row.insertCell();
      customerCell.className = "cell-customer";
      customerCell.textContent = invoice.company_name || "-";

      const dueDateCell = row.insertCell();
      dueDateCell.className = "cell-tempo";
      const dueDate = new Date(`${String(invoice.due_date).slice(0, 10)}T00:00:00`);
      dueDateCell.textContent = Number.isNaN(dueDate.getTime())
        ? String(invoice.due_date || "-")
        : new Intl.DateTimeFormat("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(dueDate);

      const amountCell = row.insertCell();
      amountCell.className = "cell-nominal";
      amountCell.textContent = formatRupiah(invoice.remaining_amount);

      const statusCell = row.insertCell();
      statusCell.className = "cell-status";
      const status = document.createElement("span");
      status.className =
        invoice.status === "partially_paid"
          ? "status-text-partial"
          : "status-text-unpaid";
      status.textContent = statusLabels[invoice.status] || invoice.status || "-";
      statusCell.appendChild(status);

      const paymentCell = row.insertCell();
      paymentCell.className = "cell-action";
      const paymentStatus = document.createElement("span");
      paymentStatus.className =
        invoice.status === "overdue" ? "status-text-unpaid" : "status-pill-active";
      paymentStatus.textContent =
        invoice.status === "overdue" ? "Tertunggak" : "Aktif";
      paymentCell.appendChild(paymentStatus);
    });
  }

  function renderDashboardData(data) {
    const kpis = data.kpis;
    const jobCount = Number(kpis.job_count) || 0;
    const yieldRate = Number(kpis.average_yield) || 0;
    const wasteRate = Number(kpis.average_waste) || 0;
    const offcutRate = Number(kpis.offcut_usage_percent) || 0;
    const formattedData = {
      po: `${Number(kpis.total_orders) || 0} PO`,
      poSub: `${Number(kpis.active_orders) || 0} PO masih aktif`,
      efisiensi: formatPercent(yieldRate),
      efisiensiSub: `Dari ${jobCount} cutting job`,
      waste: formatPercent(wasteRate),
      wasteSub: `Dari ${jobCount} cutting job`,
      piutang: formatRupiah(kpis.active_receivables),
      piutangSub: `${Number(kpis.active_invoice_count) || 0} invoice aktif`,
      yield: formatPercent(yieldRate),
      offcut: formatPercent(offcutRate),
      wastePct: formatPercent(wasteRate),
      invoices: Array.isArray(data.invoices)
        ? data.invoices.slice(0, 8).map((invoice) => ({
            invoice_number: invoice.invoice_number,
            company_name: invoice.company_name,
            due_date: invoice.due_date,
            remaining_amount: Number(invoice.remaining_amount) || 0,
            status: invoice.status,
          }))
        : [],
    };
    periodData[selectedPeriodKey] = formattedData;

    if (kpiTotalPO) kpiTotalPO.textContent = formattedData.po;
    if (kpiPOSub) kpiPOSub.textContent = formattedData.poSub;
    if (kpiEfisiensi) kpiEfisiensi.textContent = formattedData.efisiensi;
    if (kpiEfisiensiSub) kpiEfisiensiSub.textContent = formattedData.efisiensiSub;
    if (kpiWaste) kpiWaste.textContent = formattedData.waste;
    if (kpiWasteSub) kpiWasteSub.textContent = formattedData.wasteSub;
    if (kpiPiutang) kpiPiutang.textContent = formattedData.piutang;
    if (kpiPiutangSub) kpiPiutangSub.textContent = formattedData.piutangSub;
    if (dashboardOrderNavCount) {
      dashboardOrderNavCount.textContent = String(
        Number(kpis.all_active_orders) || 0,
      );
    }
    if (dashboardInvoiceNavCount) {
      dashboardInvoiceNavCount.textContent = String(
        Number(kpis.active_invoice_count) || 0,
      );
    }
    if (distYieldVal) distYieldVal.textContent = formattedData.yield;
    if (distOffcutVal) distOffcutVal.textContent = formattedData.offcut;
    if (distWasteVal) distWasteVal.textContent = formattedData.wastePct;
    setPercentBar(distYieldBar, yieldRate);
    setPercentBar(distOffcutBar, offcutRate);
    setPercentBar(distWasteBar, wasteRate);
    renderProductionTrend(data.trend);
    renderDashboardInvoices(data.invoices);
    animateDashboardStats();
  }

  async function loadDashboardData(periodKey) {
    const requestId = ++dashboardRequestId;
    const apiBase = `${window.location.protocol}//${window.location.hostname}:4000`;
    delete periodData[periodKey];
    [
      kpiTotalPO,
      kpiEfisiensi,
      kpiWaste,
      kpiPiutang,
    ].forEach((element) => {
      if (element) element.textContent = "Memuat...";
    });
    [kpiPOSub, kpiEfisiensiSub, kpiWasteSub, kpiPiutangSub].forEach(
      (element) => {
        if (element) element.textContent = "Memuat data...";
      },
    );

    try {
      const params = new URLSearchParams({ period: periodKey });
      if (periodKey === "custom" && customRangeState.start && customRangeState.end) {
        params.set("start_date", customRangeState.start);
        params.set("end_date", customRangeState.end);
      }      const response = await fetch(
        `${apiBase}/api/admin/dashboard?${params.toString()}`,
        {
          credentials: "include",
          headers: { Accept: "application/json" },
        },
      );
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("Server mengembalikan respons dashboard yang tidak valid.");
      }

      if (!response.ok || !result || result.success !== true || !result.data) {
        throw new Error(
          (result && result.message) ||
            `Dashboard gagal dimuat (HTTP ${response.status}).`,
        );
      }
      if (requestId !== dashboardRequestId) return;

      renderDashboardData(result.data);
      showToast(`Data dashboard diperbarui: ${getPeriodLabel(periodKey)}.`);
    } catch (error) {
      if (requestId !== dashboardRequestId) return;
      [
        kpiTotalPO,
        kpiEfisiensi,
        kpiWaste,
        kpiPiutang,
      ].forEach((element) => {
        if (element) element.textContent = "Gagal memuat";
      });
      [kpiPOSub, kpiEfisiensiSub, kpiWasteSub, kpiPiutangSub].forEach(
        (element) => {
          if (element) element.textContent = error.message;
        },
      );
      if (chartBarsContainer) chartBarsContainer.textContent = error.message;
      if (invoiceTableBody) {
        invoiceTableBody.replaceChildren();
        const row = invoiceTableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 6;
        cell.textContent = error.message;
      }
      showToast(error.message || "Tidak dapat memuat data dashboard.");
    }
  }

  updatePeriodLabels();


  function normalizePdfText(value) {
    return String(value)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7e]/g, " ");
  }

  function wrapPdfText(value, maxLength = 82) {
    const words = normalizePdfText(value).split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";

    words.forEach((word) => {
      if (line && line.length + word.length + 1 > maxLength) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    });

    if (line) lines.push(line);
    return lines;
  }

  async function getDashboardLogo() {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 128;
        canvas.height = 128;
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const base64 = canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        resolve(bytes);
      };
      image.onerror = () => resolve(null);
      image.src = "../../assets/favicon.ico";
    });
  }

  function encodeAscii85(bytes) {
    let output = "";
    for (let index = 0; index < bytes.length; index += 4) {
      const remaining = Math.min(4, bytes.length - index);
      let value = 0;
      for (let part = 0; part < remaining; part += 1) {
        value = value * 256 + bytes[index + part];
      }
      for (let part = remaining; part < 4; part += 1) {
        value *= 256;
      }
      if (remaining === 4 && value === 0) {
        output += "z";
      } else {
        const encoded = new Array(5);
        for (let digit = 4; digit >= 0; digit -= 1) {
          encoded[digit] = String.fromCharCode((value % 85) + 33);
          value = Math.floor(value / 85);
        }
        output += encoded.join("").slice(0, remaining + 1);
      }
    }
    return `${output}~>`;
  }

  async function createDashboardReportPdf(periodKey, data) {
    const logoBytes = await getDashboardLogo();
    let streamLines = [];
    const colors = {
      navy: "0.09 0.21 0.36",
      blue: "0.13 0.39 0.64",
      teal: "0.12 0.49 0.58",
      green: "0.12 0.52 0.39",
      amber: "0.83 0.45 0.16",
      ink: "0.12 0.18 0.25",
      muted: "0.38 0.44 0.52",
      line: "0.83 0.86 0.90",
      pale: "0.96 0.97 0.98",
      white: "1 1 1",
    };
    const escapePdfText = (value) =>
      normalizePdfText(value).replace(/[\\()]/g, "\\$&");
    const drawText = (
      x,
      y,
      value,
      size = 10,
      font = "F1",
      color = colors.ink,
    ) => {
      streamLines.push(
        `BT /${font} ${size} Tf ${color} rg ${x} ${y} Td (${escapePdfText(value)}) Tj ET`,
      );
    };
    const fillRect = (x, y, width, height, color) => {
      streamLines.push(`${color} rg ${x} ${y} ${width} ${height} re f`);
    };
    const strokeRect = (x, y, width, height, color, lineWidth = 0.8) => {
      streamLines.push(
        `${color} RG ${lineWidth} w ${x} ${y} ${width} ${height} re S`,
      );
    };
    const drawLine = (x1, y1, x2, y2, color, lineWidth = 0.8) => {
      streamLines.push(
        `${color} RG ${lineWidth} w ${x1} ${y1} m ${x2} ${y2} l S`,
      );
    };
    const formatCellLines = (value, width, fontSize) =>
      wrapPdfText(value, Math.max(12, Math.floor(width / (fontSize * 0.52))));

    drawText(48, 552, "CV. SUMBER ARTHA", 10, "F2", colors.amber);
    drawText(48, 526, "LAPORAN ANALITIK DASHBOARD", 20, "F2", colors.navy);
    drawText(48, 505, `Periode Laporan: ${periodKey}`, 10, "F1", colors.muted);
    drawText(
      48,
      490,
      `Dicetak: ${new Date().toLocaleDateString("id-ID")}`,
      9,
      "F1",
      colors.muted,
    );
    drawLine(48, 478, 794, 478, colors.line, 1.2);

    if (logoBytes) {
      streamLines.push("q");
      streamLines.push("52 0 0 52 742 515 cm");
      streamLines.push("/Im1 Do");
      streamLines.push("Q");
    }

    const kpis = [
      {
        label: "TOTAL PESANAN",
        value: data.po,
        note: data.poSub,
        color: colors.blue,
      },
      {
        label: "YIELD MATERIAL",
        value: data.yield,
        note: data.efisiensiSub,
        color: colors.green,
      },
      {
        label: "WASTE MATERIAL",
        value: data.wastePct,
        note: data.wasteSub,
        color: colors.amber,
      },
      {
        label: "PIUTANG AKTIF",
        value: data.piutang,
        note: data.piutangSub,
        color: colors.teal,
      },
    ];
    const cardX = 48;
    const cardGap = 12;
    const cardWidth = 179;
    const cardY = 399;
    const cardHeight = 64;
    kpis.forEach((kpi, index) => {
      const x = cardX + index * (cardWidth + cardGap);
      fillRect(x, cardY, cardWidth, cardHeight, colors.white);
      strokeRect(x, cardY, cardWidth, cardHeight, colors.line);
      fillRect(x, cardY + cardHeight - 4, cardWidth, 4, kpi.color);
      drawText(x + 10, cardY + 45, kpi.label, 8, "F2", colors.muted);
      drawText(
        x + 10,
        cardY + 26,
        kpi.value,
        String(kpi.value || "").length > 18 ? 10 : 14,
        "F2",
        colors.navy,
      );
      drawText(x + 10, cardY + 9, kpi.note, 7.5, "F1", colors.muted);
    });

    drawText(48, 375, "EFISIENSI DAN PENGGUNAAN MATERIAL", 11, "F2", colors.navy);
    drawText(432, 375, "RINGKASAN KINERJA", 11, "F2", colors.navy);
    strokeRect(48, 145, 366, 212, colors.line);
    strokeRect(432, 145, 366, 212, colors.line);

    const chartX = 164;
    const chartWidth = 186;
    const chartBottom = 190;
    const chartTop = 337;
    [0, 0.5, 1].forEach((fraction) => {
      const x = chartX + chartWidth * fraction;
      drawLine(x, chartBottom + 13, x, chartTop, colors.line, 0.6);
      drawText(
        x - (fraction === 0 ? 0 : 9),
        chartBottom,
        `${Math.round(fraction * 100)}%`,
        7,
        "F1",
        colors.muted,
      );
    });

    const readPercent = (value) => {
      const match = String(value ?? "").replace(",", ".").match(/-?\d+(\.\d+)?/);
      if (!match) return 0;
      return Math.max(0, Math.min(100, Number(match[0])));
    };
    const bars = [
      ["Yield material", data.yield, colors.green],
      ["Penggunaan offcut", data.offcut, colors.blue],
      ["Waste", data.wastePct, colors.amber],
    ];
    bars.forEach(([label, value, color], index) => {
      const y = 319 - index * 43;
      const percent = readPercent(value);
      drawText(58, y + 1, label, 8.5, "F1", colors.ink);
      fillRect(chartX, y - 4, chartWidth, 12, colors.pale);
      fillRect(chartX, y - 4, (chartWidth * percent) / 100, 12, color);
      drawText(chartX + chartWidth + 7, y - 1, value, 8.5, "F2", colors.navy);
    });

    const tableX = 442;
    const tableTop = 350;
    const columnWidths = [112, 90, 144];
    const tableWidth = columnWidths.reduce((sum, width) => sum + width, 0);
    const headerHeight = 26;
    const rowHeight = 34;
    const headers = ["INDIKATOR", "NILAI", "KETERANGAN"];
    fillRect(tableX, tableTop - headerHeight, tableWidth, headerHeight, colors.navy);
    let columnX = tableX;
    headers.forEach((header, index) => {
      drawText(
        columnX + 7,
        tableTop - 17,
        header,
        7.5,
        "F2",
        colors.white,
      );
      columnX += columnWidths[index];
    });
    const tableRows = [
      ["Total PO", data.po, data.poSub],
      ["Yield material", data.yield, data.efisiensiSub],
      ["Waste material", data.wastePct, data.wasteSub],
      ["Piutang aktif", data.piutang, data.piutangSub],
      ["Offcut digunakan", data.offcut, "Proporsi pekerjaan yang memakai offcut"],
    ];
    let rowTop = tableTop - headerHeight;
    tableRows.forEach((row, rowIndex) => {
      const rowBottom = rowTop - rowHeight;
      fillRect(
        tableX,
        rowBottom,
        tableWidth,
        rowHeight,
        rowIndex % 2 === 0 ? colors.white : colors.pale,
      );
      let x = tableX;
      row.forEach((value, cellIndex) => {
        const fontSize = cellIndex === 2 ? 7.5 : 8;
        const lines = formatCellLines(value, columnWidths[cellIndex] - 14, fontSize);
        lines.slice(0, 2).forEach((line, lineIndex) => {
          drawText(
            x + 7,
            rowTop - 14 - lineIndex * 10,
            line,
            fontSize,
            cellIndex === 1 ? "F2" : "F1",
            cellIndex === 1 ? colors.navy : colors.ink,
          );
        });
        x += columnWidths[cellIndex];
      });
      drawLine(tableX, rowBottom, tableX + tableWidth, rowBottom, colors.line, 0.6);
      rowTop = rowBottom;
    });
    let gridX = tableX;
    drawLine(tableX, tableTop, tableX + tableWidth, tableTop, colors.line, 0.8);
    columnWidths.slice(0, -1).forEach((width) => {
      gridX += width;
      drawLine(gridX, tableTop, gridX, rowTop, colors.line, 0.6);
    });
    drawLine(tableX, tableTop - headerHeight, tableX + tableWidth, tableTop - headerHeight, colors.line, 0.6);
    drawLine(tableX, rowTop, tableX, tableTop, colors.line, 0.6);
    drawLine(tableX + tableWidth, rowTop, tableX + tableWidth, tableTop, colors.line, 0.6);

    drawText(
      48,
      111,
      "Grafik menggunakan skala 0-100%. Ringkasan mencakup pesanan, efisiensi material, dan piutang aktif.",
      8,
      "F1",
      colors.muted,
    );
    drawLine(48, 88, 794, 88, colors.line, 0.8);
    drawText(
      48,
      69,
      "CV. SUMBER ARTHA  |  Laporan internal untuk periode terpilih",
      7.5,
      "F1",
      colors.muted,
    );
    drawText(744, 69, "DASHBOARD", 7.5, "F2", colors.muted);

    const pageOneContent = streamLines.join("\n");
    streamLines = [];

    const invoices = Array.isArray(data.invoices) ? data.invoices : [];
    const overdueCount = invoices.filter(
      (invoice) => invoice.status === "overdue",
    ).length;
    const listedReceivables = invoices.reduce(
      (sum, invoice) => sum + (Number(invoice.remaining_amount) || 0),
      0,
    );

    drawText(48, 552, "CV. SUMBER ARTHA", 10, "F2", colors.amber);
    drawText(
      48,
      526,
      "MONITORING JATUH TEMPO TAGIHAN",
      18,
      "F2",
      colors.navy,
    );
    drawText(48, 506, "Term of Payment 90 Hari", 10, "F1", colors.muted);
    drawText(
      48,
      490,
      `Periode Laporan: ${periodKey}`,
      9,
      "F1",
      colors.muted,
    );
    drawLine(48, 478, 794, 478, colors.line, 1.2);
    if (logoBytes) {
      streamLines.push("q");
      streamLines.push("52 0 0 52 742 515 cm");
      streamLines.push("/Im1 Do");
      streamLines.push("Q");
    }

    const invoiceCards = [
      {
        label: "TAGIHAN DITAMPILKAN",
        value: String(invoices.length),
        color: colors.blue,
      },
      {
        label: "SUDAH JATUH TEMPO",
        value: String(overdueCount),
        color: colors.amber,
      },
      {
        label: "SISA TAGIHAN DI DAFTAR",
        value: formatRupiah(listedReceivables),
        color: colors.teal,
      },
    ];
    const invoiceCardWidth = 238;
    const invoiceCardGap = 16;
    const invoiceCardY = 391;
    const invoiceCardHeight = 62;
    invoiceCards.forEach((card, index) => {
      const x = 48 + index * (invoiceCardWidth + invoiceCardGap);
      fillRect(x, invoiceCardY, invoiceCardWidth, invoiceCardHeight, colors.white);
      strokeRect(x, invoiceCardY, invoiceCardWidth, invoiceCardHeight, colors.line);
      fillRect(x, invoiceCardY + invoiceCardHeight - 4, invoiceCardWidth, 4, card.color);
      drawText(x + 11, invoiceCardY + 43, card.label, 8, "F2", colors.muted);
      drawText(
        x + 11,
        invoiceCardY + 19,
        card.value,
        card.value.length > 18 ? 10 : 14,
        "F2",
        colors.navy,
      );
    });

    drawText(
      48,
      365,
      "Tagihan aktif dengan tanggal jatuh tempo terdekat",
      10,
      "F2",
      colors.navy,
    );
    drawText(
      48,
      350,
      "Daftar mengikuti monitoring dashboard (maksimal 8 tagihan).",
      8,
      "F1",
      colors.muted,
    );

    const invoiceTableX = 48;
    const invoiceTableTop = 337;
    const invoiceColumnWidths = [112, 170, 102, 126, 126, 110];
    const invoiceTableWidth = invoiceColumnWidths.reduce(
      (sum, width) => sum + width,
      0,
    );
    const invoiceHeaderHeight = 26;
    const invoiceRowHeight = 29;
    const invoiceHeaders = [
      "NO. INVOICE",
      "CUSTOMER",
      "JATUH TEMPO",
      "SISA TAGIHAN",
      "STATUS TAGIHAN",
      "PEMBAYARAN",
    ];
    fillRect(
      invoiceTableX,
      invoiceTableTop - invoiceHeaderHeight,
      invoiceTableWidth,
      invoiceHeaderHeight,
      colors.navy,
    );
    let invoiceColumnX = invoiceTableX;
    invoiceHeaders.forEach((header, index) => {
      drawText(
        invoiceColumnX + 6,
        invoiceTableTop - 17,
        header,
        7,
        "F2",
        colors.white,
      );
      invoiceColumnX += invoiceColumnWidths[index];
    });

    const invoiceStatusLabels = {
      overdue: "Jatuh Tempo",
      partially_paid: "Cicilan",
      unpaid: "Belum Lunas",
    };
    const invoiceRows = invoices.map((invoice) => {
      const dueDate = new Date(
        `${String(invoice.due_date || "").slice(0, 10)}T00:00:00`,
      );
      const dueDateLabel = Number.isNaN(dueDate.getTime())
        ? String(invoice.due_date || "-")
        : new Intl.DateTimeFormat("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(dueDate);
      return [
        invoice.invoice_number || "-",
        invoice.company_name || "-",
        dueDateLabel,
        formatRupiah(invoice.remaining_amount),
        invoiceStatusLabels[invoice.status] || invoice.status || "-",
        invoice.status === "overdue" ? "Tertunggak" : "Aktif",
      ];
    });

    let invoiceRowTop = invoiceTableTop - invoiceHeaderHeight;
    if (!invoiceRows.length) {
      const rowBottom = invoiceRowTop - invoiceRowHeight;
      fillRect(
        invoiceTableX,
        rowBottom,
        invoiceTableWidth,
        invoiceRowHeight,
        colors.white,
      );
      drawText(
        invoiceTableX + 8,
        invoiceRowTop - 18,
        "Tidak ada tagihan aktif.",
        8,
        "F1",
        colors.muted,
      );
      drawLine(
        invoiceTableX,
        rowBottom,
        invoiceTableX + invoiceTableWidth,
        rowBottom,
        colors.line,
        0.6,
      );
      invoiceRowTop = rowBottom;
    }
    invoiceRows.forEach((row, rowIndex) => {
      const rowBottom = invoiceRowTop - invoiceRowHeight;
      fillRect(
        invoiceTableX,
        rowBottom,
        invoiceTableWidth,
        invoiceRowHeight,
        rowIndex % 2 === 0 ? colors.white : colors.pale,
      );
      let x = invoiceTableX;
      row.forEach((value, cellIndex) => {
        const fontSize = cellIndex === 1 ? 8 : 7.5;
        const lines = formatCellLines(
          value,
          invoiceColumnWidths[cellIndex] - 12,
          fontSize,
        );
        lines.slice(0, 2).forEach((line, lineIndex) => {
          drawText(
            x + 6,
            invoiceRowTop - 13 - lineIndex * 9,
            line,
            fontSize,
            cellIndex === 3 ? "F2" : "F1",
            cellIndex === 3 ? colors.navy : colors.ink,
          );
        });
        x += invoiceColumnWidths[cellIndex];
      });
      drawLine(
        invoiceTableX,
        rowBottom,
        invoiceTableX + invoiceTableWidth,
        rowBottom,
        colors.line,
        0.6,
      );
      invoiceRowTop = rowBottom;
    });
    let invoiceGridX = invoiceTableX;
    drawLine(
      invoiceTableX,
      invoiceTableTop,
      invoiceTableX + invoiceTableWidth,
      invoiceTableTop,
      colors.line,
      0.8,
    );
    invoiceColumnWidths.slice(0, -1).forEach((width) => {
      invoiceGridX += width;
      drawLine(
        invoiceGridX,
        invoiceTableTop,
        invoiceGridX,
        invoiceRowTop,
        colors.line,
        0.6,
      );
    });
    drawLine(
      invoiceTableX,
      invoiceTableTop - invoiceHeaderHeight,
      invoiceTableX + invoiceTableWidth,
      invoiceTableTop - invoiceHeaderHeight,
      colors.line,
      0.6,
    );
    drawLine(
      invoiceTableX,
      invoiceRowTop,
      invoiceTableX,
      invoiceTableTop,
      colors.line,
      0.6,
    );
    drawLine(
      invoiceTableX + invoiceTableWidth,
      invoiceRowTop,
      invoiceTableX + invoiceTableWidth,
      invoiceTableTop,
      colors.line,
      0.6,
    );
    drawLine(48, 61, 794, 61, colors.line, 0.8);
    drawText(
      48,
      42,
      "CV. SUMBER ARTHA  |  Monitoring piutang dan jatuh tempo",
      7.5,
      "F1",
      colors.muted,
    );
    drawText(744, 42, "DASHBOARD", 7.5, "F2", colors.muted);
    const pageTwoContent = streamLines.join("\n");

    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R 7 0 R] /Count 2 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${logoBytes ? " /XObject << /Im1 9 0 R >>" : ""} >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
      `<< /Length ${pageOneContent.length} >>\nstream\n${pageOneContent}\nendstream`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${logoBytes ? " /XObject << /Im1 9 0 R >>" : ""} >> /Contents 8 0 R >>`,
      `<< /Length ${pageTwoContent.length} >>\nstream\n${pageTwoContent}\nendstream`,
    ];
    if (logoBytes) {
      const encodedLogo = encodeAscii85(logoBytes);
      objects.push(
        `<< /Type /XObject /Subtype /Image /Width 128 /Height 128 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCII85Decode /DCTDecode] /Length ${encodedLogo.length} >>\nstream\n${encodedLogo}\nendstream`,
      );
    }

    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object, index) => {
      offsets.push(pdf.length);
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const crossReferenceOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => {
      pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${crossReferenceOffset}\n%%EOF`;
    return new Blob([pdf], { type: "application/pdf" });
  }

  if (btnPrintReport) {
    btnPrintReport.addEventListener("click", async () => {
      // PDF selalu pakai rentang yang sudah di-apply, bukan isi input yang belum diterapkan.
      const appliedStart = customRangeState.start;
      const appliedEnd = customRangeState.end;
      const appliedStartInput = document.getElementById("customStartDate")?.value || "";
      const appliedEndInput = document.getElementById("customEndDate")?.value || "";
      if (
        appliedStartInput &&
        appliedEndInput &&
        (appliedStartInput !== appliedStart || appliedEndInput !== appliedEnd)
      ) {
        showToast(
          "Perubahan tanggal belum diterapkan — laporan menggunakan periode yang sedang aktif di layar. Klik 'Terapkan Periode' untuk memakai tanggal baru.",
        );
      }

      const reportData = periodData[selectedPeriodKey];
      if (!reportData) {
        showToast("Data laporan untuk periode ini tidak tersedia.");
        return;
      }

      const reportFile = await createDashboardReportPdf(
        getPeriodLabel(selectedPeriodKey),
        reportData,
      );
      const downloadUrl = URL.createObjectURL(reportFile);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = getReportPdfFilename();
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      showToast(`Laporan PDF untuk ${getPeriodLabel(selectedPeriodKey)} berhasil diunduh.`);
    });
  }

  if (btnPeriodDropdown && periodMenu) {
    btnPeriodDropdown.addEventListener("click", (e) => {
      e.stopPropagation();
      periodMenu.classList.toggle("hidden");
    });

    document.addEventListener("click", (e) => {
      if (!periodMenu.contains(e.target) && e.target !== btnPeriodDropdown) {
        periodMenu.classList.add("hidden");
      }
    });

    // Pemilihan Periode (Date Range Picker)
    const btnApplyRange = document.getElementById("btnApplyCustomRange");
    const btnTodayRange = document.getElementById("btnTodayRange");
    const customStart = document.getElementById("customStartDate");
    const customEnd = document.getElementById("customEndDate");

    // Isi default kedua input dengan hari ini (state default "Hari Ini Saja").
    if (customStart && !customStart.value) customStart.value = todayStr;
    if (customEnd && !customEnd.value) customEnd.value = todayStr;

    // Klik di dalam panel periode tidak menutup dropdown
    document
      .getElementById("customRangePanel")
      ?.addEventListener("click", (e) => e.stopPropagation());

    function applyPeriod(startVal, endVal) {
      customRangeState = { start: startVal, end: endVal, isCustomApplied: true };
      selectedPeriodKey = "custom";
      if (customStart) customStart.value = startVal;
      if (customEnd) customEnd.value = endVal;
      updatePeriodLabels();
      periodMenu.classList.add("hidden");
      loadDashboardData(selectedPeriodKey);
    }

    btnApplyRange?.addEventListener("click", () => {
      const startVal = customStart?.value || "";
      const endVal = customEnd?.value || "";
      if (!startVal || !endVal) {
        showToast("Pilih tanggal mulai dan tanggal selesai terlebih dahulu.");
        return;
      }
      if (startVal > endVal) {
        showToast("Tanggal mulai tidak boleh setelah tanggal selesai.");
        return;
      }
      applyPeriod(startVal, endVal);
    });

    // Reset 1 klik kembali ke Hari Ini.
    btnTodayRange?.addEventListener("click", () => {
      applyPeriod(todayStr, todayStr);
      showToast(`Periode direset ke Hari Ini (${todayStr}).`);
    });
  }

  // Table Row Click Detail
  if (invoiceTableBody) {
    invoiceTableBody.addEventListener("click", (event) => {
      const row = event.target.closest("tr");
      if (!row || !row.querySelector(".cell-invoice")) return;
      const inv = row.querySelector(".cell-invoice")
        ? row.querySelector(".cell-invoice").textContent
        : "";
      const cust = row.querySelector(".cell-customer")
        ? row.querySelector(".cell-customer").textContent
        : "";
      const nominal = row.querySelector(".cell-nominal")
        ? row.querySelector(".cell-nominal").textContent
        : "";
      showToast(`Invoice ${inv} (${cust}) • ${nominal}`);
    });
  }

  // Chart Animation on Load
  function animateDashboardStats() {
    const bars = document.querySelectorAll(".bar-fill");
    bars.forEach((bar) => {
      const prevH = bar.style.height;
      bar.style.height = "0%";
      setTimeout(() => {
        bar.style.height = prevH;
      }, 80);
    });

    [distYieldBar, distOffcutBar, distWasteBar].forEach((pBar) => {
      if (!pBar) return;
      const prevW = pBar.style.width;
      pBar.style.width = "0%";
      setTimeout(() => {
        pBar.style.width = prevW;
      }, 120);
    });
  }

  loadDashboardData(selectedPeriodKey);

  // Hash-based Routing on Page Load
  function handleInitialRoute() {
    const hash = window.location.hash.toLowerCase();
    if (hash === "#dashboard" || hash === "#admin") {
      navigateToAdminDashboard("admin.artha");
    }
    if (hash === "#transaksi-po") {
      adminNavItems.forEach((navItem) => navItem.classList.remove("active"));
      document
        .querySelector('[data-nav="transaksi-po"]')
        ?.classList.add("active");
      document.getElementById("dashboardView")?.classList.add("hidden");
      document.getElementById("poView")?.classList.remove("hidden");
    }
  }
  handleInitialRoute();
  window.addEventListener("hashchange", handleInitialRoute);

  // Welcome Toast Notification (only if on login view)
  setTimeout(() => {
    if (!document.body.classList.contains("view-admin-dashboard")) {
      showToast("Selamat datang di CV. Sumber Artha");
    }
  }, 400);
});
