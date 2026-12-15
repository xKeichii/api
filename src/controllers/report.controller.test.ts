import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { app } from '../app.js';
import { reportListQuerySchema } from './report.controller.js';

describe('report list request validation', () => {
  it('applies pagination defaults and rejects invalid values', () => {
    assert.deepEqual(reportListQuerySchema.parse({}), { page: 1, limit: 20 });
    assert.deepEqual(reportListQuerySchema.parse({ page: '2', limit: '50' }), { page: 2, limit: 50 });
    assert.equal(reportListQuerySchema.safeParse({ page: '0' }).success, false);
    assert.equal(reportListQuerySchema.safeParse({ limit: '101' }).success, false);
  });

  it('requires authentication to list reports', async () => {
    const response = await request(app).get('/api/reports');
    assert.equal(response.status, 401);
  });
});
