import express from 'express';
import cors from 'cors';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { env } from './env.js';
import './db/client.js';
import { AppError } from './lib/errors.js';
import { getUserIdFromAuthHeader } from './lib/auth.js';
import { createMcpServer } from './mcp/server.js';
import { authRouter } from './routes/auth.js';
import { evalTokenRouter } from './routes/evalToken.js';
import { restaurantsRouter } from './routes/restaurants.js';
import { cartRouter } from './routes/cart.js';
import { ordersRouter } from './routes/orders.js';

const app = express();
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api/auth', authRouter);
app.use('/api/eval', evalTokenRouter);
app.use('/api/restaurants', restaurantsRouter);
app.use('/api/cart', cartRouter);
app.use('/api/orders', ordersRouter);

// MCP endpoint: one stateless server+transport per request, scoped to the
// bearer token's user. See ARCHITECTURE.md for why stateless mode was chosen.
app.all('/mcp', async (req, res) => {
  let userId: string;
  try {
    userId = getUserIdFromAuthHeader(req.headers.authorization);
  } catch {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: provide a bearer token from /api/auth or /api/eval/token' },
      id: null,
    });
    return;
  }

  const server = createMcpServer(userId);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  res.on('close', () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request failed', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
    }
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.httpStatus).json({ error: { code: err.code, message: err.message, details: err.details ?? null } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
});

app.listen(env.port, () => {
  console.log(`Twiggy Commerce API + MCP server listening on :${env.port}`);
});
