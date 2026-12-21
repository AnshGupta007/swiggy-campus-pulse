import { createMcpOrchApp } from "./app.js";
import { loadConfig, loadDotEnv } from "./config.js";

loadDotEnv();
const config = loadConfig();
const app = createMcpOrchApp(config);

app.server.listen(config.port, config.host, () => {
  console.log(
    `[mcp-orch] Swiggy Campus Pulse 4-Server MCP Orchestrator listening on http://${config.host}:${config.port} (SWIGGY_MCP_MODE=${config.mode})`
  );
});

const shutdown = (signal: string) => {
  console.log(`[mcp-orch] Received ${signal}, shutting down...`);
  app.server.close(() => process.exit(0));
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
