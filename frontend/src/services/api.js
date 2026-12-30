import axios from 'axios';
import { getSession, setSession } from '../lib/session';

const api = axios.create({
  baseURL: window.ENV?.API_BASE_URL || import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = getSession()?.token;
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, (error) => {
  // The pass has expired. A wrong password is also a 401, but must not end the session.
  if (error.response?.status === 401 && !error.config.url.startsWith('/v1/auth/')) setSession(null);
  return Promise.reject(error);
});

// Writing a story, reading a picture or recording audio can take a while
const SLOW = { timeout: 125000 };

// Log in or sign up, then bring along the stories from the free trial
const enter = async (path, details) => {
  const guestToken = getSession()?.token;
  const { access_token: token, user } = (await api.post(path, details)).data;
  await api.post('/v1/story/claim', { guest_token: guestToken }, { headers: { Authorization: `Bearer ${token}` } })
    .catch(() => api.post('/v1/story/claim', {}, { headers: { Authorization: `Bearer ${token}` } }))
    .catch(() => {}); // Being logged in matters more than moving the trial stories
  setSession({ token, user });
};

export const authAPI = {
  login: (details) => enter('/v1/auth/login', details),
  register: (details) => enter('/v1/auth/register', details),
  ensureSession: async () => {
    if (getSession()) return;
    const { access_token: token } = (await api.post('/v1/auth/guest')).data;
    setSession({ token });
  },
};

export const storyAPI = {
  usage: async () => (await api.get('/v1/story/usage')).data,
  list: async () => (await api.get('/v1/story/stories', { params: { limit: 200 } })).data,
  create: async (story) => (await api.post('/v1/story/create', story, SLOW)).data,
  remove: (id) => api.delete(`/v1/story/stories/${encodeURIComponent(id)}`),
};

export const ttsAPI = {
  voices: async (language) => (await api.get('/v1/voices/presets', { params: { language } })).data,
  generate: async (request) => (await api.post('/v1/tts/generate', request, SLOW)).data,
};

// The AI only needs a small picture, and hosts such as Vercel refuse uploads over 4.5 MB
const shrink = async (file) => {
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = 'white'; // Behind transparent pictures
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'picture.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // A format this browser cannot open; the server may still manage
  }
};

export const visionAPI = {
  upload: async (file) => {
    const form = new FormData();
    form.append('file', await shrink(file));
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
