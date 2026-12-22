-- Il magazzino online di Radici (D1, SQLite). Un solo utente: enea-tech.

-- I beat salvati nell'app, mandati online dopo il collegamento (il progetto è il JSON del file .json)
CREATE TABLE beat (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  progetto TEXT NOT NULL,
  aggiornato INTEGER NOT NULL
);

-- Una proposta di Claude per beat: l'app la mostra, l'utente la usa o la scarta
CREATE TABLE proposte (
  beat_id TEXT PRIMARY KEY,
  progetto TEXT NOT NULL,
  spiegazione TEXT NOT NULL,
  base_aggiornato INTEGER NOT NULL,
  creata INTEGER NOT NULL
);

-- Le app collegate: del token si tiene solo l'impronta SHA-256
CREATE TABLE sessioni (
  hash TEXT PRIMARY KEY,
  utente TEXT NOT NULL,
  creata INTEGER NOT NULL
);

-- I collegamenti in corso: codice mostrato nell'app, valido 10 minuti e una volta sola
CREATE TABLE abbinamenti (
  codice TEXT PRIMARY KEY,
  segreto_hash TEXT NOT NULL,
  scade INTEGER NOT NULL,
  stato TEXT,
  verifier TEXT,
  utente TEXT
);
