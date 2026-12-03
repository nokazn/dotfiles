#!/usr/bin/env bun

import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { lstat, open, readFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  buildArchiveDirectory,
  classifyAgentsEntry,
  convertToEditablePath,
  expandHome,
  extractDocumentHeader,
  extractLinks,
  extractReferences,
  extractSessionWorkingDirectory,
  extractWorkspaceSkillName,
  findIndexProblems,
  isIterationDirectory,
  parseDatedName,
  parseFrontmatter,
  parseIndex,
  resolveEncodedPath,
  resolveMirroredProjectPath,
} from "./lib.ts";

const home = homedir();
const configDirectory = process.env.CLAUDE_CONFIG_DIR ?? join(home, ".claude");
const projectsDirectory = join(configDirectory, "projects");
const INSTRUCTION_FILE_NAMES = ["CLAUDE.md", "CLAUDE.local.md", join(".claude", "CLAUDE.md")];
const SESSION_LOG_HEAD_BYTES = 65536;
const agentsDirectory = join(home, ".agents");
const INSTALLED_SKILLS_DIRECTORY = join(agentsDirectory, "skills");

type FileLocation = { path: string; editablePath: string | null };

function describeLocation(path: string): FileLocation {
  return {
    path,
    editablePath: convertToEditablePath({ path, realPath: realpathSync(path), home, exists: existsSync }),
  };
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function listDirectoryNames(directory: string): string[] {
  try {
    return readdirSync(directory).filter((name) => isDirectory(join(directory, name)));
  } catch {
    return [];
  }
}

async function readSessionWorkingDirectory(projectDirectory: string): Promise<string | null> {
  const logs = (await readdir(projectDirectory)).filter((name) => name.endsWith(".jsonl"));
  const logsByNewest = await Promise.all(
    logs.map(async (name) => ({ name, modifiedAt: (await stat(join(projectDirectory, name))).mtimeMs })),
  );
  for (const { name } of logsByNewest.sort((left, right) => right.modifiedAt - left.modifiedAt)) {
    const handle = await open(join(projectDirectory, name));
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(SESSION_LOG_HEAD_BYTES), 0, SESSION_LOG_HEAD_BYTES, 0);
      const workingDirectory = extractSessionWorkingDirectory(buffer.subarray(0, bytesRead).toString("utf8"));
      if (workingDirectory !== null) {
        return workingDirectory;
      }
    } finally {
      await handle.close();
    }
  }
  return null;
}

async function resolveProjectPath(projectDirectory: string) {
  const fromSession = await readSessionWorkingDirectory(projectDirectory);
  if (fromSession !== null) {
    return { projectPath: fromSession, projectPathSource: "session-log" as const };
  }
  const fromName = resolveEncodedPath(basename(projectDirectory), listDirectoryNames);
  return fromName === null
    ? { projectPath: null, projectPathSource: null }
    : { projectPath: fromName, projectPathSource: "directory-name" as const };
}

function findInstructionFiles(projectPath: string | null): FileLocation[] {
  if (projectPath === null) {
    return [];
  }
  const ancestors = projectPath
    .split("/")
    .map((_, index, segments) => segments.slice(0, index + 1).join("/") || "/");
  return ancestors.flatMap((directory) =>
    INSTRUCTION_FILE_NAMES.map((name) => join(directory, name))
      .filter((path) => existsSync(path))
      .map(describeLocation),
  );
}

async function scanMemory(memoryDirectory: string, file: string) {
  const path = join(memoryDirectory, file);
  const [text, stats] = await Promise.all([readFile(path, "utf8"), stat(path)]);
  const { fields, body } = parseFrontmatter(text);
  return {
    file,
    ...describeLocation(path),
    name: fields.name ?? null,
    description: fields.description ?? null,
    type: fields.type ?? null,
    modifiedAt: stats.mtime.toISOString(),
    sizeBytes: stats.size,
    links: extractLinks(body),
    ...scanReferences(body),
  };
}

