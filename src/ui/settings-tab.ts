import {
  App,
  Notice,
  PluginSettingTab,
  Setting,
  SettingDefinitionItem
} from 'obsidian';
import { DEFAULT_NOTE_TEMPLATE_EN, DEFAULT_NOTE_TEMPLATE_RU } from '../constants';
import { I18nKey } from '../i18n';
import { ConflictStrategy, SupportedLanguage, SyncNodeSettings, UploadMode } from '../types';
import { extractErrorInfo } from '../utils/error';
import { ISyncNodePlugin, OnboardingModal } from './onboarding-modal';

type SettingsKey = keyof SyncNodeSettings;

export class SyncNodeSettingTab extends PluginSettingTab {
  plugin: ISyncNodePlugin;

  constructor(app: App, plugin: ISyncNodePlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  t(key: I18nKey, ...args: unknown[]): string {
    return this.plugin.t(key, ...args);
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as SettingsKey];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const typedKey = key as SettingsKey;
    if (typedKey === 'targetFolder') {
      this.plugin.settings.targetFolder =
        typeof value === 'string' && value.trim() ? value.trim() : 'Notes';
    } else if (typedKey === 'attachmentsFolder') {
      this.plugin.settings.attachmentsFolder =
        typeof value === 'string' && value.trim() ? value.trim() : 'Notes/attachments';
    } else if (typedKey === 'webdavUrl' || typedKey === 'username') {
      this.plugin.settings[typedKey] = typeof value === 'string' ? value.trim() : '';
    } else {
      (this.plugin.settings as unknown as Record<string, unknown>)[typedKey] = value;
    }

    await this.plugin.saveSettings();

    if (typedKey === 'language') {
      this.update();
    } else if (
      typedKey === 'useDedicatedAttachments' ||
      typedKey === 'enableUpload' ||
      typedKey === 'enableTemplate'
    ) {
      this.update();
    }
  }

  private attachWizardControl(setting: Setting): void {
    setting
      .setName(this.t('wizardBtnLaunch'))
      .setDesc(this.t('wizardLaunchDesc'))
      .addButton((button) => {
        button
          .setButtonText(this.t('wizardBtnLaunch'))
          .setCta()
          .onClick(() => {
            new OnboardingModal(this.app, this.plugin).open();
          });
      });
  }

