<template>
  <div class="pdf-view">
    <section class="pdf-intro">
      <span class="eyebrow">{{ $t('pdf.free') }}</span>
      <h1>{{ $t('pdf.title') }}</h1>
      <p class="lead">{{ $t('pdf.description') }}</p>
      <p class="privacy">
        <AppIcon name="shield-alt" :size="18" />
        {{ $t('pdf.privacy') }}
      </p>
    </section>

    <input
      ref="fileInput"
      type="file"
      accept="application/pdf,.pdf"
      class="sr-only"
      :aria-label="$t('pdf.choose')"
      data-testid="pdf-input"
      @change="onInputChange"
    />

    <button
      v-if="!doc"
      type="button"
      class="dropzone"
      :class="{ 'dropzone--drag': dragging }"
      :disabled="loading"
      @click="fileInput?.click()"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <AppIcon name="upload" :size="32" />
      <span>{{ loading ? $t('pdf.loading') : $t('pdf.drop') }}</span>
    </button>

    <form v-if="needsPassword" class="password" @submit.prevent="submitPassword">
      <label for="pdf-password">{{ $t('pdf.passwordLabel') }}</label>
      <div class="password__row">
        <input
          id="pdf-password"
          v-model="password"
          type="password"
          autocomplete="off"
          class="password__input"
          data-testid="pdf-password"
        />
        <UiButton type="submit" variant="primary" :disabled="!password || loading">
          {{ $t('pdf.passwordOpen') }}
        </UiButton>
      </div>
    </form>

    <p v-if="errorKey" role="alert" class="error" data-testid="pdf-error">{{ $t(errorKey) }}</p>

    <template v-if="doc && file">
      <div class="file-bar">
        <p class="file-bar__name">
          <AppIcon name="file-image" :size="18" />
          <span>{{ file.name }}</span>
        </p>
        <span class="muted">
          {{ $t('pdf.pageCount', { count: pages.length }, pages.length) }} ·
          {{ formatSize(file.size) }}
        </span>
        <UiButton size="sm" @click="fileInput?.click()">{{ $t('pdf.other') }}</UiButton>
      </div>

      <div class="settings">
        <UiSelect
          v-model="format"
          :label="$t('pdf.format')"
          :options="formatOptions"
          data-testid="pdf-format"
        />
        <UiSelect
          v-model="dpiValue"
          :label="$t('pdf.resolution')"
          :options="dpiOptions"
          data-testid="pdf-dpi"
        />
        <p class="settings__hint muted">{{ $t(`pdf.formatHint.${format}`) }}</p>
      </div>
      <p v-if="anyReduced" class="notice" data-testid="pdf-reduced">{{ $t('pdf.reduced') }}</p>

      <div class="select-bar">
        <span data-testid="pdf-selected">
          {{ $t('pdf.selected', { count: selectedCount, total: pages.length }) }}
        </span>
        <UiButton size="sm" :disabled="selectedCount === pages.length" @click="selectAll(true)">
          {{ $t('pdf.selectAll') }}
        </UiButton>
        <UiButton size="sm" :disabled="selectedCount === 0" @click="selectAll(false)">
          {{ $t('pdf.selectNone') }}
        </UiButton>
      </div>

      <ul class="pages">
        <li v-for="page in pages" :key="page.number" class="page">
          <button
            type="button"
            class="page__thumb"
            :aria-pressed="page.selected"
            :aria-label="$t('pdf.pageSelect', { page: page.number })"
            :data-testid="`pdf-page-${page.number}`"
            @click="page.selected = !page.selected"
          >
            <img
              v-if="page.thumb"
              :src="page.thumb"
              :alt="$t('pdf.pageAlt', { page: page.number })"
              :style="{ aspectRatio: `${page.size.widthPt} / ${page.size.heightPt}` }"
            />
            <span
              v-else
              class="page__placeholder"
              :style="{ aspectRatio: `${page.size.widthPt} / ${page.size.heightPt}` }"
            />
            <span class="page__check" aria-hidden="true">
              <AppIcon v-if="page.selected" name="check" :size="16" />
            </span>
          </button>
          <p class="page__meta">
            <span>{{ $t('pdf.page', { page: page.number }) }}</span>
            <span class="muted"
              >{{ renderSize(page).width }} × {{ renderSize(page).height }} px</span
            >
          </p>
          <button
            type="button"
            class="page__edit"
            :disabled="exporting"
            :data-testid="`pdf-edit-${page.number}`"
            @click="openInEditor(page.number)"
          >
            {{ $t('pdf.edit') }}
          </button>
        </li>
      </ul>

      <div class="actions">
        <UiButton
          variant="primary"
          size="lg"
          :disabled="selectedCount === 0 || exporting"
          data-testid="pdf-download"
          @click="download"
        >
          <template #icon><AppIcon name="download" :size="18" /></template>
          {{
            exporting
              ? $t('pdf.exporting', { done: progress, total: selectedCount })
              : selectedCount > 1
                ? $t('pdf.downloadZip', { count: selectedCount, format: format.toUpperCase() })
                : $t('pdf.downloadOne', { format: format.toUpperCase() })
          }}
        </UiButton>
        <p v-if="selectedCount > 1" class="muted actions__hint">{{ $t('pdf.zipHint') }}</p>
      </div>
    </template>

    <section v-if="!doc" class="facts">
      <h2>{{ $t('pdf.factsTitle') }}</h2>
      <ul>
        <li v-for="key in FACT_KEYS" :key="key">{{ $t(`pdf.facts.${key}`) }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import AppIcon from '@/components/ui/AppIcon.vue';
import UiButton from '@/components/ui/UiButton.vue';
import UiSelect from '@/components/ui/UiSelect.vue';
import type { SelectOption } from '@/components/ui/types';
import {
  isPdfFile,
  openPdf,
  PDF_DEFAULT_DPI,
  PDF_DPI_OPTIONS,
  pdfPageFilename,
  pdfRenderSize,
  PdfOpenError,
  type PdfDocument,
  type PdfPageSize,
  type PdfRenderSize,
} from '@/lib/pdf/pdfDocument';
import {
  encodePdfPage,
  PDF_IMAGE_FORMATS,
  pdfImageMime,
  type PdfImageFormat,
} from '@/lib/pdf/pdfExport';
import { ADVISOR_HANDOFF_QUERY, setAdvisorHandoff } from '@/lib/format-advisor/editorHandoff';
import { formatSize } from '@/utils/fileUtils';
import { saveFile } from '@/utils/saveFile';
import { logger } from '@/utils/logger';

interface PageEntry {
  number: number;
  size: PdfPageSize;
  /** Objekt-URL der Vorschau; null, solange sie noch entsteht */
  thumb: string | null;
  selected: boolean;
}

type ErrorKey =
  | 'pdf.errorNotPdf'
  | 'pdf.errorInvalid'
  | 'pdf.errorWrongPassword'
  | 'pdf.errorExport';

const FACT_KEYS = ['local', 'pages', 'resolution', 'editor', 'password'] as const;
/** Breite der Vorschaubilder in Pixel (doppelte Dichte für scharfe Anzeige) */
const THUMB_WIDTH = 360;

const { t } = useI18n();
const router = useRouter();

const fileInput = ref<HTMLInputElement | null>(null);
const file = shallowRef<File | null>(null);
const doc = shallowRef<PdfDocument | null>(null);
const pages = ref<PageEntry[]>([]);
const format = ref<PdfImageFormat>('jpg');
const dpiValue = ref(String(PDF_DEFAULT_DPI));
const loading = ref(false);
const dragging = ref(false);
const exporting = ref(false);
const progress = ref(0);
const errorKey = ref<ErrorKey | null>(null);
const needsPassword = ref(false);
const password = ref('');

/** Zählt Ladevorgänge hoch, damit eine ältere Datei keine neuere überschreibt. */
let requestId = 0;

const dpi = computed(() => Number(dpiValue.value));
const selectedCount = computed(() => pages.value.filter((p) => p.selected).length);
const anyReduced = computed(() => pages.value.some((p) => p.selected && renderSize(p).reduced));

const formatOptions = computed<SelectOption[]>(() =>
  PDF_IMAGE_FORMATS.map((value) => ({ value, label: t(`pdf.formats.${value}`) }))
);
const dpiOptions = computed<SelectOption[]>(() =>
  PDF_DPI_OPTIONS.map((value) => ({
    value: String(value),
    label: t(`pdf.dpi.${value}`),
  }))
);

function renderSize(page: PageEntry): PdfRenderSize {
  return pdfRenderSize(page.size, dpi.value);
}

function selectAll(selected: boolean): void {
  for (const page of pages.value) page.selected = selected;
}

function releaseThumbs(): void {
  for (const page of pages.value) if (page.thumb) URL.revokeObjectURL(page.thumb);
}

async function closeDocument(): Promise<void> {
  releaseThumbs();
  pages.value = [];
  const previous = doc.value;
  doc.value = null;
  await previous?.destroy().catch(() => {});
}

async function load(next: File | undefined, pass?: string): Promise<void> {
  if (!next) return;
  const id = ++requestId;
  errorKey.value = null;
  if (!isPdfFile(next)) {
    errorKey.value = 'pdf.errorNotPdf';
    return;
  }
  loading.value = true;
  needsPassword.value = false;
  await closeDocument();
  file.value = next;

  let opened: PdfDocument;
  try {
    opened = await openPdf(next, pass);
  } catch (error) {
    if (id !== requestId) return;
    loading.value = false;
    if (error instanceof PdfOpenError && error.code !== 'invalid') {
      needsPassword.value = true;
      if (error.code === 'wrong-password') errorKey.value = 'pdf.errorWrongPassword';
    } else {
      logger.error('PDF konnte nicht geöffnet werden:', error);
      errorKey.value = 'pdf.errorInvalid';
      file.value = null;
    }
    return;
  }

  try {
    const entries: PageEntry[] = [];
    for (let number = 1; number <= opened.pageCount; number++) {
      entries.push({ number, size: await opened.pageSize(number), thumb: null, selected: true });
    }
    if (id !== requestId) {
      await opened.destroy();
      return;
    }
    password.value = '';
    doc.value = opened;
    pages.value = entries;
    loading.value = false;
    void renderThumbnails(opened, id);
  } catch (error) {
    await opened.destroy().catch(() => {});
    if (id !== requestId) return;
    logger.error('PDF-Seiten konnten nicht gelesen werden:', error);
    loading.value = false;
    errorKey.value = 'pdf.errorInvalid';
    file.value = null;
  }
}

/** Vorschaubilder nacheinander erzeugen, damit die Seite bedienbar bleibt. */
async function renderThumbnails(opened: PdfDocument, id: number): Promise<void> {
  for (const page of pages.value) {
    if (id !== requestId) return;
    try {
      const canvas = await opened.renderThumbnail(page.number, THUMB_WIDTH);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.8)
      );
      if (!blob) continue;
      if (id !== requestId) return;
      page.thumb = URL.createObjectURL(blob);
    } catch (error) {
      if (id !== requestId) return;
      logger.warn(`Vorschau für Seite ${page.number} fehlgeschlagen:`, error);
    }
  }
}

