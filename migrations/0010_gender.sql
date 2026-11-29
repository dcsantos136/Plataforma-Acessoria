ALTER TABLE users ADD COLUMN gender TEXT NOT NULL DEFAULT 'prefiro_nao_informar'
  CHECK(gender IN ('feminino','masculino','nao_binario','prefiro_nao_informar'));
