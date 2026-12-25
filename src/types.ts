export type ScrollSpeed = 'slow' | 'medium' | 'fast';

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
  seeded?: boolean;
  seedVersion?: number;
}

export interface BackupPayload {
  app: 'cifras-do-louvor';
  version: number;
  exportedAt: string;
  songs: Song[];
}
