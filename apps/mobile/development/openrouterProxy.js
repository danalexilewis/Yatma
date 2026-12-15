const fs = require('node:fs');
const path = require('node:path');
const { openRouterRouting } = require('@yatma/core');

const PROXY_PATH = '/_yatma/dev/openrouter/chat/completions';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_BODY_BYTES = 1_000_000;

function loadDotEnv(file) {
	if (!fs.existsSync(file)) return;
	for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const eq = trimmed.indexOf('=');
		if (eq < 1) continue;
		const key = trimmed.slice(0, eq).trim();
		let value = trimmed.slice(eq + 1);
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}
		if (process.env[key] === undefined) process.env[key] = value;
	}
}

const workspaceRoot = path.resolve(__dirname, '../../..');
loadDotEnv(path.join(workspaceRoot, '.env.dev'));
loadDotEnv(path.join(workspaceRoot, 'apps/worker/.env'));

function isLocalMetroRequest(req) {
	const address = req.socket.remoteAddress;
	const localAddress =
		address === '::1' ||
		address === '127.0.0.1' ||
		address === '::ffff:127.0.0.1';
	const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(
		req.headers.host ?? ''
	);
	const origin = req.headers.origin;
	const sameOrigin = !origin || origin === `https://${req.headers.host}`;
	const secure = req.socket.encrypted === true;
	return (
		process.env.NODE_ENV !== 'production' &&
		secure &&
		localAddress &&
		localHost &&
		sameOrigin
	);
}

function readBody(req) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		req.on('data', (chunk) => {
			size += chunk.length;
			if (size > MAX_BODY_BYTES) {
				reject(new Error('payload_too_large'));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on('end', () => resolve(Buffer.concat(chunks)));
		req.on('error', reject);
	});
}

/** Same-origin Metro proxy so unsigned local chat can reach OpenRouter without a Worker. */
function withOpenRouterProxy(middleware) {
	return function openRouterProxy(req, res, next) {
		const pathname = req.url?.split('?')[0];
		if (pathname !== PROXY_PATH) return middleware(req, res, next);

		if (!isLocalMetroRequest(req)) {
			res.writeHead(404);
			res.end();
			return;
		}
		if (req.method !== 'POST') {
			res.writeHead(405, { Allow: 'POST' });
			res.end();
			return;
		}

		void (async () => {
			try {
				const body = await readBody(req);
				const incomingAuth =
					typeof req.headers.authorization === 'string'
						? req.headers.authorization
						: '';
				const envKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
				const authorization = incomingAuth.startsWith('Bearer ')
					? incomingAuth
					: envKey
						? `Bearer ${envKey}`
						: '';
				if (!authorization) {
					res.writeHead(401, {
						'Content-Type': 'application/json',
						'Cache-Control': 'no-store'
					});
					res.end(
						JSON.stringify({
							error:
								'Save an OpenRouter API key in Settings, or set OPENROUTER_API_KEY in .env.dev.'
						})
					);
					return;
				}
				// Rebuild the request so clients cannot add fallback models, presets or paid plugins.
				let payload;
				try {
					const { model, messages, tools, stream } = JSON.parse(body.toString('utf8'));
					if (tools !== undefined && (!Array.isArray(tools) || tools.some((tool) => tool?.type !== 'function'))) {
						throw new Error('unsupported_tools');
					}
					payload = JSON.stringify({
						...openRouterRouting(model),
						messages,
						tools,
						stream: stream === true
					});
				} catch {
					res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
					res.end(JSON.stringify({ error: 'Choose a supported model in Settings → AI chat.' }));
					return;
				}
				const upstream = await fetch(OPENROUTER_URL, {
					method: 'POST',
					headers: {
						Authorization: authorization,
						'Content-Type': 'application/json',
						'HTTP-Referer': `https://${req.headers.host ?? 'localhost:8081'}`,
						'X-Title': 'Yatma'
					},
					body: payload
				});
				res.writeHead(upstream.status, {
					'Content-Type':
						upstream.headers.get('content-type') ?? 'text/event-stream',
					'Cache-Control': 'no-store'
				});
				if (!upstream.body) {
					res.end();
					return;
				}
				const reader = upstream.body.getReader();
				for (;;) {
					const { done, value } = await reader.read();
					if (done) break;
					res.write(Buffer.from(value));
				}
				res.end();
			} catch (cause) {
				if (res.headersSent) {
					res.end();
					return;
				}
				const tooLarge =
					cause instanceof Error && cause.message === 'payload_too_large';
				res.writeHead(tooLarge ? 413 : 502, {
					'Content-Type': 'application/json',
					'Cache-Control': 'no-store'
				});
				res.end(
					JSON.stringify({
						error: tooLarge
							? 'Request too large.'
							: 'Could not reach OpenRouter.'
					})
				);
			}
		})();
	};
}

module.exports = { PROXY_PATH, withOpenRouterProxy };