async function scanStore(projectDirectory: string) {
  const memoryDirectory = join(projectDirectory, "memory");
  const { projectPath, projectPathSource } = await resolveProjectPath(projectDirectory);
  const files = (await readdir(memoryDirectory)).filter((name) => name.endsWith(".md") && name !== "MEMORY.md").sort();
  const indexPath = join(memoryDirectory, "MEMORY.md");
  const indexText = existsSync(indexPath) ? await readFile(indexPath, "utf8") : null;
  const entries = indexText === null ? [] : parseIndex(indexText);
  const memories = await Promise.all(files.map((file) => scanMemory(memoryDirectory, file)));
  const linkTargets = new Set(memories.flatMap((memory) => [memory.name, memory.file.replace(/\.md$/, "")]));

  return {
    memoryDirectory,
    projectPath,
    projectPathSource,
    archiveDirectory: projectPath === null ? null : buildArchiveDirectory(projectPath, home),
    instructionFiles: findInstructionFiles(projectPath),
    index: {
      path: indexText === null ? null : indexPath,
      lineCount: indexText === null ? 0 : indexText.split("\n").length,
      entries,
      ...findIndexProblems(entries, files),
    },
    memories: memories.map(({ links, ...memory }) => ({
      ...memory,
      links: links.map((name) => ({ name, resolved: linkTargets.has(name) })),
    })),
  };
}

async function scanSkills() {
  const skillsDirectory = join(configDirectory, "skills");
  if (!existsSync(skillsDirectory)) {
    return [];
  }
  const names = (await readdir(skillsDirectory)).filter((name) => name.startsWith("me-")).sort();
  return Promise.all(
    names
      .map((name) => join(skillsDirectory, name, "SKILL.md"))
      .filter((path) => existsSync(path))
      .map(async (path) => ({
        name: basename(dirname(path)),
        description: parseFrontmatter(await readFile(path, "utf8")).fields.description ?? null,
        ...describeLocation(path),
      })),
  );
}

function scanReferences(text: string) {
  const references = extractReferences(text, home, (name) => existsSync(join(home, name)));
  return {
    pathReferences: references.paths.map((reference) => ({
      path: reference,
      exists: existsSync(expandHome(reference, home)),
    })),
    pullRequestReferences: references.pullRequests,
  };
}

type Measurement = { sizeBytes: number; modifiedAt: string };

async function listFiles(path: string): Promise<string[]> {
  const stats = await lstat(path);
  if (!stats.isDirectory()) {
    return [path];
  }
  const names = (await readdir(path)).sort();
  return (await Promise.all(names.map((name) => listFiles(join(path, name))))).flat();
}

async function measure(path: string): Promise<Measurement> {
  const stats = await Promise.all((await listFiles(path)).map((file) => lstat(file)));
  const latest = Math.max((await lstat(path)).mtimeMs, ...stats.map((stat) => stat.mtimeMs));
  return {
    sizeBytes: stats.reduce((total, stat) => total + stat.size, 0),
    modifiedAt: new Date(latest).toISOString(),
  };
}

async function findHeaderFile(path: string, isDirectoryEntry: boolean): Promise<string | null> {
  if (!isDirectoryEntry) {
    return path.endsWith(".md") ? path : null;
  }
  const markdownNames = (await readdir(path)).filter((name) => name.endsWith(".md")).sort();
  const name = markdownNames.includes("README.md") ? "README.md" : markdownNames[0];
  return name === undefined ? null : join(path, name);
}

async function scanAgentsDocument(path: string, isDirectoryEntry: boolean) {
  const markdownFiles = (await listFiles(path)).filter((file) => file.endsWith(".md"));
  const texts = await Promise.all(markdownFiles.map((file) => readFile(file, "utf8")));
  const headerPath = await findHeaderFile(path, isDirectoryEntry);
  const headerText = headerPath === null ? null : texts[markdownFiles.indexOf(headerPath)] ?? null;
  return {
    path,
    kind: isDirectoryEntry ? ("directory" as const) : ("file" as const),
    ...parseDatedName(basename(path)),
    mirroredProjectPath: resolveMirroredProjectPath(path, home, isDirectory),
    ...(await measure(path)),
    headerPath,
    header: headerText === null ? null : extractDocumentHeader(headerText),
    ...scanReferences(texts.join("\n")),
  };
}

async function scanWorkspace(path: string, childNames: readonly string[]) {
  const skillName = extractWorkspaceSkillName(basename(path));
  const installedSkillPath = join(configDirectory, "skills", skillName, "SKILL.md");
  return {
    path,
    skillName,
    installedSkillPath: existsSync(installedSkillPath) ? describeLocation(installedSkillPath) : null,
    iterations: childNames.filter(isIterationDirectory).sort(),
    evalsPath: existsSync(join(path, "evals", "evals.json")) ? join(path, "evals", "evals.json") : null,
    ...(await measure(path)),
  };
}

