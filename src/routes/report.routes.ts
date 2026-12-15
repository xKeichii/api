import { Router } from 'express';
import {
  downloadDailyProductReport,
  listDailyProductReports,
} from '../controllers/report.controller.js';
import { authorize } from '../middleware/authorize.js';
import { requireAuth } from '../middleware/require-auth.js';

export const reportRouter = Router();

reportRouter.get('/', requireAuth, authorize('admin'), listDailyProductReports);
reportRouter.get('/:date/download', requireAuth, authorize('admin'), downloadDailyProductReport);
