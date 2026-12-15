import { TestBed } from '@angular/core/testing';
import { TimelineDemo } from './timeline-demo';

describe('TimelineDemo', () => {
  async function setup(): Promise<{ el: HTMLElement; click: (label: string) => Promise<void> }> {
    await TestBed.configureTestingModule({ imports: [TimelineDemo] }).compileComponents();
    const fixture = TestBed.createComponent(TimelineDemo);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (label: string): Promise<void> => {
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click();
      await fixture.whenStable();
    };
    return { el, click };
  }

  it('shows the sample ordered with dates and relations and no issue', async () => {
    const { el } = await setup();
    const columns = [...el.querySelectorAll('.column')].map((c) => [...c.querySelectorAll('.entry b')].map((b) => b.textContent));
    expect(columns[0]).toEqual(['The war starts']);
    expect(columns.flat()).toHaveLength(6);
    expect(el.querySelector('h3')?.textContent).toContain('Issues (0)');
  });

  it('reports a cycle, then a one-sided relation that Repair fixes', async () => {
    const { el, click } = await setup();
    await click('Add a cycle');
    expect(el.querySelector('ul')?.textContent).toContain('cycle');
    await click('Reset');
    await click('Add a one-sided relation');
    expect(el.querySelector('ul')?.textContent).toContain('missing-reverse');
    await click('Repair');
    expect(el.querySelector('h3')?.textContent).toContain('Issues (0)');
  });

  it('reports a date contradiction', async () => {
    const { el, click } = await setup();
    await click('Add a date contradiction');
    expect(el.querySelector('ul')?.textContent).toContain('date-contradiction');
  });
});
