# Page Pulse 📈

Page Pulse is a stateless, full-stack SEO and technical health auditing tool. It accepts any URL, fetches the page with custom connection settings, parses its elements, and renders a visual report highlighting search engine optimization and accessibility issues.

## Technology Stack
- **Backend:** Node.js, Express, TypeScript, Axios, Cheerio
- **Frontend:** React, Vite, TypeScript, Plain CSS, Lucide Icons

---

## Features
- **Strict Fetching Constraints:** Requests time out after 8 seconds and follow redirects up to a maximum of 5 hops.
- **MIME-Type Validation:** Checks response headers to ensure the destination content is HTML (rejects PDFs, images, JSON, etc. with a `422` status code).
- **SEO & Accessibility Metrics parsed:**
  - HTTP status code (enables auditing 404/500 error pages as long as they return HTML).
  - Round-trip response time in milliseconds.
  - Page Title (validates presence and length).
  - Meta Description (validates presence and length).
  - H1 headings count (checks for exactly 1 header).
  - Images missing `alt` attributes.
  - Text word count (ignoring scripts, styles, metadata, and frames).

---

## Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- npm (v9 or higher)

### Setup & Installation
1. Install dependencies in the root, server, and client folders:
   ```bash
   # Install root tools
   npm install
   
   # Install backend dependencies
   npm install --prefix server
   
   # Install frontend dependencies
   npm install --prefix client
   ```

2. Run the application:
   - **Development Mode (concurrently run backend and frontend dev server):**
     ```bash
     npm run dev
     ```
     - Backend runs on: [http://localhost:3001](http://localhost:3001)
     - Frontend runs on: [http://localhost:5173](http://localhost:5173) (requests are automatically proxied to backend)
   
   - **Production Mode (compile and serve statically on port 3001):**
     ```bash
     # Build both client and server assets
     npm run build
     
     # Start Express server in production (supports static file serving)
     npm run start
     ```
     - Access the unified build on: [http://localhost:3001](http://localhost:3001)

---

## API Documentation

### POST `/api/audit`
Audits the provided URL and returns a compiled SEO and technical report.

- **Request Body:**
  ```json
  {
    "url": "https://example.com"
  }
  ```

- **Successful Response (200 OK):**
  ```json
  {
    "url": "https://example.com",
    "httpStatus": 200,
    "responseTimeMs": 145,
    "pageTitle": "Example Domain",
    "metaDescription": "This domain is for use in illustrative examples in documents.",
    "h1Count": 1,
    "imagesMissingAlt": 0,
    "wordCount": 125,
    "timestamp": "2026-07-24T12:00:00.000Z"
  }
  ```

### Error Responses & Status Codes
- **400 Bad Request:** Provided URL is missing or fails formatting validation (e.g. invalid protocol, malformed characters).
  ```json
  { "error": "Invalid URL format. Please provide a well-formed absolute URL." }
  ```
- **422 Unprocessable Entity:** The target URL returned content other than HTML (e.g., PDF, JSON, image).
  ```json
  { "error": "The URL did not return an HTML page. Response content-type was: \"application/pdf\"." }
  ```
- **502 Bad Gateway:** DNS lookup failed, connection was refused by target host, or redirect hops exceeded the maximum limit of 5.
  ```json
  { "error": "Bad Gateway: The hostname could not be resolved (DNS lookup failed)." }
  ```
- **504 Gateway Timeout:** The target website failed to respond within the hard 8-second timeout limit.
  ```json
  { "error": "Gateway Timeout: The target website took too long to respond (timeout limit: 8s)." }
  ```
- **500 Internal Server Error:** Catch-all for unexpected backend crashes, returning a safe error description to prevent internal information leakages.
  ```json
  { "error": "An unexpected internal server error occurred." }
  ```
