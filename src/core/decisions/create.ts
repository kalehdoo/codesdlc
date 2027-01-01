import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "yaml";
import { artifactFileName, createArtifactId } from "../artifact-ids.js";
import { buildArtifactCatalog } from "../catalog.js";
import { localDate, timestamp } from "../dates.js";
import { findArtifact } from "../queries.js";
import { findArtifactTemplate, findProjectConfigPath, resolveSelectedProjectPath } from "../config.js";
import { resolveArtifactDirectory } from "../artifact-locations.js";
import { getFrameworkRoot } from "../paths.js";

export type DecisionRecordType = "pdr" | "cdr";

export interface DecisionRecordInput {
  title: string;
  createdBy: string;
  context: string;
  decision: string;
  consequences: string;
  changeRequest?: string;
}

export interface CreatedDecisionRecord {
  id: string;
  filePath: string;
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function createDecisionRecord(
  projectDirectory: string,
  type: DecisionRecordType,
  input: DecisionRecordInput,
  now = new Date()
): CreatedDecisionRecord {
  for (const [label, value] of [["title", input.title], ["creator", input.createdBy], ["context", input.context], ["decision", input.decision], ["consequences", input.consequences]] as const) {
    if (!value.trim()) throw new Error(`A decision-record ${label} is required.`);
  }

  const configPath = resolveSelectedProjectPath(projectDirectory, findProjectConfigPath(projectDirectory));
  if (!existsSync(configPath)) throw new Error("Initialize codesdlc before creating a decision record.");
  const config = parse(readFileSync(configPath, "utf8"));
  if (!isRecord(config)) throw new Error("codesdlc configuration must be a YAML object.");
  const artifacts = isRecord(config.artifacts) ? config.artifacts : {};
  const locations = isRecord(artifacts.decisions) ? artifacts.decisions : {};
  const key = type === "pdr" ? "project" : "change";
  const location = isRecord(locations[key]) ? locations[key] : {};
  const prefix = typeof location.prefix === "string" ? location.prefix : type === "pdr" ? "PDR" : "CDR";
  const directory = resolveArtifactDirectory(projectDirectory, config, type === "pdr" ? "PDR" : "CDR");

  const catalog = buildArtifactCatalog(projectDirectory, config);
  let changeRequest: string | undefined;
  if (type === "cdr") {
    if (!input.changeRequest?.trim()) throw new Error("A CDR must reference a change request.");
    const target = findArtifact(catalog, input.changeRequest, "Change request");
    if (target.prefix !== "CR") throw new Error(`A CDR must reference a change request; ${target.id} is a ${target.type}.`);
    changeRequest = target.id;
  }

  const id = createArtifactId(prefix, config, catalog.map((item) => item.id));
  const templateName = type === "pdr" ? "project-decision-record.md" : "change-decision-record.md";
  const templatePath = findArtifactTemplate(projectDirectory, config, templateName, getFrameworkRoot());
  let content = readFileSync(templatePath, "utf8");
  const created = timestamp(now);
  content = content
    .replace(/^id:.*$/m, `id: ${id}`)
    .replace(/^title:.*$/m, () => `title: ${yamlString(input.title)}`)
    .replace(/^created_at:.*$/m, `created_at: ${created}`)
    .replace(/^updated_at:.*$/m, `updated_at: ${created}`)
    .replace(/^created_by:.*$/m, () => `created_by: ${yamlString(input.createdBy)}`)
    .replace(/\[Title\]/g, () => input.title)
    .replace(/\{\{title\}\}/g, () => input.title)
    .replace(/\{\{created_at\}\}/g, localDate(now))
    .replace(/\{\{created_by\}\}/g, () => input.createdBy)
    .replace(/\{\{context\}\}/g, () => input.context)
    .replace(/\{\{decision\}\}/g, () => input.decision)
    .replace(/\{\{consequences\}\}/g, () => input.consequences);
  if (type === "cdr") content = content.replace(/^change_request:.*$/m, `change_request: ${changeRequest}`);

  mkdirSync(directory, { recursive: true });
  const filePath = join(directory, artifactFileName(id, input.title));
  writeFileSync(filePath, content, { flag: "wx" });
  return { id, filePath: relative(projectDirectory, filePath) };
}
