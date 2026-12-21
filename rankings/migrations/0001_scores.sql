CREATE TABLE scores (
  stage INTEGER NOT NULL,
  player TEXT NOT NULL,
  chain INTEGER NOT NULL,
  pearls INTEGER NOT NULL,
  combo INTEGER NOT NULL,
  ratio REAL GENERATED ALWAYS AS (1.0 * chain / pearls) STORED,
  PRIMARY KEY (stage, player)
);
CREATE INDEX scores_by_rank ON scores(stage, ratio DESC, player);
