import { App, TFile } from 'obsidian';
import { SyncNodeSettings } from '../types';
import { trimSlashes } from '../utils/path';

const EMBED_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'bmp',
  'avif',
  'mp3',
  'wav',
  'ogg',
  'm4a',
  'flac',
  'aac',
  'mp4',
  'webm',
  'ogv',
  'mov',
  'mkv',
  'pdf'
]);

/**
 * Formats a Date using YYYY, MM, and DD tokens.
 */
export function formatDailyDate(date: Date, format: string): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const fmt = (format || 'YYYY-MM-DD').trim() || 'YYYY-MM-DD';

  return fmt
    .replace(/YYYY/g, yyyy)
    .replace(/MM/g, mm)
    .replace(/DD/g, dd);
}

/**
 * Formats a vault file path into an Obsidian embed (`![[file]]`) for media/PDFs
 * or a wikilink (`[[title]]`) for Markdown notes and other files.
 */
export function formatDailyLink(vaultPath: string): string {
  const basename = vaultPath.split('/').pop() || vaultPath;
  const dotIdx = basename.lastIndexOf('.');
  const ext = dotIdx !== -1 ? basename.slice(dotIdx + 1).toLowerCase() : '';

  if (EMBED_EXTENSIONS.has(ext)) {
    return `![[${basename}]]`;
  }
  if (ext === 'md') {
    return `[[${basename.slice(0, dotIdx)}]]`;
  }
  return `[[${basename}]]`;
}

async function ensureVaultFolder(app: App, folderPath: string): Promise<void> {
  const clean = trimSlashes(folderPath);
  if (!clean) return;

  const parts = clean.split('/').filter((p) => p.length > 0);
  let current = '';
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(current)) {
      const existsOnDisk = await app.vault.adapter.exists(current);
      if (!existsOnDisk) {
        await app.vault.createFolder(current);
      }
    }
  }
}

function insertLinksUnderHeading(content: string, heading: string, links: string[]): string {
  const linksBlock = links.join('\n');
  const lines = content.split('\n');
  const headingIdx = lines.findIndex((line) => line.trim() === heading);

  if (headingIdx === -1) {
    const trimmed = content.replace(/\s+$/, '');
    if (!trimmed) {
      return `${heading}\n${linksBlock}\n`;
    }
    return `${trimmed}\n\n${heading}\n${linksBlock}\n`;
  }

  // Find the end of the target heading section (before the next Markdown heading or EOF)
  let insertIdx = headingIdx + 1;
  while (insertIdx < lines.length && !/^#{1,6}\s/.test(lines[insertIdx])) {
    insertIdx++;
  }

  // Place new links right after the last non-empty line in this section
  let lastContentIdx = insertIdx - 1;
  while (lastContentIdx > headingIdx && lines[lastContentIdx].trim() === '') {
    lastContentIdx--;
  }

  const updatedLines = [
    ...lines.slice(0, lastContentIdx + 1),
    ...links,
    ...lines.slice(lastContentIdx + 1)
  ];
  return updatedLines.join('\n');
}

function appendLinksToEnd(content: string, links: string[]): string {
  const linksBlock = links.join('\n');
  const trimmed = content.replace(/\s+$/, '');
  if (!trimmed) {
    return `${linksBlock}\n`;
  }
  return `${trimmed}\n${linksBlock}\n`;
}

export function getDailyNotePath(settings: SyncNodeSettings, now: Date = new Date()): string {
  const dailyFolder = trimSlashes(settings.dailyFolder) || 'Daily';
  const dateStr = formatDailyDate(now, settings.dailyDateFormat || 'YYYY-MM-DD');
  return `${dailyFolder}/${dateStr}.md`;
}

export function isValidScheduleTime(timeStr: string): boolean {
  return /^([01]?\d|2[0-3]):([0-5]\d)$/.test((timeStr || '').trim());
}

/**
 * Returns true if auto-creation is enabled, current local time is past today's
 * scheduled HH:MM, and >= 24 hours have passed since `lastDailyNoteTimestamp`.
 */
