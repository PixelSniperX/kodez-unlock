# KODEZ UNLOCK — Build. Automate. Scale.

Production-ready content unlocking gateway built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas**, and **Cloudflare Workers (`@opennextjs/cloudflare`)**.

## Features
- **Tamper-Proof Public Unlock Gateway (`/[slug]`)**: Server-enforced 30-second countdown (`00:30`), refresh-safe session resumption, popup blocker detection, and DB-only destination redirects.
- **Centralized Advertisement Library (`/admin/ads`)**: Store reusable sponsor URLs, set a default ad, propagate URL updates across all linked pages automatically, and safely reassign links before deleting active ads.
- **Link Management (`/admin/links`)**: Create links with custom or auto-generated slugs, configurable timers, instant copy/share, and status toggles.
- **Real-Time Conversion Analytics (`/admin/analytics`)**: Tracks page views, unlock clicks, completed timers, content accesses, and conversion rates without storing visitor PII.
- **Web Crypto Security**: PBKDF2-SHA512 password hashing (100,000 iterations), HMAC-SHA256 HTTP-only session cookies, CSRF double-submit tokens, Zod validation, NoSQL operator sanitization, and rate limiting.

## Local Installation & Setup

1. **Install dependencies**:
   ```bash
   cd kodez-unlock
   npm install

```

2. **Configure environment variables**:
```bash
cp .env.example .env.local
openssl rand -hex 32   # Generate SESSION_SECRET
openssl rand -hex 32   # Generate ADMIN_SETUP_SECRET

```


Fill in `MONGODB_URI`, `MONGODB_DB_NAME`, `ADMIN_SETUP_SECRET`, `SESSION_SECRET`, and `APP_URL` inside `.env.local`.
3. **Run tests & development server**:
```bash
npm test
npm run dev

```


4. **Initialize your first Administrator account**:
* Open `http://localhost:3000/admin/login`, switch to **Initial Setup**, and enter your `ADMIN_SETUP_SECRET` along with your username, email, and strong password.
* Or run via CLI:
```bash
MONGODB_URI="your_uri" node scripts/init-admin.mjs admin admin@yourdomain.com StrongPass123

```





## Cloudflare Workers Deployment (Zero VPS Required)

1. **Authenticate Wrangler**:
```bash
npx wrangler login

```


2. **Set production secrets in Cloudflare**:
```bash
npx wrangler secret put MONGODB_URI
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_SETUP_SECRET

```


Update `APP_URL` in `wrangler.jsonc` under `"vars"` to your production domain.
3. **Build and deploy to Cloudflare Workers**:
```bash
npm run deploy

```


4. **Custom Domain**:
In the **Cloudflare Dashboard → Workers & Pages → `kodez-unlock` → Settings → Domains & Routes**, click **Add Custom Domain** and enter your domain (e.g., `unlock.yourdomain.com`).

## MongoDB Atlas M0 Notes

* In MongoDB Atlas **Network Access**, allow access from `0.0.0.0/0` (required for Cloudflare Workers' global edge network) and enforce strong database user credentials.
* Connection pooling is tuned (`maxPoolSize: 3`, `maxIdleTimeMS: 10000`) to stay well within MongoDB Atlas M0 Free Cluster connection limits.
