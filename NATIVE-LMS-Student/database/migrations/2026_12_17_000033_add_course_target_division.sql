-- Menambahkan kolom target_division pada tabel courses portal Student untuk highlight course mandatory per divisi
ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS target_division VARCHAR(120) NULL AFTER category;

