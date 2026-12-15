import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders the navigation and the filter bar', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('nav a')).toHaveLength(3);
    expect(el.querySelector('app-filter-bar')).not.toBeNull();
    expect(el.querySelector('.count')?.textContent).toContain('200/200 cards');
  });

  it('updates the count when a type filter is toggled', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.bar button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('.count')?.textContent).toContain('34/200 cards');
  });
});
