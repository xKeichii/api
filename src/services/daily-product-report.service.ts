import { randomUUID } from 'node:crypto';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { finished } from 'node:stream/promises';
import PDFDocument from 'pdfkit';
import type { RowDataPacket } from 'mysql2';
import { getProductReportsDirectory } from '../config.js';
import { getDatabase } from '../database.js';
import { getUtcDateRange } from './report-date.js';

interface ProductCountRow extends RowDataPacket {
  total: number | string;
}

interface DailyProductReportRow extends RowDataPacket {
  report_date: Date | string;
  total_products: number | string;
  generated_at: Date | string;
}

export interface DailyProductReport {
  reportDate: string;
  totalProducts: string;
  fileName: string;
  filePath: string;
}

export interface DailyProductReportListItem {
  reportDate: string;
  totalProducts: string;
  generatedAt: string;
  downloadUrl: string;
}

function getReportFileName(reportDate: string): string {
  return `products-added-${reportDate}.pdf`;
}

function getReportFilePath(fileName: string): string {
  return resolve(getProductReportsDirectory(), fileName);
}

async function createReportPdf(reportDate: string, totalProducts: string, filePath: string): Promise<void> {
  const directory = resolve(getProductReportsDirectory());
  await mkdir(directory, { recursive: true });

  const temporaryPath = resolve(directory, `.report-${randomUUID()}.tmp`);
  const output = createWriteStream(temporaryPath, { flags: 'wx' });
  const document = new PDFDocument({ size: 'A4', margin: 56 });
  document.on('error', (error: Error) => output.destroy(error));
  document.pipe(output);
  document.fontSize(20).text('Dzienny raport dodanych produktow');
  document.moveDown();
  document.fontSize(12).text(`Data raportu: ${reportDate} (Europe/Warsaw)`);
  document.moveDown(0.5);
  document.fontSize(14).text(`Dodane produkty: ${totalProducts}`);
  document.moveDown();
  document.fontSize(9).fillColor('#666666')
    .text('Raport liczy rekordy produktow dodane w tym dniu.');
  document.end();

  try {
    await finished(output);
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
}

export async function generateDailyProductReport(reportDate: string): Promise<DailyProductReport> {
  const { start, end } = getUtcDateRange(reportDate);
  const connection = await getDatabase().getConnection();
  let totalProducts: string;
  try {
    await connection.query("SET time_zone = '+00:00'");
    const [countRows] = await connection.execute<ProductCountRow[]>(
      `SELECT COUNT(*) AS total
       FROM product_additions
       WHERE added_at >= ? AND added_at < ?`,
      [start, end],
    );
    totalProducts = String(countRows[0]?.total ?? 0);
  } finally {
    connection.release();
  }

  const fileName = getReportFileName(reportDate);
  const filePath = getReportFilePath(fileName);

  await createReportPdf(reportDate, totalProducts, filePath);
  await getDatabase().execute(
    `INSERT INTO daily_product_reports (report_date, total_products)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE
       total_products = VALUES(total_products),
       generated_at = CURRENT_TIMESTAMP`,
    [reportDate, totalProducts],
  );

  return { reportDate, totalProducts, fileName, filePath };
}

export async function findDailyProductReport(reportDate: string): Promise<DailyProductReport | null> {
  const [rows] = await getDatabase().execute<DailyProductReportRow[]>(
    `SELECT report_date, total_products
     FROM daily_product_reports
     WHERE report_date = ?`,
    [reportDate],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  const fileName = getReportFileName(reportDate);
  const filePath = getReportFilePath(fileName);
  try {
    await access(filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }

  return {
    reportDate,
    totalProducts: String(row.total_products),
    fileName,
    filePath,
  };
}

export async function listDailyProductReports(page: number, limit: number) {
  const offset = (page - 1) * limit;
  const [rows] = await getDatabase().execute<DailyProductReportRow[]>(
    `SELECT report_date, total_products, generated_at
     FROM daily_product_reports
     ORDER BY report_date DESC
     LIMIT ? OFFSET ?`,
    [limit, offset],
  );
  const [countRows] = await getDatabase().execute<ProductCountRow[]>(
    'SELECT COUNT(*) AS total FROM daily_product_reports',
  );

  const items: DailyProductReportListItem[] = rows.map((row) => {
    const reportDate = row.report_date instanceof Date
      ? row.report_date.toISOString().slice(0, 10)
      : row.report_date.slice(0, 10);
    const generatedAt = row.generated_at instanceof Date
      ? row.generated_at.toISOString()
      : new Date(
        row.generated_at.includes('T')
          ? row.generated_at
          : `${row.generated_at.replace(' ', 'T')}Z`,
      ).toISOString();

    return {
      reportDate,
      totalProducts: String(row.total_products),
      generatedAt,
      downloadUrl: `/api/reports/${reportDate}/download`,
    };
  });

  return {
    items,
    page,
    limit,
    total: Number(countRows[0]?.total ?? 0),
  };
}
