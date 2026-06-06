# TCG Depot

A Pokemon TCG sealed product store with Stripe Checkout, SEO basics, and Render
deployment config.

## Local Run

```powershell
$env:STRIPE_SECRET_KEY="sk_test_your_key_here"
$env:POSTAGE_AUD="12"
$env:SITE_URL="http://127.0.0.1:8000"
node server.mjs
```

Open `http://127.0.0.1:8000`.

## Deploy To Render

1. Push this folder to a GitHub repository.
2. In Render, create a new Web Service from that repository.
3. Use these commands:

```text
Build Command: npm install
Start Command: npm start
```

Or use the included `render.yaml` blueprint.

4. Set environment variables in Render:

```text
STRIPE_SECRET_KEY=sk_live_or_test_key
POSTAGE_AUD=12
SITE_URL=https://your-domain.com
```

5. Add your custom domain in Render, then point your DNS records to Render.

## Search Indexing

After deployment:

- Open `https://your-domain.com/robots.txt`
- Open `https://your-domain.com/sitemap.xml`
- Add the domain to Google Search Console.
- Submit `https://your-domain.com/sitemap.xml`.

Google can index the public Render/domain URL. It cannot index a local
`127.0.0.1` URL.

## Payment Notes

- Buyers add products to cart and enter a postal address.
- The server creates a Stripe Checkout Session.
- Buyers enter card details on Stripe's hosted checkout page.
- This site never stores or receives card numbers.

## Edit Products

Edit `catalog.js`. Product prices are read by the server before Stripe Checkout
is created.
