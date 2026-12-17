# n8n-nodes-shipfluence

[n8n](https://n8n.io) nodes for [ShipFluence](https://www.shipfluence.eu): plan social media campaigns from a workflow, and run workflows when posts go out.

- **ShipFluence**: *Import a campaign* from a `schedule.json` (with its images from the item's binary data), and *Sync a brand profile* (guidelines, colours, logo, language, time zone, website).
- **ShipFluence Trigger**: starts a workflow when a post is published or fails, a campaign is imported, posts wait for approval, or a channel needs reconnecting. It adds its webhook in ShipFluence when the workflow is turned on, removes it when it is turned off, and checks every request's signature.

## Install

Self-hosted n8n: **Settings → Community Nodes → Install**, and enter `n8n-nodes-shipfluence`.

## Credentials

1. In ShipFluence, **Settings → API tokens**: create a token. Limit it to one brand if the workflow is for one brand.
   For the **trigger**, tick **Can add and remove webhooks**.
2. In n8n, add a **ShipFluence API** credential and paste the token. **Test** checks it.

A token limited to one brand imports only into that brand, and its trigger only hears that brand's events.

## Use

**Import a campaign.** Build the schedule in a Code node, or have an AI node write it, then pass it to *ShipFluence → Campaign → Import*. Use `"status": "draft"` so a person approves the posts in ShipFluence first, and turn on **Dry run** while you build the workflow (nothing is stored). Each image the schedule names in `media` is one row under **Images**: its path exactly as in the schedule, and the binary field that holds it. Re-importing the same campaign key updates that campaign. A `400` lists every problem in the error's description.

**Trigger.** Pick the events. The webhook address of the workflow must be reachable from the internet over `https://` (n8n Cloud, or a self-hosted n8n behind a public address); ShipFluence refuses private addresses.

Formats and limits: [schedule.json reference](https://www.shipfluence.eu/docs/schedule-format). The API: [API reference](https://www.shipfluence.eu/docs/api-reference), [openapi.json](https://www.shipfluence.eu/openapi.json).

## Develop

```bash
npm ci
npm run dev     # n8n with these nodes, on http://localhost:5678
npm run lint
npm test        # builds, then runs test/
```

Releases: `npm run release` tags a version; the Publish workflow publishes it to npm with provenance.

## License

MIT
