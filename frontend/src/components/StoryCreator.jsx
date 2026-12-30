import { useEffect, useState } from 'react';
import { Image, PenLine, Plus, Users, Wand2, X } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';
import { authAPI, errorMessage, storyAPI, visionAPI } from '../services/api';
import { AUDIENCES, DRAFT, IDEAS, LANGUAGES, LENGTHS, TONES, capitalize, readSaved, save } from '../lib/story';

const MAX_IMAGE_MB = 10;

const EMPTY = {
  inputType: 'scenario',
  scenario: '',
  characters: [{ name: '', traits: '' }],
  setting: '',
  conflict: '',
  pictureNote: '',
  language: 'en',
  tone: 'cheerful',
  audience: 'kids',
  length: 500,
};

const START_WITH = [
  { value: 'scenario', icon: PenLine, label: 'An idea' },
  { value: 'image', icon: Image, label: 'A picture' },
  { value: 'characters', icon: Users, label: 'Characters' },
];

const StoryCreator = ({ onStoryCreated, usage, onUsageChange }) => {
  const [form, setForm] = useState(() => ({ ...EMPTY, ...readSaved(DRAFT, {}) }));
  const [image, setImage] = useState(null); // { file, preview }
  const [step, setStep] = useState(''); // What is happening now; empty when idle
  const [error, setError] = useState('');

  useEffect(() => save(DRAFT, form), [form]);
  useEffect(() => () => image && URL.revokeObjectURL(image.preview), [image]);

  const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const setCharacter = (index, field, value) =>
    set('characters', form.characters.map((c, i) => (i === index ? { ...c, [field]: value } : c)));

  const pickImage = (event) => {
    const file = event.target.files[0];
    event.target.value = ''; // Allows the same file to be picked again
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Choose a picture file, such as a JPG or PNG.');
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return setError(`Choose a picture smaller than ${MAX_IMAGE_MB} MB.`);
    setError('');
    setImage({ file, preview: URL.createObjectURL(file) });
  };

  const trialOver = Boolean(usage?.guest && usage.remaining === 0);

  const missing = () => {
    if (form.inputType === 'scenario' && !form.scenario.trim()) return 'Write your idea first, or pick one of the examples.';
    if (form.inputType === 'image' && !image) return 'Choose a picture first.';
    if (form.inputType === 'characters' && !form.characters.some((c) => c.name.trim())) return 'Name at least one character.';
    return '';
  };

  const buildInput = async () => {
    if (form.inputType === 'scenario') return { scenario: form.scenario.trim() };
    if (form.inputType === 'characters') {
      return {
        characters: form.characters.filter((c) => c.name.trim()),
        setting: form.setting.trim(),
        conflict: form.conflict.trim(),
      };
    }
    setStep('Looking at your picture…');
    const upload = await visionAPI.upload(image.file);
    const note = form.pictureNote.trim();
    if (!upload.description && !note) return null;
    return { user_description: note, image_description: upload.description, image_url: upload.image_url };
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = missing();
    setError(problem);
    if (problem) return;

    setStep('Writing your story…');
    try {
      await authAPI.ensureSession();
      const input = await buildInput();
      if (!input) {
        setError("We couldn't make out this picture. Describe it in a sentence, then try again.");
        return;
      }
      setStep('Writing your story…');
      const story = await storyAPI.create({
        input_type: form.inputType,
        input_data: input,
        language: form.language,
        tone: form.tone,
        target_audience: form.audience,
        length: form.length,
      });
      // Keep the language, tone, audience and length for next time
      setForm((prev) => ({
        ...EMPTY,
        inputType: prev.inputType,
        language: prev.language,
        tone: prev.tone,
        audience: prev.audience,
        length: prev.length,
      }));
      setImage(null);
      onStoryCreated(story);
    } catch (err) {
      setError(errorMessage(err));
      onUsageChange();
    } finally {
      setStep('');
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-3xl font-bold">New story</h1>
      {usage?.guest && !trialOver && (
        <p className="mb-6 text-gray-600">
          Free trial: {usage.remaining} of {usage.limit} stories left, no account needed.
        </p>
      )}
      {trialOver && (
        <div className="mb-6 rounded-lg border border-primary-300 bg-primary-50 p-5">
          <h2 className="mb-1 text-lg font-semibold">You&apos;ve used your free trial</h2>
          <p className="mb-4">Sign up for free to create more. The stories you made come with you.</p>
          <div className="flex flex-wrap gap-2">
            <a href="#/signup" className="btn-primary h-12 px-5">Sign up</a>
            <a href="#/login" className="btn-outline h-12 px-5">Log in</a>
          </div>
        </div>
      )}

      <fieldset disabled={Boolean(step)} className="space-y-6">
        <Choice legend="Start with" name="inputType" value={form.inputType} options={START_WITH}
          onChange={(value) => { set('inputType', value); setError(''); }} />

        {form.inputType === 'scenario' && (
          <div>
            <label htmlFor="scenario" className="form-label">What is the story about?</label>
            <textarea id="scenario" className="textarea" rows={4} maxLength={1000} lang={form.language}
              value={form.scenario} onChange={(e) => set('scenario', e.target.value)} />
            <p className="mb-2 mt-3 text-sm text-gray-600">Or try one of these:</p>
            <div className="flex flex-wrap gap-2">
              {IDEAS[form.language].map((idea) => (
                <button key={idea} type="button" lang={form.language} onClick={() => set('scenario', idea)}
                  className="btn-outline px-3 py-2.5 text-left">
                  {idea}
                </button>
              ))}
            </div>
          </div>
        )}

        {form.inputType === 'image' && (
          <div className="space-y-4">
            {image && <img src={image.preview} alt="Your chosen picture" className="max-h-72 rounded-lg" />}
            <div>
              <input id="picture" type="file" accept="image/*" className="peer sr-only" onChange={pickImage} />
              <label htmlFor="picture" className="btn-outline cursor-pointer px-4 py-3 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-600">
                <Image className="mr-2 h-5 w-5" aria-hidden="true" />
                {image ? 'Choose another picture' : 'Choose a picture'}
              </label>
              <span className="ml-3 text-sm text-gray-600">Up to {MAX_IMAGE_MB} MB</span>
            </div>
            <div>
              <label htmlFor="note" className="form-label">Anything to add? (optional)</label>
              <textarea id="note" className="textarea" rows={2} maxLength={500} placeholder="The dog is called Moti"
                value={form.pictureNote} onChange={(e) => set('pictureNote', e.target.value)} />
            </div>
          </div>
        )}

        {form.inputType === 'characters' && (
          <div className="space-y-4">
            <div>
              <p className="form-label">Who is in it?</p>
              {form.characters.map((character, index) => (
                <div key={index} className="mb-3 flex gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <input className="input" placeholder="Name, e.g. Maya" aria-label={`Character ${index + 1} name`}
                      value={character.name} onChange={(e) => setCharacter(index, 'name', e.target.value)} />
                    <input className="input" placeholder="What are they like?" aria-label={`Character ${index + 1} description`}
                      value={character.traits} onChange={(e) => setCharacter(index, 'traits', e.target.value)} />
                  </div>
                  {form.characters.length > 1 && (
                    <button type="button" className="btn-outline h-12 w-12" aria-label={`Remove character ${index + 1}`}
                      onClick={() => set('characters', form.characters.filter((_, i) => i !== index))}>
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {form.characters.length < 6 && (
                <button type="button" className="btn-outline px-4 py-3"
                  onClick={() => set('characters', [...form.characters, { name: '', traits: '' }])}>
                  <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                  Add character
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="setting" label="Where does it happen? (optional)" value={form.setting} onChange={(v) => set('setting', v)} />
              <Field id="conflict" label="What goes wrong? (optional)" value={form.conflict} onChange={(v) => set('conflict', v)} />
            </div>
          </div>
        )}

        <Choice legend="Language" name="language" value={form.language} onChange={(value) => set('language', value)}
          options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} />
        <Choice legend="Length" name="length" value={form.length} options={LENGTHS} onChange={(value) => set('length', value)} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select id="audience" label="For" value={form.audience} options={AUDIENCES} onChange={(v) => set('audience', v)} />
          <Select id="tone" label="Mood" value={form.tone} onChange={(v) => set('tone', v)}
            options={TONES.map((tone) => ({ value: tone, label: capitalize(tone) }))} />
        </div>
      </fieldset>

      {error && <p role="alert" className="alert mt-6">{error}</p>}

      <div className="mt-6 flex gap-3">
        <button type="submit" disabled={Boolean(step) || trialOver} className="btn-primary h-12 flex-1 text-base">
          {step ? <LoadingSpinner text={step} /> : (
            <>
              <Wand2 className="mr-2 h-5 w-5" aria-hidden="true" />
              Create story
            </>
          )}
        </button>
        <a href="#/" className="btn-outline h-12 px-5 text-base">{step ? 'Back to stories' : 'Cancel'}</a>
      </div>
      {step && <p className="mt-3 text-center text-sm text-gray-600">This can take up to a minute.</p>}
    </form>
  );
};

const Choice = ({ legend, name, value, options, onChange }) => (
  <fieldset>
    <legend className="form-label">{legend}</legend>
    <div className="grid grid-cols-3 gap-2">
      {options.map(({ value: option, label, hint, icon: Icon }) => (
        <label key={option}
          className="flex min-h-[3rem] cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-300 bg-white px-2 py-2 text-center has-[:checked]:border-primary-700 has-[:checked]:bg-primary-50 has-[:checked]:font-semibold has-[:checked]:text-primary-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600 has-[:focus-visible]:ring-offset-2">
          <input type="radio" className="sr-only" name={name} checked={value === option} onChange={() => onChange(option)} />
          {Icon && <Icon className="mb-1 h-5 w-5" aria-hidden="true" />}
          {label}
          {hint && <span className="text-sm font-normal text-gray-600">{hint}</span>}
        </label>
      ))}
    </div>
  </fieldset>
);

const Field = ({ id, label, value, onChange }) => (
  <div>
    <label htmlFor={id} className="form-label">{label}</label>
    <input id={id} className="input" maxLength={300} value={value} onChange={(e) => onChange(e.target.value)} />
  </div>
);

const Select = ({ id, label, value, options, onChange }) => (
  <div>
    <label htmlFor={id} className="form-label">{label}</label>
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>
);

export default StoryCreator;
