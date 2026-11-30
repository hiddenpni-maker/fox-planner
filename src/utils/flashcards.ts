import type { NoteItem, Subject } from '../types/planner';

export interface FlashcardItem {
  id: string;
  noteId: string;
  subjectNameFa: string;
  subjectNameEn: string;
  subjectColor: string;
  front: string;
  back: string;
  sourceKind: 'highlight' | 'heading_pair' | 'note_summary';
}

/**
 * Automatically extracts Active Recall flashcards from user study notes:
 * - Every 'highlight' block becomes a flashcard (Front: note title + section heading, Back: highlight text).
 * - Every 'heading' immediately followed by a 'text' block becomes a Q&A flashcard.
 * - Fallback: if a note has no highlights or heading pairs, its title + first non-empty text block becomes a card
 *   so every study note immediately works with Flashcards.
 */
export function extractFlashcardsFromNotes(notes: NoteItem[], subjects: Subject[]): FlashcardItem[] {
  const cards: FlashcardItem[] = [];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  for (const note of notes) {
    const sub = subjectMap.get(note.subjectId) ?? subjects[0];
    const subjectNameFa = sub?.nameFa ?? 'عمومی';
    const subjectNameEn = sub?.nameEn ?? 'General';
    const subjectColor = sub?.color ?? '#E8915E';

    const beforeCount = cards.length;
    let currentHeading = '';

    for (let i = 0; i < note.blocks.length; i += 1) {
      const block = note.blocks[i];
      const text = block.content.trim();
      if (!text) continue;

      if (block.type === 'heading') {
        currentHeading = text;
        const nextBlock = note.blocks[i + 1];
        if (nextBlock && nextBlock.type === 'text' && nextBlock.content.trim()) {
          cards.push({
            id: `fc-hp-${note.id}-${block.id}`,
            noteId: note.id,
            subjectNameFa,
            subjectNameEn,
            subjectColor,
            front: `${note.title} — ${text}`,
            back: nextBlock.content.trim(),
            sourceKind: 'heading_pair',
          });
        }
      } else if (block.type === 'highlight') {
        const prompt = currentHeading ? `${note.title} (${currentHeading})` : note.title;
        cards.push({
          id: `fc-hl-${note.id}-${block.id}`,
          noteId: note.id,
          subjectNameFa,
          subjectNameEn,
          subjectColor,
          front: prompt,
          back: text,
          sourceKind: 'highlight',
        });
      }
    }

    // Smart fallback so plain text notes also generate an instant study flashcard
    if (cards.length === beforeCount) {
      const textBlock = note.blocks.find((b) => (b.type === 'text' || b.type === 'checklist') && b.content.trim());
      if (textBlock && note.title.trim()) {
        cards.push({
          id: `fc-ns-${note.id}-${textBlock.id}`,
          noteId: note.id,
          subjectNameFa,
          subjectNameEn,
          subjectColor,
          front: note.title.trim(),
          back: textBlock.content.trim(),
          sourceKind: 'note_summary',
        });
      }
    }
  }

  return cards;
}

const PERSIAN_TO_ASCII: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/** Parses "14:30", "9:05", or Persian "۱۶:۳۰" into minutes since midnight (0..1439), or null if invalid. */
export function parseTimeLabelToMinutes(raw?: string): number | null {
  if (!raw) return null;
  const ascii = raw.replace(/[۰-۹]/g, (d) => PERSIAN_TO_ASCII[d] ?? d).trim();
  const match = ascii.match(/(\d{1,2})\s*[:：.]\s*(\d{2})/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}
