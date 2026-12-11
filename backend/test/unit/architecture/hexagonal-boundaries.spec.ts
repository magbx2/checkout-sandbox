import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MODULES_ROOT = join(__dirname, '../../../src/modules');

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith('.ts') ? [path] : [];
  });

const importsOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/from\s+'([^']+)'/g)].map((match) => match[1] ?? '');

describe('Hexagonal boundaries', () => {
  const files = walk(MODULES_ROOT);

  it('keeps domain free of NestJS, TypeORM and HTTP imports', () => {
    const domainFiles = files.filter((file) => file.includes('/domain/'));
    expect(domainFiles.length).toBeGreaterThan(0);
    for (const file of domainFiles) {
      for (const source of importsOf(file)) {
        expect(source).not.toMatch(/^@nestjs\//);
        expect(source).not.toMatch(/^typeorm$/);
        expect(source).not.toMatch(/^express$/);
      }
    }
  });

  it('keeps application independent from infrastructure', () => {
    const applicationFiles = files.filter((file) => file.includes('/application/'));
    expect(applicationFiles.length).toBeGreaterThan(0);
    for (const file of applicationFiles) {
      for (const source of importsOf(file)) {
        expect(source).not.toContain('/infrastructure/');
      }
    }
  });

  it('keeps controllers free of ORM imports', () => {
    const interfaceFiles = files.filter((file) => file.includes('/interface/'));
    expect(interfaceFiles.length).toBeGreaterThan(0);
    for (const file of interfaceFiles) {
      for (const source of importsOf(file)) {
        expect(source).not.toMatch(/^typeorm$/);
      }
    }
  });
});
