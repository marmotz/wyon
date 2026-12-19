import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Table } from './table';

@Component({
  imports: [Table],
  template: '<table wyon-table><tbody><tr><th>Name</th></tr></tbody></table>',
})
class Host {}

describe('Table', () => {
  it('keeps the table element and projects its rows', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const table = (fixture.nativeElement as HTMLElement).querySelector('table')!;
    expect(table.hasAttribute('wyon-table')).toBe(true);
    expect(table.querySelector('th')!.textContent).toBe('Name');
  });
});
