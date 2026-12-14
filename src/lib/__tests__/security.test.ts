import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function walkFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const SRC_DIR = path.resolve(__dirname, '../..');

describe('Auditoria estática de segurança', () => {
  const allSrcFiles = walkFiles(SRC_DIR).filter((f) => !f.includes('__tests__'));

  it('nenhum arquivo client-side importa supabase/admin ou referencia SUPABASE_SERVICE_ROLE_KEY', () => {
    for (const file of allSrcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const isClient = content.startsWith("'use client'") || content.startsWith('"use client"');
      if (isClient) {
        expect(content, `Client file ${file} não pode importar supabase/admin`).not.toContain(
          'supabase/admin'
        );
        expect(
          content,
          `Client file ${file} não pode referenciar SUPABASE_SERVICE_ROLE_KEY`
        ).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      }
    }
  });

  it('todas as rotas em src/app/api/admin/ validam requireAdminUser()', () => {
    const adminApiDir = path.join(SRC_DIR, 'app', 'api', 'admin');
    const routeFiles = walkFiles(adminApiDir).filter((f) => f.endsWith('route.ts'));
    expect(routeFiles.length).toBeGreaterThan(0);

    for (const file of routeFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Rota admin ${file} deve chamar requireAdminUser()`).toContain(
        'requireAdminUser()'
      );
    }
  });

  it('nenhum arquivo de código usa dangerouslySetInnerHTML ou eval()', () => {
    for (const file of allSrcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, `Uso proibido de dangerouslySetInnerHTML em ${file}`).not.toContain(
        'dangerouslySetInnerHTML'
      );
      expect(content, `Uso proibido de eval() em ${file}`).not.toMatch(/\beval\s*\(/);
    }
  });
});
