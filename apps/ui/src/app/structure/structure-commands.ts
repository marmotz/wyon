import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { type Command } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { StructureStore, type StructureView } from './structure-store';
import type { MoveStep } from './plan-tree';

/**
 * Commands of the structure space (D64): every drag and drop has a keyboard and palette twin. The keys that depend on
 * the focused list (arrows, Alt+arrows) are handled by the lists themselves.
 */
export function structureCommands(): readonly Command[] {
  const store = inject(StructureStore);
  const project = inject(ProjectState);
  const router = inject(Router);
  const hasProject = (): boolean => project.isOpen();
  const group = 'cmd.group.structure';
  const onPlan = (): boolean => hasProject() && router.url.startsWith('/structure');
  const hasSelection = (): boolean => onPlan() && store.selectedId() !== null;
  const view = (id: StructureView, key: string, labelKey: string, shortcut?: string): Command => ({
    id: `structure.view.${id}`,
    labelKey,
    groupKey: group,
    ...(shortcut ? { shortcut } : {}),
    keywords: [key],
    enabled: hasProject,
    run: async () => {
      store.view.set(id);
      await router.navigateByUrl('/structure');
    },
  });
  const move = (step: MoveStep, labelKey: string): Command => ({
    id: `structure.move.${step}`,
    labelKey,
    groupKey: group,
    enabled: hasSelection,
    run: async () => void (await (store.view() === 'chronology' && (step === 'up' || step === 'down') ? store.stepChronology(store.selectedId()!, step === 'up' ? -1 : 1) : store.step(store.selectedId()!, step))),
  });

  return [
    view('tree', 'plan tree arbre', 'cmd.structure.view-tree', 'Mod+Alt+P'),
    view('narrative', 'narrative frise', 'cmd.structure.view-narrative'),
    view('chronology', 'chronological frise', 'cmd.structure.view-chronology'),
    { id: 'structure.new-section', labelKey: 'cmd.structure.new-section', groupKey: group, keywords: ['chapter', 'part', 'chapitre'], enabled: onPlan, run: async () => void (await store.createSection()) },
    { id: 'structure.new-text', labelKey: 'cmd.structure.new-text', groupKey: group, enabled: onPlan, run: async () => void (await store.createText()) },
    move('up', 'cmd.structure.move-up'),
    move('down', 'cmd.structure.move-down'),
    move('indent', 'cmd.structure.indent'),
    move('outdent', 'cmd.structure.outdent'),
    { id: 'structure.open-text', labelKey: 'cmd.structure.open-text', groupKey: group, enabled: hasSelection, run: async () => void (await router.navigate(['/writing', store.selectedId()])) },
  ];
}
