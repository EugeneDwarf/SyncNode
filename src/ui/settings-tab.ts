import { App, Notice, Plugin, PluginSettingTab, Setting, SettingDefinitionItem } from 'obsidian';
import { DEFAULT_NOTE_TEMPLATE_EN, DEFAULT_NOTE_TEMPLATE_RU } from '../constants';
import { createDailyTemplateSampleFile, generateDailyNote } from '../engine/dailyNoteEngine';
import { I18nKey } from '../i18n';
import { DailyTemplateSource, SupportedLanguage, SyncNodeSettings } from '../types';
import { ISyncNodePlugin, OnboardingModal } from './onboarding-modal';

export class SyncNodeSettingTab extends PluginSettingTab {
  plugin: Plugin & ISyncNodePlugin & {
    t(key: I18nKey, ...args: (string | number)[]): string;
    exportConfigToken(): string;
  };

  constructor(
    app: App,
    plugin: Plugin & ISyncNodePlugin & {
      t(key: I18nKey, ...args: (string | number)[]): string;
      exportConfigToken(): string;
    }
  ) {
    super(app, plugin);
    this.plugin = plugin;
  }

  t(key: I18nKey, ...args: (string | number)[]): string {
    return this.plugin.t(key, ...args);
  }

  override setControlValue(key: string, value: unknown): void {
    const k = key as keyof SyncNodeSettings;
    if (k === 'targetFolder') {
      this.plugin.settings.targetFolder = String(value || '').trim() || 'Notes';
    } else if (k === 'attachmentsFolder') {
      this.plugin.settings.attachmentsFolder = String(value || '').trim() || 'Notes/attachments';
    } else if (k === 'dailyNotesFolder') {
      this.plugin.settings.dailyNotesFolder = String(value || '').trim() || 'Daily';
    } else if (k === 'dailyNoteFilenameFormat') {
      this.plugin.settings.dailyNoteFilenameFormat = String(value || '').trim() || 'YYYY-MM-DD';
    } else if (k === 'dailyNoteTemplatePath') {
      this.plugin.settings.dailyNoteTemplatePath = String(value || '').trim();
    } else if (k === 'webdavUrl' || k === 'username' || k === 'password') {
      this.plugin.settings[k] = String(value || '').trim();
    } else if (k === 'noteTemplate' || k === 'dailyNoteTemplate') {
      this.plugin.settings[k] = String(value ?? '');
    } else if (k === 'language') {
      this.plugin.settings.language = (value === 'ru' ? 'ru' : 'en') as SupportedLanguage;
    } else if (k === 'dailyTemplateSource') {
      this.plugin.settings.dailyTemplateSource = (value || 'custom') as DailyTemplateSource;
    } else if (k === 'syncInterval') {
      this.plugin.settings.syncInterval = Number(value) || 0;
    } else if (
      k === 'useDedicatedAttachments' ||
      k === 'syncOnStartup' ||
      k === 'notifyOnSync' ||
      k === 'enableTemplate' ||
      k === 'enableDailyNotes' ||
      k === 'dailyNotesAutoRun'
    ) {
      this.plugin.settings[k] = Boolean(value);
    }

    void this.plugin.saveSettings();

    if (
      k === 'language' ||
      k === 'useDedicatedAttachments' ||
      k === 'enableTemplate' ||
      k === 'enableDailyNotes' ||
      k === 'dailyTemplateSource'
    ) {
      this.update();
    }
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    const isCustomDaily = (this.plugin.settings.dailyTemplateSource || 'custom') === 'custom';

    return [
      {
        type: 'group',
        heading: this.t('tabTitle'),
        items: [
          {
            name: this.t('wizardBtnLaunch'),
            desc: this.t('wizardLaunchDesc'),
            render: (setting: Setting) => {
              setting.addButton((btn) =>
                btn
                  .setButtonText(this.t('wizardBtnLaunch'))
                  .setCta()
                  .onClick(() => {
                    new OnboardingModal(this.app, this.plugin).open();
                  })
              );
            }
          },
          {
            name: this.t('langName'),
            desc: this.t('langDesc'),
            control: {
              type: 'dropdown',
              key: 'language',
              options: {
                en: 'English',
                ru: 'Русский'
              }
            }
          },
          {
            name: this.t('webdavUrlName'),
            desc: this.t('webdavUrlDesc'),
            control: {
              type: 'text',
              key: 'webdavUrl',
              placeholder: 'https://your-server.com/webdav/'
            }
          },
          {
            name: this.t('usernameName'),
            desc: this.t('usernameDesc'),
            control: {
              type: 'text',
              key: 'username',
              placeholder: 'user'
            }
          },
          {
            name: this.t('passwordName'),
            desc: this.t('passwordDesc'),
            render: (setting: Setting) => {
              setting.addText((text) => {
                text.inputEl.type = 'password';
                text
                  .setPlaceholder('••••••••')
                  .setValue(this.plugin.settings.password)
                  .onChange((value) => {
                    this.plugin.settings.password = value;
                    void this.plugin.saveSettings();
                  });
              });
            }
          },
          {
            name: this.t('testConnName'),
            desc: this.t('testConnDesc'),
            render: (setting: Setting) => {
              setting.addButton((button) => {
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
          },
          {
            name: this.t('targetFolderName'),
            desc: this.t('targetFolderDesc'),
            control: {
              type: 'text',
              key: 'targetFolder',
              placeholder: 'Notes'
            }
          },
          {
            name: this.t('useAttachName'),
            desc: this.t('useAttachDesc'),
            control: {
              type: 'toggle',
              key: 'useDedicatedAttachments'
            }
          },
          {
            name: this.t('attachPathName'),
            desc: this.t('attachPathDesc'),
            visible: () => this.plugin.settings.useDedicatedAttachments,
            control: {
              type: 'text',
              key: 'attachmentsFolder',
              placeholder: 'Notes/attachments'
            }
          },
          {
            name: this.t('intervalName'),
            desc: this.t('intervalDesc'),
            control: {
              type: 'slider',
              key: 'syncInterval',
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
              key: 'syncOnStartup'
            }
          },
          {
            name: this.t('notifyName'),
            desc: this.t('notifyDesc'),
            control: {
              type: 'toggle',
              key: 'notifyOnSync'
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
              key: 'enableTemplate'
            }
          },
          {
            name: this.t('templateEditorName'),
            desc: this.t('templateEditorDesc'),
            visible: () => this.plugin.settings.enableTemplate,
            render: (setting: Setting) => {
              setting.addButton((button) =>
                button.setButtonText(this.t('templateResetBtn')).onClick(() => {
                  const defaultTpl =
                    this.plugin.settings.language === 'ru'
                      ? DEFAULT_NOTE_TEMPLATE_RU
                      : DEFAULT_NOTE_TEMPLATE_EN;
                  this.plugin.settings.noteTemplate = defaultTpl;
                  void this.plugin.saveSettings();
                  this.update();
                })
              );
            }
          },
          {
            name: this.t('templateEditorName'),
            visible: () => this.plugin.settings.enableTemplate,
            control: {
              type: 'textarea',
              key: 'noteTemplate'
            }
          }
        ]
      },
      {
        type: 'group',
        heading: this.t('dailyHeading'),
        items: [
          {
            name: this.t('dailyEnableName'),
            desc: this.t('dailyEnableDesc'),
            control: {
              type: 'toggle',
              key: 'enableDailyNotes'
            }
          },
          {
            name: this.t('dailyFolderName'),
            desc: this.t('dailyFolderDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            control: {
              type: 'text',
              key: 'dailyNotesFolder',
              placeholder: 'Daily'
            }
          },
          {
            name: this.t('dailyFormatName'),
            desc: this.t('dailyFormatDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            control: {
              type: 'text',
              key: 'dailyNoteFilenameFormat',
              placeholder: 'YYYY-MM-DD'
            }
          },
          {
            name: this.t('dailySourceName'),
            desc: this.t('dailySourceDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            control: {
              type: 'dropdown',
              key: 'dailyTemplateSource',
              options: {
                custom: this.t('dailySourceCustom'),
                templates: this.t('dailySourceTemplates'),
                templater: this.t('dailySourceTemplater')
              }
            }
          },
          {
            name: this.t('dailyTemplatePathName'),
            desc: this.t('dailyTemplatePathDesc'),
            visible: () => this.plugin.settings.enableDailyNotes && isCustomDaily,
            control: {
              type: 'textarea',
              key: 'dailyNoteTemplate',
              placeholder: '# {{date}} ({{weekday}})\n\n{{notes}}'
            }
          },
          {
            name: this.t('dailyFileName'),
            desc: this.t('dailyFileDesc'),
            visible: () => this.plugin.settings.enableDailyNotes && !isCustomDaily,
            control: {
              type: 'text',
              key: 'dailyNoteTemplatePath',
              placeholder: 'Templates/Daily'
            }
          },
          {
            name: this.t('dailyAutoRunName'),
            desc: this.t('dailyAutoRunDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            control: {
              type: 'toggle',
              key: 'dailyNotesAutoRun'
            }
          },
          {
            name: this.t('dailySampleBtnName'),
            desc: this.t('dailySampleBtnDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            render: (setting: Setting) => {
              setting.addButton((button) =>
                button.setButtonText(this.t('dailySampleBtn')).onClick(async () => {
                  await createDailyTemplateSampleFile(this.app, this.plugin.settings.language);
                  new Notice(this.t('dailySampleCreated'));
                })
              );
            }
          },
          {
            name: this.t('dailyRunBtnName'),
            desc: this.t('dailyRunBtnDesc'),
            visible: () => this.plugin.settings.enableDailyNotes,
            render: (setting: Setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText(this.t('dailyRunBtn'))
                  .setCta()
                  .onClick(async () => {
                    const file = await generateDailyNote(this.app, this.plugin.settings);
                    new Notice(this.t('dailyGenerated', file.path));
                  })
              );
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
            render: (setting: Setting) => {
              setting.addButton((button) => {
                button
                  .setButtonText(this.t('exportBtn'))
                  .setIcon('copy')
                  .onClick(async () => {
                    try {
                      const token = this.plugin.exportConfigToken();
                      await navigator.clipboard.writeText(token);
                      new Notice(this.t('noticeTokenCopied'));
                    } catch (err: unknown) {
                      const msg = err instanceof Error ? err.message : String(err);
                      new Notice(this.t('noticeCopyFailed', msg));
                    }
                  });
              });
            }
          },
          {
            name: this.t('importName'),
            desc: this.t('importDesc'),
            render: (setting: Setting) => {
              let importTokenValue = '';
              setting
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
                        this.update();
                      } catch (err: unknown) {
                        const msg = err instanceof Error ? err.message : String(err);
                        new Notice(this.t('noticeImportError', msg));
                      }
                    });
                });
            }
          }
        ]
      }
    ];
  }
}
