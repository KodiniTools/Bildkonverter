<template>
  <div class="home-view">
    <section class="hero-section">
      <div class="hero-content">
        <h1 class="animate-title">
          <span class="hero-title-lead">{{ heroTitle.lead }}</span>
          <template v-if="heroTitle.brand">
            {{ ' ' }}<span class="hero-title-brand">{{ heroTitle.brand }}</span>
          </template>
        </h1>
        <p class="hero-subtitle animate-subtitle">{{ $t('home.subtitle') }}</p>

        <div class="action-buttons animate-button">
          <router-link to="/editor" class="btn btn-primary btn-large btn-glow">
            <AppIcon name="edit" />
            {{ $t('home.startEditing') }}
          </router-link>
        </div>

        <dl class="hero-facts animate-subtitle" :aria-label="$t('home.facts.label')">
          <div v-for="fact in facts" :key="fact" class="hero-fact">
            <dt>{{ $t(`home.facts.${fact}.label`) }}</dt>
            <dd>{{ $t(`home.facts.${fact}.value`) }}</dd>
          </div>
        </dl>
      </div>

      <div class="hero-image animate-image">
        <img
          :src="heroImage"
          :alt="$t('home.heroAlt')"
          class="hero-img floating"
          width="1120"
          height="630"
          fetchpriority="high"
        />
      </div>
    </section>

    <section class="features-section">
      <h2 class="animate-section-title">{{ $t('home.features.title') }}</h2>
      <p class="section-intro">{{ $t('home.features.intro') }}</p>

      <div class="features-grid">
        <div
          v-for="(feature, index) in features"
          :key="feature.key"
          class="feature-card"
          :style="{ '--card-index': index }"
        >
          <div class="feature-icon">
            <AppIcon :name="feature.icon" :size="20" />
          </div>
          <h3>{{ $t(`home.features.${feature.key}.title`) }}</h3>
          <p>{{ $t(`home.features.${feature.key}.description`) }}</p>
        </div>
      </div>
    </section>

    <!-- Anleitung in drei Schritten -->
    <section class="steps-section">
      <h2>{{ $t('home.steps.title') }}</h2>
      <ol class="steps-list">
        <li v-for="(step, index) in steps" :key="step" class="step-card">
          <span class="step-number" aria-hidden="true">{{ index + 1 }}</span>
          <div>
            <h3>{{ $t(`home.steps.${step}.title`) }}</h3>
            <p>{{ $t(`home.steps.${step}.text`) }}</p>
          </div>
        </li>
      </ol>
    </section>

    <!-- Beliebte Konvertierungen (SEO Long-Tail Keywords) -->
    <section class="conversions-section">
      <h2>{{ $t('home.conversions.title') }}</h2>
      <p class="conversions-subtitle">{{ $t('home.conversions.subtitle') }}</p>

      <div class="conversions-grid">
        <router-link
          v-for="conv in popularConversions"
          :key="conv.pair"
          :to="{ name: 'format-conversion', params: { pair: conv.pair } }"
          class="conversion-card"
        >
          <span class="format-badge source">{{ conv.from }}</span>
          <AppIcon name="arrow-right" class="conversion-arrow" />
          <span class="format-badge target">{{ conv.to }}</span>
        </router-link>
      </div>

      <div class="batch-link-wrapper">
        <router-link to="/batch" class="batch-link">
          <AppIcon name="images" />
          {{ $t('home.batchLink') }}
          <AppIcon name="arrow-right" />
        </router-link>
        <router-link :to="{ name: 'format-advisor' }" class="batch-link">
          <AppIcon name="lightbulb" />
          {{ $t('advisor.homeLink') }}
          <AppIcon name="arrow-right" />
        </router-link>
        <router-link :to="{ name: 'pdf-to-image' }" class="batch-link">
          <AppIcon name="file-image" />
          {{ $t('pdf.homeLink') }}
          <AppIcon name="arrow-right" />
        </router-link>
      </div>
    </section>

    <!-- Häufige Fragen (sichtbar; FAQPage-Daten in index.html spiegeln diese Texte) -->
    <section class="faq-section">
      <h2>{{ $t('home.faq.title') }}</h2>
      <div class="faq-list">
        <div v-for="item in faqItems" :key="item" class="faq-item">
          <h3>{{ $t(`home.faq.${item}.question`) }}</h3>
          <p>{{ $t(`home.faq.${item}.answer`) }}</p>
        </div>
      </div>
    </section>

    <!-- Weitere Tools von KodiniTools -->
    <section class="more-tools-section">
      <h2>{{ $t('home.moreTools.title') }}</h2>
      <p class="more-tools-subtitle">{{ $t('home.moreTools.subtitle') }}</p>

      <div class="tools-grid">
        <a
          v-for="tool in moreTools"
          :key="tool.key"
          :href="tool.href"
          class="tool-card"
          target="_blank"
          rel="noopener"
        >
          <div class="tool-icon">
            <AppIcon :name="tool.icon" :size="20" />
          </div>
          <h3>{{ $t(`home.moreTools.${tool.key}.title`) }}</h3>
          <p>{{ $t(`home.moreTools.${tool.key}.description`) }}</p>
          <span class="tool-cta">{{ $t('home.moreTools.cta') }} &rarr;</span>
        </a>
      </div>
    </section>

    <!-- Abschluss mit zweitem Startlink -->
    <section class="closing-section">
      <h2>{{ $t('home.closing.title') }}</h2>
      <p>{{ $t('home.closing.text') }}</p>
      <div class="action-buttons action-buttons--center">
        <router-link to="/editor" class="btn btn-primary btn-large">
          <AppIcon name="edit" />
          {{ $t('home.startEditing') }}
        </router-link>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppIcon from '@/components/ui/AppIcon.vue';
