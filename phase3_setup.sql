-- 1. Create customers table
CREATE TABLE customers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  company TEXT,
  address TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create leads (Sales) table
CREATE TABLE leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  value DECIMAL(12, 2),
  status TEXT NOT NULL, -- e.g., 'new', 'contacted', 'quote', 'won', 'lost'
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Create production_orders table
CREATE TABLE production_orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL, -- e.g., 'queue', 'assembly', 'qa', 'ready', 'delivered'
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Enable RLS
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_orders ENABLE ROW LEVEL SECURITY;

-- 5. Policies
CREATE POLICY "Allow authenticated users to manage customers" ON customers FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow authenticated users to manage leads" ON leads FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow authenticated users to manage production_orders" ON production_orders FOR ALL TO authenticated USING (true);

-- 6. Add customer_id to documents for linking
ALTER TABLE documents ADD COLUMN customer_id UUID REFERENCES customers(id) ON DELETE SET NULL;
