// Runs against the build (npm test builds first).
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { test } = require('node:test');

const { multipart, signatureValid, baseOf } = require('../dist/nodes/ShipFluence/shared.js');

test('multipart: a standard parser reads the schedule and each image under its path', async () => {
	const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 255]);
	const schedule = JSON.stringify({ version: 1, campaign: { key: 'launch', name: 'Launch "Q1"' } });
	const { body, contentType } = multipart([
		{ name: 'schedule', value: schedule, contentType: 'application/json' },
		{ name: 'images/teaser-1.png', value: png, fileName: 'teaser 1.png', contentType: 'image/png' },
	]);
	const form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
	const got = form.get('schedule');
	assert.equal(typeof got === 'string' ? got : await got.text(), schedule);
	const file = form.get('images/teaser-1.png');
	assert.ok(file instanceof Blob);
	assert.equal(file.name, 'teaser 1.png');
	assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
});

test('signature: accepts what ShipFluence sends, refuses a changed body, a wrong secret or an old timestamp', () => {
	const secret = 'whsec_test';
	const raw = Buffer.from('{"id":"e1","type":"post.published","data":{"text":"Grüße ☕"}}');
	const now = 1_800_000_000_000;
	const t = Math.floor(now / 1000);
	const v1 = createHmac('sha256', secret).update(`${t}.${raw.toString('utf8')}`).digest('hex');
	const header = `t=${t},v1=${v1}`;
	assert.equal(signatureValid(raw, header, secret, now), true);
	assert.equal(signatureValid(raw.toString('utf8'), header, secret, now), true);
	assert.equal(signatureValid(Buffer.from(raw.toString().replace('☕', '🍵')), header, secret, now), false);
	assert.equal(signatureValid(raw, header, 'whsec_other', now), false);
	assert.equal(signatureValid(raw, header, secret, now + 301_000), false);
	assert.equal(signatureValid(raw, undefined, secret, now), false);
	assert.equal(signatureValid(raw, 'garbage', secret, now), false);
	assert.equal(signatureValid(raw, header, '', now), false);
});

test('baseOf: trailing slashes go, the default is production', () => {
	assert.equal(baseOf('https://staging.shipfluence.eu//'), 'https://staging.shipfluence.eu');
	assert.equal(baseOf(undefined), 'https://www.shipfluence.eu');
});

test('the example schedule in tool errors has everything an import needs', () => {
	const { EXAMPLE_SCHEDULE } = require('../dist/nodes/ShipFluence/ShipFluence.node.js');
	const s = JSON.parse(EXAMPLE_SCHEDULE);
	assert.equal(s.version, 1);
	assert.equal(s.status, 'draft');
	assert.ok(s.campaign.key && s.campaign.name);
	const p = s.posts[0];
	assert.ok(p.key && p.title);
	const d = p.deliveries[0];
	for (const k of ['platform', 'at', 'format', 'text']) assert.ok(d[k], k);
});
