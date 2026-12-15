import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getDatabase } from '../database.js';

const DELETE_BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 10;

interface CountRow extends RowDataPacket {
  total: number | string;
}

export interface InactiveAccountCleanupResult {
  dryRun: boolean;
  candidates: number;
  deleted?: number;
}

function getSeedAccountEmails(): string[] {
  return [process.env.SEED_USER_1_EMAIL, process.env.SEED_USER_2_EMAIL]
    .filter((email): email is string => Boolean(email?.trim()))
    .map((email) => email.trim().toLowerCase());
}

function getProtectedEmailCondition(emails: string[]): string {
  return emails.length > 0
    ? `AND LOWER(email) NOT IN (${emails.map(() => '?').join(', ')})`
    : '';
}

export async function cleanupInactiveAccounts(): Promise<InactiveAccountCleanupResult> {
  const dryRun = process.env.ACCOUNT_CLEANUP_DRY_RUN !== 'false';
  const protectedEmails = getSeedAccountEmails();
  const protectedEmailCondition = getProtectedEmailCondition(protectedEmails);
  const [countRows] = await getDatabase().execute<CountRow[]>(
    `SELECT COUNT(*) AS total
     FROM users
     WHERE role = 'user'
       AND last_activity_at < UTC_TIMESTAMP() - INTERVAL 14 DAY
       ${protectedEmailCondition}`,
    protectedEmails,
  );
  const candidates = Number(countRows[0]?.total ?? 0);

  if (dryRun || candidates === 0) {
    return { dryRun, candidates, ...(dryRun ? {} : { deleted: 0 }) };
  }

  let deleted = 0;
  for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch += 1) {
    const [result] = await getDatabase().execute<ResultSetHeader>(
      `DELETE FROM users
       WHERE role = 'user'
         AND last_activity_at < UTC_TIMESTAMP() - INTERVAL 14 DAY
         ${protectedEmailCondition}
       LIMIT ?`,
      [...protectedEmails, DELETE_BATCH_SIZE],
    );
    deleted += result.affectedRows;
    if (result.affectedRows < DELETE_BATCH_SIZE) {
      break;
    }
  }

  return { dryRun: false, candidates, deleted };
}
