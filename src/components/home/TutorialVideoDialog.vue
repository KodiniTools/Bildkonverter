<template>
  <UiDialog :open="open" :title="$t('home.tutorial.title')" size="xl" @close="emit('close')">
    <p v-if="failed" class="tutorial-error" role="alert">
      {{ $t('home.tutorial.error') }}
      <a :href="TUTORIAL_VIDEO_URL" target="_blank" rel="noopener">
        {{ $t('home.tutorial.openDirect') }}
      </a>
    </p>
    <video
      v-else
      class="tutorial-video"
      :src="TUTORIAL_VIDEO_URL"
      :aria-label="$t('home.tutorial.title')"
      width="1920"
      height="1080"
      controls
      autoplay
      playsinline
      @error="failed = true"
    >
      <track
        kind="subtitles"
        srclang="en"
        label="English"
        :src="TUTORIAL_SUBTITLES_EN_URL"
        :default="locale === 'en'"
      />
    </video>
  </UiDialog>
</template>

<script setup lang="ts">
/**
 * Tutorial-Video vom eigenen Server im Dialog. Das Video wird erst beim Öffnen
 * geladen (ca. 195 MB, der Browser holt es stückweise) und stoppt beim Schließen,
 * weil UiDialog seinen Inhalt dann entfernt. Englische Untertitel sind auf der
 * englischen Seite gleich an, auf der deutschen lassen sie sich im Player zuschalten.
 */
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import UiDialog from '@/components/ui/UiDialog.vue';
import { TUTORIAL_SUBTITLES_EN_URL, TUTORIAL_VIDEO_URL } from '@/lib/tutorialVideo';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const { locale } = useI18n();
const failed = ref(false);

// Nach einem Ladefehler versucht das nächste Öffnen es erneut
watch(
  () => props.open,
  (open) => {
    if (open) failed.value = false;
  }
);
</script>

<style scoped>
.tutorial-video {
  display: block;
  width: 100%;
  height: auto;
  max-height: calc(100vh - 140px);
  border-radius: var(--ds-radius-md);
  background: #000;
}

.tutorial-error {
  margin: 0;
  color: var(--ds-text-2);
}

.tutorial-error a {
  color: var(--ds-text);
  text-decoration: underline;
}
</style>
