import { parse, stringify } from "yaml";
import { buildAiSkills } from "./ai-docs";
import type { ProjectStore } from "./ports";
import { writeIfChanged } from "./project-service";

/** Folder of the skills inside a project. */
export const AI_SKILLS_DIR = ".agents/skills";

/** What WYON delivered in {@link AI_SKILLS_DIR}: the only files it may remove later. */
export const AI_SKILLS_MANIFEST = `${AI_SKILLS_DIR}/wyon-skills.yaml`;

export interface AiSkillsManifest {
  readonly version: string;
  readonly files: readonly string[];
}

/**
 * Installs or updates the AI skills of a project and returns the names of the managed skills.
 * A project whose skills were written by a newer WYON is left as it is.
 */
export async function installAiSkills(
  store: ProjectStore,
  appVersion: string,
): Promise<string[]> {
  const previous = await readAiSkillsManifest(store);
  if (previous !== null && isNewerVersion(previous.version, appVersion)) {
    return skillNames(previous.files);
  }
  const skills = buildAiSkills();
  const files = Object.keys(skills).sort();
  for (const [path, content] of Object.entries(skills)) {
    await writeIfChanged(store, `${AI_SKILLS_DIR}/${path}`, content);
  }
  for (const path of previous?.files ?? []) {
    if (!Object.hasOwn(skills, path)) {
      await store.remove(`${AI_SKILLS_DIR}/${path}`);
    }
  }
  await writeIfChanged(
    store,
    AI_SKILLS_MANIFEST,
    stringify({ version: appVersion, files }),
  );
  return skillNames(files);
}

/**
 * The manifest, or null when it is missing or unreadable. Anybody can edit it, so only the paths
 * inside a `wyon-*` skill folder are kept.
 */
export async function readAiSkillsManifest(
  store: ProjectStore,
): Promise<AiSkillsManifest | null> {
  if (!(await store.exists(AI_SKILLS_MANIFEST))) {
    return null;
  }
  const text = await store.read(AI_SKILLS_MANIFEST);
  let data: unknown;
  try {
    data = parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const { version, files } = data as { version?: unknown; files?: unknown };
  return {
    version: typeof version === "string" ? version : "",
    files: Array.isArray(files) ? files.filter(isSkillFile) : [],
  };
}

function isSkillFile(path: unknown): path is string {
  if (typeof path !== "string" || path.includes("\\")) {
    return false;
  }
  const segments = path.split("/");
  return (
    segments.length > 1 &&
    segments[0].startsWith("wyon-") &&
    segments.every(
      (segment) => segment !== "" && segment !== "." && segment !== "..",
    )
  );
}

/** Numeric comparison of `major.minor.patch`; a part that is not a number counts as 0. */
export function isNewerVersion(version: string, other: string): boolean {
  const parts = (value: string) =>
    value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const a = parts(version);
  const b = parts(other);
  for (let i = 0; i < 3; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) {
      return difference > 0;
    }
  }
  return false;
}

function skillNames(files: readonly string[]): string[] {
  return [...new Set(files.map((path) => path.split("/")[0]))].sort();
}
