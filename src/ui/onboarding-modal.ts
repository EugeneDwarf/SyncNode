import { App, Modal, Notice, Plugin, Setting } from 'obsidian';
import { I18nKey, getTranslation } from '../i18n';
import { SupportedLanguage, SyncNodeSettings, TestConnectionResult } from '../types';
import { extractErrorInfo } from '../utils/error';
import { normalizeUrl, syncAttachmentsFolderWithTarget } from '../utils/path';

export interface ISyncNodePlugin extends Plugin {
  settings: SyncNodeSettings;
  saveSettings(): Promise<void>;
  testConnection(customConfig?: Partial<SyncNodeSettings> | null): Promise<TestConnectionResult>;
  importConfigToken(tokenString: string): Promise<boolean>;
  exportConfigToken(): string;
  sync(isBackground?: boolean): Promise<void>;
  t(key: I18nKey, ...args: unknown[]): string;
}

export class OnboardingModal extends Modal {
  plugin: ISyncNodePlugin;
  step: number;
  selectedPreset: string;
  testResult: TestConnectionResult | null;
  isTesting: boolean;
  draft: {
    language: SupportedLanguage;
    webdavUrl: string;
    username: string;
    password: string;
    targetFolder: string;
    useDedicatedAttachments: boolean;
    attachmentsFolder: string;
  };

  constructor(app: App, plugin: ISyncNodePlugin) {
    super(app);
    this.plugin = plugin;
    this.step = 1;
    this.selectedPreset = 'sftpgo';
    this.testResult = null;
    this.isTesting = false;

    this.draft = {
      language: this.plugin.settings.language || 'en',
      webdavUrl: this.plugin.settings.webdavUrl || '',
      username: this.plugin.settings.username || '',
      password: this.plugin.settings.password || '',
      targetFolder: this.plugin.settings.targetFolder || 'Notes',
      useDedicatedAttachments: this.plugin.settings.useDedicatedAttachments ?? false,
      attachmentsFolder: this.plugin.settings.attachmentsFolder || 'Notes/attachments'
    };
  }

  t(key: I18nKey, ...args: (string | number)[]): string {
    return getTranslation(this.draft.language || 'en', key, ...args);
  }

