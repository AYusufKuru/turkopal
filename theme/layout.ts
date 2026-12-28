import { Platform } from 'react-native';

// Geniş ekranda içerik ortada bu genişlikte durur.
export const frameWidth = Platform.OS === 'web' ? 430 : 600;
