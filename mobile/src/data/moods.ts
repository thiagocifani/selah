/**
 * Verses for how the reader feels. Every id is one of the curated verses in verses.json
 * (scripts/moods.test.ts checks that), so each has text in all three languages.
 */
export const MOODS = [
  { id: 'anxiety', verses: ['50-4-6', '50-4-7', '60-5-7', '23-26-3', '40-6-33', '43-16-33'] },
  { id: 'sadness', verses: ['66-21-4', '19-46-1', '25-3-22', '40-11-28', '36-3-17', '34-1-7'] },
  { id: 'fear', verses: ['23-41-10', '6-1-9', '19-27-1', '55-1-7', '5-31-6', '19-91-1'] },
  { id: 'weariness', verses: ['40-11-28', '23-40-31', '47-12-9', '19-23-1', '50-4-13'] },
  { id: 'loneliness', verses: ['40-28-20', '5-31-6', '59-4-8', '36-3-17', '62-4-19', '19-139-14'] },
  { id: 'gratitude', verses: ['19-34-8', '25-3-22', '49-2-8', '45-5-8', '4-6-24', '49-3-20'] },
  { id: 'joy', verses: ['45-15-13', '48-5-22', '43-10-10', '19-37-4', '36-3-17', '40-5-16'] },
  { id: 'lost', verses: ['20-3-5', '19-119-105', '59-1-5', '24-29-11', '43-14-6', '20-16-3', '45-8-28'] },
  { id: 'guilt', verses: ['62-1-9', '19-51-10', '47-5-17', '58-4-16', '45-5-8', '23-53-5'] },
  { id: 'doubt', verses: ['58-11-1', '41-10-27', '42-1-37', '45-10-9', '58-13-8', '43-8-32'] },
] as const;

export type MoodId = (typeof MOODS)[number]['id'];
