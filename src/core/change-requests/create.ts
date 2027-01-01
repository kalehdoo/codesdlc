import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse, stringify } from "yaml";
import { artifactFileName, createArtifactId } from "../artifact-ids.js";
import { buildArtifactCatalog } from "../catalog.js";
import {
  DEFAULT_ARTIFACT_TEMPLATE_DIRECTORY,
  findProjectConfigPath,
  resolveArtifactDirectoryPath,
  resolveArtifactTemplateDirectory,
  resolveSelectedProjectPath
} from "../config.js";
import { localDate, timestamp } from "../dates.js";
import { getFrameworkRoot } from "../paths.js";

export interface ChangeRequestInput {
  title: string;
  createdBy: string;
  type: string;
  requestText: string;
}

export interface CreatedChangeRequest {
  id: string;
  filePath: string;
}


interface ProjectConfig {
  artifacts?: {
    root?: unknown;
    directories?: {
      change_requests?: unknown;
    };
  };
  numbering?: {
    change_request?: unknown;
  };
}

const TEMPLATE_PLACEHOLDERS = [
  "{{title}}",
  "{{created_at}}",
  "{{created_by}}",
  "{{request_text}}"
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getRegistryConfig(projectDirectory: string): {
  directory: string;
  prefix: string;
  templateDirectory: string;
  config?: unknown;
} {
  const configPath = resolveSelectedProjectPath(
    projectDirectory,
    findProjectConfigPath(projectDirectory)
  );

  if (!existsSync(configPath)) {
    return {
      directory: join(projectDirectory, "sdlc/registry/change-requests"),
      prefix: "CR",
      templateDirectory: join(projectDirectory, DEFAULT_ARTIFACT_TEMPLATE_DIRECTORY)
    };
  }

  let parsed: unknown;

  try {
    parsed = parse(readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new Error(
      `Unable to read codesdlc configuration at ${configPath}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (!isRecord(parsed)) {
    throw new Error("codesdlc configuration must be a YAML object.");
  }

  const config = parsed as ProjectConfig;
  const artifactRoot = config.artifacts?.root;
  const configuredDirectory =
    config.artifacts?.directories?.change_requests;

  if (
    typeof artifactRoot !== "string" ||
    !artifactRoot.trim() ||
    typeof configuredDirectory !== "string" ||
    !configuredDirectory.trim()
  ) {
    throw new Error(
      "codesdlc configuration must define artifacts.root and artifacts.directories.change_requests."
    );
  }

  const configuredPath = resolveArtifactDirectoryPath(
    projectDirectory,
    artifactRoot,
    configuredDirectory
  );

  const prefix = config.numbering?.change_request ?? "CR";

  if (
    typeof prefix !== "string" ||
    !/^[A-Z][A-Z0-9-]*$/.test(prefix)
  ) {
    throw new Error(
      "numbering.change_request must be an uppercase artifact prefix."
    );
  }

  return {
    directory: configuredPath,
    prefix,
    templateDirectory: resolveArtifactTemplateDirectory(projectDirectory, config),
    config
  };
}

function parseTemplate(template: string): {
  metadata: Record<string, unknown>;
  body: string;
} {
  const match = template.match(
    /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/
  );

  if (!match) {
    throw new Error("The change-request template has invalid YAML frontmatter.");
  }

  let metadata: unknown;

  try {
    metadata = parse(match[1]);
  } catch (error) {
    throw new Error(
      `The change-request template has invalid YAML frontmatter: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (!isRecord(metadata)) {
    throw new Error("The change-request template frontmatter must be an object.");
  }

  return {
    metadata,
    body: template.slice(match[0].length)
  };
}

function hasTemplatePlaceholders(template: string): boolean {
  return TEMPLATE_PLACEHOLDERS.every((placeholder) =>
    template.includes(placeholder)
  );
}

function loadTemplate(templateDirectory: string): string {
  const projectTemplate = join(templateDirectory, "change-request.md");

  if (existsSync(projectTemplate)) {
    const localTemplate = readFileSync(projectTemplate, "utf8");

    if (hasTemplatePlaceholders(localTemplate)) {
      return localTemplate;
    }
  }

  const bundledTemplate = join(
    getFrameworkRoot(),
    "templates/change-request.md"
  );
  const template = readFileSync(bundledTemplate, "utf8");

  if (!hasTemplatePlaceholders(template)) {
    throw new Error(
      `The change-request template is missing required placeholders: ${bundledTemplate}`
    );
  }

  return template;
}

function renderRequest(
  template: string,
  id: string,
  input: ChangeRequestInput,
  now: Date
): string {
  const { metadata, body } = parseTemplate(template);
  const date = localDate(now);

  Object.assign(metadata, {
    id,
    title: input.title.trim(),
    created_at: timestamp(now),
    created_by: input.createdBy.trim(),
    version: 1,
    type: input.type.trim() || "feature",
    status: "open"
  });

  const values: Record<string, string> = {
    "{{title}}": input.title.trim(),
    "{{created_at}}": date,
    "{{created_by}}": input.createdBy.trim(),
    "{{request_text}}": input.requestText.trim()
  };

  let renderedBody = body;

  for (const [placeholder, value] of Object.entries(values)) {
    renderedBody = renderedBody.replaceAll(placeholder, value);
  }

  const remaining = TEMPLATE_PLACEHOLDERS.filter((placeholder) =>
    renderedBody.includes(placeholder)
  );

  if (remaining.length > 0) {
    throw new Error(
      `The change-request template was not fully rendered: ${remaining.join(", ")}`
    );
  }

  return `---\n${stringify(metadata).trimEnd()}\n---\n${renderedBody}`;
}
export function createChangeRequest(
  projectDirectory: string,
  input: ChangeRequestInput,
  now: Date = new Date()
): CreatedChangeRequest {
  if (!input.title.trim()) {
    throw new Error("A change-request title is required.");
  }

  if (!input.createdBy.trim()) {
    throw new Error("A creator is required.");
  }

  if (!input.requestText.trim()) {
    throw new Error("The request text is required.");
  }

  const projectRoot = resolve(projectDirectory);
  const { directory: registryDirectory, prefix, templateDirectory, config } = getRegistryConfig(projectRoot);
  const template = loadTemplate(templateDirectory);
  const id = createArtifactId(prefix, config, buildArtifactCatalog(projectRoot, config).map((item) => item.id));
  const request = renderRequest(template, id, input, now);
  const directory = join(registryDirectory, String(now.getFullYear()));
  const filePath = join(directory, artifactFileName(id, input.title));

  mkdirSync(directory, { recursive: true });
  writeFileSync(filePath, request, { encoding: "utf8", flag: "wx" });
  return { id, filePath };
}
