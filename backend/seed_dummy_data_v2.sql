USE db_sumber_artha_v3;

-- Reset data transaksi agar seeder aman dijalankan berulang kali (idempotent)
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE activity_logs;
TRUNCATE TABLE po_tracking_logs;
TRUNCATE TABLE rma_requests;
TRUNCATE TABLE invoice_payments;
TRUNCATE TABLE invoices;
TRUNCATE TABLE delivery_items;
TRUNCATE TABLE deliveries;
TRUNCATE TABLE qc_inspections;
TRUNCATE TABLE cutting_patterns;
TRUNCATE TABLE cutting_jobs;
TRUNCATE TABLE consignment_usage;
TRUNCATE TABLE offcuts;
TRUNCATE TABLE component_items;
TRUNCATE TABLE order_negotiation_items;
TRUNCATE TABLE order_negotiations;
TRUNCATE TABLE order_items;
TRUNCATE TABLE dp_payments;
TRUNCATE TABLE contract_approvals;
TRUNCATE TABLE orders;
TRUNCATE TABLE consignment_receipts;
TRUNCATE TABLE materials;
TRUNCATE TABLE customer_credit_scores;
TRUNCATE TABLE customers;
TRUNCATE TABLE email_verification_tokens;
TRUNCATE TABLE pegawai;
TRUNCATE TABLE users;
TRUNCATE TABLE legal_contracts;
TRUNCATE TABLE loyalty_tiers;
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- 1. MASTER LOYALTY TIERS & KONTRAK DIGITAL
-- ============================================================================
INSERT INTO loyalty_tiers (id, tier_name, min_repeat_orders, discount_percentage, priority_level) VALUES
    (1, 'Bronze', 0, 0.00, 1),
    (2, 'Silver', 3, 2.50, 2),
    (3, 'Gold', 6, 5.00, 3),
    (4, 'Platinum', 12, 8.00, 4);

INSERT INTO legal_contracts (id, contract_title, terms_and_conditions, version, is_active, created_at) VALUES
(
    1,
    'Perjanjian Kerja Sama Produksi Make-to-Order (MTO) CV. Sumber Artha',
    CONCAT(
        'PASAL 1 — LINGKUP PEKERJAAN: CV. Sumber Artha memproduksi komponen laci kayu sesuai spesifikasi dimensi (P x L x T), gambar kerja, dan kuantitas yang disepakati pada Purchase Order ini.\n',
        'PASAL 2 — HARGA & PEMBAYARAN (BILL-BEFORE-PRODUCTION): Harga satuan dan total nilai pesanan mengikat setelah kedua pihak menyetujui negosiasi penawaran. Produksi hanya dimulai setelah Down Payment (DP) diterima dan diverifikasi oleh Admin. Sisa pembayaran mengikuti termin TOP yang tercantum.\n',
        'PASAL 3 — TOLERANSI PRESISI & QC: Pemotongan mengikuti standar mesin guillotine (kerf 3 mm, dovetail allowance 4 mm) dengan toleransi presisi dimensi ±0.5 mm dan lulus inspeksi QC sebelum penerbitan Surat Jalan.\n',
        'PASAL 4 — PEMBATALAN & KLAIM RMA: Pembatalan sepihak setelah DP diverifikasi dan bahan baku dipotong dikenakan pemotongan DP sesuai progres pengerjaan. Klaim cacat produksi (RMA) wajib disertai bukti foto/video maksimal 7 hari sejak penerimaan barang.'
    ),
    'v1.0-2026',
    TRUE,
    '2026-08-01 08:00:00'
);

