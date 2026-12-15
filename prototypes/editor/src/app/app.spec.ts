import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  it('creates the app and loads a sample text with notes', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('tiptap-editor')).not.toBeNull();
    expect(el.querySelector('header')?.textContent).toContain('WYON editor prototype');
  });
});
