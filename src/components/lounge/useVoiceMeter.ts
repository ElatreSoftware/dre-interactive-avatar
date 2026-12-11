// Ported from dre-web-app VideoAvatarWidget/useVoiceMeter.ts. The listening is
// unchanged; the meter's state now lives in a plain closure made by
// `createVoiceMeter` instead of a React ref, which this repo's hooks lint
// (react-hooks/immutability) does not allow to be mutated from a memoised value.
"use client";

import { useEffect, useMemo } from "react";
import type { VoiceSample } from "./captionTimeline";

/**
 * Speech is whatever is louder than this share of the loudest the voice has
 * been. Relative, not a fixed level: how loud the browser reports the track
 * depends on the stream, and a fixed cutoff that is right for one is deaf to
 * another, which freezes the subtitles on their first line.
 */
const VOICE_SHARE_OF_PEAK = 0.08;
/** Below this there is no signal at all, whatever the peak. */
const NOISE_FLOOR_RMS = 0.0005;
/** The peak eases down so one loud moment does not raise the bar for the whole call. */
const PEAK_DECAY_PER_SAMPLE = 0.9995;

export interface VoiceMeter {
  /** Whether the avatar's audio is sounding right now. */
  sample: () => VoiceSample;
  /** The last loudness reading and the running peak, for the debug trace. */
  level: () => { rms: number; peak: number; state: string };
}

interface Tap {
  context: AudioContext;
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode | null;
  trackId: string | null;
  buffer: Float32Array<ArrayBuffer>;
  /** Until sound has been heard once, the meter cannot be told from a dead one. */
  heardVoice: boolean;
  peak: number;
  rms: number;
}

/**
 * Listens to the avatar's audio track on the media element, without playing it
 * a second time: the analyser is never connected to the speakers.
 *
 * Reports `unknown` whenever it cannot hear: no audio track yet, Web Audio
 * unavailable, or nothing heard so far. Callers fall back to plain timing.
 *
 * The audio graph is built lazily, on the first sample that has a track.
 */
export function createVoiceMeter(element: HTMLMediaElement | null): VoiceMeter & { dispose: () => void } {
  let tap: Tap | null = null;

  return {
    dispose: () => {
      const current = tap;
      tap = null;
      current?.source?.disconnect();
      void current?.context.close().catch(() => undefined);
    },
    level: () => ({ rms: tap?.rms ?? 0, peak: tap?.peak ?? 0, state: tap?.context.state ?? "none" }),
    sample: () => {
      if (!element || typeof window === "undefined") return "unknown";
      const stream = element.srcObject instanceof MediaStream ? element.srcObject : null;
      const track = stream?.getAudioTracks()[0] ?? null;
      if (!stream || !track) return "unknown";

      try {
        if (!tap) {
          const AudioContextClass =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioContextClass) return "unknown";
          const context = new AudioContextClass();
          const analyser = context.createAnalyser();
          analyser.fftSize = 1024;
          tap = {
            context,
            analyser,
            source: null,
            trackId: null,
            buffer: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
            heardVoice: false,
            peak: 0,
            rms: 0,
          };
        }
        // The track is replaced when the stream reconnects.
        if (tap.trackId !== track.id) {
          tap.source?.disconnect();
          tap.source = tap.context.createMediaStreamSource(stream);
          tap.source.connect(tap.analyser);
          tap.trackId = track.id;
        }
        if (tap.context.state === "suspended") void tap.context.resume().catch(() => undefined);
        if (tap.context.state !== "running") return "unknown";

        tap.analyser.getFloatTimeDomainData(tap.buffer);
        let sum = 0;
        for (const value of tap.buffer) sum += value * value;
        const rms = Math.sqrt(sum / tap.buffer.length);
        tap.rms = rms;
        tap.peak = Math.max(tap.peak * PEAK_DECAY_PER_SAMPLE, rms);
        const isVoiced = rms > Math.max(NOISE_FLOOR_RMS, tap.peak * VOICE_SHARE_OF_PEAK);
        if (isVoiced) tap.heardVoice = true;
        if (!tap.heardVoice) return "unknown";
        return isVoiced ? "voiced" : "silent";
      } catch {
        return "unknown";
      }
    },
  };
}

/** One meter per media element, closed when the element changes or the view goes. */
export function useVoiceMeter(element: HTMLMediaElement | null): VoiceMeter {
  const meter = useMemo(() => createVoiceMeter(element), [element]);
  useEffect(() => () => meter.dispose(), [meter]);
  return meter;
}
