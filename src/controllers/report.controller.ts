import type { RequestHandler } from 'express';
import { z } from 'zod';
import { findDailyProductReport } from '../services/daily-product-report.service.js';
import { HttpError } from '../utils/http-error.js';

const reportDateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((date) => {
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  }, 'Data musi być poprawną datą w formacie YYYY-MM-DD.');

export const downloadDailyProductReport: RequestHandler = async (request, response, next) => {
  const reportDate = reportDateSchema.parse(request.params.date);
  const report = await findDailyProductReport(reportDate);
  if (!report) {
    throw new HttpError(404, 'Nie znaleziono raportu dla podanej daty.');
  }

  response.download(report.filePath, report.fileName, (error) => {
    if (error) {
      if (!response.headersSent) {
        next(error);
      } else {
        console.error('Daily product report download failed:', error);
      }
    }
  });
};
