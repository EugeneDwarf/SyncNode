import { App, TFile, normalizePath } from 'obsidian';
import { SupportedLanguage, SyncNodeSettings } from '../types';
import { getDailyTemplateSample } from './dailyTemplateSample';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatDateYMD(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatTimeHM(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatFilename(format: string, d: Date): string {
  const f = (format || 'YYYY-MM-DD').trim();
  return f
    .replace(/YYYY/g, String(d.getFullYear()))
    .replace(/MM/g, pad2(d.getMonth() + 1))
    .replace(/DD/g, pad2(d.getDate()));
}

function getWeekdayName(d: Date, lang: SupportedLanguage): string {
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const name = d.toLocaleDateString(locale, { weekday: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function getMonthName(d: Date, lang: SupportedLanguage): string {
  const locale = lang === 'ru' ? 'ru-RU' : 'en-US';
  const name = d.toLocaleDateString(locale, { month: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function getWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

async function ensureFolderExists(app: App, folderPath: string): Promise<void> {
  const normalized = normalizePath(folderPath);
  if (!normalized || normalized === '.') return;
  const parts = normalized.split('/').filter(Boolean);
  let current = '';
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(current)) {
      await app.vault.createFolder(current);
    }
  }
}

export async function createDailyTemplateSampleFile(app: App, lang: SupportedLanguage): Promise<TFile> {
  const samplePath = normalizePath('SyncNode_Daily_Template_Sample.md');
  const content = getDailyTemplateSample(lang);
  const existing = app.vault.getAbstractFileByPath(samplePath);

  let file: TFile;
  if (existing instanceof TFile) {
    await app.vault.modify(existing, content);
    file = existing;
  } else {
    file = await app.vault.create(samplePath, content);
  }

  const leaf = app.workspace.getLeaf(false);
  if (leaf) {
    await leaf.openFile(file);
  }
  return file;
}

export async function generateDailyNote(app: App, settings: SyncNodeSettings, now = new Date()): Promise<TFile> {
  const dailyFolder = normalizePath(settings.dailyNotesFolder || 'Daily');
  const sourceMode = settings.dailyTemplateSource || 'custom';

  let templateContent = getDailyTemplateSample(settings.language);
  let resolvedTemplatePath = '';

  if (sourceMode === 'custom') {
    if (settings.dailyNoteTemplate && settings.dailyNoteTemplate.trim().length > 0) {
      templateContent = settings.dailyNoteTemplate;
    }
  } else {
    const rawTemplate = (settings.dailyNoteTemplatePath || '').trim();
    const templatePath = rawTemplate
      ? normalizePath(rawTemplate.toLowerCase().endsWith('.md') ? rawTemplate : `${rawTemplate}.md`)
      : '';
    if (templatePath) {
      resolvedTemplatePath = templatePath;
      let tplFile = app.vault.getAbstractFileByPath(templatePath);
      if (!(tplFile instanceof TFile)) {
        const targetName = rawTemplate.replace(/\.md$/i, '');
        tplFile = app.vault.getMarkdownFiles().find((f) => f.basename === targetName) || null;
        if (tplFile instanceof TFile) {
          resolvedTemplatePath = tplFile.path;
        }
      }
      if (tplFile instanceof TFile) {
        templateContent = await app.vault.read(tplFile);
      }
    }
  }

  const cutoff = now.getTime() - TWENTY_FOUR_HOURS_MS;
  const allFiles = app.vault.getFiles();

  const recentNotes: TFile[] = [];
  const recentAttachments: TFile[] = [];

  for (const file of allFiles) {
    if (file.stat.mtime < cutoff) continue;
    if (dailyFolder && (file.path === dailyFolder || file.path.startsWith(`${dailyFolder}/`))) continue;
    if (resolvedTemplatePath && file.path === resolvedTemplatePath) continue;
    if (file.path === 'SyncNode_Daily_Template_Sample.md') continue;

    if (file.extension.toLowerCase() === 'md') {
      recentNotes.push(file);
    } else {
      recentAttachments.push(file);
    }
  }

  recentNotes.sort((a, b) => b.stat.mtime - a.stat.mtime);
  recentAttachments.sort((a, b) => b.stat.mtime - a.stat.mtime);

  const categoriesSet = new Set<string>();
  const tagsSet = new Set<string>();
  const notesByCat = new Map<string, string[]>();
  const notesDetails: string[] = [];
  const notesLinks: string[] = [];
  const tasksList: string[] = [];
  let totalWords = 0;

  for (const note of recentNotes) {
    const folder = note.parent?.path && note.parent.path !== '/' ? note.parent.path : 'Root';
    categoriesSet.add(folder);
    notesLinks.push(`- [[${note.basename}]]`);

    let preview = '';
    try {
      const raw = await app.vault.cachedRead(note);
      const body = raw.replace(/^---[\s\S]*?---\s*/, '').trim();
      const firstLine = body.split('\n').find((line: string) => line.trim().length > 0) || '';
      preview = firstLine.replace(/^#+\s*/, '').slice(0, 100);

      const words = body.split(/\s+/).filter(Boolean);
      totalWords += words.length;

      const tagMatches = body.match(/#[\p{L}\p{N}_-]+/gu);
      if (tagMatches) {
        for (const tag of tagMatches) tagsSet.add(tag);
      }

      for (const line of body.split('\n')) {
        const trimmed = line.trim();
        if (/^- \[ \] /.test(trimmed)) {
          tasksList.push(`${trimmed} ([[${note.basename}]])`);
        }
      }
    } catch {
      preview = '';
    }

    const timeStr = formatTimeHM(new Date(note.stat.mtime));
    const entry = preview
      ? `- **[[${note.basename}]]** (${timeStr}, *${folder}*) — ${preview}`
      : `- **[[${note.basename}]]** (${timeStr}, *${folder}*)`;
    notesDetails.push(entry);

    const catEntries = notesByCat.get(folder) || [];
    catEntries.push(
      preview
        ? `- **[[${note.basename}]]** (${timeStr}) — ${preview}`
        : `- **[[${note.basename}]]** (${timeStr})`
    );
    notesByCat.set(folder, catEntries);
  }

  const byCategoryBlocks: string[] = [];
  for (const [cat, entries] of notesByCat.entries()) {
    byCategoryBlocks.push(`### ${cat}\n${entries.join('\n')}`);
  }

  const attachmentsList = recentAttachments.map((att) => `- ![[${att.name}]]`);
  const emptyText = settings.language === 'ru' ? '_Нет данных за последние 24 часа_' : '_No items in the last 24 hours_';

  const yesterday = new Date(now.getTime() - TWENTY_FOUR_HOURS_MS);
  const tomorrow = new Date(now.getTime() + TWENTY_FOUR_HOURS_MS);

  const replacements: Record<string, string> = {
    '{{date}}': formatDateYMD(now),
    '{{time}}': formatTimeHM(now),
    '{{weekday}}': getWeekdayName(now, settings.language),
    '{{year}}': String(now.getFullYear()),
    '{{month}}': pad2(now.getMonth() + 1),
    '{{month_name}}': getMonthName(now, settings.language),
    '{{day}}': pad2(now.getDate()),
    '{{week_number}}': String(getWeekNumber(now)),
    '{{yesterday}}': formatDateYMD(yesterday),
    '{{tomorrow}}': formatDateYMD(tomorrow),
    '{{notes_count}}': String(recentNotes.length),
    '{{attachments_count}}': String(recentAttachments.length),
    '{{words_count}}': String(totalWords),
    '{{notes}}': notesDetails.length > 0 ? notesDetails.join('\n') : emptyText,
    '{{notes_links}}': notesLinks.length > 0 ? notesLinks.join('\n') : emptyText,
    '{{notes_by_category}}': byCategoryBlocks.length > 0 ? byCategoryBlocks.join('\n\n') : emptyText,
    '{{categories}}': categoriesSet.size > 0 ? Array.from(categoriesSet).join(', ') : emptyText,
    '{{tags}}': tagsSet.size > 0 ? Array.from(tagsSet).join(' ') : emptyText,
    '{{tasks}}': tasksList.length > 0 ? tasksList.join('\n') : emptyText,
    '{{attachments}}': attachmentsList.length > 0 ? attachmentsList.join('\n') : emptyText
  };

  let rendered = templateContent;
  for (const [token, value] of Object.entries(replacements)) {
    rendered = rendered.split(token).join(value);
  }

  await ensureFolderExists(app, dailyFolder);
  const noteName = `${formatFilename(settings.dailyNoteFilenameFormat, now)}.md`;
  const targetPath = normalizePath(dailyFolder ? `${dailyFolder}/${noteName}` : noteName);

  const existingDaily = app.vault.getAbstractFileByPath(targetPath);
  let resultFile: TFile;
  if (existingDaily instanceof TFile) {
    await app.vault.modify(existingDaily, rendered);
    resultFile = existingDaily;
  } else {
    resultFile = await app.vault.create(targetPath, rendered);
  }

  if (sourceMode === 'templater') {
    try {
      const pluginsHolder = (app as unknown as {
        plugins?: {
          plugins?: Record<string, { templater?: { overwrite_file_commands?: (file: TFile) => Promise<void> } }>;
        };
      });
      const templaterPlugin = pluginsHolder.plugins?.plugins?.['templater-obsidian'];
      if (templaterPlugin?.templater?.overwrite_file_commands) {
        await templaterPlugin.templater.overwrite_file_commands(resultFile);
      }
    } catch (err) {
      console.warn('[SyncNode] Templater processing failed:', err);
    }
  }

  return resultFile;
}