  onOpen(): void {
    this.modalEl.addClass('syncnode-wizard-modal');
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  render(): void {
    const { contentEl } = this;
    contentEl.empty();

    // Top Header: Title and Language Switcher
    const headerEl = contentEl.createDiv({ cls: 'syncnode-wizard-header' });

    headerEl.createEl('h2', {
      text: this.t('wizardTitle'),
      cls: 'syncnode-wizard-title'
    });

    const langToggleEl = headerEl.createDiv();
    const langSelect = langToggleEl.createEl('select', { cls: 'syncnode-wizard-lang-select' });

    langSelect.createEl('option', { text: '🇬🇧 English', value: 'en' });
    langSelect.createEl('option', { text: '🇷🇺 Русский', value: 'ru' });
    langSelect.value = this.draft.language;
    langSelect.addEventListener('change', (e: Event) => {
      void (async () => {
        const val = (e.target as HTMLSelectElement).value as SupportedLanguage;
        this.draft.language = val;
        this.plugin.settings.language = val;
        await this.plugin.saveSettings();
        this.render();
      })();
    });

    // Step Progress Bar
    const progressContainer = contentEl.createDiv({ cls: 'syncnode-wizard-progress-wrap' });
    const progressBar = progressContainer.createDiv({ cls: 'syncnode-wizard-progress' });

    for (let i = 1; i <= 4; i++) {
      progressBar.createDiv({
        cls: i <= this.step ? 'syncnode-wizard-dot is-active' : 'syncnode-wizard-dot'
      });
    }

    progressContainer.createDiv({
      text: `${this.draft.language === 'ru' ? 'Шаг' : 'Step'} ${this.step} / 4`,
      cls: 'syncnode-wizard-step-label'
    });

    // Step Body Container
    const bodyEl = contentEl.createDiv({ cls: 'syncnode-wizard-body' });

    if (this.step === 1) {
      this.renderStep1(bodyEl);
    } else if (this.step === 2) {
      this.renderStep2(bodyEl);
    } else if (this.step === 3) {
      this.renderStep3(bodyEl);
    } else if (this.step === 4) {
      this.renderStep4(bodyEl);
    }

    // Modal Footer Navigation
    const footerEl = contentEl.createDiv({ cls: 'syncnode-wizard-footer' });

    // Left navigation action
    const leftActions = footerEl.createDiv();
    if (this.step > 1) {
      const backBtn = leftActions.createEl('button', { text: this.t('wizardBtnBack') });
      backBtn.addEventListener('click', () => {
        this.step--;
        this.render();
      });
    } else {
      const skipBtn = leftActions.createEl('button', {
        text: this.t('wizardBtnSkip'),
        cls: 'syncnode-wizard-skip-btn'
      });
      skipBtn.addEventListener('click', () => {
        this.close();
      });
    }

    // Right navigation action
    const rightActions = footerEl.createDiv();
    if (this.step < 4) {
      const nextBtn = rightActions.createEl('button', {
        text: this.t('wizardBtnNext'),
        cls: 'mod-cta'
      });
      nextBtn.addEventListener('click', () => {
        if (this.step === 2) {
          this.draft.webdavUrl = normalizeUrl(this.draft.webdavUrl);
        }
        this.step++;
        this.render();
      });
    } else {
      const finishBtn = rightActions.createEl('button', {
        text: this.t('wizardBtnFinish'),
        cls: 'mod-cta'
      });
      finishBtn.addEventListener('click', () => {
        void this.finishWizard();
      });
    }
  }

  renderStep1(container: HTMLElement): void {
    container.createEl('h3', { text: this.t('wizardStep1Title') });
    container.createEl('p', { text: this.t('wizardStep1Desc'), cls: 'setting-item-description' });

    const presets = [
      {
        id: 'sftpgo',
        title: this.t('wizardPresetSftpgo'),
        desc: this.t('wizardPresetSftpgoDesc'),
        tpl: 'https://your-server.com/webdav/'
      },
      {
        id: 'nextcloud',
        title: this.t('wizardPresetNextcloud'),
        desc: this.t('wizardPresetNextcloudDesc'),
        tpl: 'https://cloud.example.com/remote.php/dav/files/USER/'
      },
      {
        id: 'synology',
        title: this.t('wizardPresetSynology'),
        desc: this.t('wizardPresetSynologyDesc'),
        tpl: 'https://nas.example.com:5006/home/'
      },
      {
        id: 'custom',
        title: this.t('wizardPresetCustom'),
        desc: this.t('wizardPresetCustomDesc'),
        tpl: 'https://'
      }
    ];

    const cardsContainer = container.createDiv({ cls: 'syncnode-preset-grid' });

    presets.forEach((p) => {
      const isSelected = this.selectedPreset === p.id;
      const card = cardsContainer.createDiv({
        cls: isSelected ? 'syncnode-preset-card is-selected' : 'syncnode-preset-card'
      });

      card.createDiv({ text: p.title, cls: 'syncnode-preset-title' });
      card.createDiv({ text: p.desc, cls: 'syncnode-preset-desc' });

      card.addEventListener('click', () => {
        this.selectedPreset = p.id;
        if (
          !this.draft.webdavUrl ||
          this.draft.webdavUrl === 'https://' ||
          this.draft.webdavUrl.includes('your-server.com') ||
          this.draft.webdavUrl.includes('cloud.example.com') ||
          this.draft.webdavUrl.includes('nas.example.com:5006')
        ) {
          this.draft.webdavUrl = p.tpl;
        }
        this.render();
      });
    });
  }

  renderStep2(container: HTMLElement): void {
    container.createEl('h3', { text: this.t('wizardStep2Title') });
    container.createEl('p', { text: this.t('wizardStep2Desc'), cls: 'setting-item-description' });

    new Setting(container)
      .setName(this.t('webdavUrlName'))
      .setDesc(this.t('wizardUrlHint'))
      .addText((text) =>
        text
          .setPlaceholder('https://your-server.com/webdav/')
          .setValue(this.draft.webdavUrl)
          .onChange((val) => {
            this.draft.webdavUrl = val.trim();
          })
      );

    new Setting(container)
      .setName(this.t('usernameName'))
      .setDesc(this.t('usernameDesc'))
      .addText((text) =>
        text
          .setPlaceholder('username')
          .setValue(this.draft.username)
          .onChange((val) => {
            this.draft.username = val.trim();
          })
      );

    new Setting(container)
      .setName(this.t('passwordName'))
      .setDesc(this.t('passwordDesc'))
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('••••••••••••')
          .setValue(this.draft.password)
          .onChange((val) => {
            this.draft.password = val;
          });
      });

    // 1-Click Import Token Expandable Box
    const importWrap = container.createDiv({ cls: 'syncnode-import-wrap' });

