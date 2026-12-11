import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildXlsx } from '../xlsx';

describe('export Excel', () => {
  it('écrit les en-têtes et les lignes, et neutralise les formules', async () => {
    const buffer = await buildXlsx(
      'Utilisateurs',
      [
        { header: 'Nom', value: (r: { name: string; amount: number }) => r.name },
        { header: 'Montant', value: (r) => r.amount, format: '#,##0' },
      ],
      [
        { name: 'Awa Ndiaye', amount: 500000 },
        { name: '=HYPERLINK("http://x")', amount: 0 },
      ],
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.getWorksheet('Utilisateurs')!;
    expect(sheet.getRow(1).values).toEqual([undefined, 'Nom', 'Montant']);
    expect(sheet.getCell('A2').value).toBe('Awa Ndiaye');
    expect(sheet.getCell('B2').value).toBe(500000);
    expect(sheet.getCell('A3').value).toBe('\'=HYPERLINK("http://x")');
  });
});