import { splitHeroTitle } from '@/utils/heroTitle';
import { formatConversions, type FormatConversion } from '@/router';

const { t } = useI18n();

// Hauptüberschrift zweifarbig: Text bis einschliesslich Gedankenstrich (Gold),
// danach der Produktname (Blau). Ohne Gedankenstrich bleibt alles im ersten Teil.
const heroTitle = computed(() => splitHeroTitle(t('home.title')));

// Hero-Bild liegt in public/ und wird daher über BASE_URL (/bildkonverter/) adressiert
const heroImage = `${import.meta.env.BASE_URL}landingpage-bildkonverter-bild.webp`;

// Funktionskarten (Texte unter home.features.<key>)
const features = [
  { key: 'convert', icon: 'fas fa-file-image' },
  { key: 'removeBg', icon: 'eraser' },
  { key: 'crop', icon: 'fas fa-crop' },
  { key: 'text', icon: 'font' },
  { key: 'compress', icon: 'fas fa-compress' },
  { key: 'privacy', icon: 'fas fa-shield-alt' },
];

// Faktenzeile unter dem Startbutton (Texte unter home.facts.<key>)
const facts = ['processing', 'formats', 'access'];

// Anleitung (Texte unter home.steps.<key>), in Bedienreihenfolge
const steps = ['open', 'adjust', 'save'];

// Häufige Fragen (Texte unter home.faq.<key>)
const faqItems = ['where', 'removeBg', 'webp', 'transparency', 'free'];

// Beliebte Konvertierungs-Paare (Long-Tail SEO), in Anzeige-Reihenfolge;
// Bezeichnungen kommen aus der zentralen Liste im Router
const popularPairs = [
  'png-zu-webp',
  'jpg-zu-webp',
  'webp-zu-jpg',
  'tiff-zu-jpg',
  'svg-zu-png',
  'jpg-zu-pdf',
  'jpg-zu-png',
  'png-zu-jpg',
  'webp-zu-png',
  'bmp-zu-webp',
];
const popularConversions = popularPairs
  .map((pair) => formatConversions.find((f) => f.pair === pair))
  .filter((conv): conv is FormatConversion => Boolean(conv));

// Weitere KodiniTools (Texte unter home.moreTools.<key>)
const moreTools = [
  {
    key: 'batchEditor',
    href: 'https://kodinitools.com/bilderseriebearbeiten/',
    icon: 'fas fa-layer-group',
  },
  { key: 'collageMaker', href: 'https://kodinitools.com/collagemaker/', icon: 'fas fa-th-large' },
  {
    key: 'colorExtractor',
    href: 'https://kodinitools.com/kodini-color-extractor/',
    icon: 'fas fa-palette',
  },
];
</script>

<style lang="scss" scoped>
// Startseite wie die Landing-Page des Collage Makers: flache Sektionen auf
// surface-0, Karten surface-1 mit 1-px-Rahmen (Hover nur border-strong),
// Hero max. 32 px, section-title 20 px, eine Goldfläche (Haupt-CTA).

.home-view {
  min-height: 100vh;
  background: var(--ds-surface-0);
}

