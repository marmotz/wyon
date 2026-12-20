import { buildAiSkills } from './ai-docs';
import { isNewerVersion } from './ai-skills';

const START = /<!-- wyon:start ([^\s>]+) -->/;
const END = '<!-- wyon:end -->';

/** The part of `AGENTS.md` WYON manages: what the project is, where things are, which skills exist. */
export function buildAiGuide(appVersion: string): string {
  const skills = Object.entries(buildAiSkills())
    .filter(([path]) => path.endsWith('/SKILL.md'))
    .map(([, content]) => `- \`${/^name: (.+)$/m.exec(content)![1]}\`: ${/^description: (.+)$/m.exec(content)![1]}`)
    .join('\n');
  return `<!-- wyon:start ${appVersion} -->
<!-- WYON rewrites this block when it opens the project: write your own instructions outside of it. -->

# WYON project

This folder is a writing project made with WYON: a story in plain text files (Markdown and YAML).

\`\`\`
wyon.yaml        title and language of the work
plan.yaml        tree of sections and texts; its order is the reading order
textes/          one .md file per text (chapter, scene)
fiches/          one .md file per sheet (character, place, object, organization, event, idea, ...)
medias/          media files
.agents/skills/  WYON skills (.claude/skills/ points to them)
\`\`\`

Every text and sheet has an \`id\` in its YAML header. Links use identifiers, not file names: find things by searching
the \`title\` or the \`id\`.

Do not edit \`progress.yaml\`, \`.versions/\`, \`.exports/\` or \`retours/\`.

## Skills

Use the matching skill before answering about the project or changing it.

${skills}
${END}
`;
}

/**
 * `content` of an instructions file with an up to date WYON block, the rest untouched. Null when nothing has to be
 * written: already up to date, block written by a newer WYON, or markers the author broke.
 */
export function withAiGuide(content: string, appVersion: string): string | null {
  const guide = buildAiGuide(appVersion);
  const start = START.exec(content);
  if (start === null) {
    const before = content.trimEnd();
    return before === '' ? guide : `${before}\n\n${guide}`;
  }
  const end = content.indexOf(END, start.index);
  if (end === -1 || isNewerVersion(start[1]!, appVersion)) {
    return null;
  }
  const after = content.slice(end + END.length).replace(/^\r?\n/, '');
  const next = content.slice(0, start.index) + guide + after;
  return next === content ? null : next;
}
