# RenewFlow

**RenewFlow** is a SaaS Vendor & Contract Renewal Management platform built to run on **Claude via MCP (Model Context Protocol)** — with **zero AI APIs or AI keys inside the application**.

Claude does the thinking, contract/invoice parsing, and drafting using the customer's own Claude plan. RenewFlow provides the persistent system of record, approval workflows, spend analytics, audit history, and live web dashboard that stays online after the chat ends.

## Architecture

- **Zero Embedded AI**: No OpenAI, Anthropic, or other AI SDKs/keys anywhere in the codebase.
- **Backend (`server/`)**: Node.js 24, Express 5, TypeScript, Zod, and built-in `node:sqlite` (`DatabaseSync`) with WAL mode and schema migrations.
- **MCP Server (`/mcp`)**: Official `@modelcontextprotocol/sdk` (`McpServer` + `StreamableHTTPServerTransport`) exposing 8 live tools backed by the same `RenewFlowService` and SQLite database as the REST API.
- **Frontend (`client/`)**: React 19, Vite, TypeScript, Tailwind CSS v4, and Lucide icons.

## MCP Tools

1. `list_vendors` — Filter vendors by status, category, search query, or upcoming renewal window (`dueWithinDays`).
2. `get_vendor` — Retrieve full vendor contract details, approvals, and activity logs by ID or name.
3. `create_vendor` — Create a new SaaS vendor renewal record (tagged `source: "mcp"`).
4. `update_vendor` — Update an existing vendor's cost, renewal date, status, owner, notice period, or notes.
5. `submit_approval` — Submit a `renew`, `renegotiate`, `upgrade`, or `cancel` approval request.
6. `decide_approval` — Approve or reject a pending approval request (updates vendor status & cost automatically).
7. `get_renewal_summary` — Compute real-time portfolio spend, upcoming renewals (30/60/90d), at-risk count, and spend by category.
8. `list_activity` — Inspect chronological audit logs across both Claude MCP and the web app.

## Connecting Claude

- **Streamable HTTP Endpoint**: `https://<your-domain>/mcp`
- **Claude Desktop (`claude_desktop_config.json`)**:
  ```json
  {
    "mcpServers": {
      "renewflow": {
        "command": "npx",
        "args": ["-y", "mcp-remote", "https://<your-domain>/mcp"]
      }
    }
  }
  ```

## Local Development & Verification

```bash
# Install dependencies
npm install
npm --prefix server install
npm --prefix client install

# Run typecheck, lint, and tests
npm run typecheck
npm run lint
npm test

# Production build & start
npm run build
npm start
```
