import type { IAuthenticateGeneric, Icon, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

export class ShipFluenceApi implements ICredentialType {
	name = 'shipFluenceApi';

	displayName = 'ShipFluence API';

	icon: Icon = { light: 'file:shipfluence.svg', dark: 'file:shipfluence.dark.svg' };

	documentationUrl = 'https://www.shipfluence.eu/docs/n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'sf_…',
			description:
				'A workspace API token from ShipFluence → Settings → API tokens. For the trigger, tick “Can add and remove webhooks” when you create it.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://www.shipfluence.eu',
			description: 'Change only for a staging or self-run instance',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/api/v1/token',
			method: 'GET',
		},
	};
}
