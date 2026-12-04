import { Notice, Plugin, TFile, requestUrl } from 'obsidian';
import { fetchRemoteTree, getAuthHeader, testWebDavConnection } from './api/webdav-client';
import { DEFAULT_SETTINGS } from './constants';
import {
  appendItemsToDailyNote,
  collectRecentLocalVaultPaths,
  isDailyScheduleDue
} from './engine/daily-note';
import { applyIngestionTemplate } from './engine/template-engine';
import {
  isPathInsideTarget,
  syncLocalFolderToRemote,
  uploadSingleFile
} from './engine/upload-engine';
import { I18nKey, getTranslation } from './i18n';
import { ConfigTokenPayload, SyncNodeSettings, TestConnectionResult } from './types';
import { OnboardingModal } from './ui/onboarding-modal';
import { SyncNodeSettingTab } from './ui/settings-tab';
import { asyncPool } from './utils/async-pool';
import { fromBase64, toBase64 } from './utils/base64';
import { extractErrorInfo } from './utils/error';
import { cleanUrl, isAttachment, resolveAttachmentsFolder } from './utils/path';

export default class SyncNodePlugin extends Plugin {
  settings: SyncNodeSettings = DEFAULT_SETTINGS;
  isSyncing: boolean = false;
  private autoSyncTimerId: number | null = null;
  private dailyCheckTimerId: number | null = null;
  private statusBarEl: HTMLElement | null = null;
  private dailyRibbonEl: HTMLElement | null = null;

  t(key: I18nKey, ...args: unknown[]): string {
    const lang = this.settings && this.settings.language === 'ru' ? 'ru' : 'en';
    return getTranslation(lang, key, ...args);
  }

