import type { ComponentRef } from 'react';
import type { View } from 'react-native';

export type PolaroidExport = 'save' | 'share';
export class PhotoLibraryPermissionError extends Error {}

export async function exportPolaroid(_card: ComponentRef<typeof View>, _action: PolaroidExport): Promise<void> {
  throw new Error('Hãy mở app Android hoặc iOS để xuất thẻ Polaroid.');
}
