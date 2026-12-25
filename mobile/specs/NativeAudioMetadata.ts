import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Reads the tags of a local audio file. Embedded cover art, if any, is written
   * to `artworkPath`. Rejects when the platform cannot read the file as audio.
   */
  read(
    path: string,
    artworkPath: string,
  ): Promise<{
    title: string | null;
    artist: string | null;
    album: string | null;
    durationSeconds: number;
    hasArtwork: boolean;
  }>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AudioMetadata');
