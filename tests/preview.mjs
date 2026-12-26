import { preview } from "vite";
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
try {
  process.env.APP_URL = "http://127.0.0.1:" + server.httpServer.address().port;
  for (const suite of ["browser", "journeys", "files", "accessibility"]) {
    if (process.argv.length > 2 && !process.argv.includes(suite)) continue;
    try {
      await import("./" + suite + ".mjs");
    } catch (error) {
      console.error(suite, error);
      process.exitCode = 1;
    }
  }
} finally {
  server.httpServer.closeAllConnections();
  await server.close();
}
