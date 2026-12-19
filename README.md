# The Update

The website of **The Update**, La Châtaigneraie's online newspaper. Designed and built by Farrin Vaishnav.

- **Writers:** see [WRITERS-GUIDE.md](WRITERS-GUIDE.md). Articles are added with [Pages CMS](https://pagescms.org), no code needed.
- **Live site:** published by Cloudflare. Every change saved to this repository rebuilds the site automatically.

## What's where

| Folder / file | What it is |
|---|---|
| `content/articles/` | One file per article: details at the top, article text underneath. 991 articles from thelachatupdate.com (2015–2026) are already here. |
| `media/` | Photos. Uploads from Pages CMS go here too. |
| `site/` | The design: `index.html` (layout, styles, menus, search, cursor), the logo and icons. |
| `build.mjs` | Turns the article files into the website in `dist/`. It checks every article first; if one is missing something, it stops and the live site stays as it was. |
| `.pages.yml` | The "Add article" form in Pages CMS. |
| `wrangler.jsonc` | Cloudflare settings. |
| `docs/article-template.md` | A template for adding an article directly on GitHub instead of Pages CMS. |

## Setting it up (once)

### Cloudflare
1. In the Cloudflare dashboard open **Workers & Pages**, then the **la-chat-update-provisional** Worker.
2. Go to **Settings → Build** and click **Connect** next to Git repository. Choose GitHub and this repository.
3. Use these settings:
   - Branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
4. Save. Cloudflare builds and publishes the site; from then on it does this after every change.

### Pages CMS
1. Go to **https://app.pagescms.org** and log in with GitHub.
2. Choose this repository. The **Articles** form comes from `.pages.yml`.
3. To add writers, open **Settings → Collaborators** and invite them by email.

## Building on your own computer
```bash
npm install
npm run build
```
The finished site is in `dist/`.
