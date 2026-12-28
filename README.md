# Strategizer

A free visual canvas for marketing brainstorming. Plan campaigns, funnels, A/B tests and content on one board.

## Positioning statement

Turn five prompts into one clear value proposition.

**Try it** — Open the local [index.html](index.html). Create a campaign and double-click **Positioning statement** under Templates. Fit the view and edit the card titles.

![Strategizer canvas with a sample campaign](screenshot.png)

## What it does

- Drag campaign elements onto a canvas: videos, ads, landing pages, emails, PDFs, notes and more
- Open a sample campaign to see how it works
- Start from ready-made templates, such as direct sale, lead to sale and live workshop
- Split a plan into A/B test branches
- Mark ideas as Selected or Maybe, and color items and lines
- Copy or move items between campaigns
- Go back to an earlier copy with History

## Your data

Campaigns are stored in your own browser. There is no Strategizer server. Press **Backup** now and then to save everything to one file.

If you turn on Google Drive sync, the app saves to a "Strategizer" folder in your own Drive. It can only see files it created.

The app also gets currency rates from open.er-api.com. When you add a link, it asks Google for that site's icon, so Google sees the site name. Nothing else from your campaigns is sent.

## Run it yourself

Needs a recent version of Node.js.

```
npm install
npm run dev
```

`npm run build` makes a single `index.html` in `source/dist`.

For Drive sync on your own domain, create a Google OAuth client ID and set it as `DEFAULT_CID` in `drive.ts`.

## Contributing

Bug reports, ideas and pull requests are welcome. Open an issue first for large changes.

## License

MIT, see [LICENSE](LICENSE). Brand names and logos belong to their owners.
