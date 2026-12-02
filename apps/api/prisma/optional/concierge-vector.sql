-- Opt-in staging setup. Run explicitly, not as a deployment migration.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS concierge_offer_embeddings (
  deal_id text NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  model text NOT NULL,
  content_hash text NOT NULL,
  embedding vector(1536) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (deal_id, model)
);
