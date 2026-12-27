import SwiftUI

enum JpTheme {
    static let bg = Color(red: 0xFA / 255, green: 0xFA / 255, blue: 0xFA / 255)
    static let surface = Color.white
    static let surfaceSubtle = Color(red: 0xF4 / 255, green: 0xF4 / 255, blue: 0xF5 / 255)
    static let line = Color(red: 0xE4 / 255, green: 0xE4 / 255, blue: 0xE7 / 255)
    static let ink = Color(red: 0x18 / 255, green: 0x18 / 255, blue: 0x1B / 255)
    static let muted = Color(red: 0x52 / 255, green: 0x52 / 255, blue: 0x5B / 255)
    static let faint = Color(red: 0x71 / 255, green: 0x71 / 255, blue: 0x7A / 255)
    static let ok = Color(red: 0x15 / 255, green: 0x80 / 255, blue: 0x3D / 255)
    static let warn = Color(red: 0xB4 / 255, green: 0x53 / 255, blue: 0x09 / 255)
    static let danger = Color(red: 0xB9 / 255, green: 0x1C / 255, blue: 0x1C / 255)
}

struct JpCardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .background(JpTheme.surface)
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(JpTheme.line, lineWidth: 1)
            )
    }
}

extension View {
    func jpCard() -> some View {
        modifier(JpCardModifier())
    }
}
