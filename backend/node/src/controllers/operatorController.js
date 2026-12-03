// src/controllers/operatorController.js
// Endpoint portal Operator (RBAC: admin + operator).
const db = require('../config/db');
const { generateSequentialCode } = require('../utils/codeGenerator');

function computeDuration(startedAt, finishedAt) {
  if (!startedAt || !finishedAt) {
    return { duration_minutes: null, duration_label: null };
  }
  const startMs = new Date(startedAt).getTime();
  const endMs = new Date(finishedAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return { duration_minutes: null, duration_label: null };
  }
  const minutes = Math.round((endMs - startMs) / 60000);
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  const label = hours > 0
    ? (remMinutes > 0 ? `${hours} jam ${remMinutes} menit` : `${hours} jam`)
    : `${minutes} menit`;
  return { duration_minutes: minutes, duration_label: label };
}

async function getSummary(req, res) {
  try {
    const staffId = req.staff.id;

    // 1. Cutting jobs assigned to this operator (pending + in_progress)
    const [jobs] = await db.execute(
      `SELECT cj.id, cj.job_number, cj.status, cj.started_at, cj.created_at, cj.finished_at,
              o.order_number, o.id AS order_id,
              m.material_name, m.thickness_mm
       FROM cutting_jobs cj
       JOIN orders o ON cj.order_id = o.id
       JOIN materials m ON cj.material_id = m.id
       WHERE (cj.operator_id = ? OR (cj.operator_id IS NULL AND cj.status = 'pending')) AND cj.status IN ('pending', 'in_progress')
       ORDER BY cj.created_at DESC`,
      [staffId],
    );

    // 2. Deliveries hari ini (surat jalan)
    const [deliveries] = await db.execute(
      `SELECT d.id, d.delivery_note_number, d.delivery_date, d.truck_plate_number,
              d.driver_name, d.quantity_shipped, d.received_status,
              o.order_number, o.id AS order_id
       FROM deliveries d
       JOIN orders o ON d.order_id = o.id
       WHERE d.delivery_date = CURDATE()
       ORDER BY d.id DESC`,
      [],
    );

    // 3. Stats sederhana
    const [completedToday] = await db.execute(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(cj.yield_rate_percent), 0) AS total_yield
       FROM cutting_jobs cj
       WHERE cj.operator_id = ? AND cj.status = 'completed' AND DATE(cj.finished_at) = CURDATE()`,
      [staffId],
    );

    return res.json({
      success: true,
      data: {
        activeJobs: jobs,
        todaysDeliveries: deliveries,
        stats: {
          activeCount: jobs.length,
          deliveryCount: deliveries.length,
          completedToday: completedToday[0].cnt || 0,
        },
      },
    });
  } catch (error) {
    console.error('Operator summary error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memuat ringkasan operator.',
    });
  }
}

async function getJobs(req, res) {
  try {
    const staffId = req.staff.id;
    const { status } = req.query;

    let where = "(cj.operator_id = ? OR (cj.operator_id IS NULL AND cj.status = 'pending'))";
    const params = [staffId];

    if (status && ['pending', 'in_progress', 'completed'].includes(status)) {
      where += ' AND cj.status = ?';
      params.push(status);
    }

    const [jobs] = await db.execute(
      `SELECT cj.id, cj.job_number, cj.status, cj.source_type, cj.kerf_thickness_mm,
              cj.dovetail_allowance_mm, cj.yield_rate_percent, cj.waste_rate_percent,
              cj.started_at, cj.created_at, cj.finished_at,
              o.order_number, o.po_number, o.id AS order_id,
              c.company_name,
              m.material_name, m.thickness_mm, m.default_length_mm, m.default_width_mm
       FROM cutting_jobs cj
       JOIN orders o ON cj.order_id = o.id
       LEFT JOIN customers c ON o.customer_id = c.id
       JOIN materials m ON cj.material_id = m.id
       WHERE ${where}
       ORDER BY cj.created_at DESC`,
      params,
    );

    // Ambil patterns untuk tiap job & hitung durasi pengerjaan
    for (const job of jobs) {
      const duration = computeDuration(job.started_at, job.finished_at);
      job.duration_minutes = duration.duration_minutes;
      job.duration_label = duration.duration_label;

      const [patterns] = await db.execute(
        `SELECT cp.id, cp.label, cp.pos_x, cp.pos_y, cp.width_mm, cp.height_mm,
                cp.cut_step_order, cp.is_offcut_usable, ci.component_type
         FROM cutting_patterns cp
         LEFT JOIN component_items ci ON cp.component_item_id = ci.id
         WHERE cp.cutting_job_id = ?
         ORDER BY cp.cut_step_order`,
        [job.id],
      );
      job.patterns = patterns;
    }

    return res.json({ success: true, data: jobs });
  } catch (error) {
    console.error('Operator jobs error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memuat daftar pekerjaan.',
    });
  }
}

async function getDeliveries(req, res) {
  try {
    const [deliveries] = await db.execute(
      `SELECT d.id, d.delivery_note_number, d.delivery_date, d.truck_plate_number,
              d.driver_name, d.quantity_shipped, d.received_status, d.received_date,
              o.order_number, o.id AS order_id,
              c.company_name
       FROM deliveries d
       JOIN orders o ON d.order_id = o.id
       JOIN customers c ON o.customer_id = c.id
       ORDER BY d.delivery_date DESC, d.id DESC
       LIMIT 50`,
      [],
    );

    // Items per delivery
    for (const d of deliveries) {
      const [items] = await db.execute(
        `SELECT di.quantity_shipped, oi.drawer_type_code, oi.finished_length_mm,
                oi.finished_width_mm, oi.finished_height_mm
         FROM delivery_items di
         JOIN order_items oi ON di.order_item_id = oi.id
         WHERE di.delivery_id = ?`,
        [d.id],
      );
      d.items = items;
    }

    return res.json({ success: true, data: deliveries });
  } catch (error) {
    console.error('Operator deliveries error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memuat daftar surat jalan.',
    });
  }
}

async function applyJobTransition(connection, jobs, status, staffId, options = {}) {
  const checkedOrders = new Set();
  const { startedAtParam = null, finishedAtParam = null, notes = '' } = options;
  const noteSuffix = notes ? ` Catatan: ${notes}` : '';

  for (const job of jobs) {
    let trackingDescription;

    if (status === 'in_progress') {
      await connection.execute(
        'UPDATE cutting_jobs SET status = ?, operator_id = ?, started_at = COALESCE(?, NOW()) WHERE id = ?',
        ['in_progress', staffId, startedAtParam, job.id],
      );
      trackingDescription = `Pemotongan dimulai (${job.job_number}).${noteSuffix}`;
      await connection.execute(
        `INSERT INTO activity_logs (user_id, order_id, action_type, module_name, reference_id, description)
         VALUES (?, ?, 'START_CUTTING', 'cutting_jobs', ?, ?)`,
        [staffId, job.order_id, job.id, `Operator memulai pekerjaan ${job.job_number}.${noteSuffix}`],
      );
    } else {
      const effectiveEnd = finishedAtParam || new Date();
      const duration = computeDuration(job.started_at, effectiveEnd);
      const durationText = duration.duration_label
        ? ` Durasi pengerjaan: ${duration.duration_label}.`
        : '';

      await connection.execute(
        'UPDATE cutting_jobs SET status = ?, finished_at = COALESCE(?, NOW()) WHERE id = ?',
        ['completed', finishedAtParam, job.id],
      );
      trackingDescription = `Pemotongan selesai (${job.job_number}).${durationText}${noteSuffix}`;
      await connection.execute(
        `INSERT INTO activity_logs (user_id, order_id, action_type, module_name, reference_id, description)
         VALUES (?, ?, 'FINISH_CUTTING', 'cutting_jobs', ?, ?)`,
        [staffId, job.order_id, job.id, `Operator menyelesaikan pekerjaan ${job.job_number}.${durationText}${noteSuffix}`],
      );
    }

    if (!checkedOrders.has(job.order_id)) {
      checkedOrders.add(job.order_id);
      const [[orderRow]] = await connection.execute(
        'SELECT status FROM orders WHERE id = ? FOR UPDATE',
        [job.order_id],
      );
      if (orderRow && orderRow.status === 'ready_for_production') {
        await connection.execute("UPDATE orders SET status = 'in_production' WHERE id = ?", [job.order_id]);
      }
    }

    await connection.execute(
      `INSERT INTO po_tracking_logs (order_id, stage, status_description, updated_by)
       VALUES (?, 'Cutting', ?, ?)`,
      [job.order_id, trackingDescription, staffId],
    );
  }
}

async function updateJobStatus(req, res) {
  const staffId = req.staff.id;

  if (!staffId) {
    return res.status(403).json({
      success: false,
      message: 'Gunakan akun staff terdaftar di database untuk mencatat aktivitas produksi.',
    });
  }

  const jobId = Number(req.params.id);
  const { status, started_at: startedAtInput, finished_at: finishedAtInput, notes } = req.body;
  let connection;

  if (!Number.isInteger(jobId) || jobId < 1) {
    return res.status(422).json({ success: false, message: 'ID pekerjaan tidak valid.' });
  }
  if (!['in_progress', 'completed'].includes(status)) {
    return res.status(422).json({ success: false, message: 'Status tidak valid.' });
  }

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[job]] = await connection.execute(
      'SELECT id, order_id, status, operator_id, job_number, started_at FROM cutting_jobs WHERE id = ? FOR UPDATE',
      [jobId],
    );

    // Blokir pemulatan job jika PO masih menunggu bahan susulan (waiting_for_material).
    if (job) {
      const [jobOrderRows] = await connection.execute(
        'SELECT status, material_shortage_note FROM orders WHERE id = ? LIMIT 1',
        [job.order_id],
      );
      const jobOrder = Array.isArray(jobOrderRows) ? jobOrderRows[0] : null;
      if (jobOrder?.status === 'waiting_for_material' && status === 'in_progress') {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message: `Pemotongan diblokir: PO ${jobOrder.material_shortage_note || 'menunggu bahan susulan dari Customer.'}`,
        });
      }
    }

    if (!job) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Pekerjaan tidak ditemukan.' });
    }
    if (job.status === 'completed') {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'Pekerjaan sudah selesai.' });
    }

    const operatorId = req.user?.userId || staffId;
    const startedAtParam = startedAtInput ? new Date(startedAtInput) : null;
    const finishedAtParam = finishedAtInput ? new Date(finishedAtInput) : null;

    if (status === 'in_progress') {
      // Claim job: boleh kalau belum ada operator ATAU sudah milik sendiri.
      if (job.operator_id !== null && Number(job.operator_id) !== Number(staffId)) {
        await connection.rollback();
        return res.status(409).json({ success: false, message: 'Pekerjaan sudah diambil operator lain.' });
      }
    } else {
      // completed: hanya operator pemilik job.
      if (job.operator_id === null || Number(job.operator_id) !== Number(staffId)) {
        await connection.rollback();
        return res.status(403).json({ success: false, message: 'Hanya operator pemilik pekerjaan yang dapat menyelesaikannya.' });
      }
      if (finishedAtParam && job.started_at && finishedAtParam.getTime() < new Date(job.started_at).getTime()) {
        await connection.rollback();
        return res.status(422).json({
          success: false,
          message: 'Waktu selesai (finished_at) tidak boleh lebih awal dari waktu mulai (started_at).',
        });
      }
    }

    await applyJobTransition(connection, [job], status, operatorId, {
      startedAtParam,
      finishedAtParam,
      notes,
    });

    await connection.commit();
    return res.json({ success: true, message: `Status diubah ke ${status}.` });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Update job rollback error:', rollbackError); }
    }
    console.error('Operator update job status error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengubah status pekerjaan.' });
  } finally {
    if (connection) connection.release();
  }
}

async function bulkUpdateJobStatus(req, res) {
  const staffId = req.staff.id;

  if (!staffId) {
    return res.status(403).json({
      success: false,
      message: 'Gunakan akun staff terdaftar di database untuk mencatat aktivitas produksi.',
    });
  }

  const { status } = req.body;
  if (!['in_progress', 'completed'].includes(status)) {
    return res.status(422).json({ success: false, message: 'Status tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const query = status === 'in_progress'
      ? `SELECT id, order_id, status, operator_id, job_number
         FROM cutting_jobs
         WHERE status = 'pending' AND (operator_id IS NULL OR operator_id = ?)
         ORDER BY id ASC
         FOR UPDATE`
      : `SELECT id, order_id, status, operator_id, job_number
         FROM cutting_jobs
         WHERE status = 'in_progress' AND operator_id = ?
         ORDER BY id ASC
         FOR UPDATE`;

    const [jobs] = await connection.execute(query, [staffId]);

    if (!jobs.length) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: status === 'in_progress'
          ? 'Tidak ada pekerjaan pending yang dapat dimulai.'
          : 'Tidak ada pekerjaan yang sedang dikerjakan untuk diselesaikan.',
      });
    }

    await applyJobTransition(connection, jobs, status, staffId);

    await connection.commit();
    return res.json({
      success: true,
      message: status === 'in_progress'
        ? `${jobs.length} pekerjaan berhasil dimulai.`
        : `${jobs.length} pekerjaan berhasil diselesaikan.`,
      data: {
        updatedCount: jobs.length,
        status,
      },
    });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Bulk update job rollback error:', rollbackError); }
    }
    console.error('Operator bulk update job status error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status semua pekerjaan.' });
  } finally {
    if (connection) connection.release();
  }
}

async function getJobPatterns(req, res) {
  const jobId = Number(req.params.id);
  if (!Number.isInteger(jobId) || jobId < 1) {
    return res.status(422).json({ success: false, message: 'ID pekerjaan tidak valid.' });
  }
  try {
    const [[job]] = await db.execute(
      `SELECT cj.id, cj.job_number, cj.status, cj.source_sheet_length, cj.source_sheet_width,
              cj.kerf_thickness_mm, o.id AS order_id, o.order_number,
              m.material_name, m.thickness_mm
       FROM cutting_jobs cj
       JOIN orders o ON cj.order_id = o.id
       JOIN materials m ON cj.material_id = m.id
       WHERE cj.id = ? LIMIT 1`,
      [jobId],
    );
    if (!job) {
      return res.status(404).json({ success: false, message: 'Pekerjaan tidak ditemukan.' });
    }

    const [patterns] = await db.execute(
      `SELECT cp.id, cp.label, cp.pos_x, cp.pos_y, cp.width_mm, cp.height_mm,
              cp.cut_step_order, cp.is_offcut_usable, ci.component_type,
              oi.drawer_type_code
       FROM cutting_patterns cp
       LEFT JOIN component_items ci ON cp.component_item_id = ci.id
       LEFT JOIN order_items oi ON ci.order_item_id = oi.id
       WHERE cp.cutting_job_id = ?
       ORDER BY cp.cut_step_order ASC`,
      [jobId],
    );

    return res.json({ success: true, data: { ...job, patterns } });
  } catch (error) {
    console.error('Operator job patterns error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat pola potong.' });
  }
}

const PRODUCTION_STAGES = ['Cutting', 'Assembly', 'QC_Inspection'];

async function updateOrderStage(req, res) {
  const staffId = req.staff.id;

  if (!staffId) {
    return res.status(403).json({
      success: false,
      message: 'Gunakan akun staff terdaftar di database untuk mencatat aktivitas produksi.',
    });
  }

  const orderId = Number(req.params.id);
  const { stage, description } = req.body;
  let connection;

  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(422).json({ success: false, message: 'ID PO tidak valid.' });
  }
  if (!PRODUCTION_STAGES.includes(stage)) {
    return res.status(422).json({ success: false, message: 'Tahapan produksi tidak valid.' });
  }

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[orderRow]] = await connection.execute(
      'SELECT id, order_number, status FROM orders WHERE id = ? FOR UPDATE',
      [orderId],
    );
    if (!orderRow) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'PO tidak ditemukan.' });
    }
    if (orderRow.status === 'waiting_for_material') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Aktivitas produksi diblokir: PO menunggu bahan susulan dari Customer.',
      });
    }

    await connection.execute(
      `INSERT INTO po_tracking_logs (order_id, stage, status_description, updated_by)
       VALUES (?, ?, ?, ?)`,
      [orderId, stage, description || `Tahapan ${stage} dicatat operator.`, staffId],
    );
    if (orderRow.status === 'ready_for_production') {
      await connection.execute("UPDATE orders SET status = 'in_production' WHERE id = ?", [orderId]);
    }
    await connection.execute(
      `INSERT INTO activity_logs (user_id, order_id, action_type, module_name, reference_id, description)
       VALUES (?, ?, 'UPDATE_PRODUCTION_STATUS', 'orders', ?, ?)`,
      [staffId, orderId, orderId, `Tahapan produksi ${stage} untuk PO ${orderRow.order_number}.`],
    );

    await connection.commit();
    return res.json({ success: true, message: `Tahapan ${stage} dicatat.` });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Update stage rollback error:', rollbackError); }
    }
    console.error('Operator update stage error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mencatat tahapan produksi.' });
  } finally {
    if (connection) connection.release();
  }
}

async function listOffcuts(req, res) {
  try {
    const [rows] = await db.execute(
      `SELECT MIN(o.id) AS id, COUNT(*) AS quantity, o.material_id,
              o.customer_id, o.length_mm, o.width_mm, o.grain_orientation,
              o.status, o.location_tag, MAX(o.updated_at) AS updated_at,
              m.material_name, m.thickness_mm, c.company_name
       FROM offcuts o
       JOIN materials m ON m.id = o.material_id
       LEFT JOIN customers c ON c.id = o.customer_id
       GROUP BY o.material_id, o.customer_id, o.length_mm, o.width_mm,
                o.grain_orientation, o.status, o.location_tag,
                m.material_name, m.thickness_mm
       ORDER BY FIELD(o.status, 'available', 'reserved', 'used', 'scrapped'),
                MAX(o.updated_at) DESC, MIN(o.id) DESC`,
    );
    const [[summary]] = await db.execute(
      `SELECT COUNT(*) AS total_pieces,
              COALESCE(SUM(status = 'available'), 0) AS available_pieces,
              COALESCE(SUM(status = 'reserved'), 0) AS reserved_pieces
       FROM offcuts`,
    );
    return res.json({ success: true, data: rows, summary });
  } catch (error) {
    console.error('List offcuts error:', error);
    return res.status(500).json({
      success: false,
      message: 'Daftar inventaris offcut tidak dapat dimuat saat ini.',
    });
  }
}

async function listOffcutMaterials(req, res) {
  try {
    const [rows] = await db.execute(
      `SELECT m.id, m.material_name, m.thickness_mm, m.customer_id,
              c.company_name
       FROM materials m
       LEFT JOIN customers c ON c.id = m.customer_id
       ORDER BY m.material_name ASC, m.thickness_mm ASC, m.id ASC`,
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error('List offcut materials error:', error);
    return res.status(500).json({
      success: false,
      message: 'Daftar material tidak dapat dimuat saat ini.',
    });
  }
}

async function createOffcut(req, res) {
  const staffId = req.staff.id;
  const canCreateWithoutDatabaseUser =
    !staffId && req.staff.role === 'admin';

  if (!staffId && !canCreateWithoutDatabaseUser) {
    return res.status(403).json({
      success: false,
      message: 'Gunakan akun staff terdaftar di database untuk mencatat aktivitas produksi.',
    });
  }

  const {
    material_id,
    customer_id,
    length_mm,
    width_mm,
    grain_orientation,
    location_tag,
    quantity,
  } = req.body;
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[material]] = await connection.execute(
      'SELECT id, material_name, customer_id FROM materials WHERE id = ? LIMIT 1',
      [material_id],
    );
    if (!material) {
      await connection.rollback();
      return res.status(422).json({ success: false, message: 'Material tidak ditemukan.' });
    }

    let offcutId;
    for (let index = 0; index < quantity; index += 1) {
      const [result] = await connection.execute(
        `INSERT INTO offcuts (material_id, customer_id, length_mm, width_mm, grain_orientation, status, location_tag)
         VALUES (?, ?, ?, ?, ?, 'available', ?)`,
        [
          material_id,
          customer_id || material.customer_id || null,
          length_mm,
          width_mm,
          grain_orientation || 'lengthwise',
          location_tag || null,
        ],
      );
      if (offcutId === undefined) offcutId = result.insertId;
    }

    if (staffId) {
      await connection.execute(
        `INSERT INTO activity_logs (user_id, order_id, action_type, module_name, reference_id, description)
         VALUES (?, NULL, 'INPUT_OFFCUT', 'offcuts', ?, ?)`,
        [
          staffId,
          offcutId,
          `${quantity} offcut ${length_mm}x${width_mm}mm (${material.material_name}) dicatat layak pakai.`,
        ],
      );
    }

    await connection.commit();
    return res.status(201).json({
      success: true,
      message: staffId
        ? `${quantity} offcut berhasil disimpan.`
        : `${quantity} offcut berhasil disimpan. Aktivitas tidak tercatat karena akun admin demo tidak memiliki ID pengguna database.`,
      data: { id: offcutId, quantity, audit_logged: Boolean(staffId) },
    });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Offcut rollback error:', rollbackError); }
    }
    console.error('Operator offcut error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan offcut.' });
  } finally {
    if (connection) connection.release();
  }
}

async function submitQC(req, res) {
  const staffId = req.staff.id;

  if (!staffId) {
    return res.status(403).json({
      success: false,
      message: 'Gunakan akun staff terdaftar di database untuk mencatat aktivitas produksi.',
    });
  }

  const { order_id, quantity_inspected, squareness_passed, dimension_passed, notes } = req.body;
  const overallStatus = squareness_passed && dimension_passed ? 'passed' : 'rejected';
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[orderRow]] = await connection.execute(
      'SELECT id, order_number, total_order_value, top_days FROM orders WHERE id = ? FOR UPDATE',
      [order_id],
    );
    if (!orderRow) {
      await connection.rollback();
      return res.status(422).json({ success: false, message: 'PO tidak ditemukan.' });
    }

    const inspectionNumber = `QC-${Date.now()}-${staffId}`;
    const [result] = await connection.execute(
      `INSERT INTO qc_inspections (
         order_id, inspection_number, inspector_id, quantity_inspected,
         squareness_passed, dimension_passed, overall_status, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [order_id, inspectionNumber, staffId, quantity_inspected,
       squareness_passed ? 1 : 0, dimension_passed ? 1 : 0, overallStatus, notes || null],
    );
    const inspectionId = result.insertId;

    // Jika QC lulus, pastikan invoice pelunasan otomatis dibuat bila belum ada (tidak menunggu Surat Jalan terbit)
    if (overallStatus === 'passed' && Number(orderRow.total_order_value || 0) > 0) {
      const [[existingInv]] = await connection.execute(
        'SELECT id FROM invoices WHERE order_id = ? LIMIT 1',
        [order_id],
      );
      if (!existingInv) {
        const [[dpRow]] = await connection.execute(
          "SELECT COALESCE(SUM(paid_amount), 0) AS verified_dp FROM dp_payments WHERE order_id = ? AND verification_status = 'verified'",
          [order_id],
        );
        const verifiedDp = Number(dpRow?.verified_dp || 0);
        const remainingInvoiceAmount = Math.max(Number(orderRow.total_order_value) - verifiedDp, 0);
        if (remainingInvoiceAmount > 0) {
          const invNumber = await generateSequentialCode(connection, {
            table: 'invoices',
            column: 'invoice_number',
            prefix: 'INV',
          });
          const topDays = Number(orderRow.top_days || 90);
          await connection.execute(
            `INSERT INTO invoices (invoice_number, order_id, invoice_date, due_date, total_amount, paid_amount, status)
             VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? DAY), ?, 0, 'unpaid')`,
            [invNumber, order_id, topDays, remainingInvoiceAmount],
          );
        }
      }
    }

    await connection.execute(
      `INSERT INTO po_tracking_logs (order_id, stage, affected_quantity, status_description, updated_by)
       VALUES (?, 'QC_Inspection', ?, ?, ?)`,
      [order_id, quantity_inspected, `QC ${overallStatus === 'passed' ? 'LULUS' : 'DITOLAK'} (${inspectionNumber}).`, staffId],
    );
    await connection.execute(
      `INSERT INTO activity_logs (user_id, order_id, action_type, module_name, reference_id, description)
       VALUES (?, ?, 'SUBMIT_QC', 'qc_inspections', ?, ?)`,
      [staffId, order_id, inspectionId, `QC ${inspectionNumber}: ${overallStatus} untuk PO ${orderRow.order_number}.`],
    );

    await connection.commit();
    return res.status(201).json({
      success: true,
      message: `QC ${overallStatus === 'passed' ? 'lulus' : 'ditolak'}.`,
      data: { id: inspectionId, inspection_number: inspectionNumber, overall_status: overallStatus },
    });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('QC rollback error:', rollbackError); }
    }
    console.error('Operator QC error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan hasil QC.' });
  } finally {
    if (connection) connection.release();
  }
}

