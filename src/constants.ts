import { SyncNodeSettings } from './types';

export const DEFAULT_NOTE_TEMPLATE_EN = `> [!info] {{title}}
> Created: [[{{date}}]] {{time}}

- [ ] Process note

{{content}}`;

export const DEFAULT_NOTE_TEMPLATE_RU = `> [!info] {{title}}
> Создано: [[{{date}}]] в {{time}}

- [ ] Разобрать заметку

{{content}}`;

export const DEFAULT_SETTINGS: SyncNodeSettings = {
  language: 'en',
  webdavUrl: '',
  username: '',
  password: '',
  targetFolder: 'Notes',
  useDedicatedAttachments: false,
  attachmentsFolder: 'Notes/attachments',
  syncInterval: 5,
  syncOnStartup: true,
  notifyOnSync: true,
  enableTemplate: false,
  noteTemplate: DEFAULT_NOTE_TEMPLATE_EN,
  enableDailyNotes: false,
  dailyNotesFolder: 'Daily',
  dailyNoteFilenameFormat: 'YYYY-MM-DD',
  dailyTemplateSource: 'custom',
  dailyNoteTemplatePath: '',
  dailyNoteTemplate: '',
  dailyNotesAutoRun: false,
  isConfigured: false
};