function submitPassword(): void {
  if (file.value && password.value) void load(file.value, password.value);
}

function onInputChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  void load(input.files?.[0]);
  input.value = '';
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  void load(event.dataTransfer?.files[0]);
}

async function renderBlob(pageNumber: number, as: PdfImageFormat): Promise<Blob> {
  const current = doc.value;
  const page = pages.value.find((p) => p.number === pageNumber);
  if (!current || !page) throw new Error('Keine PDF geöffnet');
  const canvas = await current.renderPage(pageNumber, dpi.value);
  try {
    return await encodePdfPage(canvas, as, renderSize(page).dpi);
  } finally {
    // Speicher großer Seiten sofort freigeben
    canvas.width = 0;
    canvas.height = 0;
  }
}

function filenameFor(pageNumber: number, extension: string): string {
  return pdfPageFilename(
    file.value?.name ?? 'pdf',
    pageNumber,
    pages.value.length,
    extension,
    t('pdf.pageWord')
  );
}

async function zipSelected(selected: PageEntry[]): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const page of selected) {
    zip.file(filenameFor(page.number, format.value), await renderBlob(page.number, format.value));
    progress.value += 1;
  }
  // Bilder sind schon komprimiert: nur verpacken
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}

/** Eine Seite als Bilddatei, mehrere als ZIP. Synchron aus dem Klick (Speichern-Dialog). */
async function download(): Promise<void> {
  const selected = pages.value.filter((p) => p.selected);
  if (!selected.length || exporting.value) return;
  errorKey.value = null;
  exporting.value = true;
  progress.value = 0;
  try {
    const single = selected.length === 1 ? selected[0] : null;
    const result = await (single
      ? saveFile({
          suggestedName: filenameFor(single.number, format.value),
          mimeType: pdfImageMime(format.value),
          getBlob: () => renderBlob(single.number, format.value),
        })
      : saveFile({
          suggestedName: `${(file.value?.name ?? 'pdf').replace(/\.pdf$/i, '')}-${t('pdf.pagesWord')}.zip`,
          mimeType: 'application/zip',
          getBlob: () => zipSelected(selected),
        }));
    if (result.outcome !== 'cancelled' && window.$toast) {
      window.$toast.success(t('pdf.done', { count: selected.length }, selected.length));
    }
  } catch (error) {
    logger.error('PDF-Seiten konnten nicht gespeichert werden:', error);
    errorKey.value = 'pdf.errorExport';
  } finally {
    exporting.value = false;
  }
}

