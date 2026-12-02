/** Text-Objekt des Editors, soweit das Text-Panel es liest (ältere Texte: txt/size) */
export interface EditorText {
  id?: string | number;
  content?: string;
  txt?: string;
  x?: number;
  y?: number;
  fontSize?: number;
  size?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  strokeWidth?: number;
  strokeColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowColor?: string;
  rotation?: number;
  skewX?: number;
  skewY?: number;
  opacity?: number;
  /** Buchstabenabstand in Bildpixeln (fehlt bei alten Texten = 0) */
  letterSpacing?: number;
  /** Ausrichtung der Zeilen im Textblock (fehlt = links); x bleibt die linke Blockkante */
  align?: TextBlockAlign | CanvasTextAlign;
  /** Zeilenabstand in Prozent der Schriftgröße (fehlt = 120) */
  lineHeight?: number;
  underline?: boolean;
  /** Text in Großbuchstaben zeichnen (der Inhalt bleibt unverändert) */
  uppercase?: boolean;
  /** Hintergrundbox hinter dem Textblock */
  bgEnabled?: boolean;
  bgColor?: string;
  /** Deckkraft der Box in Prozent (fehlt = 100) */
  bgOpacity?: number;
  /** Innenabstand der Box in Bildpixeln */
  bgPadding?: number;
  /** Eckenradius der Box in Bildpixeln */
  bgRadius?: number;
}

export type TextBlockAlign = 'left' | 'center' | 'right';

/** Position eines Textes relativ zum Bild */
export type TextCanvasAnchor = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
