import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { type Command } from '../core/commands/command-registry';
import { ProjectState } from '../core/project/project-state';
import { FeedbackStore } from '../feedback/feedback-store';
import { ExportStore } from './export-store';

/**
 * Commands of the exchange spaces (D64): importing a Word file and exporting are in the palette, and moving
 * through the feedback has a key. Registered with `provideCommands(exchangeCommands)`.
 */
export function exchangeCommands(): readonly Command[] {
  const feedback = inject(FeedbackStore);
  const exporting = inject(ExportStore);
  const project = inject(ProjectState);
  const router = inject(Router);
  const hasProject = (): boolean => project.isOpen();
  const onFeedback = (): boolean => hasProject() && router.url.startsWith('/feedback');
  const onExport = (): boolean => hasProject() && router.url.startsWith('/export');
  const group = 'cmd.group.exchange';

  return [
    {
      id: 'feedback.import',
      labelKey: 'cmd.feedback.import',
      groupKey: group,
      keywords: ['word', 'docx', 'review', 'retours', 'importer'],
      enabled: hasProject,
      run: async () => {
        if (await feedback.importWord()) {
          await router.navigateByUrl('/feedback');
        }
      },
    },
    { id: 'feedback.next', labelKey: 'cmd.feedback.next', groupKey: group, shortcut: 'Alt+ArrowDown', enabled: onFeedback, run: () => feedback.move(1) },
    { id: 'feedback.previous', labelKey: 'cmd.feedback.previous', groupKey: group, shortcut: 'Alt+ArrowUp', enabled: onFeedback, run: () => feedback.move(-1) },
    {
      id: 'feedback.accept',
      labelKey: 'cmd.feedback.accept',
      groupKey: group,
      enabled: () => onFeedback() && feedback.selected()?.status === 'open',
      run: async () => void (await feedback.accept(feedback.selectedId()!)),
    },
    {
      id: 'feedback.refuse',
      labelKey: 'cmd.feedback.refuse',
      groupKey: group,
      enabled: () => onFeedback() && feedback.selected()?.status === 'open',
      run: async () => void (await feedback.refuse(feedback.selectedId()!)),
    },
    {
      id: 'export.run',
      labelKey: 'cmd.export.run',
      groupKey: group,
      shortcut: 'Mod+Alt+X',
      keywords: ['export', 'exporter', 'docx', 'pdf', 'epub', 'markdown'],
      enabled: () => onExport() && exporting.canExport(),
      run: async () => void (await exporting.run()),
    },
  ];
}
