export interface AppConfig {
  port: number;
  jwtSecret: string;
  database: DatabaseConfig;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  name: string;
}

export function getDatabaseConfig(): DatabaseConfig {
  const databaseHost = process.env.DB_HOST;
  const databaseUser = process.env.DB_USER;
  const databasePassword = process.env.DB_PASSWORD;
  const databaseName = process.env.DB_NAME;
  const databasePort = Number(process.env.DB_PORT ?? 3306);

  if (!databaseHost || !databaseUser || !databasePassword || !databaseName) {
    throw new Error('DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME must be configured.');
  }
  if (!Number.isInteger(databasePort) || databasePort < 1 || databasePort > 65535) {
    throw new Error('DB_PORT must be a valid TCP port.');
  }

  return {
    host: databaseHost,
    port: databasePort,
    user: databaseUser,
    password: databasePassword,
    name: databaseName,
  };
}

export function getRedisUrl(): string {
  const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
  let redisProtocol: string;
  try {
    redisProtocol = new URL(redisUrl).protocol;
  } catch {
    throw new Error('REDIS_URL must be a valid Redis URL.');
  }
  if (redisProtocol !== 'redis:' && redisProtocol !== 'rediss:') {
    throw new Error('REDIS_URL must use the redis:// or rediss:// protocol.');
  }
  return redisUrl;
}

export function getProductReportsDirectory(): string {
  const productReportsDirectory = process.env.PRODUCT_REPORTS_DIR ?? 'reports';
  if (!productReportsDirectory.trim()) {
    throw new Error('PRODUCT_REPORTS_DIR must not be empty.');
  }
  return productReportsDirectory;
}

export function getConfig(): AppConfig {
  const jwtSecret = process.env.JWT_SECRET;
  const port = Number(process.env.PORT ?? 8080);
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port.');
  }

  return {
    port,
    jwtSecret,
    database: getDatabaseConfig(),
  };
}