    let tokenInput = '';
    new Setting(importWrap)
      .setName(this.t('wizardImportTokenBtn'))
      .setDesc(this.t('importDesc'))
      .addText((t) =>
        t.setPlaceholder('syncnode://...').onChange((v) => {
          tokenInput = v;
        })
      )
      .addButton((btn) =>
        btn.setButtonText(this.t('importBtn')).onClick(async () => {
          if (!tokenInput.trim()) {
            new Notice(this.t('noticeImportEmpty'));
            return;
          }
          try {
            await this.plugin.importConfigToken(tokenInput);
            this.draft.webdavUrl = this.plugin.settings.webdavUrl;
            this.draft.username = this.plugin.settings.username;
            this.draft.password = this.plugin.settings.password;
            new Notice(this.t('noticeImportSuccess'));
            this.render();
          } catch (err: unknown) {
            new Notice(this.t('noticeImportError', extractErrorInfo(err).message));
          }
        })
      );
  }

  renderStep3(container: HTMLElement): void {
    container.createEl('h3', { text: this.t('wizardStep3Title') });
    container.createEl('p', { text: this.t('wizardStep3Desc'), cls: 'setting-item-description' });

    const reviewBox = container.createDiv({ cls: 'syncnode-review-box' });

    const cleanU = normalizeUrl(this.draft.webdavUrl);
    reviewBox.createDiv({ text: `🔗 URL: ${cleanU || '(not specified)'}` });
    reviewBox.createDiv({
      text: `👤 User: ${this.draft.username || '(not specified)'}`,
      cls: 'syncnode-review-subline'
    });

    const testBtnContainer = container.createDiv({ cls: 'syncnode-test-btn-wrap' });

    const testButton = testBtnContainer.createEl('button', {
      text: this.isTesting ? this.t('testConnTesting') : this.t('testConnBtn'),
      cls: 'mod-cta syncnode-test-btn'
    });
    testButton.disabled = this.isTesting;

    testButton.addEventListener('click', () => {
      void (async () => {
        this.isTesting = true;
        this.testResult = null;
        this.render();

        this.draft.webdavUrl = cleanU;
        const res = await this.plugin.testConnection(this.draft);
        this.isTesting = false;
        this.testResult = res;
        this.render();
      })();
    });

    if (this.testResult) {
      const resultBox = container.createDiv({
        cls: this.testResult.ok
          ? 'syncnode-result-box is-success'
          : 'syncnode-result-box is-error'
      });

      if (this.testResult.ok) {
        resultBox.createDiv({ text: `✅ ${this.t('wizardStep3Success')}` });
      } else {
        resultBox.createDiv({ text: `❌ ${this.testResult.message}` });
      }
    }
  }

  renderStep4(container: HTMLElement): void {
    container.createEl('h3', { text: this.t('wizardStep4Title') });
    container.createEl('p', { text: this.t('wizardStep4Desc'), cls: 'setting-item-description' });

    new Setting(container)
      .setName(this.t('targetFolderName'))
      .setDesc(this.t('wizardTargetFolderHint'))
      .addText((text) =>
        text
          .setPlaceholder('Notes')
          .setValue(this.draft.targetFolder)
          .onChange((val) => {
            const oldTarget = this.draft.targetFolder;
            const newTarget = val.trim() || 'Notes';
            this.draft.targetFolder = newTarget;
            this.draft.attachmentsFolder = syncAttachmentsFolderWithTarget(
              oldTarget,
              newTarget,
              this.draft.attachmentsFolder
            );
          })
      );

    new Setting(container)
      .setName(this.t('useAttachName'))
      .setDesc(this.t('useAttachDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.draft.useDedicatedAttachments).onChange((val) => {
          this.draft.useDedicatedAttachments = val;
          this.render();
        })
      );

    if (this.draft.useDedicatedAttachments) {
      new Setting(container)
        .setName(this.t('attachPathName'))
        .setDesc(this.t('attachPathDesc'))
        .addText((text) =>
          text
            .setPlaceholder('Notes/attachments')
            .setValue(this.draft.attachmentsFolder)
            .onChange((val) => {
              this.draft.attachmentsFolder = val.trim() || 'Notes/attachments';
            })
        );
    }

    const summaryBox = container.createDiv({ cls: 'syncnode-summary-box' });

    summaryBox.createDiv({
      text: `📥 ${this.draft.language === 'ru' ? 'Целевая папка' : 'Target folder'}: ${this.draft.targetFolder}/`
    });
    if (this.draft.useDedicatedAttachments) {
      summaryBox.createDiv({
        text: `🖼️ ${this.draft.language === 'ru' ? 'Вложения' : 'Attachments'}: ${this.draft.attachmentsFolder}/`,
        cls: 'syncnode-review-subline'
      });
    }
  }

  async finishWizard(): Promise<void> {
    this.draft.webdavUrl = normalizeUrl(this.draft.webdavUrl);
    Object.assign(this.plugin.settings, this.draft, { isConfigured: true });
    await this.plugin.saveSettings();
    new Notice(this.t('wizardCompleteNotice'));
    this.close();

    // Trigger initial pull
    window.setTimeout(() => {
      void this.plugin.sync(false);
    }, 400);
  }
}