async function listOrders(req, res) {
  try {
    const [rows] = await db.execute(
      `SELECT o.id, o.order_number, o.po_number, o.status,
              c.id AS customer_id, c.company_name,
              COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.id), 0) AS total_units
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       WHERE o.status IN ('ready_for_production', 'in_production', 'partially_shipped')
       ORDER BY o.order_date DESC, o.id DESC`,
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Operator list orders error:', error);
    return res.status(500).json({ success: false, message: 'Daftar PO produksi tidak dapat dimuat.' });
  }
}

async function listQcInspections(req, res) {
  try {
    const [rows] = await db.execute(
      `SELECT qi.id, qi.order_id, qi.inspection_number, qi.quantity_inspected,
              qi.inspection_date, qi.squareness_passed, qi.dimension_passed,
              qi.overall_status, qi.notes,
              o.order_number, o.po_number, c.company_name,
              COALESCE(u.full_name, u.username, 'Operator') AS inspector_name
       FROM qc_inspections qi
       JOIN orders o ON o.id = qi.order_id
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN users u ON u.id = qi.inspector_id
       ORDER BY qi.inspection_date DESC, qi.id DESC
       LIMIT 30`,
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Operator list QC inspections error:', error);
    return res.status(500).json({ success: false, message: 'Riwayat inspeksi QC tidak dapat dimuat.' });
  }
}

// POST /api/operator/offcuts/:id/split — resize/split offcut jadi komponen kecil
// (cleat / support / corner). Offcut sumber -> 'used', hasil potongan -> 'available'.
async function splitOffcut(req, res) {
  const offcutId = Number(req.params.id);
  const pieces = Array.isArray(req.body.pieces) ? req.body.pieces : [];
  if (!Number.isInteger(offcutId) || offcutId < 1 || !pieces.length) {
    return res.status(422).json({ success: false, message: 'Data resize offcut tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [[offcut]] = await connection.execute(
      "SELECT * FROM offcuts WHERE id = ? AND status = 'available' FOR UPDATE",
      [offcutId],
    );
    if (!offcut) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Offcut tidak ditemukan / sudah tidak tersedia.' });
    }

    const srcArea = Number(offcut.length_mm) * Number(offcut.width_mm);
    const usedArea = pieces.reduce(
      (sum, p) => sum + Number(p.length_mm) * Number(p.width_mm) * Number(p.quantity || 1),
      0,
    );
    if (usedArea > srcArea) {
      await connection.rollback();
      return res.status(422).json({
        success: false,
        message: `Total luas potongan (${Math.round(usedArea).toLocaleString('id-ID')} mm²) melebihi luas offcut sumber (${Math.round(srcArea).toLocaleString('id-ID')} mm²).`,
      });
    }

    let created = 0;
    for (const p of pieces) {
      const qty = Math.max(1, Number(p.quantity || 1));
      for (let i = 0; i < qty; i += 1) {
        await connection.execute(
          `INSERT INTO offcuts (material_id, customer_id, length_mm, width_mm, grain_orientation, status, location_tag)
           VALUES (?, ?, ?, ?, 'any', 'available', ?)`,
          [offcut.material_id, offcut.customer_id, p.length_mm, p.width_mm, `${offcut.location_tag || 'RAK'}-SPLIT`],
        );
        created += 1;
      }
    }
    await connection.execute("UPDATE offcuts SET status = 'used' WHERE id = ?", [offcutId]);
    await connection.commit();
    return res.json({
      success: true,
      message: `Offcut di-resize menjadi ${created} potongan kecil (status available).`,
    });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (e) { console.error('Split offcut rollback:', e); }
    }
    console.error('Split offcut error:', error);
    return res.status(500).json({ success: false, message: 'Gagal melakukan resize/split offcut.' });
  } finally {
    if (connection) connection.release();
  }
}

module.exports = {
  getSummary,
  getJobs,
  listOrders,
  listQcInspections,
  getDeliveries,
  updateJobStatus,
  bulkUpdateJobStatus,
  getJobPatterns,
  updateOrderStage,
  listOffcuts,
  listOffcutMaterials,
  createOffcut,
  splitOffcut,
  submitQC,
};