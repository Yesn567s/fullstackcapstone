-- Migrasi: Material Shortage & Top-Up + Penyelesaian RMA (Credit Note / Replacement)
-- Jalankan: mysql -u root -p db_sumber_artha_v3 < backend/migrations/20261204_material_shortage_rma.sql
USE db_sumber_artha_v3;

-- 1. Status 'waiting_for_material' ditambahkan TANPA menghapus enum lama
--    (catatan: enum di db_sumberartha.sql juga memuat status alur negosiasi buyer).
ALTER TABLE orders
MODIFY COLUMN status ENUM(
    'draft',
    'negotiating_admin_review',
    'negotiating_customer_review',
    'quote_agreed',
    'contract_signed',
    'dp_pending',
    'waiting_for_material',
    'ready_for_production',
    'in_production',
    'qc_pending',
    'partially_shipped',
    'completed',
    'cancelled'
) DEFAULT 'draft',
ADD COLUMN material_shortage_sheets INT NULL AFTER status,
ADD COLUMN material_shortage_note VARCHAR(255) NULL AFTER material_shortage_sheets;

-- 2. Bedakan pemakaian bahan reguler vs pengganti klaim RMA
ALTER TABLE consignment_usage
ADD COLUMN usage_type ENUM('regular_po', 'rma_replacement') DEFAULT 'regular_po' AFTER used_quantity,
ADD COLUMN rma_request_id INT NULL AFTER cutting_job_id,
ADD CONSTRAINT fk_consignment_usage_rma FOREIGN KEY (rma_request_id) REFERENCES rma_requests(id) ON DELETE SET NULL;

-- 3. Lacak alokasi spesifik stok offcut (menambal kekurangan PO atau RMA)
ALTER TABLE offcuts
ADD COLUMN allocated_to_po_id INT NULL AFTER status,
ADD COLUMN allocated_to_rma_id INT NULL AFTER allocated_to_po_id,
ADD CONSTRAINT fk_offcuts_po FOREIGN KEY (allocated_to_po_id) REFERENCES orders(id) ON DELETE SET NULL,
ADD CONSTRAINT fk_offcuts_rma FOREIGN KEY (allocated_to_rma_id) REFERENCES rma_requests(id) ON DELETE SET NULL;

-- 4. Detail sumber bahan & jenis penyelesaian RMA
ALTER TABLE rma_requests
MODIFY COLUMN resolution_type ENUM('replacement', 'credit_note', 'rework_resize') NULL,
ADD COLUMN material_source ENUM('customer_consignment', 'internal_offcut', 'company_expense', 'none') DEFAULT 'none' AFTER resolution_type;

-- 5. Pemotongan tagihan otomatis dari Credit Note RMA
ALTER TABLE invoices
ADD COLUMN credit_note_deduction DECIMAL(15,2) DEFAULT 0.00 AFTER paid_amount;
