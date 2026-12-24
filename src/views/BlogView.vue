<template>
  <div class="blog-view">
    <section class="blog-intro">
      <router-link to="/" class="back-link">
        <AppIcon name="home" :size="16" />
        {{ $t('blog.backHome') }}
      </router-link>
      <h1>{{ $t('blog.title') }}</h1>
      <p class="subtitle">{{ $t('blog.subtitle') }}</p>
    </section>

    <section class="blog-posts" aria-labelledby="blog-posts-title">
      <h2 id="blog-posts-title">{{ $t('blog.postsTitle') }}</h2>
      <ul class="post-grid">
        <li v-for="post in posts" :key="post.url" class="post-card">
          <img
            :src="post.image"
            alt=""
            class="post-card__image"
            width="640"
            height="360"
            loading="lazy"
          />
          <div class="post-card__body">
            <p class="post-card__meta">
              <AppIcon name="calendar" :size="14" />
              <time :datetime="post.published">{{ post.date }}</time>
              <span aria-hidden="true">·</span>
              <AppIcon name="clock" :size="14" />
              {{ $t('blog.minutes', { count: post.minutes }) }}
            </p>
            <h3>
              {{ post.title }}
              <span v-if="post.video" class="post-card__video">
                <AppIcon name="play" :size="10" />
                {{ $t('blog.videoTutorial') }}
              </span>
            </h3>
            <p class="post-card__text">{{ post.description }}</p>
            <a :href="post.url" target="_blank" rel="noopener" class="post-card__link">
              {{ $t('blog.readPost') }}
              <AppIcon name="arrow-right" :size="16" />
              <span class="sr-only">{{ $t('blog.newTab') }}</span>
            </a>
          </div>
        </li>
      </ul>
      <a :href="indexUrl" target="_blank" rel="noopener" class="all-posts">
        {{ $t('blog.allPosts') }}
        <AppIcon name="arrow-right" :size="16" />
        <span class="sr-only">{{ $t('blog.newTab') }}</span>
      </a>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/ui/AppIcon.vue';
import { BILDKONVERTER_POSTS, BLOG_INDEX, blogUrl } from '@/lib/blog/bildkonverterPosts';

const { locale } = useI18n();
const lang = computed(() => (locale.value === 'en' ? 'en' : 'de'));

/** Beiträge in der aktiven Sprache, neueste zuerst. */
const posts = computed(() =>
  [...BILDKONVERTER_POSTS]
    .sort((a, b) => b.published.localeCompare(a.published))
    .map((post) => {
      const texts = post[lang.value];
      return {
        url: blogUrl(texts.path),
        image: blogUrl(texts.image),
        title: texts.title,
        description: texts.description,
        minutes: post.minutes,
        video: post.video,
        published: post.published,
        date: new Date(`${post.published}T12:00:00`).toLocaleDateString(
          lang.value === 'en' ? 'en-GB' : 'de-DE',
          { day: 'numeric', month: 'long', year: 'numeric' }
        ),
      };
    })
);

const indexUrl = computed(() => BLOG_INDEX[lang.value]);
</script>

<style lang="scss" scoped>
// Aufbau der Blog-Seite; Farben, Rahmen und Flächen kommen aus dem Konsolen-Look
// (src/styles/kodini-console-subpages-stage7.css).
.blog-intro {
  text-align: center;

  h1 {
    margin: var(--ds-space-4) 0 var(--ds-space-3);
    font-size: var(--ds-text-3xl);
    font-weight: var(--ds-weight-bold);
    line-height: var(--ds-leading-tight);
    letter-spacing: var(--ds-tracking-tight);
  }

  .subtitle {
    margin: 0 auto;
    font-size: var(--ds-text-lg);
    line-height: var(--ds-leading);
  }
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
  min-height: 36px;
  padding: 0 var(--ds-space-4);
  font-size: var(--ds-text-sm);
  text-decoration: none;
}

.blog-posts {
  padding: var(--ds-space-8) var(--ds-space-6);

  h2 {
    margin: 0 0 var(--ds-space-6);
    text-align: center;
    font-size: var(--ds-text-xl);
    font-weight: var(--ds-weight-bold);
  }
}

.post-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: var(--ds-space-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.post-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--ds-radius-lg);

  &__image {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 9;
    object-fit: cover;
  }

  &__body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--ds-space-3);
    padding: var(--ds-space-5);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ds-space-2);
    margin: 0;
    font-size: var(--ds-text-sm);
    font-variant-numeric: tabular-nums;
  }

  h3 {
    margin: 0;
    font-size: var(--ds-text-lg);
    font-weight: var(--ds-weight-bold);
    line-height: var(--ds-leading-tight);
  }

  // Kennzeichnung „Video-Tutorial“ wie in der Blog-Übersicht auf kodinitools.com
  &__video {
    display: inline-flex;
    align-items: center;
    gap: var(--ds-space-1);
    margin-inline-start: var(--ds-space-1);
    padding: 1px var(--ds-space-2);
    border: 1px solid currentColor;
    border-radius: var(--ds-radius-full);
    color: var(--eq-console-gold);
    font-size: var(--ds-text-xs);
    font-weight: var(--ds-weight-semibold, 600);
    line-height: 1.6;
    vertical-align: middle;
    white-space: nowrap;
  }

  &__text {
    flex: 1;
    margin: 0;
    line-height: var(--ds-leading);
  }

  &__link {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: var(--ds-space-2);
    min-height: 40px;
    padding: 0 var(--ds-space-5);
    text-decoration: none;
  }
}

.all-posts {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
  margin-top: var(--ds-space-6);
  font-weight: var(--ds-weight-medium);
}

@media (max-width: 560px) {
  .blog-posts {
    padding: var(--ds-space-6) var(--ds-space-3);
  }
}
</style>
