import { loadDotEnv, readWaveEngineConfig } from "./config.js";
import { createWaveEngineApp } from "./app.js";
import { seedDemoData } from "./seed.js";
import { createWaveEngineStore } from "./store/index.js";

async function main(): Promise<void> {
  loadDotEnv();
  const config = readWaveEngineConfig();
  const repo = await createWaveEngineStore(config.store, config.dbPath);
  const { app, waveService, messSkipService } = createWaveEngineApp(repo, config);

  if (config.seedDemo) {
    await seedDemoData(repo, waveService, messSkipService);
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(
      `[wave-engine] Listening on http://${config.host}:${config.port} (mode=${config.mode}, store=${repo.kind}, seedDemo=${config.seedDemo})`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[wave-engine] Received ${signal}, shutting down...`);
    server.close(() => {
      repo.close();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[wave-engine] Fatal startup error:", err);
  process.exit(1);
});
