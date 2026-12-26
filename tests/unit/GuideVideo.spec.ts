import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GuideVideo from '@/components/guide/GuideVideo.vue';
import i18n from '@/i18n';

const PROPS = { videoId: 'abc123', title: 'Tutorial', poster: 'tutorial-bildkonverter-video' };
const mountVideo = () => mount(GuideVideo, { props: PROPS, global: { plugins: [i18n] } });

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLIFrameElement.prototype, 'credentialless');
});

describe('GuideVideo', () => {
  it('lädt vor dem Klick nichts von YouTube', () => {
    const wrapper = mountVideo();
    expect(wrapper.find('iframe').exists()).toBe(false);
    expect(wrapper.get('img').attributes('src')).not.toMatch(/youtu|ytimg/);
    expect(wrapper.get('.video-poster').attributes('href')).toBe('https://youtu.be/abc123');
  });

  it('ersetzt das Vorschaubild beim Klick durch den Player', async () => {
    const wrapper = mountVideo();
    await wrapper.get('.video-poster').trigger('click');
    const iframe = wrapper.get('iframe');
    expect(iframe.attributes('src')).toContain('https://www.youtube-nocookie.com/embed/abc123');
    expect(iframe.attributes('title')).toBe('Tutorial');
    expect(iframe.attributes('credentialless')).toBeUndefined();
  });

  it('Strg + Klick bleibt ein normaler Link', async () => {
    const wrapper = mountVideo();
    await wrapper.get('.video-poster').trigger('click', { ctrlKey: true });
    expect(wrapper.find('iframe').exists()).toBe(false);
  });

  it('setzt credentialless auf der isolierten Seite (COEP require-corp)', async () => {
    vi.stubGlobal('crossOriginIsolated', true);
    // Wie im Browser: Eigenschaft spiegelt das Attribut
    Object.defineProperty(HTMLIFrameElement.prototype, 'credentialless', {
      configurable: true,
      get(this: HTMLIFrameElement) {
        return this.hasAttribute('credentialless');
      },
      set(this: HTMLIFrameElement, on: boolean) {
        this.toggleAttribute('credentialless', on);
      },
    });
    const wrapper = mountVideo();
    await wrapper.get('.video-poster').trigger('click');
    expect(wrapper.get('iframe').attributes('credentialless')).toBe('');
  });

  it('öffnet YouTube, wenn der Browser den Player auf der isolierten Seite sperren würde', async () => {
    vi.stubGlobal('crossOriginIsolated', true);
    const wrapper = mountVideo();
    expect(wrapper.get('.video-play').text()).toBe(i18n.global.t('guide.video.watchOnYoutube'));
    await wrapper.get('.video-poster').trigger('click');
    expect(wrapper.find('iframe').exists()).toBe(false);
  });

  it('die Vorschaubilder der Anleitung liegen in public/', () => {
    const view = readFileSync(resolve(process.cwd(), 'src/views/GuideView.vue'), 'utf8');
    const poster = view.match(/poster="([^"]+)"/)?.[1];
    expect(poster).toBeTruthy();
    for (const suffix of ['', '-640']) {
      expect(existsSync(resolve(process.cwd(), `public/${poster}${suffix}.webp`))).toBe(true);
    }
  });
});
