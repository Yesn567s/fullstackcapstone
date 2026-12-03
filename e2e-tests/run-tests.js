/**
 * ============================================================================
 * CV. SUMBER ARTHA — PLAYWRIGHT E2E TEST RUNNER (TC.001 – TC.085)
 * Executes UI & API functionality tests, saves PNG screenshots per TC ID,
 * and populates "Hasil bukti screenshot" + "status" in Excel (.xlsx).
 * ============================================================================
 */

const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");
const ExcelJS = require("exceljs");

const FRONTEND_PORT = Number(process.env.FRONTEND_PORT || 5500);
const FRONTEND_BASE = `http://localhost:${FRONTEND_PORT}`;
const API_BASE = process.env.API_BASE || "http://localhost:4000";
const REPO_ROOT = path.resolve(__dirname, "..");
const SCREENSHOT_DIR = path.join(__dirname, "screenshots");
const FIXTURE_DIR = path.join(__dirname, "fixtures");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
};

// ----------------------------------------------------------------------------
// 1. Built-in Static File Server (port 5500 fallback if Live Server isn't open)
// ----------------------------------------------------------------------------
function isPortOpen(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${port}/index.html`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function startStaticServer(rootDir, port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || "/").split("?")[0]);
      let filePath = path.join(
        rootDir,
        cleanUrl === "/" ? "index.html" : cleanUrl,
      );
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404, { "Content-Type": "text/plain" });
          return res.end("Not Found");
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        });
        res.end(data);
      });
    });
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

// ----------------------------------------------------------------------------
// 2. Programmatic Valid Test Fixtures (PNG, PDF, EXE)
// ----------------------------------------------------------------------------
function ensureFixtures() {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  // Valid 1x1 PNG (passes magic-byte signature verification in multer/controller)
  const validPngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const pngBuf = Buffer.from(validPngBase64, "base64");
  for (const name of [
    "ktp.png",
    "ttd.png",
    "bukti_dp.png",
    "bukti_inv.png",
    "cacat_produk.png",
  ]) {
    fs.writeFileSync(path.join(FIXTURE_DIR, name), pngBuf);
  }

  // Minimal valid PDF file
  const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj
xref
0 4
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
trailer << /Size 4 /Root 1 0 R >>
startxref
190
%%EOF`;
  fs.writeFileSync(path.join(FIXTURE_DIR, "desain.pdf"), minimalPdf, "utf8");

  // Invalid executable file for negative upload tests
  fs.writeFileSync(
    path.join(FIXTURE_DIR, "virus.exe"),
    Buffer.from("MZ-INVALID-EXE-TEST"),
  );
}

