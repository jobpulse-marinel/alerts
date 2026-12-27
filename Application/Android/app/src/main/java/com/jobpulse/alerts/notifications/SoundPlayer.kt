package com.jobpulse.alerts.notifications

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.content.Context
import com.jobpulse.alerts.data.SoundTone
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Synthesizes minimalist notification tones matching the JobPulse web Audio API chimes:
 *  - Chime: E5 (659.25 Hz) -> B5 (987.77 Hz)
 *  - Ping: A5 (880 Hz) + harmonic
 *  - Pulse: D5 (587.33 Hz) -> F#5 (739.99 Hz)
 * Respects device ringer mode (silent/vibrate) for polite mobile behavior.
 */
object SoundPlayer {
    private const val SAMPLE_RATE = 44100

    fun isRingerAudible(context: Context): Boolean {
        val manager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return true
        return manager.ringerMode == AudioManager.RINGER_MODE_NORMAL
    }

    fun play(
        context: Context,
        tone: SoundTone,
        volumePercent: Int,
        respectRingerMode: Boolean = true,
    ) {
        if (respectRingerMode && !isRingerAudible(context)) return
        val level = volumePercent.coerceIn(0, 100) / 100.0
        if (level <= 0.01) return

        thread(start = true, isDaemon = true, name = "jobpulse-sound") {
            try {
                val samples = synthesize(tone, level)
                val minBuffer = AudioTrack.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                )
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setSampleRate(SAMPLE_RATE)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setBufferSizeInBytes(maxOf(minBuffer, samples.size * 2))
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()

                track.write(samples, 0, samples.size)
                track.play()
                val durationMs = (samples.size * 1000L / SAMPLE_RATE) + 120L
                Thread.sleep(durationMs)
                track.release()
            } catch (_: Exception) {
                // Skip gracefully when audio focus is unavailable
            }
        }
    }

    private fun synthesize(tone: SoundTone, level: Double): ShortArray {
        val totalSeconds = when (tone) {
            SoundTone.PING -> 0.40
            SoundTone.PULSE -> 0.44
            SoundTone.CHIME -> 0.62
        }
        val length = (SAMPLE_RATE * totalSeconds).toInt()
        val buffer = DoubleArray(length)
        val peak = 0.36 * level

        when (tone) {
            SoundTone.PING -> {
                addNote(buffer, 880.0, 0.0, 0.34, peak)
                addNote(buffer, 1760.0, 0.0, 0.16, peak * 0.18)
            }
            SoundTone.PULSE -> {
                addNote(buffer, 587.33, 0.0, 0.16, peak * 0.85, triangle = true)
                addNote(buffer, 739.99, 0.11, 0.26, peak)
            }
            SoundTone.CHIME -> {
                addNote(buffer, 659.25, 0.0, 0.38, peak * 0.90)
                addNote(buffer, 987.77, 0.095, 0.48, peak * 0.80)
            }
        }

        return ShortArray(length) { idx ->
            (buffer[idx].coerceIn(-1.0, 1.0) * Short.MAX_VALUE).toInt().toShort()
        }
    }

    private fun addNote(
        buffer: DoubleArray,
        freq: Double,
        startOffsetSec: Double,
        durationSec: Double,
        gainPeak: Double,
        triangle: Boolean = false,
    ) {
        val start = (startOffsetSec * SAMPLE_RATE).toInt()
        val count = (durationSec * SAMPLE_RATE).toInt()
        val attackSamples = (0.014 * SAMPLE_RATE).toInt().coerceAtLeast(1)

        for (i in 0 until count) {
            val idx = start + i
            if (idx >= buffer.size) break
            val t = i.toDouble() / SAMPLE_RATE
            val env = if (i < attackSamples) {
                i.toDouble() / attackSamples
            } else {
                exp(-5.0 * (t - 0.014) / durationSec)
            }
            val phase = (freq * t) % 1.0
            val wave = if (triangle) {
                4.0 * kotlin.math.abs(phase - 0.5) - 1.0
            } else {
                sin(2.0 * PI * freq * t)
            }
            buffer[idx] += wave * gainPeak * env
        }
    }
}
