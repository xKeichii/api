import { Redis } from 'ioredis';
import { getRedisUrl } from '../config.js';

export function createRedisConnection(): Redis {
  return new Redis(getRedisUrl(), { maxRetriesPerRequest: null });
}
