import 'dotenv/config';
import { Queue, Worker } from 'bullmq';
import { getProductReportsDirectory } from '../config.js';
import { getDatabase } from '../database.js';
import { generateDailyProductReport } from '../services/daily-product-report.service.js';
import { cleanupInactiveAccounts } from '../services/inactive-account-cleanup.service.js';
import { getPreviousLocalDate, REPORT_TIME_ZONE } from '../services/report-date.js';
import { runMigrations } from '../services/database-migrations.js';
import { createRedisConnection } from '../queues/redis-connection.js';

const reportQueueName = 'daily-product-reports';
const reportSchedulerId = 'daily-product-reports-warsaw';
const reportJobName = 'generate-daily-product-report';
const reportSchedulePattern = '5 0 * * *';
const accountCleanupQueueName = 'inactive-account-cleanup';
const accountCleanupJobName = 'cleanup-inactive-accounts';
const accountCleanupSchedulerId = 'inactive-account-cleanup-weekly';
const accountCleanupSchedulePattern = '0 3 * * 1';

async function start(): Promise<void> {
  getProductReportsDirectory();
  await runMigrations(getDatabase());

  const reportQueueConnection = createRedisConnection();
  const reportWorkerConnection = createRedisConnection();
  const cleanupQueueConnection = createRedisConnection();
  const cleanupWorkerConnection = createRedisConnection();
  const reportQueue = new Queue(reportQueueName, { connection: reportQueueConnection });
  const cleanupQueue = new Queue(accountCleanupQueueName, { connection: cleanupQueueConnection });
  let reportWorker: Worker | undefined;
  let cleanupWorker: Worker | undefined;

  try {
    await reportQueue.removeJobScheduler(accountCleanupSchedulerId);
    await reportQueue.upsertJobScheduler(
      reportSchedulerId,
      { pattern: reportSchedulePattern, tz: REPORT_TIME_ZONE },
      {
        name: reportJobName,
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 1000 },
        },
      },
    );
    await cleanupQueue.upsertJobScheduler(
      accountCleanupSchedulerId,
      { pattern: accountCleanupSchedulePattern, tz: REPORT_TIME_ZONE },
      {
        name: accountCleanupJobName,
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 1000 },
        },
      },
    );

    reportWorker = new Worker(reportQueueName, async (job) => {
      if (job.name !== reportJobName) {
        throw new Error(`Unsupported job "${job.name}" in queue "${reportQueueName}".`);
      }

      const scheduledAt = job.opts.prevMillis;
      if (typeof scheduledAt !== 'number') {
        throw new Error('Scheduled report job is missing its scheduled timestamp.');
      }

      const reportDate = getPreviousLocalDate(scheduledAt);
      const report = await generateDailyProductReport(reportDate);
      console.log(`Generated product report for ${report.reportDate}: ${report.totalProducts} products.`);
      return { reportDate: report.reportDate, totalProducts: report.totalProducts };
    }, { connection: reportWorkerConnection, concurrency: 1 });
    cleanupWorker = new Worker(accountCleanupQueueName, async (job) => {
      if (job.name !== accountCleanupJobName) {
        throw new Error(`Unsupported job "${job.name}" in queue "${accountCleanupQueueName}".`);
      }

      const result = await cleanupInactiveAccounts();
      console.log(
        result.dryRun
          ? `Inactive account cleanup dry run: ${result.candidates} accounts would be deleted.`
          : `Inactive account cleanup deleted ${result.deleted} accounts.`,
      );
      return result;
    }, { connection: cleanupWorkerConnection, concurrency: 1 });

    reportWorker.on('failed', (job, error) => {
      console.error(`Daily product report job ${job?.id ?? 'unknown'} failed:`, error);
    });
    reportWorker.on('error', (error) => {
      console.error('Daily product report worker error:', error);
    });
    cleanupWorker.on('failed', (job, error) => {
      console.error(`Inactive account cleanup job ${job?.id ?? 'unknown'} failed:`, error);
    });
    cleanupWorker.on('error', (error) => {
      console.error('Inactive account cleanup worker error:', error);
    });

    await Promise.all([reportWorker.waitUntilReady(), cleanupWorker.waitUntilReady()]);
    console.log(`Daily product report worker scheduled for ${reportSchedulePattern} ${REPORT_TIME_ZONE}.`);
    console.log(
      `Inactive account cleanup worker scheduled for ${accountCleanupSchedulePattern} ${REPORT_TIME_ZONE}.`,
    );

    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) {
        return;
      }
      shuttingDown = true;
      try {
        await Promise.all([
          reportWorker?.close(),
          cleanupWorker?.close(),
          reportQueue.close(),
          cleanupQueue.close(),
          reportQueueConnection.quit(),
          reportWorkerConnection.quit(),
          cleanupQueueConnection.quit(),
          cleanupWorkerConnection.quit(),
          getDatabase().end(),
        ]);
      } catch (error) {
        console.error('Daily product report worker shutdown failed:', error);
        process.exitCode = 1;
      }
    };

    process.once('SIGINT', () => void shutdown());
    process.once('SIGTERM', () => void shutdown());
  } catch (error) {
    await Promise.allSettled([
      reportWorker?.close(),
      cleanupWorker?.close(),
      reportQueue.close(),
      cleanupQueue.close(),
      reportQueueConnection.quit(),
      reportWorkerConnection.quit(),
      cleanupQueueConnection.quit(),
      cleanupWorkerConnection.quit(),
      getDatabase().end(),
    ]);
    throw error;
  }
}

start().catch((error: unknown) => {
  console.error('Daily product report worker startup failed:', error);
  process.exitCode = 1;
});
