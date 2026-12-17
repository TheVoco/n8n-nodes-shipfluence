import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';

import { baseOf, EVENTS, signatureValid } from './shared';

type Stored = { hookId?: string; secret?: string };

/**
 * Starts a workflow on ShipFluence events. Turning the workflow on adds a
 * webhook through POST /api/v1/hooks (the token needs “Can add and remove
 * webhooks”); turning it off removes it. Every request is checked against
 * the webhook's signing secret before the workflow runs.
 */
export class ShipFluenceTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ShipFluence Trigger',
		name: 'shipFluenceTrigger',
		icon: { light: 'file:shipfluence.svg', dark: 'file:shipfluence.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when a post is published or fails, a campaign is imported, and more',
		defaults: { name: 'ShipFluence Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'shipFluenceApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: EVENTS,
				default: ['post.published'],
				description: 'The events that start the workflow',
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
						description:
							"Only this brand's events. Left empty: every brand's, or only its brand's when the token is limited to one.",
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as Stored;
				if (!stored.hookId) return false;
				const res = await call(this, 'GET', `/api/v1/hooks/${stored.hookId}`);
				if (res.statusCode === 404) {
					delete stored.hookId;
					delete stored.secret;
					return false;
				}
				if (res.statusCode >= 400) throw apiError(this, res);
				return true;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const events = this.getNodeParameter('events') as string[];
				const brand = ((this.getNodeParameter('options', {}) as { brand?: string }).brand ?? '').trim();
				const body: IDataObject = {
					url: this.getNodeWebhookUrl('default'),
					events,
					name: `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 80),
				};
				if (brand) body.brand = brand;
				const res = await call(this, 'POST', '/api/v1/hooks', body);
				if (res.statusCode !== 201) throw apiError(this, res);
				const stored = this.getWorkflowStaticData('node') as Stored;
				stored.hookId = String(res.body.id);
				stored.secret = String(res.body.secret);
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as Stored;
				if (stored.hookId) {
					const res = await call(this, 'DELETE', `/api/v1/hooks/${stored.hookId}`);
					// 404: already removed (in ShipFluence, or by an earlier run). Anything else is worth seeing.
					if (res.statusCode >= 400 && res.statusCode !== 404) return false;
				}
				delete stored.hookId;
				delete stored.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const stored = this.getWorkflowStaticData('node') as Stored;
		const header = this.getHeaderData()['x-shipfluence-signature'];
		const raw = req.rawBody ?? Buffer.from(JSON.stringify(this.getBodyData()));
		if (!signatureValid(raw, Array.isArray(header) ? header[0] : header, stored.secret ?? '', Date.now())) {
			const res = this.getResponseObject();
			res.status(401).json({ error: 'Invalid signature.' });
			return { noWebhookResponse: true };
		}
		return { workflowData: [this.helpers.returnJsonArray(this.getBodyData())] };
	}
}

type Res = { statusCode: number; body: IDataObject };

async function call(ctx: IHookFunctions, method: 'GET' | 'POST' | 'DELETE', path: string, body?: IDataObject): Promise<Res> {
	const credentials = await ctx.getCredentials('shipFluenceApi');
	const res = (await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'shipFluenceApi', {
		method,
		url: `${baseOf(credentials.baseUrl)}${path}`,
		body,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	})) as { statusCode: number; body: unknown };
	return { statusCode: res.statusCode, body: (res.body && typeof res.body === 'object' ? res.body : {}) as IDataObject };
}

function apiError(ctx: IHookFunctions, res: Res): NodeApiError {
	const message = typeof res.body.error === 'string' ? res.body.error : `ShipFluence answered ${res.statusCode}`;
	return new NodeApiError(ctx.getNode(), res.body as JsonObject, { httpCode: String(res.statusCode), message });
}
