export function cleanUrl(url: string): string {
  if (!url) return '';
  return url.endsWith('/') ? url : url + '/';
}

export function normalizeUrl(url: string): string {
  let u = (url || '').trim();
  if (!u) return '';
  if (!u.startsWith('http://') && !u.startsWith('https://')) {
    u = 'https://' + u;
  }
  if (!u.endsWith('/')) {
    u += '/';
  }
  return u;
}

export function isAttachment(filePath: string): boolean {
  if (!filePath) return false;
  const dotIdx = filePath.lastIndexOf('.');
  if (dotIdx === -1) return false;
  const ext = filePath.slice(dotIdx + 1).toLowerCase();
  // Markdown notes and canvases are notes, not attachments
  if (ext === 'md' || ext === 'canvas') return false;
  return true;
}

export function trimSlashes(p: string): string {
  return (p || '').trim().replace(/^\/+|\/+$/g, '');
}

/**
 * Updates the attachments folder path when the user renames/changes targetFolder,
 * keeping relative attachments (e.g. `<oldTarget>/attachments` -> `<newTarget>/attachments`).
 */
export function syncAttachmentsFolderWithTarget(
  oldTarget: string,
  newTarget: string,
  currentAttach: string
): string {
  const oldT = trimSlashes(oldTarget) || 'Notes';
  const newT = trimSlashes(newTarget) || 'Notes';
  const curA = trimSlashes(currentAttach);

  if (!curA || curA === 'Notes/attachments' || curA === `${oldT}/attachments`) {
    return `${newT}/attachments`;
  }
  if (curA.startsWith(oldT + '/')) {
    return `${newT}/${curA.slice(oldT.length + 1)}`;
  }
  return curA;
}

/**
 * Resolves the effective attachments folder inside the vault, ensuring relative
 * or default paths stay inside the configured targetFolder.
 */
export function resolveAttachmentsFolder(targetFolder: string, attachmentsFolder: string): string {
  const target = trimSlashes(targetFolder) || 'Notes';
  const attach = trimSlashes(attachmentsFolder);

  if (!attach || attach === 'Notes/attachments') {
    return `${target}/attachments`;
  }
  if (!attach.includes('/')) {
    return `${target}/${attach}`;
  }
  return attach;
}
