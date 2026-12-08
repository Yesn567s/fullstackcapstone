USE db_sumber_artha_v3;

-- ============================================================================
-- TAMBAHAN SEEDER UNTUK UJI COBA SKENARIO KEKURANGAN BAHAN & RETUR (RMA)
-- ============================================================================

-- 1. Pastikan saldo konsinyasi customer_id = 4 (UD Mebel Jaya Abadi) untuk material_id = 5
--    terpakai habis di PO lama sehingga saat RMA-2026-005 diproses, saldo bahannya = 0 lembar.
UPDATE consignment_receipts
SET remaining_quantity = 0,
    notes = 'Titipan perdana 40 lembar LVB Sengon 12mm (sudah terpakai penuh untuk PO-MJA-005)'
WHERE id = 6;

UPDATE materials
SET stock_sheets = 0
WHERE id = 5;

-- 2. Tambah PO 12 (PO-MJA-005) yang sudah terkirim 50 unit (SJ-2026-1201) + Invoice aktif
--    untuk mengetes:
--    (a) Admin memproses RMA-2026-005 saat saldo bahan titipan customer = 0 & offcut = 0
--    (b) Customer (buyer_baru / 123456) gagal ajukan retur melebihi kuota Surat Jalan
INSERT INTO orders (
    id, order_number, customer_id, po_number, order_date, top_days,
    total_order_value, required_dp_percent, drawing_file_url,
    negotiation_round, agreed_at, agreed_by_role, notes, STATUS,
    material_shortage_sheets, material_shortage_note, po_category, parent_order_id, created_at
) VALUES (
    12, 'ORD-2026-1205', 4, 'PO-MJA-005', '2026-11-28', 0,
    6000000.00, 100.00, '/uploads/drawings/DRW-MJA-005.pdf',
    1, '2026-11-28 11:00:00', 'customer',
    'Order 50 unit laci Sengon 12mm (menghabiskan seluruh 40 lembar stok konsinyasi).',
    'completed', NULL, NULL, 'regular', NULL, '2026-11-28 09:00:00'
);

INSERT INTO order_items (
    id, order_id, material_id, drawer_type_code,
    finished_length_mm, finished_width_mm, finished_height_mm, quantity, unit_price
) VALUES (
    13, 12, 5, 'DRW-LKL-400', 400.00, 350.00, 130.00, 50, 120000.00
);

-- Catat pemakaian seluruh 40 lembar konsinyasi (receipt id = 6) pada PO 12
INSERT INTO consignment_usage (
    id, consignment_receipt_id, order_id, used_quantity, usage_type, rma_request_id, used_at
) VALUES (
    8, 6, 12, 40, 'regular_po', NULL, '2026-11-29 08:30:00'
);

-- QC & Surat Jalan untuk PO 12 (50 unit terkirim & sudah diterima customer)
INSERT INTO qc_inspections (
    id, order_id, inspection_number, inspector_id, quantity_inspected,
    inspection_date, squareness_passed, dimension_passed, overall_status, certificate_pdf_url, notes
) VALUES (
    6, 12, 'QC-2026-1201', 4, 50,
    '2026-12-01 10:00:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-1201.pdf', 'Lulus QC 50 unit.'
);

INSERT INTO deliveries (
    id, order_id, qc_inspection_id, delivery_note_number, delivery_date,
    truck_plate_number, driver_name, quantity_shipped, received_status, received_date
) VALUES (
    6, 12, 6, 'SJ-2026-1201', '2026-12-02',
    'N 7712 UQ', 'Bambang', 50, TRUE, '2026-12-02'
);

INSERT INTO delivery_items (id, delivery_id, order_item_id, quantity_shipped)
VALUES (8, 6, 13, 50);

-- Invoice aktif untuk PO 12 agar bisa mengetes opsi Credit Note jika bahan kurang
INSERT INTO invoices (
    id, invoice_number, order_id, invoice_date, due_date,
    total_amount, paid_amount, credit_note_deduction, STATUS, created_at
) VALUES (
    5, 'INV-2026-1201', 12, '2026-12-02', '2026-12-16',
    6000000.00, 3000000.00, 0.00, 'partially_paid', '2026-12-02 15:00:00'
);

-- 3. Tiket RMA-2026-005 (Sudah di-ACC / verified oleh Admin, tapi BELUM ditentukan penanganannya)
--    Kondisi saat Admin klik "Tentukan Penanganan Retur":
--    - Butuh 25 unit pengganti (LVB Sengon Lokal 12mm, material_id = 5)
--    - Saldo konsinyasi customer = 0 lembar
--    - Stok offcut material_id = 5 = 0 potong
--    -> Admin akan melihat peringatan BAHAN KURANG dan bisa memilih Credit Note / PO Baru / Tanggungan Pabrik!
INSERT INTO rma_requests (
    id, rma_number, order_id, delivery_id, customer_id, request_date,
    proof_media_url, claim_reason, verification_status, action_type,
    credit_note_amount, resolution_type, material_source
) VALUES (
    5, 'RMA-2026-005', 12, 6, 4, '2026-12-04 09:15:00',
    '/uploads/rma/rma_005_sengon_retak.jpg',
    '[defect_quantity: 25] 25 unit panel depan & samping LVB Sengon 12mm retak di alur dovetail.',
    'verified', NULL, 0.00, NULL, 'none'
);

-- 4. Contoh PO 13: PO Tambah Bahan (material_topup) yang terhubung ke PO 11 (parent_order_id = 11)
--    agar langsung terlihat badge "PO Tambah Bahan — induk: PO-MJA-004" di halaman Admin
INSERT INTO orders (
    id, order_number, customer_id, po_number, order_date, top_days,
    total_order_value, required_dp_percent, drawing_file_url,
    negotiation_round, agreed_at, agreed_by_role, notes, STATUS,
    material_shortage_sheets, material_shortage_note, po_category, parent_order_id, created_at
) VALUES (
    13, 'ORD-2026-1206', 4, 'PO-MJA-004-TOPUP', '2026-12-04', 0,
    0.00, 0.00, '/uploads/drawings/DRW-MJA-004.pdf',
    1, '2026-12-04 10:00:00', 'customer',
    'PO susulan pengiriman 18 lembar LVB Sengon Lokal 12mm untuk melengkapi kekurangan PO-MJA-004.',
    'negotiating_admin_review', NULL, NULL, 'material_topup', 11, '2026-12-04 10:00:00'
);

INSERT INTO po_tracking_logs (
    id, order_id, stage, affected_quantity, status_description,
    updated_by, updated_at, notification_sent_wa, notification_sent_email
) VALUES
    (19, 12, 'Shipping', 50, 'Surat Jalan SJ-2026-1201 (50 unit) diterima UD Mebel Jaya Abadi.', 1, '2026-12-02 14:00:00', TRUE, TRUE),
    (20, 13, 'PO_Created', 18, 'PO Tambah Bahan (18 lembar LVB Sengon 12mm) diajukan untuk PO induk PO-MJA-004.', 8, '2026-12-04 10:00:00', TRUE, TRUE);