/** Öffnet eine Seite verlustfrei (PNG) im Editor; die Auflösung wird für den Export übernommen. */
async function openInEditor(pageNumber: number): Promise<void> {
  const page = pages.value.find((p) => p.number === pageNumber);
  if (!page || exporting.value) return;
  errorKey.value = null;
  exporting.value = true;
  progress.value = 0;
  try {
    const blob = await renderBlob(pageNumber, 'png');
    setAdvisorHandoff({
      file: new File([blob], filenameFor(pageNumber, 'png'), { type: 'image/png' }),
      preset: { format: 'png', keepExif: false, transparent: false, dpi: renderSize(page).dpi },
    });
    await router.push({ name: 'editor', query: { from: ADVISOR_HANDOFF_QUERY } });
  } catch (error) {
    logger.error('PDF-Seite konnte nicht an den Editor übergeben werden:', error);
    errorKey.value = 'pdf.errorExport';
  } finally {
    exporting.value = false;
  }
}

onBeforeUnmount(() => {
  requestId += 1;
  void closeDocument();
});
</script>

<style lang="scss" scoped>
.pdf-view {
  max-width: 1160px;
  margin-inline: auto;
  padding: var(--ds-space-12) var(--ds-space-6) var(--ds-space-16);

  @media (max-width: 768px) {
    padding: var(--ds-space-8) var(--ds-space-4) var(--ds-space-12);
  }
}

