import { paragraphsOf } from './story';

// Browser voices have no emotions of their own, so we act the story out with speed, pitch and pauses

const TONES = {
  cheerful: { rate: 0.95, pitch: 1.1 },
  funny: { rate: 0.97, pitch: 1.12 },
  exciting: { rate: 1, pitch: 1.08 },
  adventurous: { rate: 0.96, pitch: 1.05 },
  whimsical: { rate: 0.9, pitch: 1.12 },
  mysterious: { rate: 0.82, pitch: 0.88 },
  heartwarming: { rate: 0.85, pitch: 1 },
};
const PLAIN = { rate: 0.9, pitch: 1 };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Browsers cut off long passages, so read one sentence at a time
const sentencesOf = (text) => text.match(/[^.!?।]+[.!?।]*["'”’]*\s*|[^.!?।]+$/g) || [text];

const deliver = (text, tone, spoken) => {
  let { rate, pitch } = TONES[tone] || PLAIN;
  const ending = text.trim().replace(/["'”’]+$/, '');
  if (spoken) pitch += 0.15; // Characters sound different from the narrator
  if (/(\.\.\.|…)$/.test(ending)) {
    rate -= 0.1;
    pitch -= 0.05;
  } else if (ending.endsWith('!') || ending.endsWith('!?')) {
    rate += 0.08;
    pitch += 0.15;
  } else if (ending.endsWith('?')) {
    pitch += 0.12;
  }
  // Much faster than this, and Narration would think the voice is skipping words
  return { text, rate: clamp(rate, 0.75, 1.1), pitch: clamp(pitch, 0.8, 1.4), pause: /(\.\.\.|…)$/.test(ending) ? 500 : 200 };
};

// The story as a list of sentences, each with its speed, its pitch and the silence after it (ms)
export const performanceOf = (story) => {
  const parts = [{ ...deliver(story.title, story.tone, false), pause: 900 }];
  paragraphsOf(story).forEach((paragraph) => {
    let quoted = false; // A character can say several sentences in a row
    sentencesOf(paragraph).forEach((text) => {
      const spoken = quoted || /^\s*["“]/.test(text);
      for (const character of text) {
        if (character === '"') quoted = !quoted;
        else if (character === '“') quoted = true;
        else if (character === '”') quoted = false;
      }
      parts.push(deliver(text, story.tone, spoken));
    });
    parts[parts.length - 1].pause = 700;
  });
  const last = parts[parts.length - 1];
  last.rate = Math.max(0.75, last.rate - 0.1); // Slow down for the ending
  return parts;
};

// The same for Azure. Its voices act by themselves, so they only need a hint of the changes.
export const recordingOf = (story) =>
  performanceOf(story).map((part) => ({
    ...part,
    rate: Number((1 + (part.rate - PLAIN.rate) / 2).toFixed(2)),
    pitch: Number((1 + (part.pitch - PLAIN.pitch) / 3).toFixed(2)),
  }));
