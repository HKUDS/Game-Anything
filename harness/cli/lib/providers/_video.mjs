import { generateVideo, videoProviders } from '../video-gen.mjs';

export function videoProvider(id, min, max) {
  const { env, termsUrl } = videoProviders({}).find((row) => row.id === id);
  return {
    id, env, termsUrl, mp4Only: true, media: 'video', inputs: ['prompt', 'image'],
    configured: (vars) => videoProviders(vars).find((row) => row.id === id).ready,
    params: {
      seconds: { type: 'integer', min, max, default: 5, help: 'clip duration in seconds' },
      model: { type: 'string', help: 'optional model ID for this provider' },
    },
    async generate({ prompt, params, reference, style, key, fetch, settings }) {
      const motion = prompt?.trim() || 'Subtle motion, fixed camera, preserve composition.';
      const direction = style?.prompt ? motion + '\nArt direction: ' + style.prompt : motion;
      const { body, provenance } = await generateVideo({
        provider: id, prompt: direction, image: reference?.file, ...params,
        env: { ...settings, [env]: key }, yes: true, fetchImpl: fetch,
      });
      return { body, prompt: direction, provenance, summary: id + ' MP4' };
    },
  };
}
