import { Platform, useWindowDimensions } from 'react-native';

export interface ResponsiveLayout {
  width: number;
  height: number;
  isWeb: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  /** True when viewport is wide enough for Desktop Sidebar + multi-column Bento layout */
  isWide: boolean;
  modalMaxWidth: number;
}

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isDesktop = width >= 1024;
  const isTablet = width >= 768 && width < 1024;
  const isWide = width >= 900;
  const modalMaxWidth = isWide ? 500 : isTablet ? 460 : Math.min(width - 28, 460);

  return {
    width,
    height,
    isWeb,
    isTablet,
    isDesktop,
    isWide,
    modalMaxWidth,
  };
}