.hero-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--ds-space-12);
  align-items: center;
  padding: var(--ds-space-16) var(--ds-space-16) var(--ds-space-12);
  max-width: 1400px;
  margin: 0 auto;

  @media (max-width: 1024px) {
    padding: var(--ds-space-12) var(--ds-space-12) var(--ds-space-10);
  }

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
    gap: var(--ds-space-8);
    padding: var(--ds-space-10) var(--ds-space-4) var(--ds-space-8);
    text-align: center;
  }
}

.hero-content {
  h1 {
    font-size: var(--ds-text-3xl);
    font-weight: var(--ds-weight-bold);
    line-height: var(--ds-leading-tight);
    letter-spacing: var(--ds-tracking-tight);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-4);

    @media (max-width: 768px) {
      font-size: var(--ds-text-2xl);
    }
  }

  .hero-subtitle {
    font-size: var(--ds-text-lg);
    line-height: var(--ds-leading);
    color: var(--ds-text-2);
    margin-bottom: var(--ds-space-8);
  }
}

// Eingang: nur Einblenden + 8 px
.animate-title,
.animate-subtitle,
.animate-button,
.animate-image,
.animate-section-title {
  animation: homeFadeIn var(--ds-duration-slow) var(--ds-ease) backwards;
}

@keyframes homeFadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.action-buttons {
  display: flex;
  gap: var(--ds-space-4);

  @media (max-width: 768px) {
    flex-direction: column;
    align-items: stretch;
  }
}

// Haupt-CTA = einzige Goldfläche (Stil aus .btn-primary .btn-large global)

.hero-image {
  display: flex;
  align-items: center;
  justify-content: center;

  @media (max-width: 768px) {
    display: none;
  }
}

.hero-img {
  width: 100%;
  max-width: 500px;
  height: auto;
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
  object-fit: cover;
}

// Faktenzeile unter dem Startbutton
.hero-facts {
  display: grid;
  gap: var(--ds-space-2);
  margin: var(--ds-space-6) 0 0;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading);
  text-align: start;
}

.hero-fact {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--ds-space-2);

  dt {
    font-weight: var(--ds-weight-semibold);
    color: var(--ds-text);

    &::after {
      content: ':';
    }
  }

  dd {
    margin: 0;
    color: var(--ds-text-2);
  }
}

// Sektionen
.features-section,
.steps-section,
.conversions-section,
.faq-section,
.more-tools-section,
.closing-section {
  padding: var(--ds-space-12) var(--ds-space-16);
  border-top: var(--ds-border-width) solid var(--ds-border);

  @media (max-width: 1024px) {
    padding: var(--ds-space-10) var(--ds-space-12);
  }

  @media (max-width: 768px) {
    padding: var(--ds-space-10) var(--ds-space-4);
  }

  h2 {
    text-align: center;
    font-size: var(--ds-text-xl);
    font-weight: var(--ds-weight-bold);
    line-height: var(--ds-leading-tight);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-4);
  }
}

.features-section h2 {
  margin-bottom: var(--ds-space-8);
}

.section-intro,
.conversions-subtitle,
.more-tools-subtitle,
.closing-section p {
  text-align: center;
  font-size: var(--ds-text-lg);
  color: var(--ds-text-2);
  max-width: 640px;
  margin: 0 auto var(--ds-space-8);
}

// Feature-Karten
.features-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: var(--ds-space-6);
  max-width: 1200px;
  margin: 0 auto;

  @media (max-width: 768px) {
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: var(--ds-space-4);
  }

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
}

.feature-card {
  padding: var(--ds-space-6);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
  transition: border-color var(--ds-duration) var(--ds-ease);
  animation: homeFadeIn var(--ds-duration-slow) var(--ds-ease) backwards;
  animation-delay: calc(var(--card-index, 0) * 50ms);

  @media (max-width: 768px) {
    padding: var(--ds-space-5);
  }

  &:hover {
    border-color: var(--ds-border-strong);
  }

  .feature-icon {
    width: var(--ds-control-lg);
    height: var(--ds-control-lg);
    background: var(--ds-surface-2);
    color: var(--ds-text-2);
    border-radius: var(--ds-radius-md);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: var(--ds-space-4);
  }

  h3 {
    font-size: var(--ds-text-lg);
    font-weight: var(--ds-weight-semibold);
    line-height: var(--ds-leading);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-2);
  }

  p {
    font-size: var(--ds-text-md);
    color: var(--ds-text-2);
    line-height: var(--ds-leading);
    margin: 0;
  }
}

