import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { type Command } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { UiPrefs } from '../core/settings/ui-prefs';
import { SPACES } from '../spaces';
import { CaptureService } from './capture/capture.service';
import { PaletteService } from './palette/palette.service';
import { SheetPanelService } from './panel/sheet-panel.service';

/**
 * Commands of the shell itself. Registered with `provideCommands(shellCommands)`.
 * One navigation command per space, so every space is reachable from the palette (D64).
 */
export function shellCommands(): readonly Command[] {
  const router = inject(Router);
  const project = inject(ProjectState);
  const palette = inject(PaletteService);
  const capture = inject(CaptureService);
  const panel = inject(SheetPanelService);
  const prefs = inject(UiPrefs);
  const hasProject = (): boolean => project.isOpen();

  const mainSpaces = SPACES.filter((s) => s.placement === 'main').sort((a, b) => a.order - b.order);
  const navigation: Command[] = SPACES.map((space) => {
    const index = mainSpaces.indexOf(space);
    return {
      id: `nav.${space.id}`,
      labelKey: space.labelKey,
      groupKey: 'cmd.group.navigation',
      ...(index >= 0 && index < 9 ? { shortcut: `Alt+${index + 1}` } : {}),
      ...(space.id === 'settings' ? { shortcut: 'Mod+,' } : {}),
      ...(space.requiresProject ? { enabled: hasProject } : {}),
      run: () => void router.navigateByUrl(`/${space.path}`),
    };
  });

  return [
    ...navigation,
    { id: 'palette.open', labelKey: 'cmd.palette.open', groupKey: 'cmd.group.general', shortcut: 'Mod+K', run: () => palette.toggle() },
    { id: 'capture.open', labelKey: 'cmd.capture.open', groupKey: 'cmd.group.general', shortcut: 'Alt+N', keywords: ['note', 'idea'], enabled: hasProject, run: () => void capture.open() },
    { id: 'panel.toggle', labelKey: 'cmd.panel.toggle', groupKey: 'cmd.group.general', shortcut: 'Mod+J', enabled: hasProject, run: () => panel.toggle() },
    {
      id: 'sheet.new',
      labelKey: 'cmd.sheet.new',
      groupKey: 'cmd.group.bible',
      keywords: ['character', 'place', 'fiche'],
      enabled: hasProject,
      run: () => void router.navigate(['/bible'], { queryParams: { new: '1' } }),
    },
    { id: 'bible.map', labelKey: 'cmd.bible.map', groupKey: 'cmd.group.bible', enabled: hasProject, run: () => void router.navigateByUrl('/bible/map') },
    { id: 'project.open', labelKey: 'cmd.project.open', groupKey: 'cmd.group.project', run: async () => { if (await project.open()) await router.navigateByUrl('/home'); } },
    { id: 'project.close', labelKey: 'cmd.project.close', groupKey: 'cmd.group.project', enabled: hasProject, run: async () => { await project.close(); await router.navigateByUrl('/welcome'); } },
    { id: 'consistency.recheck', labelKey: 'cmd.consistency.recheck', groupKey: 'cmd.group.project', enabled: hasProject, run: () => project.recheck() },
    { id: 'consistency.repair', labelKey: 'cmd.consistency.repair', groupKey: 'cmd.group.project', enabled: hasProject, run: async () => { await project.repair(); } },
    { id: 'theme.toggle', labelKey: 'cmd.theme.toggle', groupKey: 'cmd.group.display', keywords: ['dark', 'light'], run: () => prefs.set({ theme: prefs.prefs().theme === 'dark' ? 'light' : 'dark' }) },
    { id: 'panel.side', labelKey: 'cmd.panel.side', groupKey: 'cmd.group.display', run: () => prefs.set({ panelSide: prefs.prefs().panelSide === 'right' ? 'left' : 'right' }) },
  ];
}
