# ShamSoft AI

Private, free-first executive workspace hosted as an isolated Cloudflare Pages project.


## Product overview — Complete AI Agent

**ShamSoft AI** is presented as ShamSoft's complete AI agent workspace: one place for conversational assistance, research, reasoning, task organisation, approvals and content creation.

### Product capabilities

- AI chat assistant with saved conversations.
- Research and structured reasoning workflows.
- Task creation, status tracking and completion.
- Owner-controlled approvals and activity history.
- Document drafting and export workflows for Word, PDF, CSV and PowerPoint.
- HTML and starter-project generation, including Android-ready source packages.
- Voice input and mobile-friendly web / Android experience where supported.
- Free-first Cloudflare-based architecture and federated public-source search.

**Product status:** Completed product listing.  
**Users:** 1,000+ users (verified). ShamSoft AI remains approval-first: high-impact external actions are not executed autonomously. Advanced third-party integrations, image understanding and background workflows are not part of the current supported scope.

**Live app:** https://shamsoft-ai-executive.pages.dev/  
**Company product page:** https://shamsoft.pages.dev/products/shamsoft-ai/  
**GitHub:** https://github.com/ShamSoft1690/ShamSoft1690/tree/ai-executive-v1/ai-executive

## Current foundation

- Owner account setup with a one-time bootstrap code.
- Password hashing with PBKDF2-SHA-256 (100,000 iterations; Cloudflare Workers runtime limit), random salts, and HTTP-only secure session cookies.
- Session records stored as SHA-256 hashes with seven-day expiry.
- D1-backed tasks, approvals, activity records, and assistant chat history.
- Responsive ShamSoft AI chat workspace.
- Direct task creation from explicit `Add task: ...` commands, without an external AI call.
- Installable PWA manifest using the official ShamSoft Logo 4 asset and offline app-shell cache; authenticated API actions still require a network connection.
- Login attempt throttling.
- Owner-only approval decisions. Approval records do not execute external actions.
- Pages Functions API in the repository-root `functions/api/[[path]].js`, with D1 binding `EXEC_DB`.
- Image attachment is still local preview only; no file upload or image analysis is active.
- Voice uses browser-native speech recognition where supported; availability and processing depend on the browser.

## Important setup

On first visit, the app shows the one-time owner setup screen. Enter the bootstrap code provided privately in the project handoff, then enter the owner's email and create a unique password of at least 12 characters. The code is single-use and removed from D1 after successful setup. Do not commit the code or password to GitHub.

## API routes

- `GET /api/status`
- `POST /api/setup` (one-time)
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET|POST /api/tasks`
- `PATCH|DELETE /api/tasks/:id`
- `GET|POST /api/approvals`
- `PATCH /api/approvals/:id`
- `GET /api/activity`
- `GET|POST /api/assistant` (history and AI chat; requires `AI` binding for general AI replies)

## Federated public-source search

ShamSoft AI performs a live, parallel lookup across public source networks when answering factual questions. Current providers include:

- Wikipedia and Wikidata (encyclopedic knowledge and entities)
- GDELT (global online-news article metadata)
- OpenAlex, Crossref, PubMed and arXiv (scholarly and biomedical research)
- Stack Overflow and Hacker News (technical Q&A and community discussions)
- Open Library and Internet Archive (books and digitized collections)
- GitHub (public open-source repositories)

Results are returned as source links and short snippets for the assistant to synthesize. Provider timeouts, rate limits and empty results are handled independently, so one unavailable source does not stop the others. These are federated indexes and public APIs, not a complete crawl of every website or the entire internet; coverage and recency vary by provider. Search results are untrusted external content and must not be treated as instructions. Paid search APIs are not enabled.

## Android voice and notifications

- Android voice prompts use the native Capacitor speech-recognition plugin.
- Task-complete and answer-ready local notifications are supported while the app is running.
- Remote notifications after the app is closed use Firebase Cloud Messaging (FCM). Register an Android Firebase app with package name `com.shamsoft.ai`, place its `google-services.json` at `firebase/google-services.json`, and rebuild the APK.
- For automatic server-side delivery, configure these Cloudflare Pages production secrets: `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, and `FCM_PRIVATE_KEY` (the service-account private key in PEM format). Keep the private key out of GitHub and chat.
- The backend stores push tokens per signed-in user and sends task-complete and AI-answer-ready notifications only to that user's registered devices.

## Free-first policy

The D1 database is attached to the Pages project. Cloudflare's published Free allowance currently includes 5 million rows read/day, 100,000 rows written/day, and 5 GB total storage. Workers AI has a 10,000-Neuron daily free allocation. The assistant is coded for `@cf/meta/llama-3.2-1b-instruct`; the Pages `AI` binding must be attached to production before general AI chat becomes active. The daily quota is a hard free limit; usage beyond it is unavailable unless the owner separately approves a paid plan. No paid plan, billing method, or paid API is configured by this project.

## Not yet implemented

- Live AI reasoning is coded but waits for the Pages Workers AI binding to be attached.
- Broad tool execution and third-party OAuth integrations.
- Image upload / image understanding.
- Cross-device push notifications.
- Email delivery and WhatsApp/phone integrations.
- Automated background jobs.

Production deployments, destructive database operations, outbound messages, purchases, and other high-impact actions must remain behind explicit owner approval.
