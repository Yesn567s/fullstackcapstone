USE db_sumber_artha_v3;

-- ============================================================================
-- SEEDER PART 3: RMA SUDAH DI-ACC, PENANGANAN DITOLAK KARENA STOK KURANG
-- ============================================================================
-- Skenario (login admin -> menu RMA -> tombol "Tentukan Penanganan Retur"):
--   RMA-2026-006 (PO-KFN-106 / LVB Meranti 12mm) sudah
--   verification_status = 'verified', resolution_type NULL.
--   defect_quantity = 8 unit.
--   - Saldo bahan titipan customer (consignment_receipts) = 2 lembar (< 8)
--       -> pilih "Pakai Bahan Titipan Customer"  => 409 "Saldo konsinyasi
--          customer tidak mencukupi untuk replacement."
--   - Offcut available untuk material ini = 0
--       -> pilih "Pakai Offcut Internal"         => 409 "Tidak ada offcut
--          internal yang cocok. Gunakan opsi tanggungan pabrik atau credit note."
--   Opsi yang berhasil: "Pengadaan Bahan Tanggungan Pabrik" atau
--   "Potong Tagihan (Credit Note)" (8 x Rp 130.000 = Rp 1.040.000).
-- Idempotent: data lama dengan ID yang sama dihapus dulu sebelum INSERT.

-- Bersihkan data seeder ini bila dijalankan ulang
DELETE FROM activity_logs WHERE module_name = 'rma_requests' AND reference_id = 7;
DELETE FROM qc_inspections WHERE order_id IN (SELECT id FROM orders WHERE po_number = 'RMA-2026-006' AND po_category = 'rma_replacement');
DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE po_number = 'RMA-2026-006' AND po_category = 'rma_replacement');
DELETE FROM orders WHERE po_number = 'RMA-2026-006' AND po_category = 'rma_replacement';
DELETE FROM po_tracking_logs WHERE order_id = 15;
DELETE FROM consignment_usage WHERE order_id = 15 OR rma_request_id = 7 OR consignment_receipt_id = 7;
UPDATE offcuts SET allocated_to_rma_id = NULL WHERE allocated_to_rma_id = 7;
DELETE FROM rma_requests WHERE id = 7;
DELETE FROM delivery_items WHERE delivery_id = 8;
DELETE FROM deliveries WHERE id = 8;
DELETE FROM qc_inspections WHERE id = 8;
DELETE FROM invoices WHERE id = 7;
DELETE FROM order_items WHERE id = 15;
DELETE FROM orders WHERE id = 15;
DELETE FROM consignment_receipts WHERE id = 7;
DELETE FROM materials WHERE id = 6;

-- 1. Material baru (milik customer 1) yang saldo konsinyasinya tinggal 2 lembar.
--    Tidak ada offcut available untuk material_id = 6.
INSERT INTO materials (
    id, customer_id, material_code, material_name, thickness_mm,
    default_length_mm, default_width_mm, stock_sheets, has_grain_constraint, created_at
) VALUES (
    6, 1, 'MAT-KFN-MERANTI12', 'LVB Meranti 12mm (KFN)', 12.00,
    2440.00, 1220.00, 2, TRUE, '2026-12-04 10:00:00'
);

INSERT INTO consignment_receipts (
    id, customer_id, receipt_number, material_id, received_quantity, remaining_quantity,
    length_mm, width_mm, received_date, notes, created_at
) VALUES (
    7, 1, 'KNS-2026-1202', 6, 40, 2,
    2440.00, 1220.00, '2026-12-05',
    'Titipan LVB Meranti 12mm; sisa 2 lembar (tidak cukup untuk replacement RMA 8 unit)',
    '2026-12-05 08:30:00'
);

