import { Command, InvalidArgumentError } from "commander";
import { resolve } from "node:path";
import { loadProject } from "../core/project.js";
import { describeCommands } from "./describe.js";
import { createServer, DEFAULT_SERVER_PORT, SERVER_HOST } from "../server/app.js";

function parsePort(value: string): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port > 65535) throw new InvalidArgumentError("Use a port from 0 to 65535 (0 picks a free port).");
  return port;
}

export function registerServeCommand(program: Command): void {
  program
    .command("serve")
    .description("Browse the project in a read-only web application on this computer")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("-p, --port <port>", "Port to listen on; 0 picks a free one", parsePort, DEFAULT_SERVER_PORT)
    .action(async (options: { directory: string; port: number }) => {
      try {
        const directory = resolve(options.directory);
        // An invalid configuration is allowed: the API reports what is wrong with it.
        loadProject(directory, { requireConfig: "starting the server" });

        const app = createServer(directory, { commands: describeCommands(program) });
        const address = await app.listen({ host: SERVER_HOST, port: options.port });
        console.log(`\nServing ${directory} (read-only)`);
        console.log(`Open ${address}`);
        console.log("Press Ctrl+C to stop.");
        for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void app.close());
      } catch (error) {
        const inUse = (error as NodeJS.ErrnoException).code === "EADDRINUSE";
        const message = error instanceof Error ? error.message : String(error);
        console.error(`\nUnable to start the server: ${inUse ? `port ${options.port} is already in use. Choose another with --port.` : message}`);
        process.exitCode = 1;
      }
    });
}
