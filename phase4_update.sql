-- 1. Update customers table with more fields
ALTER TABLE customers ADD COLUMN type TEXT DEFAULT 'business'; -- 'business' or 'private'
ALTER TABLE customers ADD COLUMN zip_code TEXT;
ALTER TABLE customers ADD COLUMN city TEXT;
ALTER TABLE customers ADD COLUMN country TEXT DEFAULT 'Nederland';

-- 2. Update invoices table with VAT settings
ALTER TABLE invoices ADD COLUMN vat_type TEXT DEFAULT 'incl_21'; -- 'excl', 'incl_9', 'incl_21', 'exempt'