.pdf-intro {
  max-width: 720px;

  h1 {
    margin: var(--ds-space-4) 0 0;
    font-size: var(--ds-text-3xl);
    font-weight: var(--ds-weight-regular);
    line-height: var(--ds-leading-tight);
    letter-spacing: var(--ds-tracking-tight);
    color: var(--bild-hero-title-gold);

    @media (max-width: 768px) {
      font-size: var(--ds-text-2xl);
    }
  }

  .lead {
    margin: var(--ds-space-4) 0 0;
    font-size: var(--ds-text-lg);
    line-height: var(--ds-leading);
    color: var(--ds-text-2);
  }

  .privacy {
    display: flex;
    align-items: center;
    gap: var(--ds-space-2);
    margin: var(--ds-space-3) 0 0;
    font-size: var(--ds-text-md);
    color: var(--ds-text-2);

    :deep(svg) {
      flex-shrink: 0;
      color: var(--ds-link);
    }
  }
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  padding: var(--ds-space-1) var(--ds-space-3);
  font-size: var(--ds-text-xs);
  color: var(--ds-text-2);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  background: var(--ds-surface-2);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-full);
}

.muted {
  color: var(--ds-text-2);
}

.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-3);
  width: 100%;
  min-height: 240px;
  margin-top: var(--ds-space-10);
  padding: var(--ds-space-6);
  font: inherit;
  color: var(--ds-text-2);
  background: color-mix(in srgb, var(--ds-surface-1) 92%, var(--bild-layout-cyan));
  border: var(--ds-border-width) dashed
    color-mix(in srgb, var(--ds-border-strong) 70%, var(--bild-layout-cyan));
  border-radius: var(--ds-radius-lg);
  cursor: pointer;
  transition: border-color var(--ds-duration) var(--ds-ease);

  :deep(svg) {
    color: var(--ds-link);
  }

  &:hover,
  &--drag {
    border-color: var(--ds-accent);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-focus-ring);
  }

  &:disabled {
    cursor: progress;
  }
}

.password {
  max-width: 480px;
  margin-top: var(--ds-space-6);

  label {
    display: block;
    font-size: var(--ds-text-md);
    color: var(--ds-text);
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ds-space-2);
    margin-top: var(--ds-space-2);
  }

  &__input {
    flex: 1 1 200px;
    min-height: var(--ds-control-md);
    padding: 0 var(--ds-space-3);
    font: inherit;
    color: var(--ds-text);
    background: var(--ds-surface-1);
    border: var(--ds-border-width) solid var(--ds-border-strong);
    border-radius: var(--ds-radius-md);

    &:focus-visible {
      outline: none;
      box-shadow: var(--ds-focus-ring);
    }
  }
}

