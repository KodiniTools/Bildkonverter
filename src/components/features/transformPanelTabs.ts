/** Reiter des rechten Editor-Panels (Einzelbild-Modus) */
export type TransformPanelTab = 'image' | 'text' | 'shapes';

export const TRANSFORM_PANEL_TABS: { id: TransformPanelTab; icon: string; labelKey: string }[] = [
  { id: 'image', icon: 'image', labelKey: 'transformPanel.tabs.image' },
  { id: 'text', icon: 'font', labelKey: 'transformPanel.tabs.text' },
  { id: 'shapes', icon: 'shapes', labelKey: 'transformPanel.tabs.shapes' },
];
