# SyncNode for Obsidian

**Selective WebDAV sync, ingestion, and Daily Notes plugin for Obsidian.**
*Securely download notes and media into a dedicated vault folder, optionally upload local notes back to WebDAV, and automatically organize recent items into Daily Notes.*

[Latest Release](https://github.com/EugeneDwarf/SyncNode/releases) | [Obsidian v1.13.0+](https://obsidian.md) | [License: MIT](LICENSE) | Platform: Desktop & Mobile | Languages: EN / RU

---

[English](#english) | [Русский](#русский)

---

<a name="english"></a>
## English

### Why SyncNode?

Most sync tools for Obsidian perform full bidirectional synchronization of your entire vault. For selective ingestion workflows, full two-way sync introduces unnecessary risks:

1. **Risk of Data Leakage:** Two-way sync can inadvertently upload your private personal vault folders to an external server.
2. **Accidental Deletions:** Deleting or archiving processed notes locally can propagate deletions back to the server.
3. **Vault Clutter:** Incoming files can end up scattered across your vault root instead of staying isolated.

**SyncNode provides a secure, folder-isolated architecture:**
* By default, it **only pulls** from your WebDAV server into a **single dedicated folder** (`Notes/`).
* Local notes outside this folder are **never touched or uploaded**.
* Optional **Note Upload** can be enabled in settings to push notes from your target folder back to your server with strict folder confinement.
* Routes media files into a centralized attachments directory (`Notes/attachments/`) that stays automatically synchronized when you rename your target folder, keeping native `![[photo.jpg]]` links working seamlessly.

```mermaid
flowchart LR
    A["Remote Source"] -->|"WebDAV"| B["WebDAV Server (SFTPGo / Nextcloud / NAS)"]
    B -->|"Pull (SyncNode)"| C["Obsidian Vault"]
    subgraph C ["Obsidian Vault"]
        D["Dedicated Folder (Notes/)"]
        E["Attachments Folder (Notes/attachments/)"]
        F["Daily Notes (Daily/YYYY-MM-DD.md)"]
        G["Personal Notes (Private, Untouched)"]
    end
    D -.->|"Native Wikilinks"| E
    D -.->|"Daily Note Links"| F
```

---

### Features

- **Interactive Onboarding Wizard:** 4-step guided setup wizard (SFTPGo, Nextcloud, Synology NAS presets, URL sanitization, live diagnostics, and initial sync).
- **5-Stream Concurrent Worker Pool:** Fast multi-threaded downloader processing up to 5 files simultaneously with per-file error isolation.
- **Daily Notes Integration:**
  - Automatically creates and updates today's Daily Note (`<dailyFolder>/<date>.md`) using either **local files created/modified in the last 24 hours** (`last_24h_local`) or **all newly downloaded items** (`all_new_items`).
  - Supports scanning either a specific vault folder or the entire vault (excluding the Daily Notes folder itself).
  - Supports scheduled auto-creation at a configured time (`HH:MM` time picker) when >24 hours have passed since the previous Daily Note, plus a dedicated sidebar ribbon button and command palette action.
  - Idempotent link insertion (appends to the end of the note or under a target Markdown heading without duplicating links).
- **Status Bar Indicator:** Displays live sync status (`SyncNode`, `SyncNode: syncing...`, `SyncNode: HH:MM`, `SyncNode: error`) with detailed tooltip counts and 1-click sync trigger.
- **Ingestion Template Engine:** Formats newly downloaded Markdown notes using custom templates with Callouts, tasks, and dynamic variables.
- **Optional WebDAV Note Upload:** Opt-in upload from your target folder back to WebDAV manually (context menu / command) or automatically, with safe conflict strategies (`keep_newer`, `rename_conflict`, `skip`) and zero remote deletions.
- **Declarative Settings & Search (Obsidian 1.13.0+):** All plugin settings are indexed by Obsidian's built-in Settings Search.
- **Bilingual Interface (EN / RU):** Instant switching between English and Russian.
- **1-Click Configuration Transfer:** Export and import all settings via a `syncnode://...` configuration token.
- **Cross-Platform:** Works on Windows, macOS, Linux, iOS, and Android.

---

### Ingestion Template Engine

When enabled, newly ingested `.md` notes are automatically formatted using your template. Existing YAML frontmatter from incoming notes is merged cleanly without syntax corruption.

#### Available Variables:

| Variable | Description | Example |
| :--- | :--- | :--- |
| `{{title}}` | Note title (filename without `.md`) | `My Project Note` |
| `{{date}}` | Current date on your device | `2026-12-04` |
| `{{time}}` | Current time on your device | `15:30` |
| `{{mtime_date}}` | File modification date from server | `2026-12-04` |
| `{{mtime_time}}` | File modification time from server | `14:22` |
| `{{source_url}}` | Auto-detected URL from YAML or body | `https://example.com/article` |
| `{{content}}` | Body of the incoming note | *(Full note text)* |

---

### Optional Note Upload to WebDAV Server

SyncNode provides an optional, user-activated note upload engine that is **disabled by default**:

- **Strictly Opt-In:** Zero files are uploaded unless you explicitly enable **"Enable Upload to Server"** in settings.
- **Strict Scope Isolation:** Only notes and attachments located inside your configured **Target Vault Folder** or **Attachments Folder** can be uploaded.
- **Two Modes:**
  - **Manual Only:** Right-click a file in Obsidian's file explorer -> **"SyncNode: Upload to server"**, or use the Command Palette (`Upload active note to server`).
  - **Auto Sync:** Automatically uploads new and updated notes from the target folder in 5 concurrent streams during scheduled sync.
- **Conflict Resolution Strategies:** `keep_newer` (default, 2-second tolerance), `rename_conflict` (creates local conflict backup before uploading), or `skip`.
- **Zero Remote Deletions:** SyncNode never issues WebDAV `DELETE` commands.

---

### Installation

#### Option 1: Via BRAT (Recommended for Mobile & Early Updates)

1. In Obsidian, open **Settings** -> **Community plugins**.
2. Install **BRAT** (Beta Reviewers Auto-update Tester).
3. Open **BRAT settings** -> click **Add Beta plugin**.
4. Enter the GitHub repository URL: `https://github.com/EugeneDwarf/SyncNode`.
5. Click **Add Plugin**.

#### Option 2: Manual Installation (Desktop)

1. Download `main.js`, `manifest.json`, and `styles.css` from the [Latest Release](https://github.com/EugeneDwarf/SyncNode/releases).
2. In your Obsidian vault directory, navigate to `<vault>/.obsidian/plugins/`.
3. Create a folder named `syncnode` and copy the three files into it.
4. Open Obsidian, go to **Settings** -> **Community plugins**, reload plugins, and enable **SyncNode**.

---

### Configuration Guide

Open **Settings** -> **SyncNode**:

| Setting | Description | Default |
| :--- | :--- | :--- |
| **Language** | Interface language (`English` or `Русский`). | `English` |
| **WebDAV URL** | Full HTTPS endpoint URL with trailing slash. | `""` |
| **Username / Password** | WebDAV account credentials. | `""` |
| **Target Vault Folder** | Folder in your vault where remote files are saved. | `Notes` |
| **Dedicated Attachments** | Redirect media/attachments into a central folder. | `false` |
| **Attachments Folder Path** | Folder where media files are saved (auto-updates with Target Folder). | `Notes/attachments` |
| **Auto-Sync Interval** | Background sync interval in minutes (`0` = manual only). | `5` |
| **Sync on Startup** | Automatically sync 3 seconds after Obsidian starts. | `true` |
| **Notifications** | Display Obsidian notices during checks and downloads. | `true` |
| **Enable Upload to Server** | Allow uploading notes inside the target folder to WebDAV. | `false` |
| **Upload Mode** | `Manual Only` or `Auto Sync`. | `manual_only` |
| **Conflict Strategy** | `keep_newer`, `rename_conflict`, or `skip`. | `keep_newer` |
| **Upload Notifications** | Show notice popups when notes are uploaded. | `true` |
| **Auto-append to Daily Note** | Enable Daily Notes integration and sidebar button. | `false` |
| **Daily Note Mode** | `last_24h_local` (last 24h local files) or `all_new_items`. | `last_24h_local` |
| **Daily Notes Folder** | Vault folder where Daily Notes are stored. | `Daily` |
| **Source Folder to Scan** | Folder to scan for 24h items (empty = entire vault). | `""` |
| **Daily Note Date Format** | Filename date format (`YYYY`, `MM`, `DD`). | `YYYY-MM-DD` |
| **Target Heading** | Optional heading under which links are inserted. | `""` |
| **Auto-Create Time** | Scheduled time (`HH:MM`) to auto-create the Daily Note. | `09:00` |
| **Ingestion Template** | Format new notes using custom Markdown templates. | `false` |
| **1-Click Setup Transfer** | Export/import settings via `syncnode://...` token. | — |

---

### Compatible WebDAV Servers

* **SFTPGo** (Recommended for lightweight Docker setups)
* **Nextcloud / ownCloud** (`https://cloud.example.com/remote.php/dav/files/USER/`)
* **Synology NAS** (`https://nas.example.com:5006/home/`)
* **Apache / Nginx WebDAV modules**
* **rclone serve webdav**

---

### Development & Building from Source

```bash
git clone https://github.com/EugeneDwarf/SyncNode.git
cd SyncNode
npm install
npm run build
npm run dev
```

---

### Security & Privacy

* **Strict Scope Isolation:** Files outside your designated target folder are never uploaded.
* **Opt-In Upload:** Upload is disabled by default (`false`).
* **Zero Remote Deletions:** SyncNode never issues WebDAV `DELETE` commands.
* **Local Storage:** All credentials and settings are stored locally inside `<vault>/.obsidian/plugins/syncnode/data.json`.
* **Zero Telemetry:** No analytics, tracking, or calls to third-party servers. All network communication goes strictly to your configured WebDAV endpoint.

---

### License

Distributed under the [MIT License](LICENSE).

---

<a name="русский"></a>
## Русский

### Зачем нужен SyncNode?

Большинство плагинов синхронизации для Obsidian выполняют полную двустороннюю синхронизацию всего хранилища. Для избирательного сбора заметок с сервера это создаёт лишние риски:

1. **Риск утечки личных данных:** двусторонняя синхронизация может выгрузить личные папки вашего хранилища на внешний сервер.
2. **Случайные удаления:** удаление обработанной заметки на устройстве может удалить её и на сервере.
3. **Засорение хранилища:** файлы с сервера попадают в корень хранилища вместо отдельной папки.

**SyncNode решает эту проблему благодаря изолированной архитектуре:**
* По умолчанию плагин **только скачивает** данные с WebDAV-сервера в **одну указанную папку** (`Notes/`).
* Локальные файлы вне этой целевой папки **никогда не затрагиваются и не отправляются на сервер**.
* При необходимости можно включить **опциональную выгрузку заметок** в настройках с жёстким контролем границ папки.
* Медиафайлы складываются в единую папку вложений (`Notes/attachments/`), которая автоматически подстраивается при смене целевой папки, сохраняя работоспособность ссылок `![[photo.jpg]]`.

```mermaid
flowchart LR
    A["Удалённый источник"] -->|"WebDAV"| B["WebDAV-сервер (SFTPGo / Nextcloud / NAS)"]
    B -->|"Скачивание (SyncNode)"| C["Хранилище Obsidian"]
    subgraph C ["Хранилище Obsidian"]
        D["Целевая папка (Notes/)"]
        E["Папка вложений (Notes/attachments/)"]
        F["Ежедневные заметки (Daily/YYYY-MM-DD.md)"]
        G["Личные заметки (Приватные, не затрагиваются)"]
    end
    D -.->|"Внутренние ссылки"| E
    D -.->|"Ссылки в Daily Note"| F
```

---

### Возможности

- **Интерактивный мастер настройки:** пошаговый 4-шаговый помощник с пресетами (SFTPGo, Nextcloud, Synology NAS), нормализацией URL, проверкой связи и первым запуском.
- **Пул параллельной загрузки (5 потоков):** быстрое скачивание файлов с изоляцией ошибок по каждому файлу.
- **Интеграция с Daily Notes (Ежедневными заметками):**
  - Автоматически создаёт и обновляет сегодняшнюю ежедневную заметку (`<dailyFolder>/<дата>.md`) в одном из двух режимов: **локальные файлы за последние 24 часа** (`last_24h_local`) или **все новые файлы, скачанные при синхронизации** (`all_new_items`).
  - Позволяет сканировать как конкретную папку, так и **всё хранилище целиком** (исключая саму папку ежедневных заметок).
  - Поддерживает автоматическое создание по расписанию в заданное время (`ЧЧ:ММ`, если прошло более 24 часов с прошлого создания), а также отдельную кнопку на левой панели Obsidian (показывается только при включённой опции) и команду в палитре.
  - Идемпотентная вставка ссылок `[[...]]` (в конец заметки или под указанный заголовок без дублирования).
- **Индикатор в строке состояния (Status Bar):** отображает статус синхронизации (`SyncNode`, `SyncNode: синхр...`, `SyncNode: ЧЧ:ММ`, `SyncNode: ошибка`), подробную подсказку при наведении и запускает синхронизацию по клику.
- **Шаблонизатор входящих заметок:** оформление новых Markdown-заметок по настраиваемому шаблону с переменными и слиянием YAML Frontmatter.
- **Опциональная загрузка на сервер:** отключаемая отправка заметок из целевой папки на WebDAV вручную или автоматически, со стратегиями конфликтов (`keep_newer`, `rename_conflict`, `skip`) и без удаления файлов на сервере.
- **Поиск по настройкам (Obsidian 1.13.0+):** декларативное описание настроек для встроенного поиска Obsidian.
- **Двуязычный интерфейс (EN / RU):** переключение языка прямо в настройках.
- **Быстрый перенос настроек в 1 клик:** экспорт/импорт конфигурации через токен `syncnode://...`.
- **Кроссплатформенность:** Windows, macOS, Linux, Android и iOS.

---

### Шаблонизатор входящих заметок

При включении шаблонизатора новые входящие заметки `.md` автоматически оформляются по вашему шаблону. Существующий YAML Frontmatter входящей заметки аккуратно объединяется без повреждения синтаксиса.

#### Доступные переменные:

| Переменная | Описание | Пример |
| :--- | :--- | :--- |
| `{{title}}` | Название заметки (имя файла без `.md`) | `Моя заметка` |
| `{{date}}` | Текущая дата на устройстве | `2026-12-04` |
| `{{time}}` | Текущее время на устройстве | `15:30` |
| `{{mtime_date}}` | Дата изменения файла на сервере | `2026-12-04` |
| `{{mtime_time}}` | Время изменения файла на сервере | `14:22` |
| `{{source_url}}` | Автоизвлечённая ссылка из YAML или текста | `https://example.com/article` |
| `{{content}}` | Основной текст входящей заметки | *(Полный текст заметки)* |

---

### Опциональная загрузка заметок на WebDAV-сервер

SyncNode предоставляет отключаемый механизм отправки заметок на сервер, который **выключен по умолчанию**:

- **Строго по согласию (Opt-In):** файлы не выгружаются, пока вы явно не включите **«Включить загрузку на сервер»** в настройках.
- **Строгая изоляция области видимости:** выгружаться могут только заметки и вложения внутри настроенной **Целевой папки** или **Папки вложений**.
- **Два режима:**
  - **Только вручную:** правый клик по файлу в проводнике Obsidian -> **«SyncNode: Загрузить на сервер»** или команда из палитры (`Загрузить активную заметку на сервер`).
  - **Автоматически:** выгружает новые и обновлённые заметки из целевой папки в 5 параллельных потоков во время плановой синхронизации.
- **Стратегии разрешения конфликтов:** `keep_newer` (по умолчанию, допуск 2 секунды), `rename_conflict` (создаёт локальную копию конфликта перед отправкой) или `skip`.
- **Никаких удалений на сервере:** SyncNode никогда не отправляет WebDAV-команду `DELETE`.

---

### Установка

#### Вариант 1: Через плагин BRAT (Рекомендуется для мобильных устройств и обновлений)

1. В Obsidian перейдите в **Настройки** -> **Сторонние плагины**.
2. Установите плагин **BRAT** (Beta Reviewers Auto-update Tester).
3. В настройках **BRAT** нажмите **Add Beta plugin**.
4. Вставьте адрес репозитория: `https://github.com/EugeneDwarf/SyncNode`.
5. Нажмите **Add Plugin**.

#### Вариант 2: Ручная установка (На компьютере)

1. Скачайте `main.js`, `manifest.json` и `styles.css` из [раздела релизов](https://github.com/EugeneDwarf/SyncNode/releases).
2. В каталоге вашего хранилища откройте `<Хранилище>/.obsidian/plugins/`.
3. Создайте папку `syncnode` и поместите туда все три файла.
4. В Obsidian откройте **Настройки** -> **Сторонние плагины**, нажмите **Перезагрузить** и включите **SyncNode**.

---

### Руководство по настройке

Откройте **Настройки** -> **SyncNode**:

| Настройка | Описание | По умолчанию |
| :--- | :--- | :--- |
| **Язык интерфейса** | Язык интерфейса (`English` или `Русский`). | `English` |
| **WebDAV URL** | Полный HTTPS-адрес сервера со слэшем в конце. | `""` |
| **Логин / Пароль** | Учётные данные WebDAV. | `""` |
| **Целевая папка в Obsidian** | Папка в хранилище, куда сохраняются файлы с сервера. | `Notes` |
| **Отдельная папка для вложений** | Перенаправление медиа и вложений в общую папку. | `false` |
| **Путь к папке вложений** | Папка для медиафайлов (автообновляется вместе с целевой папкой). | `Notes/attachments` |
| **Интервал автосинхронизации** | Интервал фоновой проверки в минутах (`0` — только вручную). | `5` |
| **Синхронизация при старте** | Автоматическая синхронизация через 3 секунды после запуска Obsidian. | `true` |
| **Уведомления** | Показывать уведомления Obsidian при проверке и скачивании. | `true` |
| **Включить загрузку на сервер** | Разрешить выгрузку заметок из целевой папки на WebDAV. | `false` |
| **Режим загрузки** | `Только вручную` или `Автоматически`. | `manual_only` |
| **Стратегия конфликтов** | `keep_newer`, `rename_conflict` или `skip`. | `keep_newer` |
| **Уведомления о загрузке** | Показывать уведомления при отправке заметок. | `true` |
| **Автодобавление в Daily Note** | Включить интеграцию с Daily Notes и кнопку на панели. | `false` |
| **Режим Daily Note** | `last_24h_local` (локальные файлы за 24 часа) или `all_new_items`. | `last_24h_local` |
| **Папка Daily Notes** | Папка в хранилище, где хранятся ежедневные заметки. | `Daily` |
| **Папка для поиска заметок** | Папка для поиска файлов за 24 часа (пусто = всё хранилище). | `""` |
| **Формат даты Daily Note** | Формат даты имени файла (`YYYY`, `MM`, `DD`). | `YYYY-MM-DD` |
| **Целевой заголовок** | Необязательный заголовок, под которым вставляются ссылки. | `""` |
| **Время автосоздания** | Запланированное время (`ЧЧ:ММ`) для автосоздания Daily Note. | `09:00` |
| **Включить шаблон оформления** | Форматировать новые заметки по пользовательскому Markdown-шаблону. | `false` |
| **Быстрый перенос настроек** | Экспорт и импорт настроек через токен `syncnode://...`. | — |

---

### Совместимые WebDAV-серверы

* **SFTPGo** (Рекомендуется для лёгкой установки в Docker)
* **Nextcloud / ownCloud** (`https://cloud.example.com/remote.php/dav/files/USER/`)
* **Synology NAS** (`https://nas.example.com:5006/home/`)
* **Модули WebDAV для Apache / Nginx**
* **rclone serve webdav**

---

### Разработка и сборка из исходников

```bash
git clone https://github.com/EugeneDwarf/SyncNode.git
cd SyncNode
npm install
npm run build
npm run dev
```

---

### Безопасность и конфиденциальность

* **Строгая изоляция области видимости:** доступ к файлам вне настроенной целевой папки при выгрузке полностью заблокирован.
* **Опциональная отправка:** выгрузка по умолчанию отключена (`false`).
* **Никаких удалений на сервере:** плагин принципиально не выполняет WebDAV-команду `DELETE`.
* **Локальное хранение:** все настройки сохраняются локально в `<хранилище>/.obsidian/plugins/syncnode/data.json`.
* **Никакой телеметрии:** плагин не передаёт аналитических данных третьим лицам.

---

### Лицензия

Распространяется под лицензией [MIT](LICENSE).
