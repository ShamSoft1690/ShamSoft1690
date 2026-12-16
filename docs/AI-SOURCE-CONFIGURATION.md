# ShamSoft AI — authoritative source configuration

ShamSoft AI uses backend-only source adapters. Never place API secrets in HTML, the Android APK, or client-side JavaScript.

## Quran Foundation Search

Set these Cloudflare Pages Functions environment variables (production and preview as appropriate):

- `QF_CLIENT_ID` — Backend/server app client ID.
- `QF_CLIENT_SECRET` — Backend/server app secret; store as a secret.
- `QF_ENV` — `production` for the full Quran dataset; `prelive` only for testing.
- `QF_SEARCH_SCOPE` — `search` (the Search API permission must be enabled for the client).

The worker obtains a Client Credentials token, caches it in memory until shortly before expiry, and calls the official Quran Foundation Search API. Quran Foundation's current unauthenticated `api.quran.com/api/v4` endpoints are deprecated; do not use them.

Official docs:
- https://api-docs.quran.com/docs/quickstart/
- https://api-docs.quran.foundation/docs/search_apis_versioned/1.0.0/search-controller-search/

## Sunnah.com Hadith references

Set `SUNNAH_API_KEY` as a Cloudflare Pages Functions secret. Request an API key from the official Sunnah.com API project:
https://github.com/sunnah-com/api/issues/new?template=request-for-api-access.md

The current adapter resolves explicit collection + hadith-number references (for example, Sahih al-Bukhari 1). The official API does not expose general full-text search in its published v1 specification, so it is not treated as a general semantic hadith search engine.

Official docs:
- https://portainer.sunnah.com/developers
- https://github.com/sunnah-com/api

## Important

If the credentials are absent or lack the required scope, these adapters return no results and the assistant must not fabricate a quotation or reference. General medical research currently uses PubMed; law and government questions still require a clear jurisdiction and must be checked against the relevant official government, regulator, court, or gazette source. No universal database covers every country's current rules.