// Drei Schritte
.steps-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--ds-space-6);
  max-width: 1200px;
  margin: 0 auto;
  padding: 0;
  list-style: none;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ds-space-4);
  }
}

.step-card {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-4);
  padding: var(--ds-space-6);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);

  @media (max-width: 768px) {
    padding: var(--ds-space-5);
  }

  .step-number {
    flex-shrink: 0;
    width: var(--ds-control-lg);
    height: var(--ds-control-lg);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ds-surface-2);
    color: var(--ds-text);
    font-weight: var(--ds-weight-semibold);
    border-radius: var(--ds-radius-full);
  }

  h3 {
    font-size: var(--ds-text-lg);
    font-weight: var(--ds-weight-semibold);
    line-height: var(--ds-leading);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-2);
  }

  p {
    font-size: var(--ds-text-md);
    color: var(--ds-text-2);
    line-height: var(--ds-leading);
    margin: 0;
  }
}

// Häufige Fragen
.faq-list {
  display: grid;
  gap: var(--ds-space-4);
  max-width: 860px;
  margin: 0 auto;
}

.faq-item {
  padding: var(--ds-space-5) var(--ds-space-6);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);

  h3 {
    font-size: var(--ds-text-lg);
    font-weight: var(--ds-weight-semibold);
    line-height: var(--ds-leading);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-2);
  }

  p {
    font-size: var(--ds-text-md);
    color: var(--ds-text-2);
    line-height: var(--ds-leading);
    margin: 0;
  }
}

// Abschluss
.closing-section {
  text-align: center;
}

.action-buttons--center {
  justify-content: center;
}

// Beliebte Konvertierungen
.conversions-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--ds-space-3);
  max-width: 900px;
  margin: 0 auto;
}

.conversion-card {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-3) var(--ds-space-4);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  text-decoration: none;
  color: var(--ds-text);
  transition:
    background-color var(--ds-duration) var(--ds-ease),
    border-color var(--ds-duration) var(--ds-ease);

  &:hover {
    border-color: var(--ds-border-strong);
    background: var(--ds-surface-2);
    color: var(--ds-text);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-focus-ring);
  }

  .app-icon {
    color: var(--ds-text-3);
  }
}

.batch-link-wrapper {
  text-align: center;
  margin-top: var(--ds-space-6);
}

.batch-link {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-2);
  height: var(--ds-control-md);
  padding: 0 var(--ds-space-3);
  color: var(--ds-link);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-medium);
  text-decoration: none;
  border-radius: var(--ds-radius-md);
  transition: color var(--ds-duration) var(--ds-ease);

  &:hover {
    color: var(--ds-accent);
  }
}

.format-badge {
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading);
  padding: 0 var(--ds-space-2);
  border-radius: var(--ds-radius-sm);
  background: var(--ds-surface-2);

  &.source {
    color: var(--ds-text-2);
  }

  &.target {
    color: var(--ds-text);
  }
}

// Weitere Tools
.tools-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--ds-space-6);
  max-width: 1100px;
  margin: 0 auto;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
    max-width: 500px;
    gap: var(--ds-space-4);
  }
}

.tool-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--ds-space-6);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);
  text-decoration: none;
  color: var(--ds-text);
  transition: border-color var(--ds-duration) var(--ds-ease);

  &:hover {
    border-color: var(--ds-border-strong);
    color: var(--ds-text);

    .tool-cta {
      color: var(--ds-accent);
    }
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-focus-ring);
  }

  .tool-icon {
    width: var(--ds-control-lg);
    height: var(--ds-control-lg);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ds-surface-2);
    color: var(--ds-text-2);
    border-radius: var(--ds-radius-md);
    margin-bottom: var(--ds-space-4);
  }

  h3 {
    font-size: var(--ds-text-lg);
    font-weight: var(--ds-weight-semibold);
    line-height: var(--ds-leading);
    color: var(--ds-text);
    margin-bottom: var(--ds-space-2);
  }

  p {
    font-size: var(--ds-text-md);
    color: var(--ds-text-2);
    line-height: var(--ds-leading);
    margin-bottom: var(--ds-space-4);
    flex-grow: 1;
  }

  .tool-cta {
    color: var(--ds-link);
    font-size: var(--ds-text-md);
    font-weight: var(--ds-weight-medium);
    transition: color var(--ds-duration) var(--ds-ease);
  }
}
</style>
