import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FilterBar } from './core/filter-bar';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FilterBar],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {}
