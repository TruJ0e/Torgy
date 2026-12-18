import { describe, expect, it } from 'vitest';
import { DevelopmentInfoDumpService, dumpAfterOrganize } from './infoDump';

describe('Info Dump organize clears only what was submitted', () => {
  it('clears the box when nothing was typed during the organize', () => {
    expect(dumpAfterOrganize('Chem quiz Friday', 'Chem quiz Friday')).toBe('');
  });

  it('keeps text typed after the submitted snapshot while organize was in flight', () => {
    const submitted = 'Chem quiz Friday';
    const current = 'Chem quiz Friday. Email advisor about lab';
    expect(dumpAfterOrganize(current, submitted)).toBe('Email advisor about lab');
  });

  it('keeps the whole box when it was edited (not just appended) during organize', () => {
    expect(dumpAfterOrganize('Chem quiz Thursday', 'Chem quiz Friday')).toBe('Chem quiz Thursday');
  });

  it('never drops a typed separator when typing continues mid-token (decimal)', () => {
    expect(dumpAfterOrganize('Study 1.5 hours', 'Study 1')).toBe('Study 1.5 hours');
  });

  it('never drops a typed separator when typing continues mid-token (URL)', () => {
    const submitted = 'Syllabus at canvas.example';
    const current = 'Syllabus at canvas.example.com/syllabus';
    expect(dumpAfterOrganize(current, submitted)).toBe(current);
  });

  it('strips the organized prefix at a separator-plus-whitespace boundary', () => {
    expect(dumpAfterOrganize('Chem quiz Friday; Email advisor', 'Chem quiz Friday')).toBe('Email advisor');
    expect(dumpAfterOrganize('Chem quiz Friday Email advisor', 'Chem quiz Friday')).toBe('Email advisor');
    expect(dumpAfterOrganize('Chem quiz Friday\nEmail advisor', 'Chem quiz Friday')).toBe('Email advisor');
  });

  it('keeps characters after the boundary verbatim, including leading punctuation', () => {
    expect(dumpAfterOrganize('Chem quiz Friday. .5 hours of review', 'Chem quiz Friday')).toBe('.5 hours of review');
  });

  it('keeps the whole box when only a trailing separator was typed', () => {
    expect(dumpAfterOrganize('Chem quiz Friday.', 'Chem quiz Friday')).toBe('Chem quiz Friday.');
    expect(dumpAfterOrganize('Chem quiz Friday. ', 'Chem quiz Friday')).toBe('Chem quiz Friday. ');
  });

  it('clears the box when only whitespace was typed after the snapshot', () => {
    expect(dumpAfterOrganize('Chem quiz Friday  ', 'Chem quiz Friday')).toBe('');
  });
});

describe('Development fallback organizer keeps every fragment', () => {
  it('returns all 9 fragments instead of silently truncating to 6', async () => {
    const parts = Array.from({ length: 9 }, (_, i) => `synthetic task ${i + 1}`);
    const result = await new DevelopmentInfoDumpService().organize(parts.join('. '));
    expect(result.items).toHaveLength(9);
    expect(result.items.map((item) => item.title.toLowerCase())).toEqual(parts);
  });
});
