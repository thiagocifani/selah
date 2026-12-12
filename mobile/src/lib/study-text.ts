// A study as plain text, for copying and sharing. Pure functions and types only (no runtime
// imports), so scripts/study-text.test.ts can run them without React.

import type { Study } from '../data/studies';

export type StudySection =
  | 'summary'
  | 'historical_context'
  | 'literary_context'
  | 'original_language'
  | 'cross_references'
  | 'reflection_questions'
  | 'application';

/** The sections in the order the study screen shows them. */
export const STUDY_SECTIONS: StudySection[] = [
  'summary',
  'historical_context',
  'literary_context',
  'original_language',
  'cross_references',
  'reflection_questions',
  'application',
];

/** The sections that can be opened on their own from the verse menu. */
export type StudyFocus = 'summary' | 'original_language' | 'cross_references';

export function asStudyFocus(value: unknown): StudyFocus | null {
  return value === 'summary' || value === 'original_language' || value === 'cross_references' ? value : null;
}

export type StudyLabels = Record<StudySection | Study['original_language'][number]['language'], string>;

/** The body of one section, without its title. Empty when the study has nothing there. */
export function sectionText(study: Study, section: StudySection, labels: StudyLabels): string {
  switch (section) {
    case 'original_language':
      return study.original_language
        .map((w) => `${w.word} (${w.transliteration}, ${labels[w.language]}): ${w.meaning}`)
        .join('\n\n');
    case 'cross_references':
      return study.cross_references.map((c) => `${c.reference}: ${c.note}`).join('\n\n');
    case 'reflection_questions':
      return study.reflection_questions.map((q) => `• ${q}`).join('\n');
    default:
      return study[section].trim();
  }
}

/** The verse, then every section under its title; with `only`, just that section. */
export function studyText(
  study: Study,
  verse: { reference: string; text: string },
  labels: StudyLabels,
  only?: StudySection,
): string {
  const sections = STUDY_SECTIONS.filter((section) => !only || section === only)
    .map((section) => ({ title: labels[section], body: sectionText(study, section, labels) }))
    .filter((section) => section.body !== '')
    .map((section) => `${section.title.toUpperCase()}\n${section.body}`);
  return [`${verse.reference}\n“${verse.text}”`, ...sections].join('\n\n');
}
