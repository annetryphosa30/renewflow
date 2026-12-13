import { useState } from 'react';
import { Check, Copy, Plug, X } from 'lucide-react';

interface McpConnectModalProps {
  onClose: () => void;
}

const MCP_TOOLS = [
  { name: 'list_vendors', desc: 'Filter vendors by status, category, search, or upcoming renewal window' },
  { name: 'get_vendor', desc: 'Retrieve full vendor contract details, approvals, and activity history' },
  { name: 'create_vendor', desc: 'Add a new SaaS vendor renewal extracted from an invoice or email' },
  { name: 'update_vendor', desc: 'Edit vendor terms, cost, renewal date, status, or notes' },
  { name: 'submit_approval', desc: 'Submit a renewal, renegotiation, upgrade, or cancellation request' },
  { name: 'decide_approval', desc: 'Approve or reject a pending renewal approval' },
  { name: 'get_renewal_summary', desc: 'Read real-time portfolio spend and renewal pipeline KPIs' },
  { name: 'list_activity', desc: 'Inspect chronological audit logs across Claude MCP and Web' },
];

export function McpConnectModal({ onClose }: McpConnectModalProps) {
  const [copied, setCopied] = useState<'url' | 'config' | null>(null);
  const mcpUrl = `${window.location.origin}/mcp`;

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        renewflow: {
          command: 'npx',
          args: ['-y', 'mcp-remote', mcpUrl],
        },
      },
    },
    null,
    2
  );

  async function copyText(text: string, kind: 'url' | 'config') {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Plug className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Connect Claude via MCP</h2>
              <p className="text-xs text-slate-500">
                Zero AI inside RenewFlow — Claude does the thinking, RenewFlow runs your renewal ledger.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5 text-sm">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Streamable HTTP MCP Endpoint
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
                {mcpUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText(mcpUrl, 'url')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'url' ? 'Copied' : 'Copy URL'}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Claude Desktop / Local MCP Bridge Config
              </span>
              <button
                type="button"
                onClick={() => copyText(claudeConfig, 'config')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                {copied === 'config' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'config' ? 'Copied JSON' : 'Copy JSON'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs text-slate-100">
              {claudeConfig}
            </pre>
            <p className="mt-1.5 text-xs text-slate-500">
              In Claude.ai (Web/Pro), add <code className="rounded bg-slate-100 px-1">{mcpUrl}</code> as a Custom Connector.
              In Claude Desktop, paste the JSON above into <code className="rounded bg-slate-100 px-1">claude_desktop_config.json</code>.
            </p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Available MCP Tools ({MCP_TOOLS.length})
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MCP_TOOLS.map((tool) => (
                <div key={tool.name} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="font-mono text-xs font-semibold text-indigo-700">{tool.name}</div>
                  <div className="mt-0.5 text-xs text-slate-600">{tool.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-violet-50 p-3.5 text-xs text-violet-900">
            <span className="font-semibold">Try asking Claude:</span>{' '}
            &ldquo;Add a new vendor HubSpot Marketing Hub at $18,000/yr renewing on 2027-01-15 with 30 days notice, owned by Sarah Chen (sarah@acme.io).&rdquo;
          </div>
        </div>
      </div>
    </div>
  );
}
