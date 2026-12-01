-- pgvector eklentisi (ADR-039). docker-compose ve CI pgvector/pgvector:pg17 imajını kullanır.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "answer_embeddings" (
	"answer_id" text NOT NULL,
	"model" text NOT NULL,
	"content_hash" text NOT NULL,
	"embedding" vector NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "answer_embeddings_answer_id_model_pk" PRIMARY KEY("answer_id","model")
);
--> statement-breakpoint
ALTER TABLE "answer_embeddings" ADD CONSTRAINT "answer_embeddings_answer_id_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "public"."answers"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Varsayılan model (bge-m3, 1024 boyut) için yaklaşık en yakın komşu index'i. Başka bir modele geçilirse
-- o modelin boyutuyla yeni bir index migration'ı eklenir; sorgu aynı ifadeyi (embedding::vector(N)) kullanmalı.
CREATE INDEX "answer_embeddings_bge_m3_hnsw" ON "answer_embeddings"
  USING hnsw (("embedding"::vector(1024)) vector_cosine_ops) WHERE "model" = 'bge-m3';
