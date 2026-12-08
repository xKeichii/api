import 'dotenv/config';
import { Queue, Worker } from 'bullmq';
import { getProductReportsDirectory } from '../config.js';
import { getDatabase } from '../database.js';
import { generateDailyProductReport } from '../services/daily-product-report.service.js';
import { getPreviousLocalDate, REPORT_TIME_ZONE } from '../services/report-date.js';
import { runMigrations } from '../services/database-migrations.js';
import { createRedisConnection } from '../queues/redis-connection.js';

const queueName = 'daily-product-reports';
const schedulerId = 'daily-product-reports-warsaw';
const jobName = 'generate-daily-product-report';
const schedulePattern = '5 0 * * *';

async function start(): Promise<void> {
  getProductReportsDirectory();
  await runMigrations(getDatabase());

  const queueConnection = createRedisConnection();
  const workerConnection = createRedisConnection();
  const queue = new Queue(queueName, { connection: queueConnection });
  let worker: Worker | undefined;

  try {
    await queue.upsertJobScheduler(
      schedulerId,
      { pattern: schedulePattern, tz: REPORT_TIME_ZONE },
      {
        name: jobName,
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: { count: 100 },
          removeOnFail: { count: 1000 },
        },
      },
    );

    worker = new Worker(queueName, async (job) => {
      if (job.name !== jobName) {
        throw new Error(`Unsupported job "${job.name}" in queue "${queueName}".`);
      }

      const scheduledAt = job.opts.prevMillis;
      if (typeof scheduledAt !== 'number') {
        throw new Error('Scheduled report job is missing its scheduled timestamp.');
      }

      const reportDate = getPreviousLocalDate(scheduledAt);
      const report = await generateDailyProductReport(reportDate);
      console.log(`Generated product report for ${report.reportDate}: ${report.totalProducts} products.`);
      return { reportDate: report.reportDate, totalProducts: report.totalProducts };
    }, { connection: workerConnection, concurrency: 1 });

    worker.on('failed', (job, error) => {
      console.error(`Daily product report job ${job?.id ?? 'unknown'} failed:`, error);
    });
    worker.on('error', (error) => {
      console.error('Daily product report worker error:', error);
    });

    await worker.waitUntilReady();
    console.log(`Daily product report worker scheduled for ${schedulePattern} ${REPORT_TIME_ZONE}.`);

    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) {
        return;
      }
      shuttingDown = true;
      try {
        await worker?.close();
        await queue.close();
        await Promise.all([queueConnection.quit(), workerConnection.quit(), getDatabase().end()]);
      } catch (error) {
        console.error('Daily product report worker shutdown failed:', error);
        process.exitCode = 1;
      }
    };

    process.once('SIGINT', () => void shutdown());
    process.once('SIGTERM', () => void shutdown());
  } catch (error) {
    await Promise.allSettled([
      worker?.close(),
      queue.close(),
      queueConnection.quit(),
      workerConnection.quit(),
      getDatabase().end(),
    ]);
    throw error;
  }
}

start().catch((error: unknown) => {
  console.error('Daily product report worker startup failed:', error);
  process.exitCode = 1;
});
