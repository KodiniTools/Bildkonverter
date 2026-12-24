// @vitest-environment node
/**
 * Blog-Seite (/blog): Beiträge zum Bildkonverter aus dem KodiniTools-Blog,
 * Menüpunkt „Blog“ führt auf diese Seite, Rückweg zur Startseite.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BILDKONVERTER_POSTS, BLOG_INDEX, blogUrl } from '@/lib/blog/bildkonverterPosts';
import de from '@/i18n/de';
import en from '@/i18n/en';
import { routeSeo } from '@/seo/pages';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('Blog-Beiträge zum Bildkonverter', () => {
  it('jeder Beitrag hat DE- und EN-Artikel unter kodinitools.com/blog bzw. /en/blog', () => {
    expect(BILDKONVERTER_POSTS.length).toBeGreaterThanOrEqual(3);
    for (const post of BILDKONVERTER_POSTS) {
      expect(post.published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(post.minutes).toBeGreaterThan(0);
      expect(post.de.path).toMatch(/^\/blog\/[a-z0-9-]+\/$/);
      expect(post.en.path).toMatch(/^\/en\/blog\/[a-z0-9-]+\/$/);
      expect(blogUrl(post.de.path)).toMatch(/^https:\/\/kodinitools\.com\/blog\//);
      for (const texts of [post.de, post.en]) {
        expect(texts.title.length).toBeGreaterThan(5);
        expect(texts.description.length).toBeGreaterThan(20);
      }
    }
    expect(BLOG_INDEX).toEqual({
      de: 'https://kodinitools.com/blog/',
      en: 'https://kodinitools.com/en/blog/',
    });
  });

  it('TIFF-Beitrag behauptet keine Umwandlung im Browser (TIFF läuft über den Server)', () => {
    const tiff = BILDKONVERTER_POSTS.find((p) => p.de.path.includes('tiff'));
    expect(tiff?.de.description).toMatch(/Server/);
    expect(tiff?.en.description).toMatch(/server/);
    expect(`${tiff?.de.description} ${tiff?.en.description}`).not.toMatch(/Browser|browser/);
  });
});

describe('Blog-Seite: Kennzeichnung „Video-Tutorial“', () => {
  it('nur Beiträge mit eingebettetem YouTube-Video sind markiert (Stand Kodinitools-Home)', () => {
    const videos = BILDKONVERTER_POSTS.filter((p) => p.video).map((p) => p.de.path);
    expect(videos).toEqual(['/blog/bildformat-waehlen/']);
  });

  it('Karte zeigt die Kennzeichnung in beiden Sprachen wie die Blog-Übersicht', () => {
    const view = read('src/views/BlogView.vue');
    expect(view).toMatch(/<span v-if="post\.video" class="post-card__video">/);
    expect(view).toContain("$t('blog.videoTutorial')");
    expect(de.blog.videoTutorial).toBe('Video-Tutorial');
    expect(en.blog.videoTutorial).toBe('Video tutorial');
  });
});

describe('Blog-Seite: Einbindung', () => {
  it('Menüpunkt „Blog“ führt auf die eigene Seite /blog', () => {
    const header = read('src/components/layout/AppHeader.vue');
    expect(header).toContain("{ path: '/blog', label: 'nav.blog' }");
    expect(header).not.toContain('kodinitools.com/blog/jpg-zu-webp-konvertieren');
    expect(read('src/router/index.ts')).toMatch(/path: '\/blog',\s+name: 'blog'/);
    expect(routeSeo.blog.path).toBe('/blog');
  });

  it('hat einen Link „Zurück zur Startseite“ in beiden Sprachen', () => {
    const view = read('src/views/BlogView.vue');
    expect(view).toMatch(/<router-link to="\/" class="back-link">/);
    expect(de.blog.backHome).toBe('Zurück zur Startseite');
    expect(en.blog.backHome).toBe('Back to the home page');
  });
});