  async onload(): Promise<void> {
    await this.loadSettings();
    this.isSyncing = false;

    // Ribbon icon on the left sidebar
    this.addRibbonIcon('cloud-download', this.t('ribbonTitle'), () => {
      void this.sync(false);
    });
    this.refreshDailyRibbon();

    // Command palette: Sync now
    this.addCommand({
      id: 'pull-now',
      name: this.t('cmdPullNow'),
      callback: () => {
        void this.sync(false);
      }
    });

    // Command palette: Open Onboarding Wizard
    this.addCommand({
      id: 'open-wizard',
      name: this.t('cmdOpenWizard'),
      callback: () => {
        new OnboardingModal(this.app, this).open();
      }
    });

    // Command palette: Upload active note to server
    this.addCommand({
      id: 'upload-active-note',
      name: this.t('cmdUploadActiveNote'),
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) return;
        void this.uploadFile(activeFile);
      }
    });

    // Command palette: Build daily note from last 24h local files
    this.addCommand({
      id: 'build-daily-note',
      name: this.t('cmdBuildDailyNote'),
      callback: () => {
        void this.buildDailyNoteFromLast24h();
      }
    });

    // File context menu integration (strictly scoped to target folder)
    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!(file instanceof TFile)) return;
        if (!this.settings.enableUpload) return;
        if (!isPathInsideTarget(file.path, this.settings.targetFolder)) return;

        menu.addItem((item) => {
          item
            .setTitle(this.t('menuUploadNote'))
            .setIcon('upload-cloud')
            .onClick(async () => {
              await this.uploadFile(file);
            });
        });
      })
    );

    // Settings tab
    this.addSettingTab(new SyncNodeSettingTab(this.app, this));

    // Status bar indicator
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass('syncnode-status-bar');
    this.updateStatusBar('idle');
    this.registerDomEvent(this.statusBarEl, 'click', () => {
      void this.sync(false);
    });

    // Auto-sync timer & scheduled daily note checker
    this.startAutoSync();
    this.startDailyScheduleChecker();

    // Auto-launch Onboarding Wizard on first run if not configured
    if (!this.settings.isConfigured && !this.settings.webdavUrl) {
      window.setTimeout(() => {
        new OnboardingModal(this.app, this).open();
      }, 700);
    } else {
      if (this.settings.syncOnStartup) {
        // Sync on startup (after 3 seconds)
        window.setTimeout(() => {
          void this.sync(true);
        }, 3000);
      }
      if (this.settings.enableDailyAppend) {
        window.setTimeout(() => {
          void this.checkScheduledDailyNote();
        }, 3500);
      }
    }
  }

  onunload(): void {
    this.stopAutoSync();
    this.stopDailyScheduleChecker();
  }

  startAutoSync(): void {
    this.stopAutoSync();
    if (this.settings.syncInterval > 0) {
      const ms = this.settings.syncInterval * 60 * 1000;
      const timerId = window.setInterval(() => {
        void this.sync(true);
      }, ms);
      this.autoSyncTimerId = timerId;
      // Obsidian API lifecycle registration
      this.registerInterval(timerId);
    }
  }

  stopAutoSync(): void {
    if (this.autoSyncTimerId !== null) {
      window.clearInterval(this.autoSyncTimerId);
      this.autoSyncTimerId = null;
    }
  }

  refreshDailyRibbon(): void {
    if (this.settings.enableDailyAppend) {
      if (!this.dailyRibbonEl) {
        this.dailyRibbonEl = this.addRibbonIcon('calendar-plus', this.t('ribbonDailyTitle'), () => {
          void this.buildDailyNoteFromLast24h(false);
        });
      }
    } else if (this.dailyRibbonEl) {
      this.dailyRibbonEl.remove();
      this.dailyRibbonEl = null;
    }
  }

  startDailyScheduleChecker(): void {
    this.stopDailyScheduleChecker();
    if (this.settings.enableDailyAppend) {
      const timerId = window.setInterval(() => {
        void this.checkScheduledDailyNote();
      }, 60 * 1000);
      this.dailyCheckTimerId = timerId;
      this.registerInterval(timerId);
    }
  }

  stopDailyScheduleChecker(): void {
    if (this.dailyCheckTimerId !== null) {
      window.clearInterval(this.dailyCheckTimerId);
      this.dailyCheckTimerId = null;
    }
  }

  async checkScheduledDailyNote(): Promise<void> {
    if (!isDailyScheduleDue(this.settings)) return;
    await this.buildDailyNoteFromLast24h(true);
  }

  private updateStatusBar(
    state: 'idle' | 'syncing' | 'synced' | 'error',
    downloadedCount: number = 0,
    uploadedCount: number = 0,
    errorMessage: string = ''
  ): void {
    if (!this.statusBarEl) return;
    this.statusBarEl.removeClass('is-error');

    if (state === 'idle') {
      this.statusBarEl.setText(this.t('statusIdle'));
      this.statusBarEl.setAttribute('aria-label', this.t('statusIdleTooltip'));
      return;
    }

    if (state === 'syncing') {
      this.statusBarEl.setText(this.t('statusSyncing'));
      this.statusBarEl.setAttribute('aria-label', this.t('statusSyncingTooltip'));
      return;
    }

    if (state === 'error') {
      this.statusBarEl.addClass('is-error');
      this.statusBarEl.setText(this.t('statusError'));
      this.statusBarEl.setAttribute('aria-label', this.t('statusErrorTooltip', errorMessage));
      return;
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${hh}:${mm}`;
    this.statusBarEl.setText(this.t('statusSynced', timeStr));
    this.statusBarEl.setAttribute(
      'aria-label',
      this.t('statusSyncedTooltip', timeStr, downloadedCount, uploadedCount)
    );
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<SyncNodeSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded || {});
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.startAutoSync();
    this.refreshDailyRibbon();
    this.startDailyScheduleChecker();
  }

  getAuthHeader(): string {
    return getAuthHeader(this.settings.username, this.settings.password);
  }

  exportConfigToken(): string {
    const payload: ConfigTokenPayload = {
      v: 1,
      language: this.settings.language || 'en',
      webdavUrl: this.settings.webdavUrl || '',
      username: this.settings.username || '',
      password: this.settings.password || '',
      targetFolder: this.settings.targetFolder || 'Notes',
      useDedicatedAttachments: this.settings.useDedicatedAttachments ?? false,
      attachmentsFolder: this.settings.attachmentsFolder || 'Notes/attachments',
      syncInterval: this.settings.syncInterval ?? 5,
      syncOnStartup: this.settings.syncOnStartup ?? true,
      notifyOnSync: this.settings.notifyOnSync ?? true,
      enableTemplate: this.settings.enableTemplate ?? false,
      noteTemplate: this.settings.noteTemplate ?? '',
      enableUpload: this.settings.enableUpload ?? false,
      uploadMode: this.settings.uploadMode || 'manual_only',
      conflictStrategy: this.settings.conflictStrategy || 'keep_newer',
      notifyOnUpload: this.settings.notifyOnUpload ?? true,
      enableDailyAppend: this.settings.enableDailyAppend ?? false,
      dailyMode: this.settings.dailyMode || 'last_24h_local',
      dailyFolder: this.settings.dailyFolder || 'Daily',
      dailySourceFolder: this.settings.dailySourceFolder ?? '',
      dailyDateFormat: this.settings.dailyDateFormat || 'YYYY-MM-DD',
      dailyHeading: this.settings.dailyHeading ?? '',
      dailyScheduleTime: this.settings.dailyScheduleTime || '09:00'
    };
    return 'syncnode://' + toBase64(JSON.stringify(payload));
  }

  async importConfigToken(tokenString: string): Promise<boolean> {
    if (!tokenString || typeof tokenString !== 'string') {
      throw new Error(this.t('noticeImportEmpty'));
    }
    let clean = tokenString.trim();
    if (clean.startsWith('syncnode://')) {
      clean = clean.slice('syncnode://'.length);
    }

    let jsonStr: string;
    try {
      jsonStr = fromBase64(clean);
    } catch {
      throw new Error('Invalid Base64 token encoding');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      throw new Error('Invalid JSON structure inside token');
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Corrupted settings data');
    }

    const data = parsed as Partial<ConfigTokenPayload>;

    if (typeof data.language === 'string') this.settings.language = data.language;
    if (typeof data.webdavUrl === 'string') this.settings.webdavUrl = data.webdavUrl;
    if (typeof data.username === 'string') this.settings.username = data.username;
    if (typeof data.password === 'string') this.settings.password = data.password;
    if (typeof data.targetFolder === 'string') this.settings.targetFolder = data.targetFolder;
    if (typeof data.useDedicatedAttachments === 'boolean')
      this.settings.useDedicatedAttachments = data.useDedicatedAttachments;
    if (typeof data.attachmentsFolder === 'string')
      this.settings.attachmentsFolder = data.attachmentsFolder;
    if (typeof data.syncInterval === 'number') this.settings.syncInterval = data.syncInterval;
    if (typeof data.syncOnStartup === 'boolean') this.settings.syncOnStartup = data.syncOnStartup;
    if (typeof data.notifyOnSync === 'boolean') this.settings.notifyOnSync = data.notifyOnSync;
    if (typeof data.enableTemplate === 'boolean') this.settings.enableTemplate = data.enableTemplate;
    if (typeof data.noteTemplate === 'string') this.settings.noteTemplate = data.noteTemplate;
    if (typeof data.enableUpload === 'boolean') this.settings.enableUpload = data.enableUpload;
    if (data.uploadMode === 'manual_only' || data.uploadMode === 'auto_sync')
      this.settings.uploadMode = data.uploadMode;
    if (data.conflictStrategy === 'keep_newer' || data.conflictStrategy === 'rename_conflict' || data.conflictStrategy === 'skip')
      this.settings.conflictStrategy = data.conflictStrategy;
    if (typeof data.notifyOnUpload === 'boolean') this.settings.notifyOnUpload = data.notifyOnUpload;
    if (typeof data.enableDailyAppend === 'boolean')
      this.settings.enableDailyAppend = data.enableDailyAppend;
    if (data.dailyMode === 'last_24h_local' || data.dailyMode === 'all_new_items')
      this.settings.dailyMode = data.dailyMode;
    if (typeof data.dailyFolder === 'string') this.settings.dailyFolder = data.dailyFolder;
    if (typeof data.dailySourceFolder === 'string')
      this.settings.dailySourceFolder = data.dailySourceFolder;
    if (typeof data.dailyDateFormat === 'string')
      this.settings.dailyDateFormat = data.dailyDateFormat;
    if (typeof data.dailyHeading === 'string') this.settings.dailyHeading = data.dailyHeading;
    if (typeof data.dailyScheduleTime === 'string')
      this.settings.dailyScheduleTime = data.dailyScheduleTime;
    this.settings.isConfigured = true;

    await this.saveSettings();
    return true;
  }

  async testConnection(
    customConfig: Partial<SyncNodeSettings> | null = null
  ): Promise<TestConnectionResult> {
    const config = customConfig || this.settings;
    return testWebDavConnection(
      config.webdavUrl || '',
      config.username,
      config.password,
      (key, ...args) => this.t(key, ...args)
    );
  }

  async ensureDirectory(dirPath: string): Promise<void> {
    if (!dirPath || dirPath === '.' || dirPath === '/') return;
    const adapter = this.app.vault.adapter;
    const parts = dirPath.split('/').filter((p) => p.length > 0);
    let current = '';
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      const exists = await adapter.exists(current);
      if (!exists) {
        await adapter.mkdir(current);
      }
    }
  }

  async sync(isBackground: boolean = false): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;

    const targetFolder = (this.settings.targetFolder || 'Notes').replace(/^\/+|\/+$/g, '');
    const baseUrl = cleanUrl(this.settings.webdavUrl);

    if (!baseUrl || !this.settings.username || !this.settings.password) {
      if (!isBackground) {
        new Notice(this.t('noticeConfigMissing'));
      }
      this.isSyncing = false;
      return;
    }

    if (!isBackground && this.settings.notifyOnSync) {
      new Notice(this.t('noticeChecking'));
    }

    this.updateStatusBar('syncing');
    let downloadedCount = 0;
    let uploadedCount = 0;
    const adapter = this.app.vault.adapter;

    try {
      // 1. Ensure target base directory exists
      await this.ensureDirectory(targetFolder);

      // Ensure dedicated attachments directory exists if enabled
      const resolvedAttachDir = this.settings.useDedicatedAttachments
        ? resolveAttachmentsFolder(targetFolder, this.settings.attachmentsFolder)
        : '';
      if (resolvedAttachDir) {
        await this.ensureDirectory(resolvedAttachDir);
      }

      // 2. Fetch remote file tree
      const remoteFiles = await fetchRemoteTree(baseUrl, this.getAuthHeader());

      if (remoteFiles.length === 0) {
        if (!isBackground && this.settings.notifyOnSync) {
          new Notice(this.t('noticeNoFiles'));
        }
        this.updateStatusBar('synced', 0, 0);
        this.isSyncing = false;
        return;
      }

      // 3. Download files with concurrency pool (5 parallel streams)
      const CONCURRENCY_LIMIT = 5;
      const newlyDownloadedForDaily: string[] = [];

      await asyncPool(CONCURRENCY_LIMIT, remoteFiles, async (remote) => {
        let localPath: string;
        const isAtt = isAttachment(remote.relPath);

        if (this.settings.useDedicatedAttachments && isAtt) {
          const fileName = remote.relPath.split('/').pop() || 'attachment';
          localPath = `${resolvedAttachDir}/${fileName}`;
        } else {
          localPath = `${targetFolder}/${remote.relPath}`;
        }

        let needDownload = false;
        let isNewFile = false;

        const exists = await adapter.exists(localPath);
        if (!exists) {
          needDownload = true;
          isNewFile = true;
        } else {
          try {
            const stat = await adapter.stat(localPath);
            if (stat) {
              if (remote.mtime > 0 && remote.mtime > stat.mtime + 2000) {
                needDownload = true;
              } else if (remote.size > 0 && stat.size !== remote.size) {
                needDownload = true;
              }
            }
          } catch {
            needDownload = true;
          }
        }

        if (!needDownload) return;

        try {
          const downloadUrl = baseUrl + encodeURI(remote.relPath);
          const auth = this.getAuthHeader();
          const headers: Record<string, string> = {};
          if (auth) headers['Authorization'] = auth;

          const res = await requestUrl({
            url: downloadUrl,
            method: 'GET',
            headers: headers
          });

          if (res.status === 200 && res.arrayBuffer) {
            // Ensure parent directory exists
            const lastSlash = localPath.lastIndexOf('/');
            if (lastSlash !== -1) {
              await this.ensureDirectory(localPath.slice(0, lastSlash));
            }

            const isMd = localPath.toLowerCase().endsWith('.md');
            if (isNewFile && isMd && this.settings.enableTemplate && this.settings.noteTemplate) {
              try {
                const rawText = new TextDecoder('utf-8').decode(res.arrayBuffer);
                const fileName = localPath.split('/').pop() || 'Untitled';
                const formattedText = applyIngestionTemplate(rawText, {
                  template: this.settings.noteTemplate,
                  filename: fileName,
                  remoteMtime: remote.mtime,
                  now: new Date()
                });
                await adapter.write(localPath, formattedText);
              } catch (tplErr) {
                console.warn('[SyncNode] Template engine error, fallback to raw write:', tplErr);
                await adapter.writeBinary(localPath, res.arrayBuffer);
              }
            } else {
              await adapter.writeBinary(localPath, res.arrayBuffer);
            }
            downloadedCount++;
            if (
              isNewFile &&
              this.settings.enableDailyAppend &&
              this.settings.dailyMode === 'all_new_items'
            ) {
              newlyDownloadedForDaily.push(localPath);
            }
          }
        } catch (downloadErr) {
          console.error(`[SyncNode] Failed to download remote file ${remote.relPath}:`, downloadErr);
        }
      });

      if (
        this.settings.enableDailyAppend &&
        this.settings.dailyMode === 'all_new_items' &&
        newlyDownloadedForDaily.length > 0
      ) {
        try {
          await appendItemsToDailyNote(this.app, newlyDownloadedForDaily, this.settings);
        } catch (dailyErr) {
          console.error('[SyncNode] Daily Note auto-append error:', dailyErr);
        }
      }

      if (downloadedCount > 0) {
        new Notice(this.t('noticeDownloaded', downloadedCount));
      } else if (!isBackground && this.settings.notifyOnSync) {
        new Notice(this.t('noticeUpToDate'));
      }

      // 4. Phase 2: Optional Auto-Upload from local target folder to server
      if (this.settings.enableUpload && this.settings.uploadMode === 'auto_sync') {
        try {
          const uploadResults = await syncLocalFolderToRemote(
            this.app.vault,
            this.settings,
            this.getAuthHeader()
          );
          uploadedCount = uploadResults.filter((r) => r.status === 'uploaded').length;
          const skippedCount = uploadResults.filter((r) => r.status === 'skipped').length;
          const errorCount = uploadResults.filter((r) => r.status === 'error').length;

          if (uploadedCount > 0 && this.settings.notifyOnUpload) {
            new Notice(
              this.t('noticeBatchUploadSummary', uploadedCount, skippedCount, errorCount)
            );
          }
        } catch (uploadErr) {
          console.error('[SyncNode] Auto-upload error:', uploadErr);
        }
      }

      this.updateStatusBar('synced', downloadedCount, uploadedCount);
    } catch (err: unknown) {
      console.error('[SyncNode] Sync failed:', err);
      const errMsg = extractErrorInfo(err).message;
      this.updateStatusBar('error', 0, 0, errMsg);
      if (!isBackground) {
        new Notice(this.t('noticeSyncError', errMsg));
      }
    } finally {
      this.isSyncing = false;
    }
  }

  async uploadFile(file: TFile): Promise<void> {
    if (!this.settings.enableUpload) {
      new Notice(this.t('noticeUploadDisabled'));
      return;
    }
    if (!isPathInsideTarget(file.path, this.settings.targetFolder)) {
      new Notice(this.t('noticeUploadNotInTarget', this.settings.targetFolder));
      return;
    }
    if (!this.settings.webdavUrl || !this.settings.username || !this.settings.password) {
      new Notice(this.t('noticeConfigMissing'));
      return;
    }

    if (this.settings.notifyOnUpload) {
      new Notice(this.t('noticeUploading', file.name));
    }

    try {
      const res = await uploadSingleFile(
        this.app.vault,
        file,
        this.settings,
        this.getAuthHeader()
      );

      if (res.status === 'uploaded') {
        if (this.settings.notifyOnUpload) {
          new Notice(this.t('noticeUploaded', file.name));
        }
      } else if (res.status === 'skipped') {
        if (this.settings.notifyOnUpload) {
          new Notice(this.t('noticeUploadSkipped', file.name));
        }
      } else {
        new Notice(this.t('noticeUploadError', file.name, res.error || 'Unknown error'));
      }
    } catch (err: unknown) {
      new Notice(this.t('noticeUploadError', file.name, extractErrorInfo(err).message));
    }
  }

  async buildDailyNoteFromLast24h(isAuto: boolean = false): Promise<void> {
    try {
      const paths = collectRecentLocalVaultPaths(this.app, this.settings);
      const added = await appendItemsToDailyNote(this.app, paths, this.settings, true);
      this.settings.lastDailyNoteTimestamp = Date.now();
      await this.saveSettings();
      if (!isAuto || this.settings.notifyOnSync) {
        new Notice(this.t('noticeDailyBuilt', added));
      }
    } catch (err: unknown) {
      if (!isAuto) {
        new Notice(this.t('noticeSyncError', extractErrorInfo(err).message));
      }
    }
  }
}
