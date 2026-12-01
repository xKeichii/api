import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import request from 'supertest';
import WebSocket from 'ws';
import { app } from './app.js';
import { attachWebSocketServer } from './websocket.js';

test('WebSocket validates requests and completes the delayed job without blocking HTTP', async (context) => {
	const server = createServer(app);
	const webSocketServer = attachWebSocketServer(server, 100);
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const address = server.address();
	assert.ok(address && typeof address !== 'string');

	const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
	context.after(async () => {
		client.close();
		await new Promise<void>((resolve) => {
			webSocketServer.close(() => resolve());
		});
		await new Promise<void>((resolve, reject) => {
			server.close((error) => error ? reject(error) : resolve());
		});
	});

	await new Promise<void>((resolve, reject) => {
		client.once('open', resolve);
		client.once('error', reject);
	});

	client.send('not-json');
	const invalidMessage = await nextMessage(client);
	assert.equal(invalidMessage.type, 'error');

	const startedAt = Date.now();
	client.send(JSON.stringify({ type: 'long_task', requestId: 'test-123' }));
	const jobResponsePromise = nextMessage(client);

	await new Promise((resolve) => setTimeout(resolve, 10));
	const httpResponse = await request(server).get('/api-docs/');
	assert.equal(httpResponse.status, 200);

	const jobResponse = await jobResponsePromise;
	assert.deepEqual(jobResponse, {
		type: 'job_completed',
		requestId: 'test-123',
		result: { message: 'Long-running job completed.' },
	});
	assert.ok(Date.now() - startedAt >= 100);
});

function nextMessage(client: WebSocket): Promise<Record<string, unknown>> {
	return new Promise((resolve, reject) => {
		client.once('message', (data) => {
			try {
				resolve(JSON.parse(data.toString()) as Record<string, unknown>);
			} catch (error) {
				reject(error);
			}
		});
		client.once('error', reject);
	});
}
