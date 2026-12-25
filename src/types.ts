export type ScrollSpeed = 'slow' | 'medium' | 'fast';
export type ThemeMode = 'dark' | 'light';

export interface Song {
  id: string;
  title: string;
  artist: string;
  group: string;
  originalKey: string;
  capo?: number;
  content: string;
  isFavorite: boolean;
  referenceUrl?: string;
  isProgressionOnly?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface UserPreferences {
  fontSize: number;
  scrollSpeed: ScrollSpeed;
  theme?: ThemeMode;
  seeded?: boolean;
  seedVersion?: number;
}

export interface BackupPayload {
  app: 'cifras-do-louvor';
  version: number;
  exportedAt: string;
  songs: Song[];
}