-- 2. PO 15 (completed, sudah terkirim & diterima penuh) + invoice
INSERT INTO orders (
    id, order_number, customer_id, po_number, order_date, top_days,
    total_order_value, required_dp_percent, drawing_file_url,
    negotiation_round, agreed_at, agreed_by_role, notes, status,
    material_shortage_sheets, material_shortage_note, po_category, parent_order_id, created_at
) VALUES (
    15, 'ORD-2026-1207', 1, 'PO-KFN-106', '2026-11-25', 90,
    13000000.00, 30.00, '/uploads/drawings/DRW-KFN-106.pdf',
    1, '2026-11-25 13:00:00', 'customer',
    'Order 100 unit laci LVB Meranti 12mm (showcase RMA bahan kurang).',
    'completed', NULL, NULL, 'regular', NULL, '2026-11-25 09:00:00'
);

INSERT INTO order_items (
    id, order_id, material_id, drawer_type_code,
    finished_length_mm, finished_width_mm, finished_height_mm, quantity, unit_price
) VALUES (
    15, 15, 6, 'DRW-MRT-450', 450.00, 380.00, 140.00, 100, 130000.00
);

INSERT INTO qc_inspections (
    id, order_id, inspection_number, inspector_id, quantity_inspected,
    inspection_date, squareness_passed, dimension_passed, overall_status, certificate_pdf_url, notes
) VALUES (
    8, 15, 'QC-2026-1202', 4, 100,
    '2026-12-03 10:00:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-1202.pdf', 'Lulus QC 100 unit.'
);

INSERT INTO deliveries (
    id, order_id, qc_inspection_id, delivery_note_number, delivery_date,
    truck_plate_number, driver_name, quantity_shipped, received_status, received_date
) VALUES (
    8, 15, 8, 'SJ-2026-1202', '2026-12-04',
    'N 7102 UQ', 'Sudirman', 100, TRUE, '2026-12-04'
);

INSERT INTO delivery_items (delivery_id, order_item_id, quantity_shipped)
VALUES (8, 15, 100);

INSERT INTO invoices (
    id, invoice_number, order_id, invoice_date, due_date,
    total_amount, paid_amount, credit_note_deduction, status, created_at
) VALUES (
    7, 'INV-2026-1202', 15, '2026-12-04', '2027-03-04',
    13000000.00, 0.00, 0.00, 'unpaid', '2026-12-04 15:00:00'
);

-- 3. RMA sudah di-ACC admin (verified) tapi penanganan belum ditentukan
INSERT INTO rma_requests (
    id, rma_number, order_id, delivery_id, customer_id, request_date,
    proof_media_url, claim_reason, verification_status, action_type,
    credit_note_amount, resolution_type, material_source
) VALUES (
    7, 'RMA-2026-006', 15, 8, 1, '2026-12-05 10:20:00',
    '/uploads/rma/rma_006_meranti_retak.jpg',
    CONCAT(
        '[defect_quantity: 8] 8 unit panel depan LVB Meranti 12mm retak di alur dovetail saat pengepresan.\n',
        '[Admin: Klaim disetujui. Mohon kirim balik barang yang diklaim ke pabrik untuk diproses ulang.]'
    ),
    'verified', 'replacement', 0.00, NULL, 'none'
);

-- 4. Log tracking & activity (jejak acknowledge RMA)
INSERT INTO po_tracking_logs (
    order_id, stage, affected_quantity, status_description,
    updated_by, updated_at, notification_sent_wa, notification_sent_email
) VALUES
    (15, 'Shipping', 100, 'Surat Jalan SJ-2026-1202 (100 unit) diterima PT Karya Furnitur Nusantara.', 1, '2026-12-04 16:00:00', TRUE, TRUE),
    (15, 'QC_Inspection', 8, 'Klaim RMA-2026-006 di-acknowledge Admin. Customer diminta mengirim balik barang yang diklaim.', 1, '2026-12-05 11:00:00', TRUE, TRUE);

INSERT INTO activity_logs (
    user_id, order_id, action_type, module_name, reference_id, description, created_at
) VALUES (
    1, 15, 'ACKNOWLEDGE_RMA', 'rma_requests', 7, 'Admin meng-acknowledge klaim RMA-2026-006.', '2026-12-05 11:00:00'
);
