import AVFoundation
import Foundation

/// Synthesizes minimalist notification tones matching JobPulse web audio chimes:
/// - Chime: E5 (659.25 Hz) -> B5 (987.77 Hz)
/// - Ping: A5 (880 Hz) + harmonic
/// - Pulse: D5 (587.33 Hz) -> F#5 (739.99 Hz)
final class SoundPlayer {
    static let shared = SoundPlayer()

    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private let sampleRate: Double = 44100
    private var attached = false

    func play(tone: SoundTone, volumePercent: Double, ignoreSilentSwitch: Bool = false) {
        let level = max(0, min(100, volumePercent)) / 100.0
        guard level > 0.01 else { return }

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(ignoreSilentSwitch ? .playback : .ambient, options: [.mixWithOthers])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            return
        }

        let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1)!
        if !attached {
            engine.attach(player)
            engine.connect(player, to: engine.mainMixerNode, format: format)
            attached = true
        }

        let buffer = synthesize(tone: tone, level: level, format: format)
        if !engine.isRunning {
            try? engine.start()
        }
        player.stop()
        player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        player.play()
    }

    private func synthesize(tone: SoundTone, level: Double, format: AVAudioFormat) -> AVAudioPCMBuffer {
        let totalSeconds: Double
        switch tone {
        case .ping: totalSeconds = 0.40
        case .pulse: totalSeconds = 0.44
        case .chime: totalSeconds = 0.62
        }

        let frameCount = AVAudioFrameCount(sampleRate * totalSeconds)
        let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frameCount)!
        buffer.frameLength = frameCount
        let channel = buffer.floatChannelData![0]
        let peak = Float(0.32 * level)

        switch tone {
        case .ping:
            addNote(channel, frameCount: Int(frameCount), freq: 880, startOffset: 0, duration: 0.34, gain: peak, triangle: false)
            addNote(channel, frameCount: Int(frameCount), freq: 1760, startOffset: 0, duration: 0.16, gain: peak * 0.18, triangle: false)
        case .pulse:
            addNote(channel, frameCount: Int(frameCount), freq: 587.33, startOffset: 0, duration: 0.16, gain: peak * 0.85, triangle: true)
            addNote(channel, frameCount: Int(frameCount), freq: 739.99, startOffset: 0.11, duration: 0.26, gain: peak, triangle: false)
        case .chime:
            addNote(channel, frameCount: Int(frameCount), freq: 659.25, startOffset: 0, duration: 0.38, gain: peak * 0.90, triangle: false)
            addNote(channel, frameCount: Int(frameCount), freq: 987.77, startOffset: 0.095, duration: 0.48, gain: peak * 0.80, triangle: false)
        }
        return buffer
    }

    private func addNote(
        _ channel: UnsafeMutablePointer<Float>,
        frameCount: Int,
        freq: Double,
        startOffset: Double,
        duration: Double,
        gain: Float,
        triangle: Bool
    ) {
        let start = Int(startOffset * sampleRate)
        let count = Int(duration * sampleRate)
        let attack = max(1, Int(0.014 * sampleRate))

        for i in 0..<count {
            let idx = start + i
            if idx >= frameCount { break }
            let t = Double(i) / sampleRate
            let env = i < attack ? Double(i) / Double(attack) : exp(-5.0 * (t - 0.014) / duration)
            let phase = (freq * t).truncatingRemainder(dividingBy: 1.0)
            let wave = triangle ? (4.0 * abs(phase - 0.5) - 1.0) : sin(2.0 * .pi * freq * t)
            channel[idx] += Float(wave * env) * gain
        }
    }
}
