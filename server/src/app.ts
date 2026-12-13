import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import { createApiRouter } from './routes/api.js';
import { handleMcpPostRequest } from './mcp/server.js';
import { RenewFlowService } from './services/renewflowService.js';
import type { DatabaseSync } from 'node:sqlite';

export interface AppOptions {
  db: DatabaseSync;
  clientDistPath?: string;
}

export function createApp(options: AppOptions): {
  app: Express;
  service: RenewFlowService;
} {
  const app = express();
  const service = new RenewFlowService(options.db);

  app.use(
    cors({
      origin: true,
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', createApiRouter(service));

  app.post('/mcp', async (req: Request, res: Response) => {
    try {
      await handleMcpPostRequest(service, req, res);
    } catch (err) {
      console.error('MCP request error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use POST /mcp for stateless Streamable HTTP MCP requests.',
      },
      id: null,
    });
  });

  app.delete('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
      id: null,
    });
  });

  if (options.clientDistPath && fs.existsSync(options.clientDistPath)) {
    const distPath = options.clientDistPath;
    app.use(express.static(distPath));
    app.get('/{*splat}', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/mcp')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return { app, service };
}