export function isDailyScheduleDue(settings: SyncNodeSettings, now: Date = new Date()): boolean {
  if (!settings.enableDailyAppend) return false;
  const trimmed = (settings.dailyScheduleTime || '').trim();
  const match = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return false;

  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const scheduledToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hh,
    mm,
    0,
    0
  );

  if (now.getTime() < scheduledToday.getTime()) return false;

  const lastTs = settings.lastDailyNoteTimestamp || 0;
  if (lastTs > 0 && now.getTime() - lastTs < 24 * 60 * 60 * 1000) {
    return false;
  }

  return true;
}

/**
 * Appends wikilinks/embeds for vault paths to today's Daily Note.
 * Creates the Daily Notes folder, today's note, and optional target heading if missing.
 * Idempotent: skips any link already present in the note.
 */
export async function appendItemsToDailyNote(
  app: App,
  vaultPaths: string[],
  settings: SyncNodeSettings,
  createIfEmpty: boolean = false
): Promise<number> {
  const uniqueLinks: string[] = [];
  const seen = new Set<string>();
  for (const path of vaultPaths || []) {
    const link = formatDailyLink(path);
    if (!seen.has(link)) {
      seen.add(link);
      uniqueLinks.push(link);
    }
  }

  if (!createIfEmpty && uniqueLinks.length === 0) return 0;

  const dailyFolder = trimSlashes(settings.dailyFolder) || 'Daily';
  await ensureVaultFolder(app, dailyFolder);

  const dailyNotePath = getDailyNotePath(settings);

  let file = app.vault.getAbstractFileByPath(dailyNotePath);
  let content = '';

  if (file instanceof TFile) {
    content = await app.vault.read(file);
  } else if (!(await app.vault.adapter.exists(dailyNotePath))) {
    file = await app.vault.create(dailyNotePath, '');
    content = '';
  } else {
    content = await app.vault.adapter.read(dailyNotePath);
  }

  const newLinks = uniqueLinks.filter((link) => !content.includes(link));
  if (newLinks.length === 0) return 0;

  const heading = (settings.dailyHeading || '').trim();
  const updatedContent = heading
    ? insertLinksUnderHeading(content, heading, newLinks)
    : appendLinksToEnd(content, newLinks);

  if (file instanceof TFile) {
    await app.vault.modify(file, updatedContent);
  } else {
    await app.vault.adapter.write(dailyNotePath, updatedContent);
  }

  return newLinks.length;
}

function isPathInFolderCaseInsensitive(filePath: string, folderPath: string): boolean {
  const normFile = trimSlashes(filePath).toLowerCase();
  const normFolder = trimSlashes(folderPath).toLowerCase();
  if (!normFile || !normFolder) return false;
  return normFile === normFolder || normFile.startsWith(normFolder + '/');
}

/**
 * Scans local vault files inside `dailySourceFolder` (or the entire vault if empty)
 * created or modified within the last `windowMs` (default 24 hours),
 * excluding files inside `dailyFolder`.
 */
export function collectRecentLocalVaultPaths(
  app: App,
  settings: SyncNodeSettings,
  windowMs: number = 24 * 60 * 60 * 1000
): string[] {
  const sourceFolder = trimSlashes(settings.dailySourceFolder || '');
  const dailyFolder = trimSlashes(settings.dailyFolder || 'Daily');
  const cutoff = Date.now() - windowMs;

  const recentFiles = app.vault
    .getFiles()
    .filter((file) => {
      const latestTs = Math.max(file.stat.ctime || 0, file.stat.mtime || 0);
      if (latestTs < cutoff) return false;
      if (dailyFolder && isPathInFolderCaseInsensitive(file.path, dailyFolder)) return false;

      if (!sourceFolder) return true;
      return isPathInFolderCaseInsensitive(file.path, sourceFolder);
    })
    .sort((a, b) => a.stat.ctime - b.stat.ctime);

  return recentFiles.map((file) => file.path);
}
