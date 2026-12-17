<p align="center">
  <a href="https://www.shipfluence.eu">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheVoco/n8n-nodes-shipfluence/main/.github/assets/shipfluence-wordmark-on-dark.svg">
      <img alt="ShipFluence" src="https://raw.githubusercontent.com/TheVoco/n8n-nodes-shipfluence/main/.github/assets/shipfluence-wordmark-on-light.svg" width="320">
    </picture>
  </a>
</p>

<h3 align="center"><code>git push</code> your marketing, from n8n.</h3>

<p align="center">
  <a href="https://www.shipfluence.eu">Website</a> ·
  <a href="https://www.shipfluence.eu/docs/n8n">Docs</a> ·
  <a href="https://www.shipfluence.eu/docs/api-reference">API reference</a> ·
  <a href="https://www.shipfluence.eu/pricing">Pricing</a>
</p>

# n8n-nodes-shipfluence

[n8n](https://n8n.io) nodes for [ShipFluence](https://www.shipfluence.eu), which checks, schedules and
publishes social campaigns to **Facebook Pages, Instagram, LinkedIn pages, Threads, Bluesky and
WordPress**, for every brand you run.

Let a workflow write the campaign: from a form, a spreadsheet, a product feed or an AI step. ShipFluence
checks every post against each platform's rules, keeps it as a draft until a person approves it, and
publishes it on time. Then let the trigger tell your other tools what went out.

- **ShipFluence**: *Import a campaign* from a `schedule.json`, with its images from the item's binary data, and *Sync a brand profile* (guidelines, colours, logo, language, time zone, website). Dry run included.
- **ShipFluence Trigger**: starts a workflow when a post is published or fails, a campaign is imported, posts wait for approval, or a channel needs reconnecting. It adds its webhook in ShipFluence when the workflow is turned on, removes it when it is turned off, and checks every request's signature.

New to ShipFluence? Start with a [free 14-day trial](https://www.shipfluence.eu/sign-in), no card needed.

## Install

Self-hosted n8n: **Settings → Community Nodes → Install**, and enter `n8n-nodes-shipfluence`.

Since n8n 3, community nodes that n8n has not verified yet are switched off by default. Until this one is verified, start n8n with:

```
N8N_UNVERIFIED_PACKAGES_ENABLED=true
```

Once it is verified, it also appears in n8n Cloud's nodes panel, with nothing to install.

<p align="center"><img src="https://www.shipfluence.eu/docs/n8n/nodes-panel.jpg" alt="The ShipFluence node in n8n's nodes panel: two actions and five triggers" width="720"></p>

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

## Support and security

- Questions and bugs: [open an issue](https://github.com/TheVoco/n8n-nodes-shipfluence/issues), or email <support@shipfluence.eu>.
- Security issues: please email <support@shipfluence.eu> instead of opening a public issue.
- How ShipFluence stores tokens and data: <https://www.shipfluence.eu/docs/security>.

## About

ShipFluence is made by [TheVoĉo](https://www.thevoco.com), and hosted in the EU.

## License

MIT
