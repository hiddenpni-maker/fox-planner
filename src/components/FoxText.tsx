import React, { useContext } from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  StyleSheet,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { applyTextTone } from '../i18n/textTones';
import { FoxStoreContext } from '../store/FoxStoreContext';
import { buildScaledTextStyle } from '../theme/typography';
import type { LanguageCode, TextToneId } from '../types/planner';

export interface FoxTextProps extends TextProps {
  /** When true, skips active textTone substitution (useful for tone preview cards). */
  rawTone?: boolean;
}

export interface FoxTextInputProps extends TextInputProps {
  /** When true, skips active textTone substitution on placeholder. */
  rawTone?: boolean;
}

function transformChildren(
  children: React.ReactNode,
  tone: TextToneId,
  lang: LanguageCode
): React.ReactNode {
  if (tone === 'standard' || lang !== 'fa' || children == null) return children;
  if (typeof children === 'string') {
    return applyTextTone(children, tone, lang);
  }
  if (Array.isArray(children)) {
    return children.map((child) =>
      typeof child === 'string' ? applyTextTone(child, tone, lang) : child
    );
  }
  return children;
}

/** Global themed Text component applying Persian font, responsive scale, and active Text Tone. */
export function Text({ style, children, rawTone, ...rest }: FoxTextProps) {
  const store = useContext(FoxStoreContext);
  const fontPreset = store?.state.fontFamilyPreset ?? 'ibmPlex';
  const scalePreset = store?.state.fontScalePreset ?? 'md';
  const fontsReady = store?.fontsReady ?? false;
  const textTone = store?.state.textTone ?? 'standard';
  const lang = store?.state.language ?? 'fa';

  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const resolved = buildScaledTextStyle(flat ?? {}, fontPreset, scalePreset, fontsReady);
  const renderedChildren = rawTone ? children : transformChildren(children, textTone, lang);

  return (
    <RNText {...rest} style={resolved}>
      {renderedChildren}
    </RNText>
  );
}

/** Global themed TextInput component matching user font, scale, and active Text Tone placeholders. */
export function TextInput({ style, placeholder, rawTone, ...rest }: FoxTextInputProps) {
  const store = useContext(FoxStoreContext);
  const fontPreset = store?.state.fontFamilyPreset ?? 'ibmPlex';
  const scalePreset = store?.state.fontScalePreset ?? 'md';
  const fontsReady = store?.fontsReady ?? false;
  const textTone = store?.state.textTone ?? 'standard';
  const lang = store?.state.language ?? 'fa';

  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const resolved = buildScaledTextStyle(flat ?? {}, fontPreset, scalePreset, fontsReady);
  const resolvedPlaceholder =
    !rawTone && typeof placeholder === 'string'
      ? applyTextTone(placeholder, textTone, lang)
      : placeholder;

  return <RNTextInput {...rest} placeholder={resolvedPlaceholder} style={resolved} />;
}
