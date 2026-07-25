# PagePulse AI — AI-powered Website Health & SEO Auditor 📈

PagePulse AI is a stateless web auditing tool designed as a **precision clinical diagnostic telemetry monitor** for websites. It dissects a target URL's HTML structure, speed markers, payload footprints, accessibility gaps, and SEO checklist variables. It grades the page's compliance out of 100 and leverages AI to output structured plain-English diagnostic advice.

Built for **Digital Heroes Training Task** (linked at [digitalheroesco.com](https://digitalheroesco.com)).

---

## 🏛 Directory Structure

```text
.
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── App.tsx         # Telemetry Dashboard UI & SSE client logic
│   │   ├── index.css       # Diagnostic steel/neon theme styles
│   │   └── main.tsx        # App entry point
│   ├── Dockerfile          # Production Nginx docker build config
│   ├── nginx.conf          # Nginx reverse proxy configuration
│   ├── vercel.json         # Vercel proxy rewrite configurations
│   └── vite.config.ts      # Dev proxy configurations
├── server/                 # Express + Node.js backend
│   ├── src/
│   │   ├── ai.ts           # Swappable Groq/Gemini client completions
│   │   ├── cache.ts        # In-memory TTL caching
│   │   ├── index.ts        # Express routing & SSE stream handler
│   │   ├── rateLimit.ts    # In-memory IP rate limiter middleware
│   │   └── seo.ts          # Cheerio-based deconstructor & score engine
│   ├── test/
│   │   └── audit.test.ts   # Backend Mocha/Chai test specs
│   ├── Dockerfile          # Production backend Docker build config
│   ├── tsconfig.json       # Backend TypeScript config
│   └── package.json        # Backend NPM script orchestration
├── docker-compose.yml      # Root Docker orchestration manifest
├── .env.example            # Environment configurations template
└── package.json            # Root monorepo workspace configurations
```

---

## 📡 API Contract

The backend exposes a real-time progress stream endpoint and a legacy POST endpoint:

### 1. GET `/api/audit/stream` (Primary Stream)
Streams audit progress events in real-time.

*   **Query Parameters:**
    *   `url` (string, required): A well-formed absolute URL starting with `http` or `https`.
*   **Response Type:** Server-Sent Events (`text/event-stream`).
*   **Real-time Progress Sequence:**
    1.  `fetching` event: Emitted when starting Axios request connection.
    2.  `parsing` event: Emitted when Cheerio begins parsing HTML components.
    3.  `ai` event: Emitted when transmitting semantic metadata to the AI provider.
    4.  `complete` event: Final event carrying the full JSON report.
    5.  `error` event: Emitted on failure states.

### 2. POST `/api/audit` (Stateless Legacy)
*   **Request Body:**
    ```json
    { "url": "https://example.com" }
    ```
*   **Success Response (200 OK):**
    ```json
    {
      "url": "https://example.com",
      "httpStatus": 200,                // Integer: Raw HTTP status code returned by target server
      "responseTimeMs": 145,            // Integer: Response round-trip time in milliseconds
      "pageTitle": "Example Domain",    // String|null: Title tag string content
      "metaDescription": "Description", // String|null: Meta description content
      "h1Count": 1,                     // Integer: Number of <h1> headings
      "imagesMissingAlt": 0,            // Integer: Count of <img> elements lacking alt descriptors
      "wordCount": 125,                 // Integer: Word count in body (ignoring script/style tags)
      "seoScore": 95,                   // Integer: Computed SEO score out of 100
      "seoChecklist": [                 // Array of Checklist items
        {
          "label": "Title Tag",
          "status": "pass",             // Enum: "pass" | "warn" | "fail"
          "detail": "Title is active..." // String: Explanatory compliance message
        }
      ],
      "htmlSizeKb": 1.25,               // Float: HTML payload footprint size in Kilobytes
      "imageCount": 0,                  // Integer: Total count of <img> elements found
      "linkCount": 2,                   // Integer: Total parsed links (internal + external)
      "internalLinkCount": 2,           // Integer: Total internal navigation anchors
      "externalLinkCount": 0,           // Integer: Total outbound navigation anchors
      "aiSummary": "Summary text",      // String|null: AI-generated health synthesis
      "timestamp": "2026-07-25T08:00:00.000Z"
    }
    ```

### 3. Error Responses
All error payloads match the shape `{ "error": "Clear details" }` and are returned under the following conditions:

| Status Code | Code Type | Trigger Scenario |
|---|---|---|
| **400 Bad Request** | `Invalid URL format` | The provided URL lacks `http`/`https` protocol, is structurally malformed, or has space breaks. |
| **422 Unprocessable Entity** | `Non-HTML content type` | The server responded with a successful `2xx` code but the header Content-Type is not a webpage (e.g., `image/png`, `application/pdf`, `application/json`). *Note: 404/500 pages that return HTML are successfully audited and do not return this error.* |
| **504 Gateway Timeout** | `Target Timeout` | The target server takes longer than the strict **8-second limit** to resolve. |
| **502 Bad Gateway** | `DNS/Connection Failure` | The hostname could not be resolved (DNS lookup failure), the connection was refused by the target host, or redirect hops exceeded the cap of **5 redirects**. |
| **429 Too Many Requests** | `Rate Limiting` | The client IP exceeds **15 request submissions** within a 15-minute window. |

---

## 🧮 SEO Scoring Methodology

The audit engine grades pages out of 100 points, subtracting penalties for compliance warnings or failures:

*   **Title Tag (20 Points max):**
    *   Missing tag: **-20** points.
    *   Length outside the optimal 30-60 character range: **-5** points.
*   **Meta Description (20 Points max):**
    *   Missing tag: **-20** points.
    *   Length outside the optimal 120-160 character range: **-5** points.
*   **H1 Outline Structure (15 Points max):**
    *   Zero `<h1>` tags on the page: **-15** points.
    *   Multiple `<h1>` tags (causes outline parsing dilution): **-5** points.
*   **Image Alt Accessibility (20 Points max):**
    *   Deducts **-4** points per `<img>` tag missing an `alt` attribute, capped at a maximum deduction of **-20** points.
*   **Content Volume (10 Points max):**
    *   Body contains fewer than 250 indexable words: **-10** points.
*   **Favicon Badge (5 Points max):**
    *   Missing `<link rel="icon">`: **-5** points.

---

## 🛠 Design & Tradeoff Decisions

### 1. `validateStatus: () => true` with Dynamic Content-Type Bypass
*   **Decision:** We configured Axios with `validateStatus: () => true` and separated HTTP status handling from network/connection exception handling. 
*   **Reasoning:** Originally, Axios threw errors on any non-2xx status code, which collapsed valid error pages (such as custom 404 or 500 HTML pages) into the main connection catch block, misreporting them as Gateway Timeouts. By resolving all HTTP status codes as successful connections, we can audit custom error pages, show their true status, and only reject non-HTML content-types (like PDF or JSON) on successful `2xx` responses.

### 2. Strict 8-Second Fetch Timeout
*   **Decision:** We configured a strict 8000ms threshold for webpage downloading.
*   **Reasoning:** Web auditors should never block server threads waiting for slow or hung target pages. By enforcing an 8-second ceiling, we protect our Node.js event loop from resource exhaustion, guarantee rapid feedback to the client dashboard, and ensure we capture realistic user-experience latency.

### 3. Asynchronous Failsafe AI Integration
*   **Decision:** The AI summary generator is wrapped in a dedicated, isolated try-catch block that yields a `null` summary on failure.
*   **Reasoning:** External LLM calls can fail due to rate limits, expired keys, or provider outages. Since the core audit data is deterministic (parsed locally), an AI failure should never block or crash the overall technical audit report. The UI cleanly hides or shows a warning banner depending on whether `aiSummary` is returned.

---

## 🚀 Setup & Execution Guide

### Local Setup
1. **Setup Config:** Copy `.env.example` to `.env` in the root:
   ```bash
   cp .env.example .env
   ```
   Add your `GROQ_API_KEY` (or `GEMINI_API_KEY`) and set `AI_PROVIDER=groq`.

2. **Install dependencies:**
   ```bash
   npm install && npm install --prefix server && npm install --prefix client
   ```

3. **Run in Development:**
   ```bash
   npm run dev
   ```
   - React Dev Server: [http://localhost:5173](http://localhost:5173) (Proxies API to 3001)
   - Express backend: [http://localhost:3001](http://localhost:3001)

## 🧪 Automated Tests & Code Coverage

The backend includes a comprehensive unit test suite to verify the parsing engine, score calculations, content validation rules, and error handling paths.

*   **Test File Location:** [`server/test/audit.test.ts`](server/test/audit.test.ts)
*   **Execution Command:**
    ```bash
    npm run test --prefix server
    ```
*   **Coverage & Test Cases:**
    *   **Happy Path:** Complete HTML audit with full metrics and a calculated SEO score of 96.
    *   **Non-HTML content type:** Rejects JSON & PDF files with a 422 error.
    *   **Invalid URL format:** Rejects ftp and malformed strings before any network call.
    *   **Non-2xx Status codes:** Custom 404 HTML and 403 text pages resolve successfully (regression fix).
    *   **Real timeouts:** Network delay requests correctly fail with 504 Gateway Timeout.
    *   **Scoring Math:** Exact high-scoring (96) and low-scoring (10) page assertions.

---

### Docker Execution
Orchestrate the entire client, reverse proxy gateway, and backend services with a single command:
```bash
docker-compose up --build
```
*   Access Telemetry Dashboard: **[http://localhost:3000](http://localhost:3000)**
*   Access API Port: **[http://localhost:3001](http://localhost:3001)**

---

## 🔮 Challenges & Future Roadmaps

*   **TypeScript Scope Narrowing:** Passing local properties inside Cheerio loops narrow to `never` in strict compiler modes. We resolved this by refactoring jQuery callbacks to synchronous filters (`.filter().first()`).
*   **Server-Sent Events proxying:** Nginx proxies in Docker buffer event streams by default, breaking real-time SSE. We resolved this by adding custom `proxy_buffering off` headers in `client/nginx.conf`.
*   **Future Upgrades:** 
    *   *CSV/PDF Exporters:* Add client-side download formatting for the audit lists.
    *   *AI Action Items:* Expand the LLM prompt to return structured JSON suggestions alongside the checklist.
