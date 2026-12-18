-- 1. Create the documents table for metadata
CREATE TABLE documents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  file_name TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  file_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  category_id TEXT NOT NULL,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Enable Row Level Security (RLS) on the table
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;

-- 3. Create policies so authenticated users can read and insert
CREATE POLICY "Allow authenticated users to read documents"
ON documents FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Allow authenticated users to insert documents"
ON documents FOR INSERT
TO authenticated
WITH CHECK (true);

-- 4. Set up the Storage Bucket (this creates a bucket named 'documents')
INSERT INTO storage.buckets (id, name, public) 
VALUES ('documents', 'documents', true);

-- 5. Create storage policies for the bucket
CREATE POLICY "Allow authenticated users to read storage"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'documents');

CREATE POLICY "Allow authenticated users to upload storage"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'documents');
