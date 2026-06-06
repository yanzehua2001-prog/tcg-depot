# Deploy Checklist

## 1. GitHub

Create a new GitHub repository and upload this project folder.

Recommended repo name:

```text
tcg-depot
```

## 2. Render Web Service

Create a Render Web Service from the GitHub repo.

Use the included `render.yaml`, or set manually:

```text
Build Command: npm install
Start Command: npm start
Health Check Path: /health
```

## 3. Render Environment Variables

Set these in Render. Do not commit them to GitHub.

```text
STRIPE_SECRET_KEY=sk_live_or_test_key
POSTAGE_AUD=12
SITE_URL=https://your-domain.com
```

## 4. Domain

In Render, add your custom domain. Then update DNS at your domain registrar
using the records Render gives you.

After DNS is live, update:

```text
SITE_URL=https://your-domain.com
```

## 5. Google Search Console

Add your domain in Google Search Console.

Submit:

```text
https://your-domain.com/sitemap.xml
```

Also inspect and request indexing for:

```text
https://your-domain.com/
```
