<template>
  <!-- TEXT TAB -->
  <div v-show="activeTab === 'text'" class="tab-content">
    <!-- Add Text Button -->
    <div class="panel-section">
      <div class="section-content">
        <button class="btn btn-primary btn-full" @click="addText">
          <AppIcon name="plus" />
          {{ $t('layerPanel.text.addButton') }}
        </button>
      </div>
    </div>

    <!-- Text Liste -->
    <div v-if="imageStore.texts && imageStore.texts.length > 0" class="panel-section">
      <div class="section-header section-header--static">
        <AppIcon class="section-icon" name="list" />
        {{ $t('layerPanel.text.listTitle') }} ({{ imageStore.texts.length }})
      </div>
      <div class="section-content">
        <div class="text-list">
          <div
            v-for="text in imageStore.texts"
            :key="text.id"
            class="text-item"
            :class="{ selected: text.id === selectedTextId }"
            @click="selectText(text.id)"
          >
            <div
              class="text-color-swatch"
              :style="{ backgroundColor: text.color || '#000000' }"
            ></div>
            <div class="text-info">
              <span class="text-content">{{ text.content || text.txt || 'Text' }}</span>
              <span class="text-meta">{{ text.fontSize || 32 }}px</span>
            </div>
            <button
              class="icon-btn"
              :title="$t('layerPanel.layers.delete')"
              :aria-label="$t('layerPanel.layers.delete')"
              @click.stop="deleteText(text.id)"
            >
              <AppIcon name="trash" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Ausgewählter Text Eigenschaften -->
    <div v-if="selectedText" class="panel-section">
      <div class="section-header section-header--static">
        <AppIcon class="section-icon" name="edit" />
        {{ $t('layerPanel.text.editTitle') }}
      </div>
      <div class="section-content">
        <div class="control-group">
          <label>{{ $t('layerPanel.text.content') }}</label>
          <input
            type="text"
            :value="selectedText.content || selectedText.txt"
            class="text-input"
            @input="updateTextProperty('content', ($event.target as HTMLInputElement).value)"
          />
        </div>

        <FilterSlider
          :model-value="selectedText.fontSize ?? 32"
          :label="$t('layerPanel.text.fontSize')"
          :min="8"
          :max="200"
          :default-value="32"
          unit="px"
          @update:model-value="updateTextProperty('fontSize', $event)"
        />

        <FilterSlider
          :model-value="getLetterSpacing(selectedText)"
          :label="$t('layerPanel.text.letterSpacing')"
          :min="LETTER_SPACING_MIN"
          :max="LETTER_SPACING_MAX"
          :default-value="0"
          unit="px"
          center-zero
          @update:model-value="updateTextProperty('letterSpacing', $event)"
        />

        <div class="control-group">
          <UiSelect
            :label="$t('layerPanel.text.fontFamily')"
            :options="[
              ...fontOptions(availableFonts, $t('layerPanel.text.customFonts')),
              ...fontOptions(systemFonts, $t('layerPanel.text.systemFonts')),
            ]"
            :model-value="selectedText.fontFamily || 'Arial'"
            @update:model-value="updateTextProperty('fontFamily', $event)"
          />
        </div>

        <div class="control-group">
          <label>{{ $t('layerPanel.text.color') }}</label>
          <div class="color-picker-row">
            <ColorField
              :model-value="selectedText.color || '#000000'"
              :label="$t('layerPanel.text.color')"
              class="color-input"
              @update:model-value="updateTextProperty('color', $event)"
            />
            <input
              type="text"
              :value="selectedText.color || '#000000'"
              class="color-text-input"
              maxlength="7"
              @input="updateTextProperty('color', ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>

        <FilterSlider
          :model-value="selectedText.opacity ?? 100"
          :label="$t('layerPanel.text.opacity')"
          :min="0"
          :max="100"
          :default-value="100"
          unit="%"
          @update:model-value="updateTextProperty('opacity', $event)"
        />

        <FilterSlider
          :model-value="selectedText.rotation ?? 0"
          :label="$t('layerPanel.text.rotation')"
          :min="-180"
          :max="180"
          :default-value="0"
          unit="°"
          center-zero
          @update:model-value="updateTextProperty('rotation', $event)"
        />

        <!-- Text Kontur -->
        <h4 class="subsection-title">{{ $t('layerPanel.text.stroke') }}</h4>
        <FilterSlider
          :model-value="selectedText.strokeWidth ?? 0"
          :label="$t('layerPanel.text.strokeWidth')"
          :min="0"
          :max="20"
          :default-value="0"
          unit="px"
          @update:model-value="updateTextProperty('strokeWidth', $event)"
        />

        <div v-if="(selectedText.strokeWidth || 0) > 0" class="control-group">
          <label>{{ $t('layerPanel.text.strokeColor') }}</label>
          <div class="color-picker-row">
            <ColorField
              :model-value="selectedText.strokeColor || '#ffffff'"
              :label="$t('layerPanel.text.strokeColor')"
              class="color-input"
              @update:model-value="updateTextProperty('strokeColor', $event)"
            />
            <input
              type="text"
              :value="selectedText.strokeColor || '#ffffff'"
              class="color-text-input"
              maxlength="7"
              @input="updateTextProperty('strokeColor', ($event.target as HTMLInputElement).value)"
            />
          </div>
        </div>

        <!-- Text Schatten -->
        <h4 class="subsection-title">{{ $t('layerPanel.text.textShadow') }}</h4>
        <FilterSlider
          :model-value="selectedText.shadowBlur ?? 0"
          :label="$t('layerPanel.text.shadowBlur')"
          :min="0"
          :max="30"
          :default-value="0"
          unit="px"
          @update:model-value="updateTextProperty('shadowBlur', $event)"
        />

        <template v-if="(selectedText.shadowBlur || 0) > 0">
          <FilterSlider
            :model-value="selectedText.shadowOffsetX ?? 2"
            :label="$t('layerPanel.text.shadowX')"
            :min="-20"
            :max="20"
            :default-value="2"
            unit="px"
            center-zero
            @update:model-value="updateTextProperty('shadowOffsetX', $event)"
          />
          <FilterSlider
            :model-value="selectedText.shadowOffsetY ?? 2"
            :label="$t('layerPanel.text.shadowY')"
            :min="-20"
            :max="20"
            :default-value="2"
            unit="px"
            center-zero
            @update:model-value="updateTextProperty('shadowOffsetY', $event)"
          />
          <div class="control-group">
            <label>{{ $t('layerPanel.text.shadowColor') }}</label>
            <div class="color-picker-row">
              <ColorField
                :model-value="selectedText.shadowColor || '#000000'"
                :label="$t('layerPanel.text.shadowColor')"
                class="color-input"
                @update:model-value="updateTextProperty('shadowColor', $event)"
              />
              <input
                type="text"
                :value="selectedText.shadowColor || '#000000'"
                class="color-text-input"
                maxlength="7"
                @input="
                  updateTextProperty('shadowColor', ($event.target as HTMLInputElement).value)
                "
              />
            </div>
          </div>
        </template>

        <button class="btn btn-danger btn-full" @click="deleteText(selectedText.id)">
          <AppIcon name="trash" />
          {{ $t('layerPanel.text.delete') }}
        </button>
      </div>
    </div>

    <!-- Keine Texte -->
    <div v-if="!imageStore.texts || imageStore.texts.length === 0" class="panel-section">
      <p class="hint-text">
        <AppIcon name="font" :size="40" />
        {{ $t('layerPanel.hints.addText') }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject } from 'vue';
import { LAYER_PANEL_KEY } from '@/composables/useLayerPanel';
import type { LayerPanelContext } from '@/composables/layers/useLayerPanelContext';
import FilterSlider from '@/components/editor/sidebar/FilterSlider.vue';
import AppIcon from '@/components/ui/AppIcon.vue';
import ColorField from '@/components/ui/ColorField.vue';
import UiSelect from '@/components/ui/UiSelect.vue';
import { fontOptions } from '@/utils/fontOptions';
import { getLetterSpacing, LETTER_SPACING_MAX, LETTER_SPACING_MIN } from '@/utils/textRender';

const {
  imageStore,
  activeTab,
  selectedTextId,
  selectedText,
  availableFonts,
  systemFonts,
  addText,
  selectText,
  deleteText,
  updateTextProperty,
  // Wie bisher ohne Prüfung: das Panel stellt den Kontext immer bereit
} = inject(LAYER_PANEL_KEY) as LayerPanelContext;
</script>

<style lang="scss" scoped>
@use './shared' as *;
</style>