-- ============================================================================
-- 2. USERS (ADMIN, OPERATOR, CUSTOMER) & DATA PEGAWAI
--    Password semua akun: 123456
-- ============================================================================
INSERT INTO users (id, username, password_hash, full_name, email, phone, role, email_verified, phone_verified, created_at) VALUES
    (1, 'demo_admin', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Budi Santoso (Admin)', 'admin@sumberartha.co.id', '081234560001', 'admin', TRUE, TRUE, '2026-08-01 08:00:00'),
    (2, 'admin_keuangan', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Siti Aminah (Finance)', 'finance@sumberartha.co.id', '081234560002', 'admin', TRUE, TRUE, '2026-08-01 08:05:00'),
    (3, 'demo_operator', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Agus Setiawan (Operator Potong)', 'operator@sumberartha.co.id', '081234560003', 'operator', TRUE, TRUE, '2026-08-01 08:10:00'),
    (4, 'operator_qc', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Hendra Wijaya (QC & Produksi)', 'qc@sumberartha.co.id', '081234560004', 'operator', TRUE, TRUE, '2026-08-01 08:15:00'),
    (5, 'demo_customer', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Rendra Pratama', 'purchasing@karyafurnitur.co.id', '081388881001', 'customer', TRUE, TRUE, '2026-08-10 09:00:00'),
    (6, 'buyer_jati', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Melisa Kusuma', 'procurement@indowoodcraft.com', '081388881002', 'customer', TRUE, TRUE, '2026-08-12 10:30:00'),
    (7, 'buyer_interior', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Dimas Nugroho', 'dimas@estetikaruang.id', '081388881003', 'customer', TRUE, TRUE, '2026-08-15 11:00:00'),
    (8, 'buyer_baru', '$2a$12$zeGetFjqpatlJSNmVNnYwOTEl/jSzQkUcDTij0JdIHqep8RomgbQi', 'Haji Sulaiman', 'sulaiman@mebeljayaabadi.co.id', '081388881004', 'customer', TRUE, TRUE, '2026-11-20 14:00:00');

INSERT INTO pegawai (id, user_id, nik, jenis_kelamin, alamat, tanggal_lahir, ktp_image_path, created_at) VALUES
    (1, 1, '3514121504880001', 'laki-laki', 'Jl. Raya Beji No. 45, Pasuruan, Jawa Timur', '1988-04-15', '/uploads/ktp/ktp_admin_budi.jpg', '2026-08-01 08:00:00'),
    (2, 2, '3514125209920002', 'perempuan', 'Perum Pandaan Asri Blok B-12, Pasuruan, Jawa Timur', '1992-09-12', '/uploads/ktp/ktp_admin_siti.jpg', '2026-08-01 08:05:00'),
    (3, 3, '3514120811900003', 'laki-laki', 'Desa Sidowayah RT 02 RW 01, Beji, Pasuruan', '1990-11-08', '/uploads/ktp/ktp_op_agus.jpg', '2026-08-01 08:10:00'),
    (4, 4, '3514122106940004', 'laki-laki', 'Desa Gununggangsir RT 04 RW 02, Beji, Pasuruan', '1994-06-21', '/uploads/ktp/ktp_op_hendra.jpg', '2026-08-01 08:15:00');

-- ============================================================================
-- 3. CUSTOMERS & DYNAMIC CREDIT SCORING
-- ============================================================================
INSERT INTO customers (id, user_id, company_name, contact_person, phone, email, address, loyalty_tier_id, created_at) VALUES
    (1, 5, 'PT Karya Furnitur Nusantara', 'Rendra Pratama', '081388881001', 'purchasing@karyafurnitur.co.id', 'Kawasan Industri PIER Blok C-14, Rembang, Pasuruan', 3, '2026-08-10 09:00:00'),
    (2, 6, 'CV Indo Woodcraft Ekspor', 'Melisa Kusuma', '081388881002', 'procurement@indowoodcraft.com', 'Jl. Raya Trosobo Km. 22, Taman, Sidoarjo', 4, '2026-08-12 10:30:00'),
    (3, 7, 'PT Estetika Ruang Mandiri', 'Dimas Nugroho', '081388881003', 'dimas@estetikaruang.id', 'Jl. Rungkut Industri III No. 28, Surabaya', 2, '2026-08-15 11:00:00'),
    (4, 8, 'UD Mebel Jaya Abadi', 'Haji Sulaiman', '081388881004', 'sulaiman@mebeljayaabadi.co.id', 'Jl. Pahlawan No. 88, Kota Pasuruan', 1, '2026-11-20 14:00:00');

INSERT INTO customer_credit_scores (id, customer_id, credit_score, recommended_credit_limit, allow_top_90, required_dp_percent, last_evaluated_at) VALUES
    (1, 1, 785, 250000000.00, TRUE, 30.00, '2026-12-01 09:00:00'),
    (2, 2, 820, 500000000.00, TRUE, 30.00, '2026-12-01 09:00:00'),
    (3, 3, 660, 100000000.00, TRUE, 40.00, '2026-12-02 10:00:00'),
    (4, 4, 440, 25000000.00, FALSE, 100.00, '2026-11-25 14:30:00');

-- ============================================================================
-- 4. MASTER MATERIAL TITIPAN CUSTOMER & RIWAYAT KONSINYASI MASUK
-- ============================================================================
INSERT INTO materials (id, customer_id, material_code, material_name, thickness_mm, default_length_mm, default_width_mm, stock_sheets, has_grain_constraint, created_at) VALUES
    (1, 1, 'MAT-KFN-POPLAR12', 'LVB Poplar Long Grain Ekspor 12mm (KFN)', 12.00, 2440.00, 1220.00, 145, TRUE, '2026-08-20 08:30:00'),
    (2, 1, 'MAT-KFN-PLY12', 'Plywood / MDF 12mm Bottom Base (KFN)', 12.00, 2440.00, 1220.00, 95, FALSE, '2026-08-20 08:35:00'),
    (3, 2, 'MAT-IWE-SENGON15', 'LVB Sengon Grade A 15mm (IWE)', 15.00, 2440.00, 1220.00, 180, TRUE, '2026-08-22 09:00:00'),
    (4, 3, 'MAT-ERM-POPLAR12', 'LVB Poplar Standard 12mm (ERM)', 12.00, 2440.00, 1220.00, 65, TRUE, '2026-08-25 10:00:00'),
    (5, 4, 'MAT-MJA-SENGON12', 'LVB Sengon Lokal 12mm (MJA)', 12.00, 2440.00, 1220.00, 40, TRUE, '2026-11-22 11:00:00');

INSERT INTO consignment_receipts (id, customer_id, receipt_number, material_id, received_quantity, remaining_quantity, length_mm, width_mm, received_date, notes, created_at) VALUES
    (1, 1, 'KNS-2026-0801', 1, 120, 25, 2440.00, 1220.00, '2026-08-25', 'Pengiriman batch 1 LVB Poplar 12mm via Truk Wingbox N 8821 UQ', '2026-08-25 10:15:00'),
    (2, 1, 'KNS-2026-0802', 2, 120, 95, 2440.00, 1220.00, '2026-08-25', 'Pengiriman batch 1 Plywood 12mm untuk alas laci', '2026-08-25 10:20:00'),
    (3, 2, 'KNS-2026-0901', 3, 250, 180, 2440.00, 1220.00, '2026-09-02', 'Pasokan LVB Sengon Ekspor 15mm milik CV Indo Woodcraft', '2026-09-02 13:00:00'),
    (4, 3, 'KNS-2026-0902', 4, 90, 65, 2440.00, 1220.00, '2026-09-05', 'Titipan LVB Poplar 12mm untuk proyek apartemen Surabaya', '2026-09-05 14:20:00'),
    (5, 1, 'KNS-2026-1101', 1, 120, 120, 2440.00, 1220.00, '2026-11-10', 'Restock LVB Poplar 12mm batch 2 untuk PO Q4 2026', '2026-11-10 09:45:00'),
    (6, 4, 'KNS-2026-1102', 5, 40, 40, 2440.00, 1220.00, '2026-11-24', 'Titipan perdana LVB Sengon 12mm UD Mebel Jaya Abadi', '2026-11-24 15:10:00');

-- ============================================================================
-- 5. PESANAN MAKE-TO-ORDER (10 PO DARI SEPT 2026 S/D HARI INI 2026-12-04)
-- ============================================================================
INSERT INTO orders (
    id, order_number, customer_id, po_number, order_date, top_days,
    total_order_value, required_dp_percent, drawing_file_url,
    negotiation_round, agreed_at, agreed_by_role, notes, status, created_at
) VALUES
    -- PO 1 (Sept 2026): Completed & Lunas 100%
    (1, 'ORD-2026-0901', 1, 'PO-KFN-081', '2026-09-03', 90, 77000000.00, 30.00, '/uploads/drawings/DRW-KFN-081.pdf', 3, '2026-09-04 14:00:00', 'customer', 'Sambungan dovetail rapat tanpa dempul, grit 240 ekspor.', 'completed', '2026-09-03 09:15:00'),
    -- PO 2 (Sept 2026): Completed + Klaim RMA Credit Note + Lunas
    (2, 'ORD-2026-0902', 2, 'PO-IWE-104', '2026-09-10', 90, 75000000.00, 30.00, '/uploads/drawings/DRW-IWE-104.pdf', 2, '2026-09-11 11:20:00', 'customer', 'Standar QC ekspor Eropa, toleransi ±0.5mm.', 'completed', '2026-09-10 10:00:00'),
    -- PO 3 (Sept/Okt 2026): Completed tapi Invoice OVERDUE (Menunggak melewati 2026-12-01)
    (3, 'ORD-2026-1001', 3, 'PO-ERM-019', '2026-09-01', 90, 33000000.00, 40.00, '/uploads/drawings/DRW-ERM-019.pdf', 2, '2026-09-02 10:00:00', 'customer', 'Laci kabinet pantry proyek apartemen.', 'completed', '2026-09-01 08:45:00'),
    -- PO 4 (Okt 2026): Partially Shipped (500/800 unit terkirim) + Invoice Partially Paid + RMA Pending
    (4, 'ORD-2026-1002', 1, 'PO-KFN-089', '2026-10-15', 90, 100000000.00, 30.00, '/uploads/drawings/DRW-KFN-089.pdf', 2, '2026-10-16 15:30:00', 'customer', 'Kirim bertahap 2 kloter armada truk.', 'partially_shipped', '2026-10-15 09:30:00'),
    -- PO 5 (Nov 2026): In Production (1 cutting completed, 1 in_progress, 1 pending)
    (5, 'ORD-2026-1101', 2, 'PO-IWE-118', '2026-11-05', 90, 160000000.00, 30.00, '/uploads/drawings/DRW-IWE-118.pdf', 2, '2026-11-06 13:10:00', 'customer', 'Order besar akhir tahun 1000 unit.', 'in_production', '2026-11-05 10:20:00'),
    -- PO 6 (Nov 2026): Ready for Production (DP sudah diverifikasi, antre potong)
    (6, 'ORD-2026-1102', 1, 'PO-KFN-095', '2026-11-18', 90, 54900000.00, 30.00, '/uploads/drawings/DRW-KFN-095.pdf', 1, '2026-11-19 09:40:00', 'admin', 'Harga sesuai kesepakatan repeat order Q4.', 'ready_for_production', '2026-11-18 11:00:00'),
    -- PO 7 (Nov 2026): DP Pending (Customer credit score rendah wajib DP 100%, bukti transfer sudah diupload)
    (7, 'ORD-2026-1103', 4, 'PO-MJA-003', '2026-11-26', 0, 15750000.00, 100.00, '/uploads/drawings/DRW-MJA-003.pdf', 2, '2026-11-27 16:00:00', 'customer', 'Pembayaran penuh di muka sesuai kebijakan skor kredit.', 'dp_pending', '2026-11-26 14:15:00'),
    -- PO 8 (Des 2026): Quote Agreed (Menunggu Customer tanda tangan kontrak digital)
    (8, 'ORD-2026-1201', 1, 'PO-KFN-101', '2026-12-02', 90, 45500000.00, 30.00, '/uploads/drawings/DRW-KFN-101.pdf', 2, '2026-12-03 14:20:00', 'customer', 'Siap lanjut tanda tangan kontrak digital.', 'quote_agreed', '2026-12-02 10:05:00'),
    -- PO 9 (Hari Ini 2026-12-04): Negotiating Customer Review (Admin baru kirim counter-offer)
    (9, 'ORD-2026-1202', 3, 'PO-ERM-025', '2026-12-04', 90, 29500000.00, 40.00, '/uploads/drawings/DRW-ERM-025.pdf', 2, NULL, NULL, 'Penyesuaian harga karena profil alur groove khusus.', 'negotiating_customer_review', '2026-12-04 08:10:00'),
    -- PO 10 (Hari Ini 2026-12-04): Negotiating Admin Review (Baru diajukan customer pagi ini)
    (10, 'ORD-2026-1203', 1, 'PO-KFN-105', '2026-12-04', 90, 62500000.00, 30.00, '/uploads/drawings/DRW-KFN-105.pdf', 1, NULL, NULL, 'Pengajuan baru pagi ini 500 unit standar 450x380x140mm.', 'negotiating_admin_review', '2026-12-04 09:30:00'),
    -- PO 11 (Showcase Material Shortage): waiting_for_material — saldo konsinyasi Sengon kurang 18 lembar
    (11, 'ORD-2026-1204', 4, 'PO-MJA-004', '2026-12-03', 0, 24000000.00, 100.00, '/uploads/drawings/DRW-MJA-004.pdf', 1, '2026-12-03 15:00:00', 'customer', 'Batch tambahan 200 unit; saldo konsinyasi bahan belum cukup untuk full produksi.', 'waiting_for_material', '2026-12-03 13:40:00');
UPDATE orders SET material_shortage_sheets = 18,
  material_shortage_note = 'LVB Sengon Lokal 12mm: kurang 18 lembar (butuh 58, saldo konsinyasi 40).'
WHERE id = 11;

-- ============================================================================
-- 6. DETAIL ITEM LACI PER PESANAN (ORDER ITEMS)
-- ============================================================================
INSERT INTO order_items (id, order_id, material_id, drawer_type_code, finished_length_mm, finished_width_mm, finished_height_mm, quantity, unit_price) VALUES
    (1, 1, 1, 'DRW-STD-450', 450.00, 380.00, 140.00, 400, 120000.00),
    (2, 1, 1, 'DRW-DEEP-500', 500.00, 420.00, 200.00, 200, 145000.00),
    (3, 2, 3, 'DRW-EXP-550', 550.00, 450.00, 180.00, 500, 150000.00),
    (4, 3, 4, 'DRW-INT-400', 400.00, 350.00, 120.00, 300, 110000.00),
    (5, 4, 1, 'DRW-STD-480', 480.00, 400.00, 150.00, 800, 125000.00),
    (6, 5, 3, 'DRW-EXP-600', 600.00, 480.00, 200.00, 1000, 160000.00),
    (7, 6, 1, 'DRW-STD-450', 450.00, 380.00, 140.00, 450, 122000.00),
    (8, 7, 5, 'DRW-LKL-400', 400.00, 350.00, 130.00, 150, 105000.00),
    (9, 8, 1, 'DRW-STD-500', 500.00, 400.00, 160.00, 350, 130000.00),
    (10, 9, 4, 'DRW-INT-450', 450.00, 380.00, 140.00, 250, 118000.00),
    (11, 10, 1, 'DRW-STD-450', 450.00, 380.00, 140.00, 500, 125000.00),
    (12, 11, 5, 'DRW-LKL-400', 400.00, 350.00, 130.00, 200, 120000.00);

-- ============================================================================
-- 7. RIWAYAT NEGOSIASI MULTI-RONDE (NEGOTIATIONS & NEGOTIATION ITEMS)
-- ============================================================================
INSERT INTO order_negotiations (id, order_id, round_number, proposed_by_role, proposed_by_user_id, action_type, proposed_total_value, proposed_top_days, proposed_dp_percent, notes, status, created_at) VALUES
    -- PO 1 (3 Ronde hingga sepakat)
    (1, 1, 1, 'customer', 5, 'initial_offer', 74000000.00, 90, 30.00, 'Penawaran awal untuk 600 unit laci.', 'countered', '2026-09-03 09:15:00'),
    (2, 1, 2, 'admin', 1, 'counter_offer', 77000000.00, 90, 30.00, 'Penyesuaian harga sesuai kalkulasi yield dovetail 2D.', 'countered', '2026-09-03 15:30:00'),
    (3, 1, 3, 'customer', 5, 'accept', 77000000.00, 90, 30.00, 'Setuju dengan harga penawaran Admin.', 'accepted', '2026-09-04 14:00:00'),
    -- PO 2
    (4, 2, 1, 'customer', 6, 'initial_offer', 72500000.00, 90, 30.00, 'Penawaran kontrak ekspor 500 unit.', 'countered', '2026-09-10 10:00:00'),
    (5, 2, 2, 'admin', 1, 'counter_offer', 75000000.00, 90, 30.00, 'Harga resmi setelah kalkulasi ketebalan 15mm.', 'accepted', '2026-09-11 11:20:00'),
    -- PO 3
    (6, 3, 1, 'customer', 7, 'initial_offer', 31500000.00, 90, 40.00, 'Pengajuan harga proyek apartemen.', 'countered', '2026-09-01 08:45:00'),
    (7, 3, 2, 'admin', 1, 'counter_offer', 33000000.00, 90, 40.00, 'Harga disesuaikan dengan ketentuan DP 40%.', 'accepted', '2026-09-02 10:00:00'),
    -- PO 4
    (8, 4, 1, 'customer', 5, 'initial_offer', 96000000.00, 90, 30.00, 'Penawaran awal 800 unit.', 'countered', '2026-10-15 09:30:00'),
    (9, 4, 2, 'admin', 1, 'counter_offer', 100000000.00, 90, 30.00, 'Harga tetap Rp 125.000/unit.', 'accepted', '2026-10-16 15:30:00'),
    -- PO 5
    (10, 5, 1, 'customer', 6, 'initial_offer', 155000000.00, 90, 30.00, 'Order volume 1000 unit.', 'countered', '2026-11-05 10:20:00'),
    (11, 5, 2, 'admin', 1, 'counter_offer', 160000000.00, 90, 30.00, 'Harga disetujui di Rp 160.000/unit.', 'accepted', '2026-11-06 13:10:00'),
    -- PO 6
    (12, 6, 1, 'customer', 5, 'initial_offer', 54900000.00, 90, 30.00, 'Repeat order standar.', 'accepted', '2026-11-19 09:40:00'),
    -- PO 7
    (13, 7, 1, 'customer', 8, 'initial_offer', 15000000.00, 90, 30.00, 'Pengajuan perdana dengan permohonan TOP 90.', 'countered', '2026-11-26 14:15:00'),
    (14, 7, 2, 'admin', 1, 'counter_offer', 15750000.00, 0, 100.00, 'Berdasarkan evaluasi skor kredit, wajib DP 100% di awal.', 'accepted', '2026-11-27 16:00:00'),
    -- PO 8
    (15, 8, 1, 'customer', 5, 'initial_offer', 44800000.00, 90, 30.00, 'Pengajuan batch Desember awal.', 'countered', '2026-12-02 10:05:00'),
    (16, 8, 2, 'admin', 1, 'counter_offer', 45500000.00, 90, 30.00, 'Harga Rp 130.000/unit disepakati.', 'accepted', '2026-12-03 14:20:00'),
    -- PO 9 (Hari Ini 2026-12-04 - Menunggu Review Customer)
    (17, 9, 1, 'customer', 7, 'initial_offer', 28000000.00, 90, 40.00, 'Penawaran awal Rp 112.000/unit.', 'countered', '2026-12-04 08:10:00'),
    (18, 9, 2, 'admin', 1, 'counter_offer', 29500000.00, 90, 40.00, 'Counter offer Rp 118.000/unit termasuk groove bawah.', 'open', '2026-12-04 09:05:00'),
    -- PO 10 (Hari Ini 2026-12-04 - Menunggu Review Admin)
    (19, 10, 1, 'customer', 5, 'initial_offer', 62500000.00, 90, 30.00, 'Penawaran awal Rp 125.000/unit untuk 500 unit.', 'open', '2026-12-04 09:30:00');

INSERT INTO order_negotiation_items (id, negotiation_id, order_item_id, proposed_unit_price, quantity, subtotal) VALUES
    (1, 1, 1, 115000.00, 400, 46000000.00),
    (2, 1, 2, 140000.00, 200, 28000000.00),
    (3, 2, 1, 120000.00, 400, 48000000.00),
    (4, 2, 2, 145000.00, 200, 29000000.00),
    (5, 3, 1, 120000.00, 400, 48000000.00),
    (6, 3, 2, 145000.00, 200, 29000000.00),
    (7, 4, 3, 145000.00, 500, 72500000.00),
    (8, 5, 3, 150000.00, 500, 75000000.00),
    (9, 6, 4, 105000.00, 300, 31500000.00),
    (10, 7, 4, 110000.00, 300, 33000000.00),
    (11, 8, 5, 120000.00, 800, 96000000.00),
    (12, 9, 5, 125000.00, 800, 100000000.00),
    (13, 10, 6, 155000.00, 1000, 155000000.00),
    (14, 11, 6, 160000.00, 1000, 160000000.00),
    (15, 12, 7, 122000.00, 450, 54900000.00),
    (16, 13, 8, 100000.00, 150, 15000000.00),
    (17, 14, 8, 105000.00, 150, 15750000.00),
    (18, 15, 9, 128000.00, 350, 44800000.00),
    (19, 16, 9, 130000.00, 350, 45500000.00),
    (20, 17, 10, 112000.00, 250, 28000000.00),
    (21, 18, 10, 118000.00, 250, 29500000.00),
    (22, 19, 11, 125000.00, 500, 62500000.00);

-- ============================================================================
-- 8. PERSETUJUAN KONTRAK DIGITAL (PO 1 S/D PO 7)
-- ============================================================================
INSERT INTO contract_approvals (id, order_id, legal_contract_id, customer_id, signer_name, signer_title, signature_image_url, contract_snapshot, ip_address, user_agent, digital_signature_hash, approved_at) VALUES
    (1, 1, 1, 1, 'Rendra Pratama', 'Purchasing Manager', '/uploads/signatures/sig_ord1.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-0901 - Rp 77.000.000', '103.145.22.10', 'Mozilla/5.0 Chrome/128.0', 'a1f89c3e91b24f68d0c7e12a99b34f56c78d90e12a34b56c78d90e12a34b5601', '2026-09-04 14:15:00'),
    (2, 2, 1, 2, 'Melisa Kusuma', 'Head of Procurement', '/uploads/signatures/sig_ord2.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-0902 - Rp 75.000.000', '182.253.41.88', 'Mozilla/5.0 Chrome/128.0', 'b2e78d4a02c35a79e1d8f23b00c45a67d89e01f23b45c67d89e01f23b45c6702', '2026-09-11 11:45:00'),
    (3, 3, 1, 3, 'Dimas Nugroho', 'Project Director', '/uploads/signatures/sig_ord3.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-1001 - Rp 33.000.000', '114.124.18.55', 'Mozilla/5.0 Safari/17.0', 'c3d67e5b13d46b80f2e9a34c11d56b78e90f12a34c56d78e90f12a34c56d7803', '2026-09-02 10:25:00'),
    (4, 4, 1, 1, 'Rendra Pratama', 'Purchasing Manager', '/uploads/signatures/sig_ord4.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-1002 - Rp 100.000.000', '103.145.22.10', 'Mozilla/5.0 Chrome/129.0', 'd4c56f6c24e57c91a3f0b45d22e67c89f01a23b45d67e89f01a23b45d67e8904', '2026-10-16 16:00:00'),
    (5, 5, 1, 2, 'Melisa Kusuma', 'Head of Procurement', '/uploads/signatures/sig_ord5.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-1101 - Rp 160.000.000', '182.253.41.88', 'Mozilla/5.0 Chrome/130.0', 'e5b45a7d35f68d02b4a1c56e33f78d90a12b34c56e78f90a12b34c56e78f9005', '2026-11-06 13:30:00'),
    (6, 6, 1, 1, 'Rendra Pratama', 'Purchasing Manager', '/uploads/signatures/sig_ord6.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-1102 - Rp 54.900.000', '103.145.22.10', 'Mozilla/5.0 Chrome/130.0', 'f6a34b8e46a79e13c5b2d67f44a89e01b23c45d67f89a01b23c45d67f89a0106', '2026-11-19 10:00:00'),
    (7, 7, 1, 4, 'Haji Sulaiman', 'Pemilik Usaha', '/uploads/signatures/sig_ord7.png', 'Snapshot Kontrak v1.0-2026 - ORD-2026-1103 - Rp 15.750.000', '36.73.112.90', 'Mozilla/5.0 Android', '07923c9f57b80f24d6c3e78a55b90f12c34d56e78a90b12c34d56e78a90b1207', '2026-11-27 16:30:00');

-- ============================================================================
-- 9. PEMBAYARAN DOWN PAYMENT (DP) — PO 1-6 VERIFIED, PO 7 PENDING ADMIN
-- ============================================================================
INSERT INTO dp_payments (id, order_id, required_dp_percent, required_dp_amount, paid_amount, payment_date, payment_proof_url, verification_status, verified_by, rejection_notes) VALUES
    (1, 1, 30.00, 23100000.00, 23100000.00, '2026-09-04 16:00:00', '/uploads/dp/dp_ord1.jpg', 'verified', 2, NULL),
    (2, 2, 30.00, 22500000.00, 22500000.00, '2026-09-11 14:20:00', '/uploads/dp/dp_ord2.jpg', 'verified', 2, NULL),
    (3, 3, 40.00, 13200000.00, 13200000.00, '2026-09-02 13:10:00', '/uploads/dp/dp_ord3.jpg', 'verified', 2, NULL),
    (4, 4, 30.00, 30000000.00, 30000000.00, '2026-10-17 09:45:00', '/uploads/dp/dp_ord4.jpg', 'verified', 2, NULL),
    (5, 5, 30.00, 48000000.00, 48000000.00, '2026-11-06 16:15:00', '/uploads/dp/dp_ord5.jpg', 'verified', 2, NULL),
    (6, 6, 30.00, 16470000.00, 16470000.00, '2026-11-19 14:00:00', '/uploads/dp/dp_ord6.jpg', 'verified', 2, NULL),
    (7, 7, 100.00, 15750000.00, 15750000.00, '2026-12-03 16:45:00', '/uploads/dp/dp_ord7_pending.jpg', 'pending', NULL, NULL);

-- ============================================================================
-- 10. BREAKDOWN KOMPONEN LACI (FRONT, BACK, SIDE_LEFT, SIDE_RIGHT, BOTTOM)
-- ============================================================================
INSERT INTO component_items (id, order_item_id, component_type, material_id, raw_length_mm, raw_width_mm, grain_orientation, quantity) VALUES
    -- Item 1 (400 unit 450x380x140 + dovetail 4mm)
    (1, 1, 'front', 1, 384.00, 140.00, 'lengthwise', 400),
    (2, 1, 'back', 1, 384.00, 140.00, 'lengthwise', 400),
    (3, 1, 'side_left', 1, 454.00, 140.00, 'lengthwise', 400),
    (4, 1, 'side_right', 1, 454.00, 140.00, 'lengthwise', 400),
    (5, 1, 'bottom', 2, 434.00, 364.00, 'any', 400),
    -- Item 3 (500 unit 550x450x180)
    (6, 3, 'front', 3, 454.00, 180.00, 'lengthwise', 500),
    (7, 3, 'back', 3, 454.00, 180.00, 'lengthwise', 500),
    (8, 3, 'side_left', 3, 554.00, 180.00, 'lengthwise', 500),
    (9, 3, 'side_right', 3, 554.00, 180.00, 'lengthwise', 500),
    (10, 3, 'bottom', 3, 534.00, 434.00, 'any', 500),
    -- Item 5 (800 unit 480x400x150)
    (11, 5, 'front', 1, 404.00, 150.00, 'lengthwise', 800),
    (12, 5, 'back', 1, 404.00, 150.00, 'lengthwise', 800),
    (13, 5, 'side_left', 1, 484.00, 150.00, 'lengthwise', 800),
    (14, 5, 'side_right', 1, 484.00, 150.00, 'lengthwise', 800),
    (15, 5, 'bottom', 2, 464.00, 384.00, 'any', 800),
    -- Item 6 (1000 unit 600x480x200)
    (16, 6, 'front', 3, 484.00, 200.00, 'lengthwise', 1000),
    (17, 6, 'back', 3, 484.00, 200.00, 'lengthwise', 1000),
    (18, 6, 'side_left', 3, 604.00, 200.00, 'lengthwise', 1000),
    (19, 6, 'side_right', 3, 604.00, 200.00, 'lengthwise', 1000),
    (20, 6, 'bottom', 3, 584.00, 464.00, 'any', 1000);

-- ============================================================================
-- 11. OFFCUTS INTERNAL & PEMAKAIAN BAHAN KONSINYASI
-- ============================================================================
INSERT INTO offcuts (id, material_id, customer_id, length_mm, width_mm, grain_orientation, status, location_tag, created_at) VALUES
    (1, 1, 1, 1180.00, 340.00, 'lengthwise', 'used', 'RAK-A1', '2026-09-06 15:00:00'),
    (2, 3, 2, 1320.00, 410.00, 'lengthwise', 'available', 'RAK-B2', '2026-09-14 16:20:00'),
    (3, 1, 1, 980.00, 290.00, 'lengthwise', 'available', 'RAK-A3', '2026-10-20 14:40:00'),
    (4, 3, 2, 1210.00, 380.00, 'lengthwise', 'reserved', 'RAK-B1', '2026-11-12 11:30:00'),
    (5, 1, 1, 860.00, 250.00, 'lengthwise', 'available', 'RAK-A2', '2026-12-04 08:50:00'),
    -- Offcut hasil split/resize kecil (showcase split cleat/support/corner)
    (6, 1, 1, 600.00, 80.00, 'any', 'available', 'RAK-A2-SPLIT', '2026-12-04 09:10:00'),
    (7, 1, 1, 400.00, 60.00, 'any', 'available', 'RAK-A2-SPLIT', '2026-12-04 09:10:00'),
    (8, 1, 1, 300.00, 50.00, 'any', 'available', 'RAK-A2-SPLIT', '2026-12-04 09:10:00'),
    -- Offcut dikunci sebagai bahan replacement RMA-2026-003 (PO 3, customer ERM)
    (9, 4, 3, 1100.00, 320.00, 'lengthwise', 'reserved', 'RAK-C1', '2026-11-21 10:00:00');

UPDATE offcuts SET allocated_to_rma_id = 3 WHERE id = 9;

INSERT INTO consignment_usage (id, consignment_receipt_id, order_id, used_quantity, usage_type, rma_request_id, used_at) VALUES
    (1, 1, 1, 35, 'regular_po', NULL, '2026-09-05 08:30:00'),
    (2, 2, 1, 25, 'regular_po', NULL, '2026-09-05 08:35:00'),
    (3, 3, 2, 30, 'regular_po', NULL, '2026-09-12 09:00:00'),
    (4, 4, 3, 25, 'regular_po', NULL, '2026-09-03 10:00:00'),
    (5, 1, 4, 60, 'regular_po', NULL, '2026-10-18 08:30:00'),
    (6, 3, 5, 40, 'regular_po', NULL, '2026-11-08 09:15:00'),
    -- Pemakaian konsinyasi untuk pengganti klaim RMA (usage_type rma_replacement)
    (7, 4, 3, 3, 'rma_replacement', 3, '2026-11-22 09:30:00');

-- ============================================================================
-- 12. CUTTING JOBS & CUTTING PATTERNS 2D (TERMASUK JOB AKTIF & PENDING HARI INI)
-- ============================================================================
INSERT INTO cutting_jobs (
    id, order_id, job_number, material_id, source_type, source_sheet_length, source_sheet_width,
    used_offcut_id, kerf_thickness_mm, dovetail_allowance_mm, yield_rate_percent, waste_rate_percent,
    status, operator_id, started_at, created_at, finished_at
) VALUES
    (1, 1, 'JOB-2026-0901-A', 1, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 88.40, 11.60, 'completed', 3, '2026-09-05 08:30:00', '2026-09-05 08:00:00', '2026-09-06 15:30:00'),
    (2, 2, 'JOB-2026-0902-A', 3, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 89.20, 10.80, 'completed', 3, '2026-09-12 09:00:00', '2026-09-12 08:30:00', '2026-09-14 16:00:00'),
    (3, 3, 'JOB-2026-1001-A', 4, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 86.50, 13.50, 'completed', 3, '2026-09-03 10:00:00', '2026-09-03 09:30:00', '2026-09-04 15:00:00'),
    (4, 4, 'JOB-2026-1002-A', 1, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 87.90, 12.10, 'completed', 3, '2026-10-18 08:30:00', '2026-10-18 08:00:00', '2026-10-20 14:30:00'),
    (5, 5, 'JOB-2026-1101-A', 3, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 90.10, 9.90, 'completed', 3, '2026-11-08 09:15:00', '2026-11-08 08:45:00', '2026-11-12 11:30:00'),
    -- Sedang dikerjakan hari ini (2026-12-04) oleh demo_operator
    (6, 5, 'JOB-2026-1101-B', 3, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 89.50, 10.50, 'in_progress', 3, '2026-12-04 07:45:00', '2026-12-03 16:00:00', NULL),
    -- Antrean pending belum diklaim operator (siap dites operator)
    (7, 5, 'JOB-2026-1101-C', 3, 'offcut', 1210.00, 380.00, 4, 3.00, 4.00, 85.00, 15.00, 'pending', NULL, NULL, '2026-12-04 08:00:00', NULL),
    (8, 6, 'JOB-2026-1102-A', 1, 'consignment', 2440.00, 1220.00, NULL, 3.00, 4.00, 88.10, 11.90, 'pending', NULL, NULL, '2026-12-04 08:30:00', NULL);

INSERT INTO cutting_patterns (id, cutting_job_id, component_item_id, label, pos_x, pos_y, width_mm, height_mm, cut_step_order, is_offcut_usable) VALUES
    (1, 6, 16, 'Front Panel #1', 0.00, 0.00, 484.00, 200.00, 1, FALSE),
    (2, 6, 17, 'Back Panel #1', 487.00, 0.00, 484.00, 200.00, 2, FALSE),
    (3, 6, 18, 'Side Left #1', 974.00, 0.00, 604.00, 200.00, 3, FALSE),
    (4, 6, 19, 'Side Right #1', 1581.00, 0.00, 604.00, 200.00, 4, FALSE),
    (5, 6, 20, 'Bottom Base #1', 0.00, 203.00, 584.00, 464.00, 5, TRUE);

-- ============================================================================
-- 13. INSPEKSI QC & PENGIRIMAN SURAT JALAN PARSIAL
-- ============================================================================
INSERT INTO qc_inspections (id, order_id, inspection_number, inspector_id, quantity_inspected, inspection_date, squareness_passed, dimension_passed, overall_status, certificate_pdf_url, notes) VALUES
    (1, 1, 'QC-2026-0901', 4, 350, '2026-09-09 14:00:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-0901.pdf', 'Kloter 1 lulus uji siku & presisi ±0.2mm.'),
    (2, 1, 'QC-2026-0902', 4, 250, '2026-09-14 15:00:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-0902.pdf', 'Kloter 2 pelunasan kuantitas PO lulus QC.'),
    (3, 2, 'QC-2026-0903', 4, 500, '2026-09-18 11:30:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-0903.pdf', 'Lulus inspeksi ekspor 500 unit.'),
    (4, 3, 'QC-2026-0904', 4, 300, '2026-09-06 16:00:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-0904.pdf', 'Lulus inspeksi 300 unit proyek apartemen.'),
    (5, 4, 'QC-2026-1001', 4, 500, '2026-11-11 14:20:00', TRUE, TRUE, 'passed', '/uploads/qc/QC-2026-1001.pdf', 'Batch 1 (500 unit) lulus QC siap kirim.');

INSERT INTO deliveries (id, order_id, qc_inspection_id, delivery_note_number, delivery_date, truck_plate_number, driver_name, quantity_shipped, received_status, received_date) VALUES
    (1, 1, 1, 'SJ-2026-0901', '2026-09-10', 'N 9124 UQ', 'Supriyadi', 350, TRUE, '2026-09-10'),
    (2, 1, 2, 'SJ-2026-0902', '2026-09-15', 'N 9124 UQ', 'Supriyadi', 250, TRUE, '2026-09-15'),
    (3, 2, 3, 'SJ-2026-0903', '2026-09-19', 'L 8432 BK', 'Slamet Riyadi', 500, TRUE, '2026-09-19'),
    (4, 3, 4, 'SJ-2026-0904', '2026-09-07', 'W 9011 XZ', 'Joko Purnomo', 300, TRUE, '2026-09-07'),
    (5, 4, 5, 'SJ-2026-1101', '2026-11-12', 'N 8821 UQ', 'Supriyadi', 500, TRUE, '2026-11-12');

INSERT INTO delivery_items (id, delivery_id, order_item_id, quantity_shipped) VALUES
    (1, 1, 1, 250),
    (2, 1, 2, 100),
    (3, 2, 1, 150),
    (4, 2, 2, 100),
    (5, 3, 3, 500),
    (6, 4, 4, 300),
    (7, 5, 5, 500);

-- ============================================================================
-- 14. INVOICES TOP 90 HARI & PENCATATAN PELUNASAN (PAID, PARTIALLY_PAID, OVERDUE)
-- ============================================================================
INSERT INTO invoices (id, invoice_number, order_id, invoice_date, due_date, total_amount, paid_amount, status, created_at) VALUES
    (1, 'INV-2026-0901', 1, '2026-09-15', '2026-12-14', 77000000.00, 77000000.00, 'paid', '2026-09-15 16:00:00'),
    (2, 'INV-2026-0902', 2, '2026-09-19', '2026-12-18', 75000000.00, 75000000.00, 'paid', '2026-09-19 15:30:00'),
    -- Jatuh tempo 2026-12-01 (sudah lewat per 2026-12-04 -> status overdue)
    (3, 'INV-2026-1001', 3, '2026-09-02', '2026-12-01', 33000000.00, 13200000.00, 'overdue', '2026-09-07 14:00:00'),
    -- Tagihan parsial 500 unit terkirim (Rp 62.500.000), baru terpotong DP Rp 30.000.000
    (4, 'INV-2026-1101', 4, '2026-11-12', '2027-02-10', 62500000.00, 30000000.00, 'partially_paid', '2026-11-12 16:30:00');

-- Showcase Credit Note Deduction: PO 3 (overdue) terpotong Credit Note RMA-2026-003 (3 × Rp 110.000)
UPDATE invoices SET credit_note_deduction = 330000.00 WHERE order_id = 3;
-- Showcase lunas via credit note penuh: PO 2 sudah paid, deduction dicatat historis (RMA-2026-001)
UPDATE invoices SET credit_note_deduction = 1500000.00 WHERE order_id = 2;

INSERT INTO invoice_payments (id, invoice_id, payment_number, payment_date, amount_paid, payment_method, payment_proof_url, verification_status, verified_by, notes, created_at) VALUES
    (1, 1, 'PAY-2026-0901', '2026-09-04', 23100000.00, 'bank_transfer', '/uploads/dp/dp_ord1.jpg', 'verified', 2, 'Alokasi DP 30% terverifikasi.', '2026-09-04 16:00:00'),
    (2, 1, 'PAY-2026-1005', '2026-10-28', 53900000.00, 'bank_transfer', '/uploads/payments/pay_inv1_final.jpg', 'verified', 2, 'Pelunasan lebih awal sebelum jatuh tempo TOP 90.', '2026-10-28 11:20:00'),
    (3, 2, 'PAY-2026-0902', '2026-09-11', 22500000.00, 'bank_transfer', '/uploads/dp/dp_ord2.jpg', 'verified', 2, 'Alokasi DP 30% terverifikasi.', '2026-09-11 14:20:00'),
    (4, 2, 'PAY-2026-1008', '2026-10-25', 1500000.00, 'credit_note', NULL, 'verified', 2, 'Potongan Credit Note RMA-2026-001 (10 unit cacat).', '2026-10-25 10:00:00'),
    (5, 2, 'PAY-2026-1102', '2026-11-15', 51000000.00, 'giro', '/uploads/payments/pay_inv2_giro.jpg', 'verified', 2, 'Pelunasan bilyet giro kliring BCA.', '2026-11-15 14:10:00'),
    (6, 3, 'PAY-2026-0903', '2026-09-02', 13200000.00, 'bank_transfer', '/uploads/dp/dp_ord3.jpg', 'verified', 2, 'Alokasi DP 40% (sisa Rp 19.800.000 overdue).', '2026-09-02 13:10:00'),
    (7, 4, 'PAY-2026-1009', '2026-10-17', 30000000.00, 'bank_transfer', '/uploads/dp/dp_ord4.jpg', 'verified', 2, 'Alokasi DP 30% pada tagihan pengiriman tahap 1.', '2026-10-17 09:45:00');

-- ============================================================================
-- 15. KLAIM RETUR & CACAT PRODUKSI (RMA ENGINE)
-- ============================================================================
INSERT INTO rma_requests (id, rma_number, order_id, delivery_id, customer_id, request_date, proof_media_url, claim_reason, verification_status, action_type, credit_note_amount, resolution_type, material_source) VALUES
    (1, 'RMA-2026-001', 2, 3, 2, '2026-09-22 10:15:00', '/uploads/rma/rma_001_dovetail.mp4', '10 unit panel samping mengalami gompal pada sudut sambungan dovetail.', 'verified', 'credit_note', 1500000.00, 'credit_note', 'none'),
    -- Klaim baru masuk hari ini (2026-12-04) menunggu keputusan Admin
    (2, 'RMA-2026-002', 4, 5, 1, '2026-12-04 08:40:00', '/uploads/rma/rma_002_groove.jpg', '5 unit alur bottom base kurang dalam 1mm sehingga alas sulit masuk.', 'pending', NULL, 0.00, NULL, 'none'),
    -- Showcase RMA replacement via offcut internal (sudah selesai, job rework tersedia)
    (3, 'RMA-2026-003', 3, 4, 3, '2026-11-20 09:50:00', '/uploads/rma/rma_003_side.jpg', '[defect_quantity: 3] 3 unit side panel tergores permukaan saat packing.', 'verified', 'replacement', 0.00, 'replacement', 'internal_offcut'),
    -- Showcase RMA replacement tanggungan pabrik (konsinyasi customer habis)
    (4, 'RMA-2026-004', 4, 5, 1, '2026-12-03 14:25:00', '/uploads/rma/rma_004_corner.jpg', '[defect_quantity: 2] 2 unit corner dovetail pecah saat pengiriman kloter 1.', 'verified', 'replacement', 0.00, 'replacement', 'company_expense');

-- ============================================================================
-- 16. LIVE PO TRACKING LOGS & OPERATOR ACTIVITY LOGS
-- ============================================================================
INSERT INTO po_tracking_logs (id, order_id, stage, affected_quantity, status_description, updated_by, updated_at, notification_sent_wa, notification_sent_email) VALUES
    (1, 1, 'PO_Created', 600, 'PO-KFN-081 dibuat oleh PT Karya Furnitur Nusantara.', 5, '2026-09-03 09:15:00', TRUE, TRUE),
    (2, 1, 'Quote_Agreed', 600, 'Penawaran Rp 77.000.000 disepakati kedua pihak.', 5, '2026-09-04 14:00:00', TRUE, TRUE),
    (3, 1, 'Contract_Signed', 600, 'Kontrak digital ditandatangani dengan hash SHA-256.', 5, '2026-09-04 14:15:00', TRUE, TRUE),
    (4, 1, 'DP_Verified', 600, 'DP 30% (Rp 23.100.000) diverifikasi Finance.', 2, '2026-09-04 16:00:00', TRUE, TRUE),
    (5, 1, 'Cutting', 600, 'Pemotongan 2D selesai dengan yield 88.40%.', 3, '2026-09-06 15:30:00', TRUE, FALSE),
    (6, 1, 'QC_Inspection', 600, 'Seluruh 600 unit lolos uji kesikuan & presisi QC.', 4, '2026-09-14 15:00:00', TRUE, TRUE),
    (7, 1, 'Completed', 600, 'Seluruh pesanan 600 unit telah terkirim dan diterima.', 1, '2026-09-15 17:00:00', TRUE, TRUE),
    (8, 4, 'Shipping', 500, 'Surat Jalan SJ-2026-1101 (500 unit) diterima customer.', 1, '2026-11-12 16:00:00', TRUE, TRUE),
    (9, 5, 'Cutting', 1000, 'Cutting Job B sedang berjalan di mesin guillotine.', 3, '2026-12-04 07:45:00', TRUE, FALSE),
    (10, 6, 'DP_Verified', 450, 'DP 30% terverifikasi, masuk antrean cutting.', 2, '2026-11-19 14:00:00', TRUE, TRUE),
    (11, 7, 'Contract_Signed', 150, 'Kontrak ditandatangani, menunggu verifikasi DP 100%.', 8, '2026-11-27 16:30:00', TRUE, TRUE),
    (12, 8, 'Quote_Agreed', 350, 'Harga sepakat, menunggu tanda tangan kontrak digital.', 5, '2026-12-03 14:20:00', TRUE, TRUE),
    (13, 9, 'Counter_Offer', 250, 'Admin mengirim penawaran balik Ronde 2.', 1, '2026-12-04 09:05:00', TRUE, TRUE),
    (14, 10, 'Offer_Submitted', 500, 'Pengajuan PO baru & penawaran awal dikirim customer.', 5, '2026-12-04 09:30:00', TRUE, TRUE),
    (15, 11, 'PO_Created', 200, 'PO ditandai waiting_for_material. Kekurangan bahan: LVB Sengon Lokal 12mm kurang 18 lembar. Menunggu pengiriman bahan susulan dari Customer.', 2, '2026-12-04 08:20:00', TRUE, TRUE),
    (16, 3, 'QC_Inspection', 3, 'Klaim RMA-2026-003 diselesaikan dengan Replacement (sumber bahan: internal_offcut).', 2, '2026-11-22 09:35:00', TRUE, TRUE),
    (17, 4, 'QC_Inspection', 2, 'Klaim RMA-2026-004 diselesaikan dengan Replacement (sumber bahan: company_expense).', 2, '2026-12-03 15:10:00', TRUE, TRUE);

INSERT INTO activity_logs (id, user_id, order_id, action_type, module_name, reference_id, description, ip_address, created_at) VALUES
    (1, 3, 1, 'FINISH_CUTTING', 'cutting_jobs', 1, 'Menyelesaikan JOB-2026-0901-A (Yield 88.40%, Waste 11.60%).', '192.168.1.21', '2026-09-06 15:30:00'),
    (2, 4, 1, 'SUBMIT_QC', 'qc_inspections', 1, 'Inspeksi QC-2026-0901 dinyatakan PASSED untuk 350 unit.', '192.168.1.22', '2026-09-09 14:00:00'),
    (3, 3, 2, 'FINISH_CUTTING', 'cutting_jobs', 2, 'Menyelesaikan JOB-2026-0902-A (Yield 89.20%).', '192.168.1.21', '2026-09-14 16:00:00'),
    (4, 3, 4, 'FINISH_CUTTING', 'cutting_jobs', 4, 'Menyelesaikan JOB-2026-1002-A (Yield 87.90%).', '192.168.1.21', '2026-10-20 14:30:00'),
    (5, 4, 4, 'SUBMIT_QC', 'qc_inspections', 5, 'Inspeksi QC-2026-1001 PASSED (500 unit batch 1).', '192.168.1.22', '2026-11-11 14:20:00'),
    (6, 3, 5, 'FINISH_CUTTING', 'cutting_jobs', 5, 'Menyelesaikan JOB-2026-1101-A (Yield 90.10%) dan menyimpan offcut RAK-B1.', '192.168.1.21', '2026-11-12 11:30:00'),
    (7, 3, 5, 'START_CUTTING', 'cutting_jobs', 6, 'Memulai eksekusi pemotongan JOB-2026-1101-B (1000 unit LVB Sengon 15mm).', '192.168.1.21', '2026-12-04 07:45:00'),
    (8, 3, 5, 'INPUT_OFFCUT', 'offcuts', 5, 'Mencatat sisa potongan layak pakai 860x250mm di RAK-A2.', '192.168.1.21', '2026-12-04 08:50:00');