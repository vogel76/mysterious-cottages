import { useEffect, useRef, useState } from 'react'
import { PauseIcon, PlayIcon, SoundOffIcon, SoundOnIcon, iconSize } from '../ui'
import { useTranslation } from 'react-i18next'

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return '0:00'
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
}

type AudioPlayerProps = {
  src: string
  /* The recording to drop to when `src` does not load: the original, for a
     language without a recording of its own. */
  fallbackSrc?: string
  /* Said under the player while the fallback plays, e.g. that it is in
     another language than the page. */
  fallbackNote?: string
  title: string
}

export function AudioPlayer({ src, fallbackSrc, fallbackNote, title }: AudioPlayerProps) {
  const { t } = useTranslation()
  const audioRef = useRef<HTMLAudioElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const unavailableRef = useRef<HTMLParagraphElement>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [activeSrc, setActiveSrc] = useState(src)
  /* No recording to play: none was made yet, or it cannot be reached. The
     controls give way to a sentence, so nothing on the page looks ready to
     play and stays silent when pressed. */
  const [unavailable, setUnavailable] = useState(false)
  /* Whether the controls held the focus when they gave way. */
  const heldFocusRef = useRef(false)

  useEffect(() => { setActiveSrc(src); setUnavailable(false) }, [src])

  useEffect(() => {
    setPlaying(false); setCurrent(0); setDuration(0)
    audioRef.current?.load()
  }, [activeSrc])

  /* The controls leave the page with the focus on one of them: the sentence
     that replaces them takes it, and so it is read out. */
  useEffect(() => {
    if (unavailable && heldFocusRef.current) unavailableRef.current?.focus()
    heldFocusRef.current = false
  }, [unavailable])

  function giveUp() {
    heldFocusRef.current = Boolean(rootRef.current?.contains(document.activeElement))
    setUnavailable(true)
  }

  async function togglePlayback() {
    const audio = audioRef.current
    if (!audio) return
    if (!audio.paused) { audio.pause(); return }
    try {
      await audio.play()
    } catch (error) {
      /* A recording that is not there surfaces here when the browser did
         not read it ahead. A play interrupted by a pause, or one the
         browser does not allow yet, is not a missing recording. */
      if (error instanceof DOMException && error.name === 'NotSupportedError') giveUp()
    }
  }

  function changeVolume(next: number) {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = next
    setVolume(next)
  }

  const progress = duration ? (current / duration) * 100 : 0

  if (unavailable) {
    return <p ref={unavailableRef} className="audio-unavailable" tabIndex={-1}>{t('player.unavailable')}</p>
  }

  return (
    <>
      <div ref={rootRef} className="custom-audio">
        <audio
          ref={audioRef}
          src={activeSrc}
          preload="metadata"
          // A missing file surfaces only as a load error (static hosting), so a
          // language without its own recording falls back this way.
          onError={(event) => {
            if (fallbackSrc && fallbackSrc !== activeSrc) setActiveSrc(fallbackSrc)
            /* Nothing to fall back to. A file that is not there reads as a
               source the browser cannot play; a connection lost in the middle
               of a recording is another matter, and leaves the player be. */
            else if ((event.currentTarget.error?.code ?? MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) giveUp()
          }}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
          onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        <button className="audio-play" type="button" onClick={() => void togglePlayback()} aria-label={playing ? t('audio.pause', { title }) : t('audio.play', { title })}>
          {playing ? <PauseIcon size={iconSize.md} weight="fill" /> : <PlayIcon size={iconSize.md} weight="fill" />}
        </button>
        <label className="audio-seek">
          <span className="sr-only">{t('audio.position')}</span>
          <input
            type="range"
            min="0"
            max={duration || 0}
            step="0.1"
            value={current}
            /* Read out as the time the eye sees beside it, not as seconds. */
            aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
            style={{ '--range-progress': `${progress}%` } as React.CSSProperties}
            onChange={(event) => {
              const next = Number(event.target.value)
              if (audioRef.current) audioRef.current.currentTime = next
              setCurrent(next)
            }}
          />
        </label>
        <time className="audio-time">{formatTime(current)} <span>/ {formatTime(duration)}</span></time>
        <button className="audio-mute" type="button" onClick={() => changeVolume(volume ? 0 : 1)} aria-label={volume ? t('audio.mute') : t('audio.unmute')}>
          {volume ? <SoundOnIcon size={iconSize.md} weight="fill" /> : <SoundOffIcon size={iconSize.md} weight="fill" />}
        </button>
        <label className="audio-volume">
          <span className="sr-only">{t('audio.volume')}</span>
          <input type="range" min="0" max="1" step="0.05" value={volume} aria-valuetext={`${Math.round(volume * 100)}%`} style={{ '--range-progress': `${volume * 100}%` } as React.CSSProperties} onChange={(event) => changeVolume(Number(event.target.value))} />
        </label>
      </div>
      {fallbackNote && fallbackSrc && activeSrc === fallbackSrc && fallbackSrc !== src && <p className="audio-note">{fallbackNote}</p>}
    </>
  )
}
