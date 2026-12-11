import { openAsBlob } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

export async function shareOnNetlify(archive) {
  const token = process.env.NETLIFY_AUTH_TOKEN?.trim();
  const site = process.env.NETLIFY_SITE_ID?.trim();
  if (!token || !site) {
    throw new Error('Set NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID to share through Netlify');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(site)) throw new Error('NETLIFY_SITE_ID must be the Netlify project ID');

  const signal = AbortSignal.timeout(120_000);
  async function request(route, body) {
    const headers = { Authorization: `Bearer ${token}` };
    if (body) headers['Content-Type'] = 'application/zip';
    const response = await fetch(`https://api.netlify.com/api/v1/${route}`, {
      method: body ? 'POST' : 'GET', headers, body, redirect: 'error', signal,
    }).catch(() => {
      throw new Error(signal.aborted ? 'Timed out waiting for Netlify' : 'Could not reach the Netlify deploy API');
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Netlify deploy API returned HTTP ${response.status}`);
    }
    return response.json().catch(() => { throw new Error('Netlify returned an invalid deploy response'); });
  }

  const deploys = `sites/${site}/deploys`;
  let deploy = await request(`${deploys}?draft=true`, await openAsBlob(archive));
  const id = deploy?.id;
  if (typeof id !== 'string' || !/^[a-z0-9-]+$/i.test(id)) throw new Error('Netlify did not return a deploy ID');
  // Only print the URL once the draft is live.
  try {
    while (deploy?.state !== 'ready') {
      if (deploy?.state === 'error') throw new Error(`Netlify deploy ${id} failed. See the deploy log in Netlify`);
      await delay(2000, undefined, { signal });
      deploy = await request(`${deploys}/${id}`);
    }
  } catch (error) {
    if (signal.aborted) throw new Error(`Timed out waiting for Netlify deploy ${id}. Check its status in Netlify`);
    throw error;
  }

  const url = URL.canParse(deploy.deploy_ssl_url) && new URL(deploy.deploy_ssl_url);
  if (!deploy.draft || url?.protocol !== 'https:' || url.username || url.password || url.port ||
      !url.hostname.startsWith(`${id}--`) || !url.hostname.endsWith('.netlify.app')) {
    throw new Error(`Netlify deploy ${id} did not return a draft HTTPS link`);
  }
  return url.href;
}
