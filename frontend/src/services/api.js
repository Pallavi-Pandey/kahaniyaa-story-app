import axios from 'axios';

const api = axios.create({
  baseURL: window.ENV?.API_BASE_URL || import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
});

// Writing a story, reading a picture or recording audio can take a while
const SLOW = { timeout: 125000 };

export const storyAPI = {
  list: async () => (await api.get('/v1/story/stories', { params: { limit: 200 } })).data,
  create: async (story) => (await api.post('/v1/story/create', story, SLOW)).data,
  remove: (id) => api.delete(`/v1/story/stories/${encodeURIComponent(id)}`),
};

export const ttsAPI = {
  voices: async (language) => (await api.get('/v1/voices/presets', { params: { language } })).data,
  generate: async (request) => (await api.post('/v1/tts/generate', request, SLOW)).data,
};

export const visionAPI = {
  upload: async (file) => {
    const form = new FormData();
    form.append('file', file);
    return (await api.post('/v1/stories/upload-image', form, SLOW)).data;
  },
};

export const getHealth = async () => (await api.get('/health')).data;

export const errorMessage = (error) => {
  const detail = error.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (error.code === 'ECONNABORTED') return 'This is taking too long. Please try again.';
  if (error.request && (!error.response || error.response.status >= 500)) {
    return "We can't reach the story server. Check that it is running, then try again.";
  }
  return 'Something went wrong. Please try again.';
};