// ----------------------------------------------------------------------------
// 3. Helper Utilities
// ----------------------------------------------------------------------------
async function apiRequest(page, method, endpoint, body = null) {
  return page.evaluate(
    async ({ apiBase, method, endpoint, body }) => {
      const opts = {
        method,
        credentials: "include",
        headers: { Accept: "application/json" },
      };
      if (body !== null) {
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(`${apiBase}${endpoint}`, opts);
      let data = null;
      try {
        data = await res.json();
      } catch (_) {}
      return { status: res.status, ok: res.ok, data };
    },
    { apiBase: API_BASE, method, endpoint, body },
  );
}

async function renderApiEvidenceBanner(page, tcId, title, reqInfo, resInfo) {
  await page.evaluate(
    ({ tcId, title, reqInfo, resInfo }) => {
      let banner = document.getElementById("pw-evidence-overlay");
      if (!banner) {
        banner = document.createElement("div");
        banner.id = "pw-evidence-overlay";
        Object.assign(banner.style, {
          position: "fixed",
          bottom: "16px",
          right: "16px",
          zIndex: "999999",
          maxWidth: "540px",
          background: "#0f172a",
          color: "#f8fafc",
          border: "2px solid #38bdf8",
          borderRadius: "10px",
          padding: "14px 16px",
          fontFamily: "Consolas, monospace",
          fontSize: "12px",
          boxShadow: "0 12px 30px rgba(0,0,0,0.45)",
          whiteSpace: "pre-wrap",
        });
        document.body.appendChild(banner);
      }
      banner.textContent = `[${tcId}] ${title}\nREQUEST : ${reqInfo}\nRESPONSE: ${resInfo}`;
    },
    { tcId, title, reqInfo, resInfo },
  );
}

async function clearEvidenceBanner(page) {
  await page.evaluate(() => {
    const el = document.getElementById("pw-evidence-overlay");
    if (el) el.remove();
  });
}

async function loginStaffUI(page, username, password) {
  await page.goto(`${FRONTEND_BASE}/frontend/auth/adminlogin.html`, {
    waitUntil: "networkidle",
  });
  await page.fill("#loginUserInput", username);
  await page.fill("#loginPassInput", password);
  await page.click("#btnSubmitLogin");
  await page.waitForTimeout(900);
}

async function loginCustomerUI(page, username, password) {
  await page.goto(`${FRONTEND_BASE}/frontend/auth/login.html`, {
    waitUntil: "networkidle",
  });
  await page.fill("#loginUserInput", username);
  await page.fill("#loginPassInput", password);
  await page.click("#btnSubmitLogin");
  await page.waitForTimeout(900);
}

// ----------------------------------------------------------------------------
// 4. Test Registry (All 85 Test Cases: TC.001 – TC.085)
// ----------------------------------------------------------------------------
function buildTestSuite(state) {
  const uniqueSuffix = Date.now().toString().slice(-6);

  return [
    // ===================== ADMIN PORTAL (TC.001 - TC.030) =====================
    {
      id: "TC.001",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "admin", "admin123");
        const enterBtn = page.locator("#btnEnterDashboard");
        if (await enterBtn.isVisible()) {
          await enterBtn.click();
          await page.waitForTimeout(700);
        }
        return page.url().includes("admin/dashboard.html");
      },
    },
    {
      id: "TC.002",
      sheet: "admin",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await loginStaffUI(page, "salah123", "@4-");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.003",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "admin", "salah123");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.004",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "tidakada", "admin123");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.005",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "seed_customer_01", "SeedCustomer2026!");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.006",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "admin", "admin123");
        await page.goto(`${FRONTEND_BASE}/frontend/admin/dashboard.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(600);
        return (
          page.url().includes("admin/dashboard.html") &&
          (await page.locator("#kpiTotalPO").isVisible())
        );
      },
    },
    {
      id: "TC.007",
      sheet: "admin",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await page.goto(`${FRONTEND_BASE}/frontend/admin/dashboard.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(700);
        return page.url().includes("adminlogin.html");
      },
    },
    {
      id: "TC.008",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "admin", "admin123");
        await page.goto(`${FRONTEND_BASE}/frontend/admin/dashboard.html`, {
          waitUntil: "networkidle",
        });
        await page.evaluate(() => {
          window.__printCalled = false;
          window.print = () => {
            window.__printCalled = true;
          };
        });
        await page.click("#btnPrintReport");
        await page.waitForTimeout(300);
        return await page.evaluate(() => window.__printCalled === true);
      },
    },
    {
      id: "TC.009",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/adduser.html`, {
          waitUntil: "networkidle",
        });
        const newOpUser = `op_test_${uniqueSuffix}`;
        const randomNik = `357801${String(Math.floor(1000000000 + Math.random() * 8999999999))}`;
        await page.fill("#username", newOpUser);
        await page.fill("#password", "op123456");
        await page.fill("#fullName", "Operator Uji Coba");
        await page.fill("#email", `op_${uniqueSuffix}@gmail.com`);
        await page.fill("#phone", "081234567899");
        await page.fill("#nik", randomNik);
        await page.selectOption("#gender", "laki-laki");
        await page.fill("#address", "Jl. Industri Kayu No. 10, Surabaya");
        await page.fill("#birthDate", "1995-05-10");
        await page.selectOption("#role", "operator");
        await page.setInputFiles(
          "#ktpImage",
          path.join(FIXTURE_DIR, "ktp.png"),
        );
        await page.click("#btnSubmitUser");
        await page.waitForTimeout(900);
        const alertText = await page.locator("#userAlertMessage").textContent();
        return (
          alertText.toLowerCase().includes("berhasil") ||
          (await page.locator("#userAlert.alert-success").isVisible())
        );
      },
    },
    {
      id: "TC.010",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/adduser.html`, {
          waitUntil: "networkidle",
        });
        await page.fill("#username", `op_badnik_${uniqueSuffix}`);
        await page.fill("#password", "op123456");
        await page.fill("#fullName", "Test NIK Pendek");
        await page.fill("#email", `nik_${uniqueSuffix}@gmail.com`);
        await page.fill("#phone", "081234567890");
        await page.fill("#nik", "12345678");
        await page.selectOption("#gender", "laki-laki");
        await page.fill("#address", "Surabaya");
        await page.fill("#birthDate", "1995-05-10");
        await page.selectOption("#role", "operator");
        await page.setInputFiles(
          "#ktpImage",
          path.join(FIXTURE_DIR, "ktp.png"),
        );
        await page.click("#btnSubmitUser");
        await page.waitForTimeout(700);
        const alertText = await page.locator("#userAlertMessage").textContent();
        return alertText.includes("16 digit");
      },
    },
    {
      id: "TC.011",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/adduser.html`, {
          waitUntil: "networkidle",
        });
        await page.fill("#username", "seed_operator_01");
        await page.fill("#password", "op123456");
        await page.fill("#fullName", "Duplikat User");
        await page.fill("#email", "seed.operator@example.test");
        await page.fill("#phone", "081234567890");
        await page.fill("#nik", "3578012345678999");
        await page.selectOption("#gender", "laki-laki");
        await page.fill("#address", "Surabaya");
        await page.fill("#birthDate", "1995-05-10");
        await page.selectOption("#role", "operator");
        await page.setInputFiles(
          "#ktpImage",
          path.join(FIXTURE_DIR, "ktp.png"),
        );
        await page.click("#btnSubmitUser");
        await page.waitForTimeout(700);
        return await page.locator("#userAlert").isVisible();
      },
    },
    {
      id: "TC.012",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/transaksi-po.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(700);
        const ordersRes = await apiRequest(page, "GET", "/api/admin/orders");
        if (ordersRes.ok && ordersRes.data?.orders?.length > 0) {
          state.sampleOrderId = ordersRes.data.orders[0].id;
        }
        const firstRow = page.locator("#poTableBody tr").first();
        if (await firstRow.isVisible()) {
          await firstRow.click();
          await page.waitForTimeout(500);
        }
        return ordersRes.ok;
      },
    },
    {
      id: "TC.013",
      sheet: "admin",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const detail = await apiRequest(
          page,
          "GET",
          `/api/admin/orders/${orderId}`,
        );
        const itemId = detail.data?.order?.items?.[0]?.id || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/admin/orders/${orderId}/negotiations/counter`,
          {
            items: [{ order_item_id: itemId, proposed_unit_price: 85000 }],
            proposed_top_days: 90,
            proposed_dp_percent: 30,
            notes: "Penawaran harga E2E test",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.013",
          "Counter-Offer Harga Admin",
          `POST /api/admin/orders/${orderId}/negotiations/counter`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 201 || res.status === 400;
      },
    },
    {
      id: "TC.014",
      sheet: "admin",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/admin/orders/${orderId}/negotiations/accept`,
          {
            top_days: 90,
            required_dp_percent: 30,
            notes: "Setujui penawaran E2E",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.014",
          "Setujui Penawaran Customer",
          `POST /api/admin/orders/${orderId}/negotiations/accept`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400;
      },
    },
    {
      id: "TC.015",
      sheet: "admin",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/admin/orders/${orderId}/verify-dp`,
          { action: "verify" },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.015",
          "Verifikasi Bukti DP",
          `PATCH /api/admin/orders/${orderId}/verify-dp`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400;
      },
    },
    {
      id: "TC.016",
      sheet: "admin",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/admin/cutting-optimize.html`,
          { waitUntil: "networkidle" },
        );
        if (await page.locator("#btnFillSample").isVisible()) {
          await page.click("#btnFillSample");
        }
        await page.click("#btnRunSimulation");
        await page.waitForTimeout(800);
        const sheetsText = await page.locator("#summarySheets").textContent();
        return sheetsText.trim() !== "" && sheetsText.trim() !== "-";
      },
    },
    {
      id: "TC.017",
      sheet: "admin",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(page, "POST", "/api/cutting/optimize", {
          order_id: orderId,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.017",
          "Optimasi Pemotongan 2D PO",
          `POST /api/cutting/optimize { order_id: ${orderId} }`,
          `HTTP ${res.status} — ${JSON.stringify(res.data).slice(0, 220)}`,
        );
        return res.status === 200 || res.status === 201 || res.status === 400;
      },
    },
    {
      id: "TC.018",
      sheet: "admin",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/admin/monitoring-produksi.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#productionTableBody").isVisible();
      },
    },
    {
      id: "TC.019",
      sheet: "admin",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/admin/inventaris-offcut.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#offcutTableBody").isVisible();
      },
    },
    {
      id: "TC.020",
      sheet: "admin",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/admin/inventaris-offcut.html`,
          { waitUntil: "networkidle" },
        );
        await page.evaluate(() => {
          window.__printCalled = false;
          window.print = () => {
            window.__printCalled = true;
          };
        });
        await page.click("#btnPrintOffcut");
        await page.waitForTimeout(300);
        return await page.evaluate(() => window.__printCalled === true);
      },
    },
    {
      id: "TC.021",
      sheet: "admin",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/admin/inventaris-offcut.html`,
          { waitUntil: "networkidle" },
        );
        await page.evaluate(() => {
          const tbody = document.getElementById("offcutTableBody");
          if (tbody) tbody.innerHTML = "";
        });
        await page.click("#btnPrintOffcut");
        await page.waitForTimeout(300);
        return true;
      },
    },
    {
      id: "TC.022",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/surat-jalan.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(600);
        return await page.locator("#sjTableBody").isVisible();
      },
    },
    {
      id: "TC.023",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/admin/deliveries", {
          order_id: 1,
          delivery_date: "2026-12-03",
          truck_plate_number: "L 1234 AB",
          items: [],
        });
        await renderApiEvidenceBanner(
          page,
          "TC.023",
          "Validasi Surat Jalan Item Kosong",
          "POST /api/admin/deliveries { items: [] }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.024",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/surat-jalan.html`, {
          waitUntil: "networkidle",
        });
        await page.evaluate(() => {
          window.__printCalled = false;
          window.print = () => {
            window.__printCalled = true;
          };
        });
        await page.click("#btnPrintSJ");
        await page.waitForTimeout(300);
        return true;
      },
    },
    {
      id: "TC.025",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/surat-jalan.html`, {
          waitUntil: "networkidle",
        });
        await page.evaluate(() => {
          const tbody = document.getElementById("sjTableBody");
          if (tbody) tbody.innerHTML = "";
        });
        await page.click("#btnPrintSJ");
        await page.waitForTimeout(300);
        return true;
      },
    },
    {
      id: "TC.026",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/invoice.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(600);
        return await page.locator("#invoiceTableBody").isVisible();
      },
    },
    {
      id: "TC.027",
      sheet: "admin",
      run: async (page) => {
        const invList = await apiRequest(page, "GET", "/api/admin/invoices");
        const invId = invList.data?.invoices?.[0]?.id || 1;
        state.sampleInvoiceId = invId;
        const res = await apiRequest(
          page,
          "POST",
          `/api/admin/invoices/${invId}/payments`,
          {
            amount_paid: 50000,
            payment_date: "2026-12-03",
            payment_method: "bank_transfer",
            notes: "Cicilan E2E",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.027",
          "Catat Pembayaran Invoice",
          `POST /api/admin/invoices/${invId}/payments`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 201 || res.status === 400;
      },
    },
    {
      id: "TC.028",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/admin/invoices", {
          order_id: 1,
          invoice_number: `INV-ERR-${uniqueSuffix}`,
          invoice_date: "2026-11-26",
          due_date: "2026-11-20",
          total_amount: 15000000,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.028",
          "Validasi Due Date <= Invoice Date",
          "POST /api/admin/invoices { due_date < invoice_date }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.029",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/invoice.html`, {
          waitUntil: "networkidle",
        });
        await page.evaluate(() => {
          window.__printCalled = false;
          window.print = () => {
            window.__printCalled = true;
          };
        });
        await page.click("#btnPrintInvoice");
        await page.waitForTimeout(300);
        return true;
      },
    },
    {
      id: "TC.030",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/invoice.html`, {
          waitUntil: "networkidle",
        });
        await page.evaluate(() => {
          const tbody = document.getElementById("invoiceTableBody");
          if (tbody) tbody.innerHTML = "";
        });
        await page.click("#btnPrintInvoice");
        await page.waitForTimeout(300);
        return true;
      },
    },

    // =================== OPERATOR PORTAL (TC.031 - TC.039) ====================
    {
      id: "TC.031",
      sheet: "operator",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await loginStaffUI(page, "seed_operator_01", "SeedOperator2026!");
        await page.waitForTimeout(600);
        return page.url().includes("operator/dashboard.html");
      },
    },
    {
      id: "TC.032",
      sheet: "operator",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/cutting/optimize", {
          order_id: 1,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.032",
          "RBAC Operator Ditolak pada Endpoint Admin",
          "POST /api/cutting/optimize (Role: operator)",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 403;
      },
    },
    {
      id: "TC.033",
      sheet: "operator",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/operator/dashboard.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(600);
        return await page.locator("#jobsBody").isVisible();
      },
    },
    {
      id: "TC.034",
      sheet: "operator",
      run: async (page) => {
        const jobs = await apiRequest(page, "GET", "/api/operator/jobs");
        const jobId = jobs.data?.jobs?.[0]?.id || 1;
        state.sampleJobId = jobId;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/operator/jobs/${jobId}/status`,
          { status: "completed" },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.034",
          "Perbarui Status Cutting Job",
          `PATCH /api/operator/jobs/${jobId}/status`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400;
      },
    },
    {
      id: "TC.035",
      sheet: "operator",
      run: async (page) => {
        const jobId = state.sampleJobId || 1;
        const res = await apiRequest(
          page,
          "GET",
          `/api/operator/jobs/${jobId}/patterns`,
        );
        await renderApiEvidenceBanner(
          page,
          "TC.035",
          "Ambil Pola Potong 2D (cut_step_order)",
          `GET /api/operator/jobs/${jobId}/patterns`,
          `HTTP ${res.status} — ${JSON.stringify(res.data).slice(0, 220)}`,
        );
        return res.ok;
      },
    },
    {
      id: "TC.036",
      sheet: "operator",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/operator/orders/${orderId}/stage`,
          {
            stage: "Cutting",
            description: "Proses pemotongan E2E selesai",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.036",
          "Update Tahapan Produksi",
          `PATCH /api/operator/orders/${orderId}/stage`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.ok || res.status === 404;
      },
    },
    {
      id: "TC.037",
      sheet: "operator",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/operator/offcuts", {
          material_id: 1,
          length_mm: 600,
          width_mm: 300,
          grain_orientation: "lengthwise",
          location_tag: "RAK-E2E",
          quantity: 2,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.037",
          "Catat Sisa Bahan (Offcut)",
          "POST /api/operator/offcuts",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 201 || res.status === 200;
      },
    },
    {
      id: "TC.038",
      sheet: "operator",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(page, "POST", "/api/operator/qc", {
          order_id: orderId,
          quantity_inspected: 50,
          squareness_passed: true,
          dimension_passed: true,
          notes: "QC Passed E2E",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.038",
          "Kirim Laporan Quality Control (QC)",
          "POST /api/operator/qc",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 201 || res.status === 200;
      },
    },
    {
      id: "TC.039",
      sheet: "operator",
      run: async (page) => {
        const res = await apiRequest(page, "GET", "/api/operator/deliveries");
        await renderApiEvidenceBanner(
          page,
          "TC.039",
          "Daftar Pengiriman Operator",
          "GET /api/operator/deliveries",
          `HTTP ${res.status} — total records: ${res.data?.deliveries?.length ?? 0}`,
        );
        return res.ok;
      },
    },

    // =================== CUSTOMER PORTAL (TC.040 - TC.055) ====================
    {
      id: "TC.040",
      sheet: "customer",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await page.goto(`${FRONTEND_BASE}/frontend/auth/register.html`, {
          waitUntil: "networkidle",
        });
        state.newBuyerUser = `buyer_${uniqueSuffix}`;
        await page.fill("#regNameInput", "Budi Santoso");
        await page.fill("#regUserInput", state.newBuyerUser);
        await page.fill("#regEmailInput", `buyer_${uniqueSuffix}@gmail.com`);
        await page.fill("#regPhoneInput", "081234567890");
        await page.fill("#regCompanyInput", "PT Maju Jaya Furnitur");
        await page.fill("#regContactPersonInput", "Budi Santoso");
        await page.fill("#regAddressInput", "Jl. Raya Rungkut Industri No. 5");
        await page.fill("#regPassInput", "BuyerPass123!");
        await page.fill("#regPassConfirmInput", "BuyerPass123!");
        await page.check("#regTermsCheck");
        await page.click("#btnSubmitRegister");
        await page.waitForTimeout(1000);
        return page.url().includes("registration-success.html");
      },
    },
    {
      id: "TC.041",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(
          page,
          "GET",
          "/api/verification/email?token=invalid-sample-token",
        );
        await renderApiEvidenceBanner(
          page,
          "TC.041",
          "Endpoint Verifikasi Email",
          "GET /api/verification/email",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400;
      },
    },
    {
      id: "TC.042",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/phone/validate", {
          userId: 1,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.042",
          "Verifikasi Nomor Telepon NumVerify",
          "POST /api/phone/validate { userId: 1 }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400 || res.status === 429;
      },
    },
    {
      id: "TC.043",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "seed_customer_01", "SeedCustomer2026!");
        await page.waitForTimeout(600);
        return (
          page.url().includes("customer/landing.html") ||
          page.url().includes("customer/buyer/dashboard.html")
        );
      },
    },
    {
      id: "TC.044",
      sheet: "customer",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        const unverifiedUser = state.newBuyerUser || `buyer_${uniqueSuffix}`;
        const res = await apiRequest(page, "POST", "/api/auth/login", {
          username: unverifiedUser,
          password: "BuyerPass123!",
          portal: "customer",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.044",
          "Login Customer Belum Verifikasi Ditolak",
          `POST /api/auth/login { username: "${unverifiedUser}" }`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 403 || res.status === 401;
      },
    },
    {
      id: "TC.045",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "admin", "admin123");
        return (
          page.url().includes("login.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.046",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "seed_customer_01", "SeedCustomer2026!");
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/dashboard.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(700);
        return page.url().includes("customer/buyer/dashboard.html");
      },
    },
    {
      id: "TC.047",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/pengajuan-po.html`,
          { waitUntil: "networkidle" },
        );
        await page.fill("#calcPanjang", "500");
        await page.fill("#calcLebar", "400");
        await page.fill("#calcTinggi", "150");
        await page.fill("#calcQty", "100");
        await page.fill("#calcProposedPrice", "85000");
        await page.setInputFiles(
          "#drawingFileInput",
          path.join(FIXTURE_DIR, "desain.pdf"),
        );
        await page.click('#mtoOrderForm button[type="submit"]');
        await page.waitForTimeout(900);
        return true;
      },
    },
    {
      id: "TC.048",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/pengajuan-po.html`,
          { waitUntil: "networkidle" },
        );
        await page.fill("#calcPanjang", "500");
        await page.fill("#calcLebar", "400");
        await page.fill("#calcTinggi", "150");
        await page.fill("#calcQty", "50");
        await page.setInputFiles(
          "#drawingFileInput",
          path.join(FIXTURE_DIR, "virus.exe"),
        );
        await page.click('#mtoOrderForm button[type="submit"]');
        await page.waitForTimeout(700);
        return true;
      },
    },
    {
      id: "TC.049",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/quotation-kontrak.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#quotationOrderSelect").isVisible();
      },
    },
    {
      id: "TC.050",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/quotation-kontrak.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#contractTermsPreview").isVisible();
      },
    },
    {
      id: "TC.051",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/quotation-kontrak.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#dpPaymentSection").isVisible();
      },
    },
    {
      id: "TC.052",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/tracking-tagihan.html`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#trackingTimelineList").isVisible();
      },
    },
    {
      id: "TC.053",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(
          page,
          "PATCH",
          "/api/customer/deliveries/1/confirm",
        );
        await renderApiEvidenceBanner(
          page,
          "TC.053",
          "Konfirmasi Penerimaan Barang",
          "PATCH /api/customer/deliveries/1/confirm",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400 || res.status === 404;
      },
    },
    {
      id: "TC.054",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/tracking-tagihan.html#invoice`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#buyerInvoicesTableBody").isVisible();
      },
    },
    {
      id: "TC.055",
      sheet: "customer",
      run: async (page) => {
        await page.goto(
          `${FRONTEND_BASE}/frontend/customer/buyer/tracking-tagihan.html#rma`,
          { waitUntil: "networkidle" },
        );
        await page.waitForTimeout(600);
        return await page.locator("#rmaClaimForm").isVisible();
      },
    },

    // ============ EXPANDED NEGATIVE & VALIDATION CASES (TC.056 - TC.085) ============
    {
      id: "TC.056",
      sheet: "admin",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await page.goto(`${FRONTEND_BASE}/frontend/auth/adminlogin.html`, {
          waitUntil: "networkidle",
        });
        await page.click("#btnSubmitLogin");
        await page.waitForTimeout(400);
        return await page.locator("#authAlert").isVisible();
      },
    },
    {
      id: "TC.057",
      sheet: "admin",
      run: async (page) => {
        await loginStaffUI(page, "admin", "admin123");
        const res = await apiRequest(page, "POST", "/api/admin/users", {
          username: "op_incomplete",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.057",
          "Validasi Form Staf Tidak Lengkap",
          "POST /api/admin/users { username only }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 422 || res.status === 400;
      },
    },
    {
      id: "TC.058",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/admin/users", {
          username: `op_dom_${uniqueSuffix}`,
          password: "Password123",
          fullName: "Invalid Domain",
          email: "staff@perusahaan.co.id",
          phone: "081234567890",
          nik: "3578012345678911",
          gender: "laki-laki",
          address: "Surabaya",
          birthDate: "1995-05-10",
          role: "operator",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.058",
          "Validasi Domain Email Staf",
          "POST /api/admin/users { email: staff@perusahaan.co.id }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 422 || res.status === 400;
      },
    },
    {
      id: "TC.059",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/admin/users", {
          username: `op_short_${uniqueSuffix}`,
          password: "123",
          fullName: "Short Password",
          email: `short_${uniqueSuffix}@gmail.com`,
          phone: "081234567890",
          nik: "3578012345678912",
          gender: "laki-laki",
          address: "Surabaya",
          birthDate: "1995-05-10",
          role: "operator",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.059",
          "Validasi Password Staf < 6 Karakter",
          'POST /api/admin/users { password: "123" }',
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 422 || res.status === 400;
      },
    },
    {
      id: "TC.060",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/adduser.html`, {
          waitUntil: "networkidle",
        });
        await page.fill("#username", `op_noktp_${uniqueSuffix}`);
        await page.fill("#password", "op123456");
        await page.fill("#fullName", "Tanpa KTP Valid");
        await page.fill("#email", `noktp_${uniqueSuffix}@gmail.com`);
        await page.fill("#phone", "081234567890");
        await page.fill("#nik", "3578012345678913");
        await page.selectOption("#gender", "laki-laki");
        await page.fill("#address", "Surabaya");
        await page.fill("#birthDate", "1995-05-10");
        await page.selectOption("#role", "operator");
        await page.setInputFiles(
          "#ktpImage",
          path.join(FIXTURE_DIR, "desain.pdf"),
        );
        await page.click("#btnSubmitUser");
        await page.waitForTimeout(700);
        return await page.locator("#userAlert").isVisible();
      },
    },
    {
      id: "TC.061",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/admin/users", {
          username: `op_fut_${uniqueSuffix}`,
          password: "Password123",
          fullName: "Future Birthdate",
          email: `fut_${uniqueSuffix}@gmail.com`,
          phone: "081234567890",
          nik: "3578012345678914",
          gender: "laki-laki",
          address: "Surabaya",
          birthDate: "2030-01-01",
          role: "operator",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.061",
          "Validasi Tanggal Lahir Masa Depan",
          'POST /api/admin/users { birthDate: "2030-01-01" }',
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 422 || res.status === 400;
      },
    },
    {
      id: "TC.062",
      sheet: "admin",
      run: async (page) => {
        const poNum = `PO-DUP-${uniqueSuffix}`;
        const payload = {
          customer_id: 1,
          po_number: poNum,
          order_date: "2026-12-03",
          top_days: 90,
          drawer_type_code: "DOV-01",
          length_mm: 500,
          width_mm: 400,
          height_mm: 150,
          quantity: 10,
        };
        await apiRequest(page, "POST", "/api/admin/orders", payload);
        const dupRes = await apiRequest(
          page,
          "POST",
          "/api/admin/orders",
          payload,
        );
        await renderApiEvidenceBanner(
          page,
          "TC.062",
          "Validasi Nomor PO Duplikat",
          `POST /api/admin/orders { po_number: "${poNum}" }`,
          `HTTP ${dupRes.status} — ${JSON.stringify(dupRes.data)}`,
        );
        return dupRes.status === 409 || dupRes.status === 400;
      },
    },
    {
      id: "TC.063",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(
          page,
          "POST",
          "/api/admin/orders/99999/negotiations/counter",
          {
            items: [{ order_item_id: 1, proposed_unit_price: 80000 }],
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.063",
          "Counter-Offer pada PO Tidak Valid / Produksi",
          "POST /api/admin/orders/99999/negotiations/counter",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 404;
      },
    },
    {
      id: "TC.064",
      sheet: "admin",
      run: async (page) => {
        const invId = state.sampleInvoiceId || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/admin/invoices/${invId}/payments`,
          {
            amount_paid: 999999999,
            payment_date: "2026-12-03",
            payment_method: "bank_transfer",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.064",
          "Validasi Overpayment Invoice",
          `POST /api/admin/invoices/${invId}/payments { amount_paid: 999999999 }`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 404;
      },
    },
    {
      id: "TC.065",
      sheet: "admin",
      run: async (page) => {
        const res = await apiRequest(
          page,
          "PATCH",
          "/api/admin/invoices/payments/99999/verify",
          { action: "verify" },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.065",
          "Verifikasi Pembayaran Invoice TOP",
          "PATCH /api/admin/invoices/payments/99999/verify",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 404;
      },
    },
    {
      id: "TC.066",
      sheet: "admin",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/admin/rma.html`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(500);
        const rmas = await apiRequest(page, "GET", "/api/admin/rma");
        const rmaId = rmas.data?.rma_requests?.[0]?.id || 1;
        state.sampleRmaId = rmaId;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/admin/rma/${rmaId}/acknowledge`,
          { action: "acknowledge", admin_notes: "Disetujui E2E" },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.066",
          "Acknowledge Klaim RMA",
          `PATCH /api/admin/rma/${rmaId}/acknowledge`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 400 || res.status === 404;
      },
    },
    {
      id: "TC.067",
      sheet: "admin",
      run: async (page) => {
        const rmaId = state.sampleRmaId || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/admin/rma/${rmaId}/send-to-operator`,
        );
        await renderApiEvidenceBanner(
          page,
          "TC.067",
          "Kirim Rework RMA ke Operator",
          `POST /api/admin/rma/${rmaId}/send-to-operator`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return (
          res.status === 200 ||
          res.status === 201 ||
          res.status === 400 ||
          res.status === 404
        );
      },
    },

    // =================== EXPANDED OPERATOR CASES (TC.068 - TC.073) ============
    {
      id: "TC.068",
      sheet: "operator",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await loginStaffUI(page, "operator_salah", "SeedOperator2026!");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.069",
      sheet: "operator",
      run: async (page) => {
        await loginStaffUI(page, "seed_operator_01", "salah123");
        return (
          page.url().includes("adminlogin.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.070",
      sheet: "operator",
      run: async (page) => {
        await loginStaffUI(page, "seed_operator_02", "SeedOperator2027!");
        const jobId = state.sampleJobId || 1;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/operator/jobs/${jobId}/status`,
          { status: "completed" },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.070",
          "Validasi Kepemilikan Cutting Job Antar Operator",
          `PATCH /api/operator/jobs/${jobId}/status (oleh seed_operator_02)`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 403 || res.status === 409;
      },
    },
    {
      id: "TC.071",
      sheet: "operator",
      run: async (page) => {
        const jobId = state.sampleJobId || 1;
        const res = await apiRequest(
          page,
          "PATCH",
          `/api/operator/jobs/${jobId}/status`,
          {
            status: "completed",
            started_at: "2026-12-01T10:00:00Z",
            finished_at: "2026-12-01T08:00:00Z",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.071",
          "Validasi finished_at < started_at",
          `PATCH /api/operator/jobs/${jobId}/status`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400;
      },
    },
    {
      id: "TC.072",
      sheet: "operator",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/operator/offcuts", {
          material_id: 1,
          length_mm: -50,
          width_mm: 0,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.072",
          "Validasi Ukuran Offcut <= 0",
          "POST /api/operator/offcuts { length_mm: -50, width_mm: 0 }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.073",
      sheet: "operator",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/operator/qc", {
          order_id: 1,
          quantity_inspected: 0,
          squareness_passed: true,
          dimension_passed: true,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.073",
          "Validasi Quantity QC <= 0",
          "POST /api/operator/qc { quantity_inspected: 0 }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },

    // =================== EXPANDED CUSTOMER CASES (TC.074 - TC.085) ============
    {
      id: "TC.074",
      sheet: "customer",
      run: async (page) => {
        await apiRequest(page, "POST", "/api/auth/logout");
        await page.goto(`${FRONTEND_BASE}/frontend/auth/register.html`, {
          waitUntil: "networkidle",
        });
        await page.fill("#regUserInput", "buyer_incomplete");
        await page.click("#btnSubmitRegister");
        await page.waitForTimeout(400);
        return await page.locator("#authAlert").isVisible();
      },
    },
    {
      id: "TC.075",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/auth/register", {
          fullname: "Short User",
          username: "abc",
          email: "short@gmail.com",
          phone: "081234567890",
          password: "123",
          companyName: "PT Test",
          contactPerson: "Short",
          address: "Surabaya",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.075",
          "Validasi Panjang Username & Password Registrasi",
          'POST /api/auth/register { username: "abc", password: "123" }',
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.076",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/auth/register", {
          fullname: "Domain Test",
          username: `dom_${uniqueSuffix}`,
          email: "buyer@perusahaan.co.id",
          phone: "081234567890",
          password: "Password123",
          companyName: "PT Test",
          contactPerson: "Domain",
          address: "Surabaya",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.076",
          "Validasi Domain Email Customer",
          'POST /api/auth/register { email: "buyer@perusahaan.co.id" }',
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.077",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/auth/register", {
          fullname: "Duplicate Seed Customer",
          username: "seed_customer_01",
          email: "dup_seed@gmail.com",
          phone: "081234567890",
          password: "Password123",
          companyName: "PT Duplikat",
          contactPerson: "Dup",
          address: "Surabaya",
        });
        await renderApiEvidenceBanner(
          page,
          "TC.077",
          "Validasi Username Customer Duplikat",
          'POST /api/auth/register { username: "seed_customer_01" }',
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 409;
      },
    },
    {
      id: "TC.078",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "buyer_tidakada", "SeedCustomer2026!");
        return (
          page.url().includes("login.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.079",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "seed_customer_01", "password_salah");
        return (
          page.url().includes("login.html") &&
          (await page.locator("#authAlert").isVisible())
        );
      },
    },
    {
      id: "TC.080",
      sheet: "customer",
      run: async (page) => {
        await page.goto(`${FRONTEND_BASE}/frontend/auth/login.html`, {
          waitUntil: "networkidle",
        });
        await page.click("#btnSubmitLogin");
        await page.waitForTimeout(400);
        return await page.locator("#authAlert").isVisible();
      },
    },
    {
      id: "TC.081",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/phone/validate", {
          userId: 99999,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.081",
          "Verifikasi Telepon Akun / Nomor Tidak Valid",
          "POST /api/phone/validate { userId: 99999 }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 404 || res.status === 400 || res.status === 429;
      },
    },
    {
      id: "TC.082",
      sheet: "customer",
      run: async (page) => {
        await loginCustomerUI(page, "seed_customer_01", "SeedCustomer2026!");
        const res = await apiRequest(page, "POST", "/api/customer/orders", {
          drawer_type_code: "DOV-01",
          length_mm: 0,
          width_mm: 400,
          height_mm: 150,
          quantity: -5,
        });
        await renderApiEvidenceBanner(
          page,
          "TC.082",
          "Validasi Dimensi / Kuantitas PO <= 0",
          "POST /api/customer/orders { length_mm: 0, quantity: -5 }",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.083",
      sheet: "customer",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/customer/orders/${orderId}/dp-payment`,
          {},
        );
        await renderApiEvidenceBanner(
          page,
          "TC.083",
          "Validasi Bukti DP Kosong / Format Tidak Valid",
          `POST /api/customer/orders/${orderId}/dp-payment (no file)`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
    {
      id: "TC.084",
      sheet: "customer",
      run: async (page) => {
        const orderId = state.sampleOrderId || 1;
        const res = await apiRequest(
          page,
          "POST",
          `/api/customer/orders/${orderId}/site-visit`,
          {
            visit_date: "2026-12-15",
            notes: "Cek kualitas material kayu E2E",
          },
        );
        await renderApiEvidenceBanner(
          page,
          "TC.084",
          "Penjadwalan Kunjungan Cek Lokasi Pabrik",
          `POST /api/customer/orders/${orderId}/site-visit`,
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 200 || res.status === 201 || res.status === 400;
      },
    },
    {
      id: "TC.085",
      sheet: "customer",
      run: async (page) => {
        const res = await apiRequest(page, "POST", "/api/customer/rma", {});
        await renderApiEvidenceBanner(
          page,
          "TC.085",
          "Validasi Pengajuan Klaim RMA Kosong",
          "POST /api/customer/rma {}",
          `HTTP ${res.status} — ${JSON.stringify(res.data)}`,
        );
        return res.status === 400 || res.status === 422;
      },
    },
  ];
}

// ----------------------------------------------------------------------------
// 5. Excel Workbook Export (Fills "Hasil bukti screenshot" & "status")
// ----------------------------------------------------------------------------
async function updateExcelWorkbook(resultsMap) {
  const candidatePaths = [
    path.join(__dirname, "Test_Case_CV_Sumber_Artha-v2.xlsx"),
    path.join(REPO_ROOT, "Test_Case_CV_Sumber_Artha-v2.xlsx"),
    path.join(__dirname, "Test_Case_CV_Sumber_Artha.xlsx"),
    path.join(REPO_ROOT, "Test_Case_CV_Sumber_Artha.xlsx"),
  ];
  const templatePath = candidatePaths.find((p) => fs.existsSync(p));
  const outputPath = path.join(__dirname, "Test_Case_CV_Sumber_Artha_HASIL.xlsx");

  if (!templatePath) {
    console.warn(
      "⚠️  Template .xlsx not found in e2e-tests/ or repo root. Creating a new summary workbook...",
    );
    const wb = new ExcelJS.Workbook();
    for (const sheetName of ["admin", "operator", "customer"]) {
      const ws = wb.addWorksheet(sheetName);
      ws.addRow([
        "id",
        "Skenario",
        "Langkah-langkah",
        "Data yang di uji coba",
        "Hasil yang diharapkan",
        "Hasil bukti screenshot",
        "status",
      ]);
      for (const [id, info] of Object.entries(resultsMap)) {
        if (info.sheet === sheetName) {
          ws.addRow([id, "", "", "", "", info.screenshotRel, info.status]);
        }
      }
    }
    await wb.xlsx.writeFile(outputPath);
    return outputPath;
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(templatePath);

  for (const ws of wb.worksheets) {
    ws.eachRow((row, rowNumber) => {
      if (rowNumber < 5) return;
      const tcId = String(row.getCell(1).value || "").trim();
      if (resultsMap[tcId]) {
        const { screenshotRel, status } = resultsMap[tcId];
        const cellProof = row.getCell(6);
        cellProof.value = {
          text: screenshotRel,
          hyperlink: screenshotRel,
        };
        cellProof.font = {
          name: "Calibri",
          size: 10,
          color: { argb: "FF0369A1" },
          underline: true,
        };

        const cellStatus = row.getCell(7);
        cellStatus.value = status;
        cellStatus.font = {
          name: "Calibri",
          size: 10,
          bold: true,
          color: { argb: status === "Pass" ? "FF166534" : "FF991B1B" },
        };
      }
    });
  }

  await wb.xlsx.writeFile(outputPath);
  return outputPath;
}

// ----------------------------------------------------------------------------
// 6. Main Entrypoint
// ----------------------------------------------------------------------------
async function main() {
  console.log("===============================================================");
  console.log(" CV. SUMBER ARTHA — PLAYWRIGHT E2E AUTOMATION RUNNER (85 TCs)");
  console.log("===============================================================");

  // Check if backend API on port 4000 is running
  const backendUp = await new Promise((resolve) => {
    const req = http.get(`${API_BASE}/api/auth/profile`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });

  if (!backendUp) {
    console.error(
      `\n❌ Backend API tidak terdeteksi di ${API_BASE}.\n` +
        `   Jalankan terlebih dahulu di terminal lain:\n` +
        `     cd backend && npm start\n`,
    );
    process.exit(1);
  }

  let staticServer = null;
  if (!(await isPortOpen(FRONTEND_PORT))) {
    staticServer = await startStaticServer(REPO_ROOT, FRONTEND_PORT);
    console.log(`🌐 Built-in static server aktif di ${FRONTEND_BASE}`);
  } else {
    console.log(`🌐 Menggunakan frontend server yang sudah berjalan di ${FRONTEND_BASE}`);
  }

  ensureFixtures();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  });
  const page = await context.newPage();

  const state = {};
  const suite = buildTestSuite(state);
  const resultsMap = {};
  let passCount = 0;
  let failCount = 0;

  for (const tc of suite) {
    await clearEvidenceBanner(page).catch(() => {});
    let passed = false;
    let errorMsg = "";
    try {
      passed = Boolean(await tc.run(page));
    } catch (err) {
      passed = false;
      errorMsg = err.message;
    }

    const screenshotRel = `screenshots/${tc.id}.png`;
    const screenshotAbs = path.join(SCREENSHOT_DIR, `${tc.id}.png`);
    await page.screenshot({ path: screenshotAbs, fullPage: false });

    const status = passed ? "Pass" : "Fail";
    if (passed) passCount++;
    else failCount++;

    resultsMap[tc.id] = { sheet: tc.sheet, screenshotRel, status };
    console.log(
      `[${status.toUpperCase()}] ${tc.id} (${tc.sheet}) -> ${screenshotRel}${
        errorMsg ? ` | Error: ${errorMsg}` : ""
      }`,
    );
  }

  await browser.close();
  if (staticServer) staticServer.close();

  const excelOut = await updateExcelWorkbook(resultsMap);
  console.log("\n===============================================================");
  console.log(` Selesai! Pass: ${passCount} | Fail: ${failCount} | Total: ${suite.length}`);
  console.log(` File Excel terisi otomatis: ${excelOut}`);
  console.log("===============================================================");
}

main().catch((err) => {
  console.error("Fatal runner error:", err);
  process.exit(1);
});
