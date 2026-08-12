# Netlify deployment

Netlify publishes only the `site/` directory. This keeps the local research engine in
`bodrum-times-system/`, including its runtime data, out of the public static deploy.

The site root redirects to `bodrum-times.html`; the article and author pages remain at
`/haber.html` and `/yazar.html`.

Deploy a preview before production:

```powershell
npx netlify deploy
```

The current `bodrum-times-system/server.mjs` is a local Node service, not a Netlify
Function. Its API and scheduled research flow need a separate serverless/persistence
implementation before they can be enabled in production.
