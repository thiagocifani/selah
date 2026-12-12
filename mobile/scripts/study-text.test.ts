// Run: node --test scripts/study-text.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Study } from '../src/data/studies.ts';
import { asStudyFocus, sectionText, type StudyLabels, studyText } from '../src/lib/study-text.ts';

const labels: StudyLabels = {
  summary: 'In plain words',
  historical_context: 'Historical context',
  literary_context: 'In its passage',
  original_language: 'Original language',
  cross_references: 'Cross-references',
  reflection_questions: 'To reflect',
  application: 'For today',
  greek: 'Greek',
  hebrew: 'Hebrew',
};

const study: Study = {
  summary: 'God gave first.',
  historical_context: 'Jesus speaks with Nicodemus at night.',
  literary_context: 'It explains the bronze serpent of verses 14–15.',
  original_language: [{ word: 'ἠγάπησεν', transliteration: 'ēgapēsen', language: 'greek', meaning: 'Loved, a completed act.' }],
  cross_references: [
    { reference: 'Romans 5:8', note: 'Christ died for us.' },
    { reference: '1 John 4:9', note: 'God sent his Son.' },
  ],
  reflection_questions: ['What did God give?', 'Who is it for?'],
  application: 'Tell one person today.\n',
};

test('each section copies as its body, without the title', () => {
  assert.equal(sectionText(study, 'summary', labels), 'God gave first.');
  assert.equal(sectionText(study, 'application', labels), 'Tell one person today.');
  assert.equal(sectionText(study, 'original_language', labels), 'ἠγάπησεν (ēgapēsen, Greek): Loved, a completed act.');
  assert.equal(sectionText(study, 'cross_references', labels), 'Romans 5:8: Christ died for us.\n\n1 John 4:9: God sent his Son.');
  assert.equal(sectionText(study, 'reflection_questions', labels), '• What did God give?\n• Who is it for?');
});

test('the whole study starts with the verse and titles every section in reading order', () => {
  const text = studyText(study, { reference: 'John 3:16', text: 'For God so loved the world' }, labels);
  assert.ok(text.startsWith('John 3:16\n“For God so loved the world”\n\nIN PLAIN WORDS\nGod gave first.\n\nHISTORICAL CONTEXT\n'));
  assert.ok(text.endsWith('\n\nFOR TODAY\nTell one person today.'));
  const titles = text.split('\n').filter((line) => /^[A-Z][A-Z -]+$/.test(line));
  assert.deepEqual(titles, ['IN PLAIN WORDS', 'HISTORICAL CONTEXT', 'IN ITS PASSAGE', 'ORIGINAL LANGUAGE', 'CROSS-REFERENCES', 'TO REFLECT', 'FOR TODAY']);
});

test('a section the study left empty is not titled', () => {
  const text = studyText({ ...study, original_language: [], cross_references: [] }, { reference: 'John 3:16', text: 'x' }, labels);
  assert.equal(text.includes('ORIGINAL LANGUAGE'), false);
  assert.equal(text.includes('CROSS-REFERENCES'), false);
  assert.ok(text.includes('TO REFLECT'));
});

test('one section on its own keeps the verse above it, and only known sections can be asked for', () => {
  const text = studyText(study, { reference: 'John 3:16', text: 'For God so loved the world' }, labels, 'cross_references');
  assert.equal(text, 'John 3:16\n“For God so loved the world”\n\nCROSS-REFERENCES\nRomans 5:8: Christ died for us.\n\n1 John 4:9: God sent his Son.');
  assert.deepEqual(['summary', 'original_language', 'cross_references', 'application', undefined, ['summary']].map(asStudyFocus), [
    'summary', 'original_language', 'cross_references', null, null, null,
  ]);
});