type AgentsScan = {
  documents: Awaited<ReturnType<typeof scanAgentsDocument>>[];
  workspaces: Awaited<ReturnType<typeof scanWorkspace>>[];
  unclassified: ({ path: string; kind: "directory" | "file" } & Measurement)[];
};

const EMPTY_AGENTS_SCAN: AgentsScan = { documents: [], workspaces: [], unclassified: [] };

function mergeAgentsScans(scans: readonly AgentsScan[]): AgentsScan {
  return {
    documents: scans.flatMap((scan) => scan.documents),
    workspaces: scans.flatMap((scan) => scan.workspaces),
    unclassified: scans.flatMap((scan) => scan.unclassified),
  };
}

/**
 * skills CLI は `~/.agents/skills/` にスキルを入れるので、そこは文書として扱わない。
 * skill-creator が評価用ワークスペースをスキルの隣に作ることがあるため、ワークスペースだけは拾う。
 */
async function scanAgentsEntry(path: string): Promise<AgentsScan> {
  const isDirectoryEntry = (await lstat(path)).isDirectory();
  const childNames = isDirectoryEntry ? (await readdir(path)).filter((name) => !name.startsWith(".")).sort() : [];
  const kind = classifyAgentsEntry({ name: basename(path), isDirectory: isDirectoryEntry, childNames });
  if (kind === "workspace") {
    return { ...EMPTY_AGENTS_SCAN, workspaces: [await scanWorkspace(path, childNames)] };
  }
  if (dirname(path) === INSTALLED_SKILLS_DIRECTORY) {
    return EMPTY_AGENTS_SCAN;
  }
  if (kind === "document") {
    return { ...EMPTY_AGENTS_SCAN, documents: [await scanAgentsDocument(path, isDirectoryEntry)] };
  }
  if (kind === "file") {
    return { ...EMPTY_AGENTS_SCAN, unclassified: [{ path, kind, ...(await measure(path)) }] };
  }
  const nested = mergeAgentsScans(await Promise.all(childNames.map((name) => scanAgentsEntry(join(path, name)))));
  const containsKnownEntries = nested.documents.length > 0 || nested.workspaces.length > 0;
  return containsKnownEntries || path === INSTALLED_SKILLS_DIRECTORY
    ? nested
    : { ...EMPTY_AGENTS_SCAN, unclassified: [{ path, kind, ...(await measure(path)) }] };
}

async function scanAgents(memoryPathReferences: readonly { memoryPath: string; path: string }[]) {
  if (!isDirectory(agentsDirectory)) {
    return null;
  }
  const childNames = (await readdir(agentsDirectory)).filter((name) => !name.startsWith(".")).sort();
  const scan = mergeAgentsScans(await Promise.all(childNames.map((name) => scanAgentsEntry(join(agentsDirectory, name)))));
  return {
    directory: agentsDirectory,
    excludedDirectories: [INSTALLED_SKILLS_DIRECTORY],
    ...scan,
    documents: scan.documents.map((document) => ({
      ...document,
      referencedByMemories: memoryPathReferences
        .filter(({ path }) => {
          const expanded = expandHome(path, home);
          return expanded === document.path || expanded.startsWith(`${document.path}/`);
        })
        .map(({ memoryPath }) => memoryPath),
    })),
  };
}

async function main() {
  const projectDirectories = existsSync(projectsDirectory)
    ? (await readdir(projectsDirectory))
        .map((name) => join(projectsDirectory, name))
        .filter((directory) => existsSync(join(directory, "memory")))
        .sort()
    : [];
  const globalInstructionPath = join(configDirectory, "CLAUDE.md");
  const stores = await Promise.all(projectDirectories.map(scanStore));
  const memoryPathReferences = stores.flatMap((store) =>
    store.memories.flatMap((memory) =>
      memory.pathReferences.map((reference) => ({ memoryPath: memory.path, path: reference.path })),
    ),
  );
  const report = {
    home,
    configDirectory,
    globalInstructions: existsSync(globalInstructionPath) ? describeLocation(globalInstructionPath) : null,
    skills: await scanSkills(),
    stores,
    agents: await scanAgents(memoryPathReferences),
  };
  console.log(JSON.stringify(report, null, 2));
}

await main();
