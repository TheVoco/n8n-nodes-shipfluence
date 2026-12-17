import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

import { baseOf, multipart, type Part } from './shared';

/**
 * The smallest valid schedule, added to the error when ShipFluence refuses one.
 * An AI agent that fills in "Schedule (JSON)" sees no format anywhere else: with
 * this it can correct itself on the next call.
 */
export const EXAMPLE_SCHEDULE = JSON.stringify({
	version: 1,
	status: 'draft',
	campaign: { key: '2027-04-summer', name: 'Summer terrace', brand: 'my-brand' },
	posts: [
		{
			key: 'terrace',
			title: 'New terrace',
			deliveries: [{ platform: 'facebook', at: '2027-04-10T10:00', format: 'text', text: 'Our new terrace is open.' }],
		},
	],
});

/**
 * Sends campaigns and brand profiles to ShipFluence:
 * POST /api/v1/import and POST /api/v1/brand (https://www.shipfluence.eu/docs/api-reference).
 * Programmatic, not declarative: both requests are multipart with the images
 * of the item's binary data, which routing can't build.
 */
export class ShipFluence implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ShipFluence',
		name: 'shipFluence',
		icon: { light: 'file:shipfluence.svg', dark: 'file:shipfluence.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Import social media campaigns and sync brand profiles in ShipFluence',
		defaults: { name: 'ShipFluence' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'shipFluenceApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Campaign', value: 'campaign' },
					{ name: 'Brand', value: 'brand' },
				],
				default: 'campaign',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['campaign'] } },
				options: [
					{
						name: 'Import',
						value: 'import',
						action: 'Import a campaign',
						description: 'Create or update a campaign from a schedule file. Re-importing the same campaign key updates it.',
					},
				],
				default: 'import',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['brand'] } },
				options: [
					{
						name: 'Sync Profile',
						value: 'syncProfile',
						action: 'Sync a brand profile',
						description: "Set a brand's guidelines, colours, logo, language, time zone and website",
					},
				],
				default: 'syncProfile',
			},

			// ── Campaign → Import
			{
				displayName: 'Schedule (JSON)',
				name: 'schedule',
				type: 'json',
				required: true,
				default: '{\n  "version": 1,\n  "status": "draft",\n  "campaign": { "key": "", "name": "" },\n  "posts": []\n}',
				description:
					'One campaign\'s schedule file, as JSON: version 1, a campaign (key, name, brand) and posts, each with a key, a title and deliveries (platform, at, format, text). Use "status": "draft" so a person approves the posts in ShipFluence. Format: https://www.shipfluence.eu/docs/schedule-format.',
				displayOptions: { show: { resource: ['campaign'], operation: ['import'] } },
			},
			{
				displayName: 'Images',
				name: 'images',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Image',
				default: {},
				description: 'The images the schedule names in "media", from this item\'s binary data',
				displayOptions: { show: { resource: ['campaign'], operation: ['import'] } },
				options: [
					{
						displayName: 'Image',
						name: 'image',
						values: [
							{
								displayName: 'Path in the Schedule',
								name: 'path',
								type: 'string',
								default: '',
								placeholder: 'images/teaser-1.jpg',
								description: 'Exactly as written in the delivery\'s "media"',
							},
							{
								displayName: 'Input Binary Field',
								name: 'binaryProperty',
								type: 'string',
								default: 'data',
								description: 'The binary field of the input item that holds the image',
							},
						],
					},
				],
			},

			// ── Brand → Sync Profile
			{
				displayName: 'Profile (JSON)',
				name: 'profile',
				type: 'json',
				required: true,
				default: '{\n  "guidelines": ""\n}',
				description:
					'Any of guidelines, palette, language, timeZone, website. Fields you leave out are no longer managed from here. Format: https://www.shipfluence.eu/docs/api-reference#post-api-v1-brand.',
				displayOptions: { show: { resource: ['brand'], operation: ['syncProfile'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Brand Slug',
						name: 'brand',
						type: 'string',
						default: '',
						description: 'Which brand. Left empty: the "brand" in the JSON, or the brand the token is limited to.',
					},
					{
						displayName: 'Dry Run',
						name: 'dryRun',
						type: 'boolean',
						default: false,
						description: 'Whether to only check it: nothing is stored. Use it while you build the workflow.',
					},
					{
						displayName: 'Logo Binary Field',
						name: 'logoBinaryProperty',
						type: 'string',
						default: '',
						placeholder: 'data',
						description: 'Brand profile only: the binary field holding the logo (PNG, JPEG, WebP or SVG, at most 2 MB)',
						displayOptions: { show: { '/resource': ['brand'] } },
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('shipFluenceApi');
		const base = baseOf(credentials.baseUrl);

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const options = this.getNodeParameter('options', i, {}) as { brand?: string; dryRun?: boolean; logoBinaryProperty?: string };
				const brand = (options.brand ?? '').trim();
				const dryRun = options.dryRun === true;
				const parts: Part[] = [];
				let path: string;

				if (resource === 'campaign') {
					path = '/api/v1/import';
					parts.push({ name: 'schedule', value: jsonText(this, this.getNodeParameter('schedule', i), 'Schedule', i), contentType: 'application/json' });
					const images = (this.getNodeParameter('images', i, {}) as { image?: Array<{ path: string; binaryProperty: string }> }).image ?? [];
					for (const img of images) {
						if (!img.path) throw new NodeOperationError(this.getNode(), 'Every image needs its path in the schedule.', { itemIndex: i });
						const field = img.binaryProperty || 'data';
						const meta = this.helpers.assertBinaryData(i, field);
						const bytes = await this.helpers.getBinaryDataBuffer(i, field);
						parts.push({ name: img.path, value: bytes, fileName: meta.fileName ?? img.path.split('/').pop(), contentType: meta.mimeType });
					}
				} else {
					path = '/api/v1/brand';
					parts.push({ name: 'profile', value: jsonText(this, this.getNodeParameter('profile', i), 'Profile', i), contentType: 'application/json' });
					const logoField = (options.logoBinaryProperty ?? '').trim();
					if (logoField) {
						const meta = this.helpers.assertBinaryData(i, logoField);
						parts.push({ name: 'logo', value: await this.helpers.getBinaryDataBuffer(i, logoField), fileName: meta.fileName ?? 'logo', contentType: meta.mimeType });
					}
				}

				const { body, contentType } = multipart(parts);
				const qs: IDataObject = {};
				if (brand) qs.brand = brand;
				if (dryRun) qs.dryRun = '1';
				const res = (await this.helpers.httpRequestWithAuthentication.call(this, 'shipFluenceApi', {
					method: 'POST',
					url: `${base}${path}`,
					qs,
					headers: { 'Content-Type': contentType },
					body,
					json: false,
					returnFullResponse: true,
					ignoreHttpStatusErrors: true,
				})) as { statusCode: number; body: unknown };

				const data = parseJson(res.body);
				if (res.statusCode >= 400) {
					const problems = Array.isArray(data.problems) ? (data.problems as string[]) : [];
					if (resource === 'campaign' && problems.length) {
						problems.push(
							`A valid schedule looks like this (platforms: facebook, instagram, linkedin, threads, bluesky, wordpress; "at" is wall-clock time in the campaign's time zone): ${EXAMPLE_SCHEDULE}. Format: https://www.shipfluence.eu/docs/schedule-format`,
						);
					}
					const message = typeof data.error === 'string' ? data.error : `ShipFluence answered ${res.statusCode}`;
					// An AI agent reads only the message, never the description: as a tool
					// (the node's type then ends in "Tool"), the problems go into the message.
					const asTool = this.getNode().type.endsWith('Tool');
					throw new NodeApiError(this.getNode(), data as JsonObject, {
						itemIndex: i,
						httpCode: String(res.statusCode),
						message: asTool && problems.length ? `${message}\n${problems.join('\n')}` : message,
						description: problems.length ? problems.join('\n') : undefined,
					});
				}
				out.push({ json: data, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// Already a node error (with the API's message and problems): keep it as it is.
				const known = error as unknown;
				if (known instanceof NodeApiError || known instanceof NodeOperationError) throw known;
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}
		return [out];
	}
}

/** A JSON parameter as text: n8n hands it over as a string or, from an expression, as an object. */
function jsonText(ctx: IExecuteFunctions, value: unknown, label: string, itemIndex: number): string {
	if (typeof value === 'string') {
		try {
			JSON.parse(value);
		} catch {
			throw new NodeOperationError(ctx.getNode(), `${label} is not valid JSON.`, { itemIndex });
		}
		return value;
	}
	return JSON.stringify(value);
}

function parseJson(body: unknown): IDataObject {
	if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return body as IDataObject;
	const text = Buffer.isBuffer(body) ? body.toString('utf8') : String(body ?? '');
	try {
		return JSON.parse(text) as IDataObject;
	} catch {
		return { error: text.slice(0, 500) };
	}
}
