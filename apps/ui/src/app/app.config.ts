import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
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
      await inject(LanguageService).init();
      await inject(ProjectState).bootstrap();
    }),
  ],
};
