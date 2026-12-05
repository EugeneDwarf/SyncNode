import { SupportedLanguage } from '../types';

export const DAILY_TEMPLATE_SAMPLE_EN = `# {{date}} ({{weekday}})

[[{{yesterday}}]] ← Today (Week {{week_number}}) → [[{{tomorrow}}]]

## 📝 Notes from the last 24 hours ({{notes_count}})
{{notes}}

## ✅ Tasks from the last 24 hours
{{tasks}}

## 📎 Attachments ({{attachments_count}})
{{attachments}}

---
<!--
===================================================================
AVAILABLE PLACEHOLDERS FOR SYNCNODE DAILY NOTES:
===================================================================
DATES & TIME:
{{date}}              - Current date (YYYY-MM-DD), e.g. 2026-12-05
{{time}}              - Generation time (HH:mm), e.g. 09:30
{{weekday}}           - Day of the week, e.g. Saturday
{{year}}              - Current year, e.g. 2026
{{month}}             - Month number (01-12), e.g. 12
{{month_name}}        - Month name, e.g. December
{{day}}               - Day of month (01-31), e.g. 05
{{week_number}}       - ISO week number, e.g. 49
{{yesterday}}         - Yesterday's date (YYYY-MM-DD)
{{tomorrow}}          - Tomorrow's date (YYYY-MM-DD)

NOTES & CONTENT (LAST 24 HOURS):
{{notes_count}}       - Number of notes created/modified in the last 24h
{{notes}}             - Detailed list of notes (link, time, folder, preview)
{{notes_links}}       - Bulleted list of wikilinks [[Note Name]]
{{notes_by_category}} - Notes grouped by folder/category subheadings
{{categories}}        - Comma-separated list of folders/categories
{{tags}}              - Space-separated unique #tags from recent notes
{{tasks}}             - Uncompleted checkboxes (- [ ] ...) from recent notes
{{words_count}}       - Total word count across recent notes

ATTACHMENTS (LAST 24 HOURS):
{{attachments_count}} - Number of attachments added in the last 24h
{{attachments}}       - Bulleted list of embedded attachments ![[file]]
===================================================================
-->
`;

export const DAILY_TEMPLATE_SAMPLE_RU = `# {{date}} ({{weekday}})

[[{{yesterday}}]] ← Сегодня (Неделя {{week_number}}) → [[{{tomorrow}}]]

## 📝 Заметки за последние 24 часа ({{notes_count}})
{{notes}}

## ✅ Задачи за последние 24 часа
{{tasks}}

## 📎 Вложения ({{attachments_count}})
{{attachments}}

---
<!--
===================================================================
ДОСТУПНЫЕ ПЕРЕМЕННЫЕ (ПЛЕЙСХОЛДЕРЫ) ДЛЯ ЕЖЕДНЕВНЫХ ЗАМЕТОК:
===================================================================
ДАТЫ И ВРЕМЯ:
{{date}}              - Текущая дата (YYYY-MM-DD), например: 2026-12-05
{{time}}              - Время генерации (HH:mm), например: 09:30
{{weekday}}           - День недели, например: Суббота
{{year}}              - Текущий год, например: 2026
{{month}}             - Номер месяца (01-12), например: 12
{{month_name}}        - Название месяца, например: Декабрь
{{day}}               - День месяца (01-31), например: 05
{{week_number}}       - Номер недели в году, например: 49
{{yesterday}}         - Вчерашняя дата (YYYY-MM-DD)
{{tomorrow}}          - Завтрашняя дата (YYYY-MM-DD)

ЗАМЕТКИ И КОНТЕНТ (ЗА ПОСЛЕДНИЕ 24 ЧАСА):
{{notes_count}}       - Количество заметок за последние 24 часа
{{notes}}             - Подробный список заметок (ссылка, время, папка, превью)
{{notes_links}}       - Маркированный список ссылок [[Имя заметки]]
{{notes_by_category}} - Заметки, сгруппированные по папкам/категориям
{{categories}}        - Список папок/категорий через запятую
{{tags}}              - Уникальные #теги из заметок за 24 часа
{{tasks}}             - Незавершённые задачи (- [ ] ...) из заметок за 24 часа
{{words_count}}       - Общее количество слов в заметках за 24 часа

ВЛОЖЕНИЯ (ЗА ПОСЛЕДНИЕ 24 ЧАСА):
{{attachments_count}} - Количество вложений за последние 24 часа
{{attachments}}       - Список вложений в формате ![[файл]]
===================================================================
-->
`;

export function getDailyTemplateSample(lang: SupportedLanguage): string {
  return lang === 'ru' ? DAILY_TEMPLATE_SAMPLE_RU : DAILY_TEMPLATE_SAMPLE_EN;
}