.error {
  margin: var(--ds-space-4) 0 0;
  color: var(--ds-danger);
}

.file-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ds-space-2) var(--ds-space-4);
  margin-top: var(--ds-space-10);
  font-size: var(--ds-text-md);

  &__name {
    display: flex;
    align-items: center;
    gap: var(--ds-space-2);
    min-width: 0;
    margin: 0;
    color: var(--ds-text);
    overflow-wrap: anywhere;

    :deep(svg) {
      flex-shrink: 0;
      color: var(--ds-link);
    }
  }
}

.settings {
  display: grid;
  grid-template-columns: minmax(0, 220px) minmax(0, 280px) minmax(0, 1fr);
  gap: var(--ds-space-4);
  align-items: end;
  margin-top: var(--ds-space-6);
  padding: var(--ds-space-4);
  background: var(--ds-surface-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-lg);

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  @media (max-width: 520px) {
    grid-template-columns: minmax(0, 1fr);
  }

  &__hint {
    margin: 0;
    font-size: var(--ds-text-sm);
    line-height: var(--ds-leading);

    @media (max-width: 900px) {
      grid-column: 1 / -1;
    }
  }
}

.notice {
  margin: var(--ds-space-3) 0 0;
  font-size: var(--ds-text-sm);
  color: var(--ds-text-2);
}

.select-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ds-space-2) var(--ds-space-3);
  margin-top: var(--ds-space-6);
  font-size: var(--ds-text-md);
  color: var(--ds-text);
}

.pages {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--ds-space-5);
  margin: var(--ds-space-4) 0 0;
  padding: 0;
  list-style: none;

  @media (max-width: 520px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ds-space-4);
  }
}

.page {
  min-width: 0;

  &__thumb {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    overflow: hidden;
    background: #fff;
    border: 2px solid var(--ds-border);
    border-radius: var(--ds-radius-md);
    cursor: pointer;
    transition: border-color var(--ds-duration) var(--ds-ease);

    img,
    .page__placeholder {
      display: block;
      width: 100%;
      height: auto;
    }

    &[aria-pressed='true'] {
      border-color: var(--bild-layout-gold);
    }

    &[aria-pressed='false'] img {
      opacity: 0.45;
    }

    &:focus-visible {
      outline: none;
      box-shadow: var(--ds-focus-ring);
    }
  }

  &__placeholder {
    background: var(--ds-surface-2);
  }

  &__check {
    position: absolute;
    top: var(--ds-space-2);
    right: var(--ds-space-2);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    color: #fff;
    background: #fff;
    border: 2px solid var(--ds-border-strong);
    border-radius: var(--ds-radius-sm);
  }

  &__thumb[aria-pressed='true'] &__check {
    background: var(--bild-layout-gold);
    background-image: var(--bild-layout-gold-gradient);
    border-color: var(--bild-layout-gold);
  }

  &__meta {
    display: flex;
    flex-direction: column;
    margin: var(--ds-space-2) 0 0;
    font-size: var(--ds-text-sm);
    color: var(--ds-text);
  }

  &__edit {
    margin-top: var(--ds-space-1);
    padding: 0;
    font: inherit;
    font-size: var(--ds-text-sm);
    color: var(--ds-link);
    text-decoration: underline;
    text-underline-offset: 3px;
    background: none;
    border: 0;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }

    &:focus-visible {
      outline: none;
      border-radius: var(--ds-radius-sm);
      box-shadow: var(--ds-focus-ring);
    }
  }
}

.actions {
  margin-top: var(--ds-space-8);

  &__hint {
    margin: var(--ds-space-2) 0 0;
    font-size: var(--ds-text-sm);
  }
}

.facts {
  max-width: 720px;
  margin-top: var(--ds-space-10);

  h2 {
    margin: 0;
    font-size: var(--ds-text-xl);
    font-weight: var(--ds-weight-regular);
    color: var(--ds-text);
  }

  ul {
    margin: var(--ds-space-3) 0 0;
    padding-left: var(--ds-space-5);
    font-size: var(--ds-text-md);
    line-height: var(--ds-leading);
    color: var(--ds-text-2);
  }

  li + li {
    margin-top: var(--ds-space-2);
  }
}
</style>
