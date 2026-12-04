import {
  App,
  Notice,
  PluginSettingTab,
  Setting,
  SettingDefinitionItem
} from 'obsidian';
import { DEFAULT_NOTE_TEMPLATE_EN, DEFAULT_NOTE_TEMPLATE_RU } from '../constants';
import { isValidScheduleTime } from '../engine/daily-note';
import { I18nKey } from '../i18n';
import { SyncNodeSettings } from '../types';
import { extractErrorInfo } from '../utils/error';
import { syncAttachmentsFolderWithTarget, trimSlashes } from '../utils/path';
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
      const oldTarget = this.plugin.settings.targetFolder || 'Notes';
      const newTarget =
        typeof value === 'string' && value.trim() ? value.trim() : 'Notes';
      this.plugin.settings.targetFolder = newTarget;
      this.plugin.settings.attachmentsFolder = syncAttachmentsFolderWithTarget(
        oldTarget,
        newTarget,
        this.plugin.settings.attachmentsFolder
      );
    } else if (typedKey === 'attachmentsFolder') {
      this.plugin.settings.attachmentsFolder =
        typeof value === 'string' && value.trim() ? value.trim() : 'Notes/attachments';
    } else if (typedKey === 'dailyFolder') {
      const normalized = trimSlashes(typeof value === 'string' ? value : '');
      this.plugin.settings.dailyFolder = normalized || 'Daily';
    } else if (typedKey === 'dailySourceFolder') {
      this.plugin.settings.dailySourceFolder = trimSlashes(
        typeof value === 'string' ? value : ''
      );
    } else if (typedKey === 'dailyDateFormat') {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      this.plugin.settings.dailyDateFormat = trimmed || 'YYYY-MM-DD';
    } else if (typedKey === 'dailyHeading') {
      this.plugin.settings.dailyHeading = typeof value === 'string' ? value.trim() : '';
    } else if (typedKey === 'dailyScheduleTime') {
      const trimmed = typeof value === 'string' ? value.trim() : '';
      this.plugin.settings.dailyScheduleTime = isValidScheduleTime(trimmed) ? trimmed : '09:00';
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
      typedKey === 'enableTemplate' ||
      typedKey === 'enableDailyAppend' ||
      typedKey === 'dailyMode'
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

  private attachDailyScheduleTimeControl(setting: Setting): void {
    setting
      .setName(this.t('dailyScheduleTimeName'))
      .setDesc(this.t('dailyScheduleTimeDesc'))
      .addText((text) => {
        text.inputEl.type = 'time';
        text.inputEl.step = '60';
        const current = isValidScheduleTime(this.plugin.settings.dailyScheduleTime)
          ? this.plugin.settings.dailyScheduleTime
          : '09:00';
        text.setValue(current).onChange(async (value) => {
          if (isValidScheduleTime(value)) {
            this.plugin.settings.dailyScheduleTime = value.trim();
            await this.plugin.saveSettings();
          }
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
        heading: this.t('dailySectionTitle'),
        items: [
          {
            name: this.t('enableDailyAppendName'),
            desc: this.t('enableDailyAppendDesc'),
            control: {
              type: 'toggle',
              key: 'enableDailyAppend',
              defaultValue: false
            }
          },
          {
            name: this.t('dailyModeName'),
            desc: this.t('dailyModeDesc'),
            visible: () => this.plugin.settings.enableDailyAppend,
            control: {
              type: 'dropdown',
              key: 'dailyMode',
              defaultValue: 'last_24h_local',
              options: {
                last_24h_local: this.t('dailyModeLast24h'),
                all_new_items: this.t('dailyModeAllNew')
              }
            }
          },
          {
            name: this.t('dailyFolderName'),
            desc: this.t('dailyFolderDesc'),
            visible: () => this.plugin.settings.enableDailyAppend,
            control: {
              type: 'text',
              key: 'dailyFolder',
              defaultValue: 'Daily',
              placeholder: 'Daily'
            }
          },
          {
            name: this.t('dailySourceFolderName'),
            desc: this.t('dailySourceFolderDesc'),
            visible: () =>
              this.plugin.settings.enableDailyAppend &&
              this.plugin.settings.dailyMode === 'last_24h_local',
            control: {
              type: 'text',
              key: 'dailySourceFolder',
              defaultValue: '',
              placeholder: this.t('dailySourceFolderPlaceholder')
            }
          },
          {
            name: this.t('dailyDateFormatName'),
            desc: this.t('dailyDateFormatDesc'),
            visible: () => this.plugin.settings.enableDailyAppend,
            control: {
              type: 'text',
              key: 'dailyDateFormat',
              defaultValue: 'YYYY-MM-DD',
              placeholder: 'YYYY-MM-DD'
            }
          },
          {
            name: this.t('dailyHeadingName'),
            desc: this.t('dailyHeadingDesc'),
            visible: () => this.plugin.settings.enableDailyAppend,
            control: {
              type: 'text',
              key: 'dailyHeading',
              defaultValue: '',
              placeholder: '## Inbox'
            }
          },
          {
            name: this.t('dailyScheduleTimeName'),
            desc: this.t('dailyScheduleTimeDesc'),
            visible: () => this.plugin.settings.enableDailyAppend,
            render: (setting) => this.attachDailyScheduleTimeControl(setting)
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
}
