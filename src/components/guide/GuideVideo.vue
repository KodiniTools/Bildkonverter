<template>
  <figure class="guide-video">
    <div class="video-frame">
      <iframe
        v-if="playing"
        ref="player"
        :src="embedUrl"
        :title="title"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
        v-bind="isolationAttrs"
      ></iframe>
      <a
        v-else
        class="video-poster"
        :href="watchUrl"
        target="_blank"
        rel="noopener"
        :aria-label="`${playLabel}: ${title}`"
        @click="play"
      >
        <img
          :src="`${posterBase}.webp`"
          :srcset="`${posterBase}-640.webp 640w, ${posterBase}.webp 1280w`"
          sizes="(max-width: 900px) 100vw, 860px"
          width="1280"
          height="720"
          alt=""
          loading="lazy"
          decoding="async"
        />
        <span class="btn-hero-primary video-play">{{ playLabel }}</span>
      </a>
    </div>
    <figcaption class="video-caption">
      <span>{{ $t('guide.video.privacy') }}</span>
      <a :href="watchUrl" target="_blank" rel="noopener">{{ $t('guide.video.watchOnYoutube') }}</a>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
/**
 * YouTube-Video als Klick-Vorschau: Das Vorschaubild liegt auf dem eigenen Server,
 * erst der Klick lädt den Player von youtube-nocookie.com.
 *
 * Der Server liefert die App mit COEP `require-corp` aus. Fremde iframes sperrt der
 * Browser dann, ausser sie tragen `credentialless`. Browser ohne dieses Attribut
 * öffnen das Video stattdessen auf YouTube, statt einen leeren Rahmen zu zeigen.
 */
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  videoId: string;
  title: string;
  /** Vorschaubild in public/ ohne Endung; dazu gehört eine 640 px breite Fassung `-640`. */
  poster: string;
}>();

const { t } = useI18n();

const isolated = window.crossOriginIsolated === true;
const canEmbed = !isolated || 'credentialless' in HTMLIFrameElement.prototype;
const isolationAttrs = isolated ? { credentialless: '' } : {};

const playing = ref(false);
const player = ref<HTMLIFrameElement | null>(null);

const posterBase = computed(() => `${import.meta.env.BASE_URL}${props.poster}`);
const watchUrl = computed(() => `https://youtu.be/${props.videoId}`);
const embedUrl = computed(
  () => `https://www.youtube-nocookie.com/embed/${props.videoId}?autoplay=1&rel=0`
);
const playLabel = computed(() =>
  canEmbed ? t('guide.video.play') : t('guide.video.watchOnYoutube')
);

async function play(event: MouseEvent) {
  // Strg/Cmd/Umschalt + Klick öffnet wie gewohnt den Link zu YouTube
  if (!canEmbed || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  playing.value = true;
  await nextTick();
  player.value?.focus();
}
</script>

<style lang="scss" scoped>
.guide-video {
  max-width: 860px;
  margin: 0 auto;
}

.video-frame {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--ds-surface-2);
  border: var(--ds-border-width) solid var(--ds-border-strong);
  border-radius: var(--ds-radius-lg);

  iframe,
  .video-poster,
  img {
    display: block;
    width: 100%;
    height: 100%;
  }

  iframe {
    border: 0;
  }

  img {
    object-fit: cover;
  }
}

.video-poster:focus-visible {
  outline-offset: calc(-1 * var(--ds-space-1));
}

.video-play {
  position: absolute;
  top: 50%;
  left: 50%;
  display: inline-flex;
  align-items: center;
  height: var(--ds-control-lg);
  padding: 0 var(--ds-space-6);
  font-size: var(--ds-text-lg);
  line-height: 1;
  white-space: nowrap;
  transform: translate(-50%, -50%);

  @media (max-width: 600px) {
    height: var(--ds-control-md);
    padding: 0 var(--ds-space-3);
    font-size: var(--ds-text-md);
  }
}

.video-caption {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--ds-space-2) var(--ds-space-6);
  margin-top: var(--ds-space-4);
  color: var(--ds-text-2);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading);

  a {
    color: var(--ds-text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}
</style>
