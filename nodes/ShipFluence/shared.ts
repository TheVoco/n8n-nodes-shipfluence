import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

/** The events ShipFluence sends (https://www.shipfluence.eu/docs/integrations#events). */
export const EVENTS = [
	{ name: 'Approval Needed', value: 'approval.needed', description: 'An import or an AI draft left posts in draft for someone to review' },
	{ name: 'Campaign Imported', value: 'campaign.imported', description: 'A campaign was imported (repository, API, Import button) or drafted by AI' },
	{ name: 'Channel Needs Reconnect', value: 'channel.needs_reconnect', description: "A connected account's access expired or was withdrawn" },
	{ name: 'Post Failed', value: 'post.failed', description: 'A post could not be published after its retries, or publishing was interrupted' },
	{ name: 'Post Published', value: 'post.published', description: 'One post went out on one channel, with the text that was posted' },
];

export type Part = { name: string; value: string | Buffer; fileName?: string; contentType?: string };

/**
 * A multipart/form-data body, built by hand so the request is exactly what
 * the API expects whatever HTTP client n8n uses underneath. The field NAME of
 * an image is its path in the schedule (e.g. "images/teaser-1.jpg").
 */
export function multipart(parts: Part[], boundary = `----ShipFluence${randomBytes(12).toString('hex')}`): { body: Buffer; contentType: string } {
	const quote = (s: string) => s.replace(/["\r\n\\]/g, (c) => encodeURIComponent(c));
	const chunks: Buffer[] = [];
	for (const p of parts) {
		let head = `--${boundary}\r\nContent-Disposition: form-data; name="${quote(p.name)}"`;
		if (p.fileName !== undefined) head += `; filename="${quote(p.fileName)}"`;
		head += '\r\n';
		if (p.contentType) head += `Content-Type: ${p.contentType}\r\n`;
		chunks.push(Buffer.from(`${head}\r\n`), typeof p.value === 'string' ? Buffer.from(p.value) : p.value, Buffer.from('\r\n'));
	}
	chunks.push(Buffer.from(`--${boundary}--\r\n`));
	return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

/**
 * Checks X-ShipFluence-Signature: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`,
 * keyed with the webhook's signing secret, at most five minutes old.
 */
export function signatureValid(rawBody: Buffer | string, header: string | undefined, secret: string, nowMs: number): boolean {
	if (!header || !secret) return false;
	const fields = Object.fromEntries(
		header.split(',').map((p) => {
			const i = p.indexOf('=');
			return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
		}),
	) as { t?: string; v1?: string };
	const t = Number(fields.t);
	if (!fields.t || !fields.v1 || !Number.isFinite(t) || Math.abs(nowMs / 1000 - t) > 300) return false;
	const expected = createHmac('sha256', secret)
		.update(`${fields.t}.`)
		.update(rawBody)
		.digest('hex');
	return expected.length === fields.v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(fields.v1));
}

/** "https://www.shipfluence.eu/" → "https://www.shipfluence.eu". */
export const baseOf = (url: unknown) => String(url || 'https://www.shipfluence.eu').replace(/\/+$/, '');