  private attachPasswordControl(setting: Setting): void {
    setting
      .setName(this.t('passwordName'))
      .setDesc(this.t('passwordDesc'))
      .addText((text) => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('••••••••••••')
          .setValue(this.plugin.settings.password)
          .onChange(async (value) => {
            this.plugin.settings.password = value;
            await this.plugin.saveSettings();
          });
      });
  }

  private attachTestConnectionControl(setting: Setting): void {
    setting
      .setName(this.t('testConnName'))
      .setDesc(this.t('testConnDesc'))
      .addButton((button) => {
        button
          .setButtonText(this.t('testConnBtn'))
          .setCta()
          .onClick(async () => {
            button.setDisabled(true);
            button.setButtonText(this.t('testConnTesting'));
            try {
              const res = await this.plugin.testConnection();
              if (res.ok) {
                new Notice(`SyncNode: ✅ ${res.message}`, 6000);
              } else {
                new Notice(`SyncNode: ❌ ${res.message}`, 8000);
              }
            } finally {
              button.setDisabled(false);
              button.setButtonText(this.t('testConnBtn'));
            }
          });
      });
  }

  private attachTemplateResetControl(setting: Setting, onReset: () => void): void {
    setting
      .setName(this.t('templateEditorName'))
      .setDesc(this.t('templateEditorDesc'))
      .addButton((button) =>
        button.setButtonText(this.t('templateResetBtn')).onClick(async () => {
          this.plugin.settings.noteTemplate =
            this.plugin.settings.language === 'ru'
              ? DEFAULT_NOTE_TEMPLATE_RU
              : DEFAULT_NOTE_TEMPLATE_EN;
          await this.plugin.saveSettings();
          new Notice(this.t('templateResetNotice'));
          onReset();
        })
      );
  }

  private attachExportControl(setting: Setting): void {
    setting
      .setName(this.t('exportName'))
      .setDesc(this.t('exportDesc'))
      .addButton((button) => {
        button
          .setButtonText(this.t('exportBtn'))
          .setIcon('copy')
          .onClick(async () => {
            try {
              const token = this.plugin.exportConfigToken();
              await navigator.clipboard.writeText(token);
              new Notice(this.t('noticeTokenCopied'));
            } catch (err: unknown) {
              new Notice(this.t('noticeCopyFailed', extractErrorInfo(err).message));
            }
          });
      });
  }

  private attachImportControl(setting: Setting, onImported: () => void): void {
    let importTokenValue = '';
    setting
      .setName(this.t('importName'))
      .setDesc(this.t('importDesc'))
      .addText((text) => {
        text.setPlaceholder(this.t('importPlaceholder')).onChange((value) => {
          importTokenValue = value;
        });
      })
      .addButton((button) => {
        button
          .setButtonText(this.t('importBtn'))
          .setCta()
          .onClick(async () => {
            if (!importTokenValue.trim()) {
              new Notice(this.t('noticeImportEmpty'));
              return;
            }
            try {
              await this.plugin.importConfigToken(importTokenValue);
              new Notice(this.t('noticeImportSuccess'));
              onImported();
            } catch (err: unknown) {
              new Notice(this.t('noticeImportError', extractErrorInfo(err).message));
            }
          });
      });
  }

  /**
   * Declarative settings API for Obsidian 1.13.0+ (enables global Settings Search).
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        type: 'group',
        heading: this.t('tabTitle'),
        items: [
          {
            name: this.t('wizardBtnLaunch'),
            desc: this.t('wizardLaunchDesc'),
            render: (setting) => this.attachWizardControl(setting)
          },
          {
            name: this.t('langName'),
            desc: this.t('langDesc'),
            control: {
              type: 'dropdown',
              key: 'language',
              defaultValue: 'en',
              options: { en: 'English', ru: 'Русский' }
            }
          },
          {
            name: this.t('webdavUrlName'),
            desc: this.t('webdavUrlDesc'),
            control: {
              type: 'text',
              key: 'webdavUrl',
              defaultValue: '',
              placeholder: 'https://your-webdav-server.com/webdav/'
            }
          },
          {
            name: this.t('usernameName'),
            desc: this.t('usernameDesc'),
            control: {
              type: 'text',
              key: 'username',
              defaultValue: '',
              placeholder: 'username'
            }
          },
          {
            name: this.t('passwordName'),
            desc: this.t('passwordDesc'),
            render: (setting) => this.attachPasswordControl(setting)
          },
          {
            name: this.t('testConnName'),
            desc: this.t('testConnDesc'),
            render: (setting) => this.attachTestConnectionControl(setting)
          },
          {
            name: this.t('targetFolderName'),
            desc: this.t('targetFolderDesc'),
            control: {
              type: 'text',
              key: 'targetFolder',
              defaultValue: 'Notes',
              placeholder: 'Notes'
            }
          },
          {
            name: this.t('useAttachName'),
            desc: this.t('useAttachDesc'),
            control: {
              type: 'toggle',
              key: 'useDedicatedAttachments',
              defaultValue: false
            }
          },
          {
            name: this.t('attachPathName'),
            desc: this.t('attachPathDesc'),
            visible: () => this.plugin.settings.useDedicatedAttachments,
            control: {
              type: 'text',
              key: 'attachmentsFolder',
              defaultValue: 'Notes/attachments',
              placeholder: 'Notes/attachments'
            }
          },
          {
            name: this.t('intervalName'),
            desc: this.t('intervalDesc'),
            control: {
              type: 'slider',
              key: 'syncInterval',
              defaultValue: 5,
              min: 0,
              max: 60,
              step: 1
            }
          },
          {
            name: this.t('startupName'),
            desc: this.t('startupDesc'),
            control: {
              type: 'toggle',
              key: 'syncOnStartup',
              defaultValue: true
            }
          },
          {
            name: this.t('notifyName'),
            desc: this.t('notifyDesc'),
            control: {
              type: 'toggle',
              key: 'notifyOnSync',
              defaultValue: true
            }
          }
        ]
      },
      {
        type: 'group',
        heading: this.t('uploadSectionTitle'),
        items: [
          {
            name: this.t('enableUploadName'),
            desc: this.t('enableUploadDesc'),
            control: {
              type: 'toggle',
              key: 'enableUpload',
              defaultValue: false
            }
          },
          {
            name: this.t('uploadModeName'),
            desc: this.t('uploadModeDesc'),
            visible: () => this.plugin.settings.enableUpload,
            control: {
              type: 'dropdown',
              key: 'uploadMode',
              defaultValue: 'manual_only',
              options: {
                manual_only: this.t('uploadModeManual'),
                auto_sync: this.t('uploadModeAuto')
              }
            }
          },
          {
            name: this.t('conflictStrategyName'),
            desc: this.t('conflictStrategyDesc'),
            visible: () => this.plugin.settings.enableUpload,
            control: {
              type: 'dropdown',
              key: 'conflictStrategy',
              defaultValue: 'keep_newer',
              options: {
                keep_newer: this.t('conflictKeepNewer'),
                rename_conflict: this.t('conflictRename'),
                skip: this.t('conflictSkip')
              }
            }
          },
          {
            name: this.t('notifyOnUploadName'),
            desc: this.t('notifyOnUploadDesc'),
            visible: () => this.plugin.settings.enableUpload,
            control: {
              type: 'toggle',
              key: 'notifyOnUpload',
              defaultValue: true
            }
          }
        ]
      },
      {
        type: 'group',
        heading: this.t('templateHeader'),
        items: [
          {
            name: this.t('templateEnableName'),
            desc: this.t('templateEnableDesc'),
            control: {
              type: 'toggle',
              key: 'enableTemplate',
              defaultValue: false
            }
          },
          {
            name: this.t('templateEditorName'),
            desc: this.t('templateEditorDesc'),
            visible: () => this.plugin.settings.enableTemplate,
            render: (setting) => this.attachTemplateResetControl(setting, () => this.update())
          },
          {
            name: this.t('templateEditorName'),
            desc: '',
            searchable: false,
            visible: () => this.plugin.settings.enableTemplate,
            control: {
              type: 'textarea',
              key: 'noteTemplate',
              defaultValue: ''
            }
          }
        ]
      },
      {
        type: 'group',
        heading: this.t('quickTransferHeader'),
        items: [
          {
            name: this.t('exportName'),
            desc: this.t('exportDesc'),
            render: (setting) => this.attachExportControl(setting)
          },
          {
            name: this.t('importName'),
            desc: this.t('importDesc'),
            render: (setting) => this.attachImportControl(setting, () => this.update())
          }
        ]
      }
    ];
  }

  /**
   * Imperative fallback for Obsidian versions older than 1.13.0.
   */
  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(this.t('tabTitle'))
      .setDesc(this.t('tabDesc'))
      .setHeading();

    this.attachWizardControl(new Setting(containerEl));

    new Setting(containerEl)
      .setName(this.t('langName'))
      .setDesc(this.t('langDesc'))
      .addDropdown((drop) =>
        drop
          .addOption('en', 'English')
          .addOption('ru', 'Русский')
          .setValue(this.plugin.settings.language || 'en')
          .onChange(async (value) => {
            this.plugin.settings.language = value as SupportedLanguage;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    new Setting(containerEl)
      .setName(this.t('webdavUrlName'))
      .setDesc(this.t('webdavUrlDesc'))
      .addText((text) =>
        text
          .setPlaceholder('https://your-webdav-server.com/webdav/')
          .setValue(this.plugin.settings.webdavUrl)
          .onChange(async (value) => {
            this.plugin.settings.webdavUrl = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(this.t('usernameName'))
      .setDesc(this.t('usernameDesc'))
      .addText((text) =>
        text
          .setPlaceholder('username')
          .setValue(this.plugin.settings.username)
          .onChange(async (value) => {
            this.plugin.settings.username = value.trim();
            await this.plugin.saveSettings();
          })
      );

    this.attachPasswordControl(new Setting(containerEl));
    this.attachTestConnectionControl(new Setting(containerEl));

    new Setting(containerEl)
      .setName(this.t('targetFolderName'))
      .setDesc(this.t('targetFolderDesc'))
      .addText((text) =>
        text
          .setPlaceholder('Notes')
          .setValue(this.plugin.settings.targetFolder)
          .onChange(async (value) => {
            this.plugin.settings.targetFolder = value.trim() || 'Notes';
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(this.t('useAttachName'))
      .setDesc(this.t('useAttachDesc'))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.useDedicatedAttachments)
          .onChange(async (value) => {
            this.plugin.settings.useDedicatedAttachments = value;
            await this.plugin.saveSettings();
            this.display();
          })
      );

    if (this.plugin.settings.useDedicatedAttachments) {
      new Setting(containerEl)
        .setName(this.t('attachPathName'))
        .setDesc(this.t('attachPathDesc'))
        .addText((text) =>
          text
            .setPlaceholder('Notes/attachments')
            .setValue(this.plugin.settings.attachmentsFolder)
            .onChange(async (value) => {
              this.plugin.settings.attachmentsFolder = value.trim() || 'Notes/attachments';
              await this.plugin.saveSettings();
            })
        );
    }

    new Setting(containerEl)
      .setName(this.t('intervalName'))
      .setDesc(this.t('intervalDesc'))
      .addSlider((slider) =>
        slider
          .setLimits(0, 60, 1)
          .setValue(this.plugin.settings.syncInterval)
          .onChange(async (value) => {
            this.plugin.settings.syncInterval = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName(this.t('startupName'))
      .setDesc(this.t('startupDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.syncOnStartup).onChange(async (value) => {
          this.plugin.settings.syncOnStartup = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName(this.t('notifyName'))
      .setDesc(this.t('notifyDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.notifyOnSync).onChange(async (value) => {
          this.plugin.settings.notifyOnSync = value;
          await this.plugin.saveSettings();
        })
      );

    // Upload to Server Section
    new Setting(containerEl).setName(this.t('uploadSectionTitle')).setHeading();

    new Setting(containerEl)
      .setName(this.t('enableUploadName'))
      .setDesc(this.t('enableUploadDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enableUpload).onChange(async (value) => {
          this.plugin.settings.enableUpload = value;
          await this.plugin.saveSettings();
          this.display();
        })
      );

    if (this.plugin.settings.enableUpload) {
      new Setting(containerEl)
        .setName(this.t('uploadModeName'))
        .setDesc(this.t('uploadModeDesc'))
        .addDropdown((drop) =>
          drop
            .addOption('manual_only', this.t('uploadModeManual'))
            .addOption('auto_sync', this.t('uploadModeAuto'))
            .setValue(this.plugin.settings.uploadMode || 'manual_only')
            .onChange(async (value) => {
              this.plugin.settings.uploadMode = value as UploadMode;
              await this.plugin.saveSettings();
            })
        );

      new Setting(containerEl)
        .setName(this.t('conflictStrategyName'))
        .setDesc(this.t('conflictStrategyDesc'))
        .addDropdown((drop) =>
          drop
            .addOption('keep_newer', this.t('conflictKeepNewer'))
            .addOption('rename_conflict', this.t('conflictRename'))
            .addOption('skip', this.t('conflictSkip'))
            .setValue(this.plugin.settings.conflictStrategy || 'keep_newer')
            .onChange(async (value) => {
              this.plugin.settings.conflictStrategy = value as ConflictStrategy;
              await this.plugin.saveSettings();
            })
        );

      new Setting(containerEl)
        .setName(this.t('notifyOnUploadName'))
        .setDesc(this.t('notifyOnUploadDesc'))
        .addToggle((toggle) =>
          toggle.setValue(this.plugin.settings.notifyOnUpload).onChange(async (value) => {
            this.plugin.settings.notifyOnUpload = value;
            await this.plugin.saveSettings();
          })
        );
    }

    // Ingestion Template Section
    new Setting(containerEl).setName(this.t('templateHeader')).setHeading();

    new Setting(containerEl)
      .setName(this.t('templateEnableName'))
      .setDesc(this.t('templateEnableDesc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enableTemplate).onChange(async (value) => {
          this.plugin.settings.enableTemplate = value;
          await this.plugin.saveSettings();
          this.display();
        })
      );

    if (this.plugin.settings.enableTemplate) {
      this.attachTemplateResetControl(new Setting(containerEl), () => this.display());

      const templateWrap = containerEl.createDiv({ cls: 'syncnode-template-wrap' });
      const textArea = templateWrap.createEl('textarea', { cls: 'syncnode-template-textarea' });
      textArea.rows = 8;
      textArea.value = this.plugin.settings.noteTemplate || '';
      textArea.addEventListener('change', (e: Event) => {
        this.plugin.settings.noteTemplate = (e.target as HTMLTextAreaElement).value;
        void this.plugin.saveSettings();
      });
    }

    new Setting(containerEl)
      .setName(this.t('quickTransferHeader'))
      .setDesc(this.t('quickTransferDesc'))
      .setHeading();

    this.attachExportControl(new Setting(containerEl));
    this.attachImportControl(new Setting(containerEl), () => this.display());
  }
}
