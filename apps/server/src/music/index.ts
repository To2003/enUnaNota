import type { ServerConfig } from '../config';
import { AudioTokenStore, DeezerAudioSource, type AudioSource } from './audio';
import { DeezerClient } from './deezer';
import { FixtureAudioSource, FixtureDeezer, FixtureSpotify } from './fixtures';
import { MusicResolver } from './resolver';
import { SpotifyMetaClient } from './spotify';
import type { DeezerApi, SpotifyApi } from './types';

export interface MusicService {
  resolver: MusicResolver;
  audio: AudioSource;
  tokens: AudioTokenStore;
}

export function createMusic(
  config: Pick<ServerConfig, 'musicFixtures'>,
  overrides: { deezer?: DeezerApi; spotify?: SpotifyApi; audio?: AudioSource } = {},
): MusicService {
  const deezer =
    overrides.deezer ?? (config.musicFixtures ? new FixtureDeezer() : new DeezerClient());
  const spotify =
    overrides.spotify ?? (config.musicFixtures ? new FixtureSpotify() : new SpotifyMetaClient());
  const audio =
    overrides.audio ??
    (config.musicFixtures ? new FixtureAudioSource() : new DeezerAudioSource(deezer));
  return { resolver: new MusicResolver(deezer, spotify), audio, tokens: new AudioTokenStore() };
}
