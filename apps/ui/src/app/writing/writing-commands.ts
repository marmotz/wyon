import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { type Command } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { Notifier } from '../core/util/notifier';
import { SheetPanelService } from '../shell/panel/sheet-panel.service';
import type { PaletteItem, PaletteSource } from '../shell/palette/palette.service';
import { fold } from '../shared/ui/match-segments';
import { WYON_API } from '../core/api/wyon-api';
import { EditorPrefs } from './editor-prefs';
import { WritingService } from './writing.service';

/**
 * Commands of the writing space (writing.md, D64): everything the mouse can do has a command and a key.
 * Keys Tiptap already handles (Mod+B, Mod+I, undo) are left to it, so a key never acts twice; those commands are
 * in the palette only.
 */
export function writingCommands(): readonly Command[] {
  const writing = inject(WritingService);
  const prefs = inject(EditorPrefs);
  const project = inject(ProjectState);
  const router = inject(Router);
  const panel = inject(SheetPanelService);
  const notifier = inject(Notifier);
  const hasProject = (): boolean => project.isOpen();
  const inText = (): boolean => writing.ready();
  const editor = () => writing.controller();
  const group = 'cmd.group.writing';

  const needSelection = (action: () => void): (() => void) => () => {
    const controller = editor();
    if (!controller) return;
    if (controller.hasSelection()) action();
    else notifier.info('writing.select-first');
  };

  return [
    { id: 'writing.new-text', labelKey: 'cmd.writing.new-text', groupKey: group, shortcut: 'Mod+Alt+N', keywords: ['text', 'texte', 'chapter', 'scene'], enabled: hasProject, run: async () => {
      if (await writing.newText()) await router.navigateByUrl(`/writing/${writing.activeId()}`);
    } },
    { id: 'writing.close-tab', labelKey: 'cmd.writing.close-tab', groupKey: group, shortcut: 'Mod+W', enabled: inText, run: () => {
      const id = writing.activeId();
      if (id) writing.close(id);
    } },
    { id: 'writing.tab.next', labelKey: 'cmd.writing.tab-next', groupKey: group, shortcut: 'Mod+Alt+PageDown', enabled: () => writing.tabs().length > 1, run: () => writing.cycle(1) },
    { id: 'writing.tab.previous', labelKey: 'cmd.writing.tab-previous', groupKey: group, shortcut: 'Mod+Alt+PageUp', enabled: () => writing.tabs().length > 1, run: () => writing.cycle(-1) },
    { id: 'writing.tab.move-right', labelKey: 'cmd.writing.tab-move-right', groupKey: group, shortcut: 'Mod+Shift+PageDown', enabled: () => writing.tabs().length > 1, run: () => writing.moveActive(1) },
    { id: 'writing.tab.move-left', labelKey: 'cmd.writing.tab-move-left', groupKey: group, shortcut: 'Mod+Shift+PageUp', enabled: () => writing.tabs().length > 1, run: () => writing.moveActive(-1) },

    { id: 'writing.bold', labelKey: 'cmd.writing.bold', groupKey: group, enabled: inText, run: () => editor()?.toggleBold() },
    { id: 'writing.italic', labelKey: 'cmd.writing.italic', groupKey: group, enabled: inText, run: () => editor()?.toggleItalic() },
    { id: 'writing.heading.1', labelKey: 'cmd.writing.heading-1', groupKey: group, shortcut: 'Mod+Alt+1', keywords: ['chapter', 'titre'], enabled: inText, run: () => editor()?.setHeading(1) },
    { id: 'writing.heading.2', labelKey: 'cmd.writing.heading-2', groupKey: group, shortcut: 'Mod+Alt+2', enabled: inText, run: () => editor()?.setHeading(2) },
    { id: 'writing.paragraph', labelKey: 'cmd.writing.paragraph', groupKey: group, shortcut: 'Mod+Alt+0', enabled: inText, run: () => editor()?.setHeading(0) },
    { id: 'writing.scene-break', labelKey: 'cmd.writing.scene-break', groupKey: group, shortcut: 'Mod+Alt+Enter', keywords: ['separator', 'saut'], enabled: inText, run: () => editor()?.sceneBreak() },

    { id: 'writing.note.footnote', labelKey: 'cmd.writing.footnote', groupKey: group, shortcut: 'Mod+Alt+F', keywords: ['note', 'bas de page'], enabled: inText, run: () => void editor()?.addNote('footnote') },
    { id: 'writing.note.author', labelKey: 'cmd.writing.author-note', groupKey: group, shortcut: 'Mod+Alt+A', keywords: ['note', 'todo'], enabled: inText, run: () => void editor()?.addNote('author') },
    { id: 'writing.comment.add', labelKey: 'cmd.writing.comment', groupKey: group, shortcut: 'Mod+Alt+M', keywords: ['comment', 'review'], enabled: inText, run: needSelection(() => void editor()?.addComment()) },

    { id: 'writing.link.sheet', labelKey: 'cmd.writing.link-sheet', groupKey: group, shortcut: 'Mod+Alt+L', keywords: ['fiche', 'sheet'], enabled: inText, run: () => {
      const controller = editor();
      if (!controller) return;
      writing.dialogText.set(controller.selectedText());
      writing.dialog.set('link');
    } },
    { id: 'writing.link.remove', labelKey: 'cmd.writing.unlink', groupKey: group, shortcut: 'Mod+Alt+Shift+L', enabled: inText, run: () => editor()?.unlinkSheet() },
    { id: 'writing.sheet.create', labelKey: 'cmd.writing.create-sheet', groupKey: group, shortcut: 'Mod+Alt+S', keywords: ['fiche', 'sheet', 'character'], enabled: inText, run: needSelection(() => {
      writing.dialogText.set(editor()?.selectedText().trim() ?? '');
      writing.dialog.set('create-sheet');
    }) },
    { id: 'writing.sheet.open', labelKey: 'cmd.writing.open-sheet', groupKey: group, shortcut: 'Mod+Alt+O', enabled: inText, run: () => {
      const id = editor()?.linkAtCursor();
      if (id) panel.open(id);
      else notifier.info('writing.sheet.no-link');
    } },

    { id: 'writing.profile.reapply', labelKey: 'cmd.writing.reapply-profile', groupKey: group, shortcut: 'Mod+Alt+R', keywords: ['typography', 'typographie', 'guillemets'], enabled: inText, run: () => writing.reapplyProfile() },

    { id: 'writing.versions', labelKey: 'cmd.writing.versions', groupKey: group, shortcut: 'Mod+Alt+H', keywords: ['history', 'historique', 'diff', 'restore'], enabled: () => writing.activeId() !== null, run: async () => {
      const id = writing.activeId();
      if (!id) return;
      // pending edits are saved first, so the comparison sees what was just typed
      await writing.hooks?.flush();
      await router.navigateByUrl(`/versions/${id}`);
    } },

    { id: 'writing.assist.toggle', labelKey: 'cmd.writing.assist-toggle', groupKey: group, shortcut: 'Mod+Alt+E', keywords: ['repetition', 'tips', 'conseils'], enabled: inText, run: () => prefs.togglePanel('assist') },
    { id: 'writing.theme.next', labelKey: 'cmd.writing.theme', groupKey: 'cmd.group.display', shortcut: 'Mod+Alt+T', keywords: ['dark', 'light', 'sepia'], run: () => prefs.cycle('theme') },
    { id: 'writing.font.next', labelKey: 'cmd.writing.font', groupKey: 'cmd.group.display', shortcut: 'Mod+Alt+Shift+F', run: () => prefs.cycle('font') },
    { id: 'writing.size.up', labelKey: 'cmd.writing.size-up', groupKey: 'cmd.group.display', shortcut: 'Mod+Alt+=', run: () => prefs.resize(1) },
    { id: 'writing.size.down', labelKey: 'cmd.writing.size-down', groupKey: 'cmd.group.display', shortcut: 'Mod+Alt+-', run: () => prefs.resize(-1) },
    { id: 'writing.width.next', labelKey: 'cmd.writing.width', groupKey: 'cmd.group.display', run: () => prefs.cycle('width') },
  ];
}

/** Palette entries for the texts of the project ("go straight to a text", D59). */
export function textPaletteSource(): PaletteSource {
  const api = inject(WYON_API);
  const project = inject(ProjectState);
  const writing = inject(WritingService);
  const router = inject(Router);
  const transloco = inject(TranslocoService);
  return {
    id: 'texts',
    async search(query): Promise<readonly PaletteItem[]> {
      if (!project.isOpen()) return [];
      const needle = fold(query).trim();
      if (needle === '') return [];
      const texts = await api.listTexts();
      return texts
        .filter((t) => fold(t.title).includes(needle))
        .slice(0, 8)
        .map((t) => ({
          id: `text:${t.id}`,
          label: t.title || t.id,
          hint: transloco.translate('writing.palette-hint'),
          run: async () => {
            await writing.open(t.id, t.title);
            await router.navigateByUrl(`/writing/${t.id}`);
          },
        }));
    },
  };
}
