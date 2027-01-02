/** Shared shapes for artifact validation. */

import type { ArtifactReference } from "../relationships.js";

export interface ArtifactIssue {
  file: string;
  message: string;
}

export interface ArtifactValidationResult {
  valid: boolean;
  checked: number;
  issues: ArtifactIssue[];
}


export interface ArtifactMetadata {
  id?: string;
  title?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  created?: string;
  updated?: string;
  version?: number;
  artifact_type?: string;
  artifact_id?: string;
  artifact_version?: number;
  approval_stage?: string;
  approver?: string;
  review_type?: unknown;
  workflow_profile?: unknown;
  resolution?: unknown;
  change_request?: unknown;
  supersedes?: unknown;
}

export interface ArtifactRecord {
  id: string;
  file: string;
  status: string;
  version: number;
  content: string;
  artifactType?: string;
  artifactId?: string;
  artifactVersion?: number;
  approvalStage?: string;
  reviewType?: string;
  workflowProfile?: unknown;
  resolution?: unknown;
  approver?: string;
  createdAt?: string;
  prefix: string;
  references: ArtifactReference[];
}


export function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}
