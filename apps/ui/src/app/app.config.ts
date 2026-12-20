import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { ChangelogState } from './changelog/changelog-state';
import { provideCommands } from './core/commands/command-registry';
import { LanguageService, provideI18n } from './core/i18n/i18n';
import { ProjectState } from './core/project/project-state';
import { routes } from './app.routes';
import { exchangeCommands } from './exchange/exchange-commands';
import { providePaletteSource } from './shell/palette/palette.service';
import { shellCommands } from './shell/shell-commands';
import { structureCommands } from './structure/structure-commands';
import { textPaletteSource, writingCommands } from './writing/writing-commands';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash routing: the page is loaded from a file by the desktop shell.
    provideRouter(routes, withComponentInputBinding(), withHashLocation()),
    provideI18n(),
    provideCommands(shellCommands),
    provideCommands(writingCommands),
    provideCommands(structureCommands),
    provideCommands(exchangeCommands),
    providePaletteSource(textPaletteSource),
    provideAppInitializer(async () => {
      // inject() only works before the first await
      const language = inject(LanguageService);
      const project = inject(ProjectState);
      const changelog = inject(ChangelogState);
      await language.init();
      await project.bootstrap();
      await changelog.check();
    }),
  ],
};
