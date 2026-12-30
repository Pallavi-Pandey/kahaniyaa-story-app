export const LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-IN' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN' },
  { code: 'ta', name: 'தமிழ்', locale: 'ta-IN' },
];

export const TONES = ['cheerful', 'adventurous', 'mysterious', 'whimsical', 'educational', 'funny', 'heartwarming', 'exciting'];

export const AUDIENCES = [
  { value: 'toddlers', label: 'Toddlers' },
  { value: 'preschool', label: 'Preschoolers' },
  { value: 'kids', label: 'Kids' },
  { value: 'teens', label: 'Teens' },
  { value: 'adults', label: 'Adults' },
  { value: 'family', label: 'Whole family' },
];

export const LENGTHS = [
  { value: 200, label: 'Short', hint: '2 min' },
  { value: 500, label: 'Medium', hint: '4 min' },
  { value: 900, label: 'Long', hint: '7 min' },
];

export const IDEAS = {
  en: [
    'A small boat dreams of finding Rainbow Island',
    'A shy elephant enters a singing contest',
    'Two sisters find a door behind the mango tree',
  ],
  hi: [
    'एक छोटी लड़की को दादी के घर में जादुई किताब मिलती है',
    'एक शर्मीला हाथी गाने की प्रतियोगिता में जाता है',
    'आम के पेड़ के पीछे एक छुपा हुआ दरवाज़ा',
  ],
  ta: [
    'ஒரு சிறுவன் தோட்டத்தில் மந்திர மரத்தைக் கண்டுபிடிக்கிறான்',
    'கூச்ச சுபாவமுள்ள யானை பாட்டுப் போட்டியில் கலந்துகொள்கிறது',
    'மாமரத்தின் பின்னால் ஒரு ரகசியக் கதவு',
  ],
};

export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export const languageOf = (code) => LANGUAGES.find((l) => l.code === code) || { code, name: code, locale: code };

export const readingMinutes = (story) =>
  Math.max(1, Math.round(story.content.trim().split(/\s+/).length / 130));

export const paragraphsOf = (story) => story.content.split('\n').map((p) => p.trim()).filter(Boolean);

export const formatDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export const DRAFT = 'kahaniyaa.draft'; // Where the unfinished story is saved

// Storage can be blocked or full; the app works without it
export const readSaved = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do
  }
};
