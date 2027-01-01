import { relative } from "node:path";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import {
  describeChange,
  describeChanges,
  filterArtifacts,
  getArtifactRelationships,
  listSkills,
  WORKFLOW_GUIDE,
  ProjectStore,
  readArtifactFile,
  recentArtifacts,
  searchArtifacts,
  summarizeStatus,
  summarizeWork,
  type CommandHelp
} from "../core/index.js";
import { loadWebFiles, webBuildId } from "./web-files.js";

/** The server only ever listens on the loopback interface; this is not configurable. */
export const SERVER_HOST = "127.0.0.1";
export const DEFAULT_SERVER_PORT = 4317;

const RECENT_LIMIT = 8;

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff"
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Why a request must be refused, if it must. Listening on loopback does not
 * stop websites: a page can send requests to 127.0.0.1, and can read the
 * replies by pointing its own domain there (DNS rebinding). Requiring our own
 * Host and Origin prevents both.
 */
function refusal(request: FastifyRequest): string | undefined {
  const port = request.socket.localPort;
  const hosts = [`${SERVER_HOST}:${port}`, `localhost:${port}`];
  if (port === 80) hosts.push(SERVER_HOST, "localhost");
  if (!hosts.includes(request.headers.host?.toLowerCase() ?? "")) return "Unexpected Host header.";
  const { origin } = request.headers;
  if (origin !== undefined && !hosts.some((host) => origin === `http://${host}`)) return "Cross-origin requests are not allowed.";
  return undefined;
}

const artifactQuery = {
  type: "object",
  properties: { type: { type: "string" }, status: { type: "string" }, q: { type: "string", maxLength: 500 } }
};

/**
 * The web application and its read-only HTTP API for one project. There are no
 * write routes, and the API answers from the same core services as the CLI.
 */
export function createServer(projectDirectory: string, { commands = [] }: { commands?: CommandHelp[] } = {}): FastifyInstance {
  const store = new ProjectStore(projectDirectory);
  const webFiles = loadWebFiles();
  const build = webBuildId(webFiles);
  const app = Fastify();

  app.addHook("onRequest", async (request, reply) => {
    reply.headers(SECURITY_HEADERS);
    const reason = refusal(request);
    if (reason) return reply.code(403).send({ error: reason });
    if (request.method !== "GET" && request.method !== "HEAD") {
      return reply.code(405).header("allow", "GET, HEAD").send({ error: "This server is read-only." });
    }
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: "Not found." }));
  app.setErrorHandler((error, _request, reply) => {
    const status = isRecord(error) && typeof error.statusCode === "number" ? error.statusCode : 500;
    const message = error instanceof Error ? error.message : String(error);
    return reply.code(status).send({ error: status < 500 ? message : `Unable to read the project: ${message}` });
  });

  app.get("/api/project", () => {
    const { revision, validation } = store.read();
    const project = isRecord(validation.config) && isRecord(validation.config.project) ? validation.config.project : {};
    return {
      build,
      revision,
      directory: projectDirectory,
      name: project.name,
      type: project.type,
      description: project.description,
      configPath: relative(projectDirectory, validation.configPath),
      configFound: validation.configFound,
      valid: validation.configFound && validation.configIssues.length === 0 && validation.artifacts.valid
    };
  });

  app.get("/api/status", () => {
    const { revision, catalog, validation } = store.read();
    return { revision, ...summarizeStatus(catalog, validation.config), work: summarizeWork(catalog), recent: recentArtifacts(catalog, RECENT_LIMIT) };
  });

  app.get("/api/validation", () => {
    const { revision, validation } = store.read();
    return {
      revision,
      configFound: validation.configFound,
      configIssues: validation.configIssues,
      checked: validation.artifacts.checked,
      artifactIssues: validation.artifacts.issues
    };
  });

  app.get("/api/config", () => {
    const { revision, validation, projectFiles } = store.read();
    return {
      revision,
      path: relative(projectDirectory, validation.configPath),
      found: validation.configFound,
      issues: validation.configIssues,
      // Absent while the configuration is invalid; the issues explain why.
      config: validation.config,
      projectFiles
    };
  });

  app.get("/api/help", () => ({ workflow: WORKFLOW_GUIDE, commands, skills: listSkills() }));

  app.get("/api/changes", () => {
    const { revision, catalog, validation } = store.read();
    return {
      revision,
      changes: describeChanges(catalog, validation.config).map(({ changeRequest, change }) => ({
        path: changeRequest.path,
        applies: change.applies,
        remaining: change.remaining,
        started: change.stages.some((stage) => stage.artifacts.length > 0),
        stage: change.nextStep?.stage
      }))
    };
  });

  app.get<{ Querystring: { type?: string; status?: string; q?: string } }>(
    "/api/artifacts",
    { schema: { querystring: artifactQuery } },
    (request) => {
      const { revision, catalog } = store.read();
      const { q, ...filter } = request.query;
      const matches = filterArtifacts(catalog, filter);
      return { revision, artifacts: q?.trim() ? searchArtifacts(projectDirectory, matches, q.trim()) : matches };
    }
  );

  app.get<{ Params: { id: string } }>("/api/artifacts/:id", (request, reply) => {
    const { revision, catalog, validation } = store.read();
    const matches = catalog.filter((item) => item.id === request.params.id);
    if (matches.length === 0) return reply.code(404).send({ error: `Artifact ${request.params.id} was not found.` });
    if (matches.length > 1) {
      return reply.code(409).send({
        error: `Artifact ID ${request.params.id} is used by more than one file.`,
        paths: matches.map((item) => item.path)
      });
    }
    const [artifact] = matches;
    return reply.send({
      revision,
      artifact,
      ...getArtifactRelationships(catalog, artifact),
      change: artifact.prefix === "CR" ? describeChange(catalog, validation.config, artifact) : undefined,
      content: readArtifactFile(projectDirectory, artifact)
    });
  });

  for (const [path, { contentType, body }] of webFiles) {
    app.get(path, (_request, reply) => reply.type(contentType).send(body));
  }

  return app;
}
