import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { z } from 'zod';
import { allowedOrigins } from './config/allowed-origins.js';

const longTaskRequestSchema = z.object({
	type: z.literal('long_task'),
	requestId: z.string().min(1).max(100),
}).strict();

const LONG_TASK_DURATION_MS = 30_000;

export function attachWebSocketServer(
	server: Server,
	jobDurationMs = LONG_TASK_DURATION_MS,
): WebSocketServer {
	const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

	server.on('upgrade', (request, socket, head) => {
		const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
		const origin = request.headers.origin;

		if (pathname !== '/ws') {
			rejectUpgrade(socket, 404, 'Not Found');
			return;
		}

		if (origin && !allowedOrigins.has(origin)) {
			rejectUpgrade(socket, 403, 'Forbidden');
			return;
		}

		webSocketServer.handleUpgrade(request, socket, head, (client) => {
			webSocketServer.emit('connection', client, request);
		});
	});

	webSocketServer.on('connection', (client) => {
		let activeJob: NodeJS.Timeout | undefined;

		client.on('message', (data, isBinary) => {
			if (isBinary) {
				sendError(client, 'Binary messages are not supported.');
				return;
			}

			let message: unknown;
			try {
				message = JSON.parse(rawDataToString(data));
			} catch {
				sendError(client, 'Message must contain valid JSON.');
				return;
			}

			const parsedRequest = longTaskRequestSchema.safeParse(message);
			if (!parsedRequest.success) {
				sendError(client, 'Expected { "type": "long_task", "requestId": "..." }.');
				return;
			}

			if (activeJob) {
				sendError(client, 'A job is already running on this connection.');
				return;
			}

			const { requestId } = parsedRequest.data;
			activeJob = setTimeout(() => {
				activeJob = undefined;
				if (client.readyState === WebSocket.OPEN) {
					client.send(JSON.stringify({
						type: 'job_completed',
						requestId,
						result: { message: 'Long-running job completed.' },
					}));
				}
			}, jobDurationMs);
		});

		client.on('close', () => {
			if (activeJob) {
				clearTimeout(activeJob);
				activeJob = undefined;
			}
		});

		client.on('error', (error) => {
			console.error('WebSocket client error:', error);
		});
	});

	return webSocketServer;
}

function rawDataToString(data: RawData): string {
	if (Array.isArray(data)) {
		return Buffer.concat(data).toString('utf8');
	}
	if (data instanceof ArrayBuffer) {
		return Buffer.from(data).toString('utf8');
	}
	return data.toString('utf8');
}

function sendError(client: WebSocket, error: string): void {
	if (client.readyState === WebSocket.OPEN) {
		client.send(JSON.stringify({ type: 'error', error }));
	}
}

function rejectUpgrade(socket: Duplex, statusCode: number, statusMessage: string): void {
	socket.write(`HTTP/1.1 ${statusCode} ${statusMessage}\r\nConnection: close\r\n\r\n`);
	socket.destroy();
}

