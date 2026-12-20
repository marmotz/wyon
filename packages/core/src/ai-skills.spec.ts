import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { buildAiSkills } from "./ai-docs";
import {
  AI_SKILLS_DIR,
  AI_SKILLS_MANIFEST,
  installAiSkills,
} from "./ai-skills";
import { createMemoryStore, type MemoryStore } from "./memory-store";

const skills = buildAiSkills();
const paths = Object.keys(skills).sort();
const names = [...new Set(paths.map((path) => path.split("/")[0]))].sort();
const sample = `${AI_SKILLS_DIR}/wyon-create-link/SKILL.md`;

function manifestOf(store: MemoryStore): { version: string; files: string[] } {
  return parse(store.files.get(AI_SKILLS_MANIFEST)!) as {
    version: string;
    files: string[];
  };
}

describe("installAiSkills", () => {
  it("installs every skill and the manifest", async () => {
    const store = createMemoryStore();

    expect(await installAiSkills(store, "0.2.0")).toEqual(names);
    for (const [path, content] of Object.entries(skills)) {
      expect(store.files.get(`${AI_SKILLS_DIR}/${path}`)).toBe(content);
    }
    expect(manifestOf(store)).toEqual({ version: "0.2.0", files: paths });
  });

  it("writes nothing when everything is up to date", async () => {
    const store = createMemoryStore();
    await installAiSkills(store, "0.2.0");
    const writes = store.writes.length;

    await installAiSkills(store, "0.2.0");

    expect(store.writes.length).toBe(writes);
    expect(store.removals).toEqual([]);
  });

  it("updates the version and repairs edited or deleted files", async () => {
    const store = createMemoryStore();
    await installAiSkills(store, "0.2.0");
    store.files.set(sample, "edited");
    store.files.delete(`${AI_SKILLS_DIR}/wyon-check-settings/SKILL.md`);

    await installAiSkills(store, "0.10.0");

    expect(store.files.get(sample)).toBe(skills["wyon-create-link/SKILL.md"]);
    expect(
      store.files.has(`${AI_SKILLS_DIR}/wyon-check-settings/SKILL.md`),
    ).toBe(true);
    expect(manifestOf(store).version).toBe("0.10.0");
  });

  it("does not downgrade skills written by a newer version", async () => {
    const manifest = stringify({
      version: "0.10.0",
      files: ["wyon-future/SKILL.md"],
    });
    const store = createMemoryStore({
      [AI_SKILLS_MANIFEST]: manifest,
      [sample]: "newer",
    });

    expect(await installAiSkills(store, "0.9.3")).toEqual(["wyon-future"]);
    expect(store.writes).toEqual([]);
    expect(store.removals).toEqual([]);
  });

  it("removes only the listed files that are no longer shipped", async () => {
    const retired = `${AI_SKILLS_DIR}/wyon-retired/SKILL.md`;
    const added = `${AI_SKILLS_DIR}/wyon-retired/notes.md`;
    const unlisted = `${AI_SKILLS_DIR}/wyon-mine/SKILL.md`;
    const own = `${AI_SKILLS_DIR}/my-skill/SKILL.md`;
    const store = createMemoryStore({
      [AI_SKILLS_MANIFEST]: stringify({
        version: "0.1.0",
        files: [
          "wyon-retired/SKILL.md",
          "my-skill/SKILL.md",
          "wyon-retired/../my-skill/SKILL.md",
          "wyon-loose.md",
          42,
        ],
      }),
      [retired]: "old",
      [added]: "mine",
      [unlisted]: "mine",
      [own]: "mine",
      [`${AI_SKILLS_DIR}/wyon-loose.md`]: "mine",
    });

    await installAiSkills(store, "0.2.0");

    expect(store.removals).toEqual([retired]);
    for (const path of [added, unlisted, own]) {
      expect(store.files.get(path)).toBe("mine");
    }
  });

  it.each(["version: [", "just text", ""])(
    "reinstalls over the unreadable manifest %j",
    async (manifest) => {
      const own = `${AI_SKILLS_DIR}/my-skill/SKILL.md`;
      const store = createMemoryStore({
        [AI_SKILLS_MANIFEST]: manifest,
        [own]: "mine",
      });

      expect(await installAiSkills(store, "0.2.0")).toEqual(names);
      expect(manifestOf(store)).toEqual({ version: "0.2.0", files: paths });
      expect(store.files.get(own)).toBe("mine");
    },
  );
});
