-- Listenin kullandığı soru+cevap vektörleri (model = 'bge-m3#qa') için HNSW index (ADR-039).
-- 0004 sadece soru vektörleri ('bge-m3') için index açmıştı; liste araması bütün tabloyu tarıyordu.
-- Sorgu aynı ifadeyi kullanmalı: embedding::vector(1024) (core/rag/search.ts → castEmbedding).
CREATE INDEX IF NOT EXISTS "answer_embeddings_bge_m3_qa_hnsw" ON "answer_embeddings"
  USING hnsw (("embedding"::vector(1024)) vector_cosine_ops) WHERE "model" = 'bge-m3#qa';
