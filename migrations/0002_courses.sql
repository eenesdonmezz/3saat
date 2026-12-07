-- Ders başına kod: bir akademisyenin birden çok dersi olur, her dersin kendi
-- 6 haneli kodu ve kendi dosyaları vardır. Öğrenci bir dersin kodunu girince
-- sadece o derse paylaşılan dosyaları görür.
--
-- Geçiş: her akademisyenin mevcut kodu, adı "Dersim" olan ilk dersinin kodu
-- olur (öğrencilerin bildiği kod değişmez). Mevcut dosyalar o derse bağlanır.

CREATE TABLE courses (
  id              TEXT PRIMARY KEY,
  owner_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  code            TEXT NOT NULL UNIQUE CHECK (length(code) = 6),
  created_at      INTEGER NOT NULL,
  code_updated_at INTEGER NOT NULL
);
CREATE INDEX courses_owner_idx ON courses(owner_id, created_at);

-- Rastgele UUID v4 (API kimlikleri UUID olarak doğrular)
INSERT INTO courses (id, owner_id, name, code, created_at, code_updated_at)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-'
         || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       owner_id, 'Dersim', code, updated_at, updated_at
  FROM course_codes;

ALTER TABLE files ADD COLUMN course_id TEXT REFERENCES courses(id);
UPDATE files SET course_id = (SELECT c.id FROM courses c WHERE c.owner_id = files.owner_id);
CREATE INDEX files_course_idx ON files(course_id, status, shared_at);

DROP TABLE course_codes;
