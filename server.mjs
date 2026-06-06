import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { products } from "./catalog.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 8000);
const stripeSecretKey = process.env.STRIPE_SECRET_KEY || "";
const postageAud = Number(process.env.POSTAGE_AUD || 0);
const configuredSiteUrl = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || "";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function json(response, status, payload) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function publicOrigin(request) {
  if (configuredSiteUrl) {
    return configuredSiteUrl.replace(/\/$/, "");
  }

  const protocol = request.headers["x-forwarded-proto"] || "http";
  return `${protocol}://${request.headers.host}`;
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
        request.destroy();
      }
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function selectedProducts(ids) {
  const counts = new Map();
  ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  return [...counts.entries()]
    .map(([id, quantity]) => {
      const product = products.find((item) => item.id === id);
      return product ? { product, quantity } : null;
    })
    .filter(Boolean);
}

function appendLineItem(params, index, item) {
  params.append(`line_items[${index}][price_data][currency]`, "aud");
  params.append(
    `line_items[${index}][price_data][unit_amount]`,
    String(Math.round(item.product.price * 100)),
  );
  params.append(`line_items[${index}][price_data][product_data][name]`, item.product.name);
  params.append(`line_items[${index}][quantity]`, String(item.quantity));
}

async function createCheckoutSession(request, response) {
  if (!stripeSecretKey) {
    json(response, 500, {
      error: "STRIPE_SECRET_KEY is not set. Add your Stripe secret key before taking payments.",
    });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(await readBody(request));
  } catch {
    json(response, 400, { error: "Invalid checkout payload." });
    return;
  }

  const ids = Array.isArray(payload.items) ? payload.items : [];
  const items = selectedProducts(ids);
  if (!items.length) {
    json(response, 400, { error: "Your cart is empty." });
    return;
  }

  const origin = publicOrigin(request);
  const customer = payload.customer || {};
  const params = new URLSearchParams();
  params.append("mode", "payment");
  params.append("success_url", `${origin}/success.html`);
  params.append("cancel_url", `${origin}/?payment=cancelled`);
  params.append("payment_method_types[0]", "card");
  params.append("billing_address_collection", "required");
  params.append("shipping_address_collection[allowed_countries][0]", "AU");

  if (typeof customer.contact === "string" && customer.contact.includes("@")) {
    params.append("customer_email", customer.contact);
  }

  items.forEach((item, index) => appendLineItem(params, index, item));

  if (postageAud > 0) {
    params.append("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
    params.append("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "aud");
    params.append(
      "shipping_options[0][shipping_rate_data][fixed_amount][amount]",
      String(Math.round(postageAud * 100)),
    );
    params.append("shipping_options[0][shipping_rate_data][display_name]", "Australia Post");
  }

  params.append("metadata[customer_name]", String(customer.name || ""));
  params.append("metadata[customer_contact]", String(customer.contact || ""));
  params.append("metadata[address]", String(customer.address || ""));
  params.append("metadata[suburb]", String(customer.suburb || ""));
  params.append("metadata[state]", String(customer.state || ""));
  params.append("metadata[postcode]", String(customer.postcode || ""));
  params.append("metadata[notes]", String(customer.notes || ""));

  const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${stripeSecretKey}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params,
  });

  const stripePayload = await stripeResponse.json();
  if (!stripeResponse.ok) {
    json(response, 500, { error: stripePayload.error?.message || "Stripe checkout failed." });
    return;
  }

  json(response, 200, { url: stripePayload.url });
}

function serveRobots(request, response) {
  const origin = publicOrigin(request);
  response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  response.end(`User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`);
}

function serveSitemap(request, response) {
  const origin = publicOrigin(request);
  const lastmod = new Date().toISOString().slice(0, 10);
  response.writeHead(200, { "content-type": "application/xml; charset=utf-8" });
  response.end(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${origin}/success.html</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.2</priority>
  </url>
</urlset>
`);
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = normalize(join(root, requestedPath));

  if (!filePath.startsWith(root)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    const contentType = mimeTypes[extname(filePath)] || "application/octet-stream";
    response.writeHead(200, { "content-type": contentType });

    if (requestedPath === "/index.html") {
      response.end(content.toString("utf8").replaceAll("__SITE_URL__", publicOrigin(request)));
      return;
    }

    response.end(content);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

createServer(async (request, response) => {
  try {
    if (request.method === "GET" && request.url === "/health") {
      json(response, 200, { ok: true });
      return;
    }

    if (request.method === "POST" && request.url === "/api/create-checkout-session") {
      await createCheckoutSession(request, response);
      return;
    }

    if (request.method === "GET" && request.url === "/robots.txt") {
      serveRobots(request, response);
      return;
    }

    if (request.method === "GET" && request.url === "/sitemap.xml") {
      serveSitemap(request, response);
      return;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      await serveStatic(request, response);
      return;
    }

    response.writeHead(405);
    response.end("Method not allowed");
  } catch (error) {
    json(response, 500, { error: error.message || "Server error." });
  }
}).listen(port, "0.0.0.0", () => {
  console.log(`TCG Depot server running at http://127.0.0.1:${port}/`);
});
