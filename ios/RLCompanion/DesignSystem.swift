//
//  DesignSystem.swift
//  RLCompanion
//
//  Premium, adaptive iPhone design system for RL Companion.
//

import SwiftUI
import UIKit

extension Color {
    public init(hex: String, opacity: Double = 1.0) {
        let value = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var integer: UInt64 = 0
        Scanner(string: value).scanHexInt64(&integer)
        let red: Double
        let green: Double
        let blue: Double
        switch value.count {
        case 3:
            red = Double((integer >> 8) * 17) / 255
            green = Double((integer >> 4 & 0xF) * 17) / 255
            blue = Double((integer & 0xF) * 17) / 255
        default:
            red = Double((integer >> 16) & 0xFF) / 255
            green = Double((integer >> 8) & 0xFF) / 255
            blue = Double(integer & 0xFF) / 255
        }
        self.init(.sRGB, red: red, green: green, blue: blue, opacity: opacity)
    }
}

public enum AppTheme: String, CaseIterable, Identifiable, Codable, Sendable {
    case dark, light, system

    public var id: String { rawValue }
    public var displayName: String { rawValue.capitalized }
    public var iconName: String {
        switch self {
        case .dark: return "moon.fill"
        case .light: return "sun.max.fill"
        case .system: return "circle.lefthalf.filled"
        }
    }

    public func colorScheme(colorScheme: ColorScheme?) -> ColorScheme? {
        switch self {
        case .dark: return .dark
        case .light: return .light
        case .system: return colorScheme
        }
    }

    public func isLight(colorScheme: ColorScheme?) -> Bool {
        switch self {
        case .light: return true
        case .dark: return false
        case .system: return colorScheme == .light
        }
    }

    public func canvasColor(colorScheme: ColorScheme?) -> Color {
        if isLight(colorScheme: colorScheme) {
            return Color(hex: "F2F2F7")
        } else {
            return Color(hex: "07090E")
        }
    }

    public func listRowBackground(colorScheme: ColorScheme?) -> Color {
        if isLight(colorScheme: colorScheme) {
            return Color.white.opacity(0.95)
        } else {
            return Color(hex: "161B22").opacity(0.85)
        }
    }
}

public struct ThemeTokens: Sendable, Equatable {
    public let theme: AppTheme
    public let isLight: Bool
    public let canvas: Color
    public let surface: Color
    public let surfaceSecondary: Color
    public let bgBase: Color
    public let bgElev1: Color
    public let bgElev2: Color
    public let glassBackground: Color
    public let glassBorder: Color
    public let cardBorder: Color
    public let glowBlue: Color
    public let glowOrange: Color
    public let labelPrimary: Color
    public let labelSecondary: Color
    public let labelTertiary: Color
    public let separator: Color
    public let accentBlue: Color
    public let accentBlueSoft: Color
    public let accentOrange: Color
    public let accentOrangeSoft: Color
    public let semanticSuccess: Color
    public let semanticWarning: Color
    public let semanticDanger: Color

    public init(theme: AppTheme, colorScheme: ColorScheme? = nil) {
        self.theme = theme
        let resolvedIsLight = theme.isLight(colorScheme: colorScheme)
        self.isLight = resolvedIsLight

        if resolvedIsLight {
            self.canvas = Color(hex: "F5F7FB")
            self.surface = Color.white
            self.surfaceSecondary = Color(hex: "EEF2F6")
            self.bgBase = Color(hex: "FFFFFF")
            self.bgElev1 = Color(hex: "FFFFFF")
            self.bgElev2 = Color(hex: "EEF2F6")
            self.glassBackground = Color.white.opacity(0.88)
            self.glassBorder = Color.black.opacity(0.06)
            self.cardBorder = Color.black.opacity(0.07)
            self.glowBlue = RLColor.rlBlue.opacity(0.16)
            self.glowOrange = RLColor.rlOrange.opacity(0.12)
            self.labelPrimary = Color(hex: "0D1117")
            self.labelSecondary = Color(hex: "57606A")
            self.labelTertiary = Color(hex: "8C959F")
            self.separator = Color.black.opacity(0.10)
        } else {
            self.canvas = Color(hex: "07090E")
            self.surface = Color(hex: "000000")
            self.surfaceSecondary = Color(hex: "0C0E14")
            self.bgBase = Color(hex: "000000")
            self.bgElev1 = Color(hex: "000000")
            self.bgElev2 = Color(hex: "0F1218")
            self.glassBackground = Color(hex: "000000").opacity(0.78)
            self.glassBorder = Color.white.opacity(0.12)
            self.cardBorder = Color.white.opacity(0.10)
            self.glowBlue = RLColor.rlBlue.opacity(0.18)
            self.glowOrange = RLColor.rlOrange.opacity(0.14)
            self.labelPrimary = Color(hex: "F0F6FC")
            self.labelSecondary = Color(hex: "8B949E")
            self.labelTertiary = Color(hex: "6E7681")
            self.separator = Color.white.opacity(0.15)
        }

        self.accentBlue = RLColor.rlBlue
        self.accentBlueSoft = RLColor.rlBlueSoft
        self.accentOrange = RLColor.rlOrange
        self.accentOrangeSoft = RLColor.rlOrangeSoft
        self.semanticSuccess = Color(uiColor: .systemGreen)
        self.semanticWarning = Color(uiColor: .systemOrange)
        self.semanticDanger = Color(uiColor: .systemRed)
    }
}

// MARK: - Atmospheric Background View

public struct LiquidGlassBackgroundView: View {
    @Environment(\.themeTokens) private var envTokens
    public var theme: AppTheme?

    public init(theme: AppTheme? = nil) {
        self.theme = theme
    }

    public var body: some View {
        let tokens = theme.map { ThemeTokens(theme: $0) } ?? envTokens

        ZStack {
            tokens.canvas
                .ignoresSafeArea()

            // Subtle top-trailing ambient atmospheric glow
            Circle()
                .fill(
                    RadialGradient(
                        colors: [
                            tokens.glowBlue,
                            Color.clear
                        ],
                        center: .center,
                        startRadius: 20,
                        endRadius: 280
                    )
                )
                .frame(width: 420, height: 420)
                .offset(x: 140, y: -260)
                .blur(radius: 50)

            // Subtle bottom-leading ambient atmospheric glow
            Circle()
                .fill(
                    RadialGradient(
                        colors: [
                            tokens.glowOrange,
                            Color.clear
                        ],
                        center: .center,
                        startRadius: 20,
                        endRadius: 280
                    )
                )
                .frame(width: 380, height: 380)
                .offset(x: -140, y: 320)
                .blur(radius: 50)
        }
    }
}

public struct ThemeTokensKey: EnvironmentKey {
    public static let defaultValue = ThemeTokens(theme: .system, colorScheme: .light)
}

public struct AppThemeKey: EnvironmentKey {
    public static let defaultValue: AppTheme = .system
}

extension EnvironmentValues {
    public var appTheme: AppTheme {
        get { self[AppThemeKey.self] }
        set { self[AppThemeKey.self] = newValue }
    }

    public var themeTokens: ThemeTokens {
        get { self[ThemeTokensKey.self] }
        set { self[ThemeTokensKey.self] = newValue }
    }
}

public struct ThemeProvider<Content: View>: View {
    public let theme: AppTheme
    @Environment(\.colorScheme) private var systemColorScheme
    private let content: Content

    public init(theme: AppTheme, @ViewBuilder content: () -> Content) {
        self.theme = theme
        self.content = content()
    }

    public var body: some View {
        content
            .environment(\.appTheme, theme)
            .environment(\.themeTokens, ThemeTokens(theme: theme, colorScheme: systemColorScheme))
            .preferredColorScheme(theme.colorScheme(colorScheme: systemColorScheme))
    }
}

extension View {
    public func withTheme(_ theme: AppTheme) -> some View {
        ThemeProvider(theme: theme) { self }
    }

    public func rlListRowBackground(_ tokens: ThemeTokens? = nil) -> some View {
        modifier(RLListRowBackgroundModifier(tokens: tokens))
    }
}

public struct RLListRowBackgroundModifier: ViewModifier {
    @Environment(\.themeTokens) private var environmentTokens
    public let tokens: ThemeTokens?

    public func body(content: Content) -> some View {
        content.listRowBackground((tokens ?? environmentTokens).surface)
    }
}

public enum RLColor {
    public static let bgOLED = Color(uiColor: .systemBackground)
    public static let bgBase = Color(uiColor: .systemBackground)
    public static let bgElev1 = Color(uiColor: .secondarySystemBackground)
    public static let bgElev2 = Color(uiColor: .tertiarySystemBackground)
    public static let rlBlue = Color(hex: "087EDE")
    public static let rlBlueSoft = Color(hex: "087EDE", opacity: 0.12)
    public static let rlOrange = Color(hex: "C85A00")
    public static let rlOrangeSoft = Color(hex: "C85A00", opacity: 0.12)
    public static let labelBase = Color(uiColor: .label)
    public static let labelSecondary = Color(uiColor: .secondaryLabel)
    public static let labelTertiary = Color(uiColor: .tertiaryLabel)
    public static let separator = Color(uiColor: .separator)
    public static let semanticSuccess = Color(uiColor: .systemGreen)
    public static let semanticWarning = Color(uiColor: .systemOrange)
    public static let semanticDanger = Color(uiColor: .systemRed)

    public static func rarityColor(for rarity: Rarity) -> Color { Color(hex: rarity.colorHex) }
    public static func paintColor(for paint: PaintColor) -> Color { Color(hex: paint.hex) }
}

public enum RLTheme {
    public static let bgOLED = RLColor.bgOLED
    public static let bgBase = RLColor.bgBase
    public static let bgElev1 = RLColor.bgElev1
    public static let bgElev2 = RLColor.bgElev2
    public static let rlBlue = RLColor.rlBlue
    public static let rlBlueSoft = RLColor.rlBlueSoft
    public static let rlOrange = RLColor.rlOrange
    public static let rlOrangeSoft = RLColor.rlOrangeSoft
    public static let labelBase = RLColor.labelBase
    public static let labelSecondary = RLColor.labelSecondary
    public static let labelTertiary = RLColor.labelTertiary
    public static let separator = RLColor.separator
    public static let semanticSuccess = RLColor.semanticSuccess
    public static let semanticWarning = RLColor.semanticWarning
    public static let semanticDanger = RLColor.semanticDanger
    public static func rarityColor(for rarity: Rarity) -> Color { RLColor.rarityColor(for: rarity) }
    public static func paintColor(for paint: PaintColor) -> Color { RLColor.paintColor(for: paint) }
    public typealias Haptics = RLHaptics
    public typealias Spacing = RLSpacing
    public typealias Radius = RLRadius
    public typealias Fonts = RLFontModifiers
}

public enum RLSpacing {
    public static let space2: CGFloat = 8
    public static let space3: CGFloat = 12
    public static let space4: CGFloat = 16
    public static let space5: CGFloat = 20
    public static let space6: CGFloat = 24
}

public enum RLRadius {
    public static let sm: CGFloat = 10
    public static let md: CGFloat = 14
    public static let lg: CGFloat = 18
    public static let xl: CGFloat = 28
}

@MainActor
public enum RLHaptics {
    public static func selection() { let generator = UISelectionFeedbackGenerator(); generator.selectionChanged() }
    public static func lightImpact() { let generator = UIImpactFeedbackGenerator(style: .light); generator.impactOccurred() }
    public static func mediumImpact() { let generator = UIImpactFeedbackGenerator(style: .medium); generator.impactOccurred() }
    public static func heavyImpact() { let generator = UIImpactFeedbackGenerator(style: .heavy); generator.impactOccurred() }
    public static func success() { let generator = UINotificationFeedbackGenerator(); generator.notificationOccurred(.success) }
    public static func warning() { let generator = UINotificationFeedbackGenerator(); generator.notificationOccurred(.warning) }
    public static func error() { let generator = UINotificationFeedbackGenerator(); generator.notificationOccurred(.error) }
}

public enum RLFontModifiers {
    public static let largeTitle = Font.largeTitle.weight(.bold)
    public static let title2 = Font.title2.weight(.semibold)
    public static let title3 = Font.title3.weight(.semibold)
    public static let headline = Font.headline
    public static let body = Font.body
    public static let callout = Font.callout
    public static let subheadline = Font.subheadline
    public static let footnote = Font.footnote
    public static let caption = Font.caption
    public static let caption2Mono = Font.system(.caption2, design: .monospaced)
    public static let timerMono = Font.system(.footnote, design: .monospaced)
    public static let priceNumeric = Font.title3.weight(.semibold)
}

public struct SpringCardButtonStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.985 : 1)
            .animation(.easeOut(duration: 0.16), value: configuration.isPressed)
    }
}

public struct RLCreditsIcon: View {
    public var size: CGFloat = 14
    public init(size: CGFloat = 14) { self.size = size }
    public var body: some View {
        if let image = UIImage(named: "rl-credits") {
            Image(uiImage: image).resizable().scaledToFit().frame(width: size, height: size)
        } else {
            Image(systemName: "circle.hexagongrid.fill").font(.system(size: size)).foregroundStyle(RLColor.rlBlue)
        }
    }
}

public struct CreditBadgeView: View {
    @Environment(\.themeTokens) private var tokens
    public let price: Int
    public var fontSize: CGFloat = 13
    public var iconSize: CGFloat = 12
    public init(price: Int, fontSize: CGFloat = 13, iconSize: CGFloat = 12) {
        self.price = price; self.fontSize = fontSize; self.iconSize = iconSize
    }

    private var priceColor: Color {
        tokens.isLight ? Color(hex: "005BBB") : Color(hex: "389BFF")
    }

    public var body: some View {
        HStack(spacing: 4) {
            RLCreditsIcon(size: iconSize)
            Text("\(price)")
                .font(.system(size: fontSize, weight: .bold, design: .rounded))
                .foregroundStyle(priceColor)
        }
        .padding(.horizontal, 7)
        .padding(.vertical, 3.5)
        .background(priceColor.opacity(tokens.isLight ? 0.12 : 0.16), in: Capsule())
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(price) credits")
    }
}

public struct PaintChipView: View {
    @Environment(\.themeTokens) private var tokens
    public let paint: String
    /// True when the chip is drawn on top of item artwork (a near-black tile,
    /// in either theme): the chip then keeps light text and subtle white
    /// tinting. On a card/row surface it follows the theme instead.
    public let onArtwork: Bool
    public init(paint: String, onArtwork: Bool = false) {
        self.paint = paint
        self.onArtwork = onArtwork
    }

    private func chipFill(_ color: Color, isTitaniumWhite: Bool) -> Color {
        if isTitaniumWhite {
            return onArtwork ? Color.white.opacity(0.10)
                : (tokens.isLight ? Color.white : Color.white.opacity(0.10))
        }
        return color.opacity(!onArtwork && tokens.isLight ? 0.16 : 0.18)
    }

    private func chipBorder(_ color: Color, isTitaniumWhite: Bool) -> Color {
        if isTitaniumWhite {
            return onArtwork ? Color.white.opacity(0.20)
                : (tokens.isLight ? Color.black.opacity(0.14) : Color.white.opacity(0.20))
        }
        return color.opacity(!onArtwork && tokens.isLight ? 0.40 : 0.32)
    }

    private var labelColor: Color {
        onArtwork ? Color(hex: "F0F6FC") : tokens.labelPrimary
    }

    public var body: some View {
        if let parsed = PaintColor.from(string: paint) {
            let color = RLColor.paintColor(for: parsed)
            let isTW = parsed == .titaniumWhite
            let isBlack = parsed == .black
            HStack(spacing: 4) {
                Circle()
                    .fill(color)
                    .frame(width: 6, height: 6)
                    .overlay(
                        Circle().strokeBorder(
                            isTW ? (onArtwork ? Color.white.opacity(0.6) : tokens.labelTertiary.opacity(0.8))
                                : (isBlack ? Color.white.opacity(0.4) : Color.clear),
                            lineWidth: 0.6
                        )
                    )
                Text(parsed.displayName)
                    .font(.system(size: 11, weight: .medium))
                    .lineLimit(1)
                    .fixedSize()
                    .foregroundStyle(labelColor)
            }
            .padding(.horizontal, 6)
            .padding(.vertical, 2.5)
            .background(Capsule().fill(chipFill(color, isTitaniumWhite: isTW)))
            .overlay(
                Capsule().strokeBorder(chipBorder(color, isTitaniumWhite: isTW), lineWidth: 0.5)
            )
        } else {
            Text(paint)
                .font(.caption)
                .foregroundStyle(tokens.labelSecondary)
        }
    }
}

public struct RarityBadgeView: View {
    public let rarity: Rarity
    public init(rarity: Rarity) { self.rarity = rarity }
    public var body: some View {
        HStack(spacing: 5) {
            Circle().fill(RLColor.rarityColor(for: rarity)).frame(width: 6, height: 6)
            Text(rarity.displayName).font(.caption2).foregroundStyle(.secondary)
        }
    }
}

public struct CountdownChipView: View {
    public let timeString: String
    public var isEndingSoon = false
    public init(timeString: String, isEndingSoon: Bool = false) { self.timeString = timeString; self.isEndingSoon = isEndingSoon }
    public var body: some View {
        Label(timeString, systemImage: isEndingSoon ? "exclamationmark.circle" : "clock")
            .font(.caption.monospacedDigit())
            .foregroundStyle(isEndingSoon ? .orange : .secondary)
    }
}

public struct RLCSTeamBadgeView: View {
    public let teamName: String
    public init(teamName: String) { self.teamName = teamName }
    public var body: some View { Text(teamName).font(.caption).foregroundStyle(.secondary) }
}

/// "Separately 1 500 · save 400" — shown only for bundles whose included
/// items are all sold individually in the current rotation.
public struct BundleSavingsLabel: View {
    @Environment(\.themeTokens) private var tokens
    public let separateTotal: Int
    public let savings: Int
    public var fontSize: CGFloat = 12
    public init(separateTotal: Int, savings: Int, fontSize: CGFloat = 12) {
        self.separateTotal = separateTotal
        self.savings = savings
        self.fontSize = fontSize
    }
    public var body: some View {
        // Each number is its own Text so it gets the same locale grouping as
        // CreditBadgeView (a lone interpolation groups, mixed literal text and
        // concatenated Text segments don't).
        HStack(spacing: 4) {
            Text("Separately").foregroundStyle(tokens.labelSecondary)
            Text("\(separateTotal)").foregroundStyle(tokens.labelSecondary)
            Text("·").foregroundStyle(tokens.labelSecondary)
            Text("save")
                .foregroundStyle(tokens.semanticSuccess)
            Text("\(savings)")
                .foregroundStyle(tokens.semanticSuccess)
                .fontWeight(.semibold)
        }
        .font(.system(size: fontSize))
        .lineLimit(1)
        .minimumScaleFactor(0.85)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Separately \(separateTotal) credits, save \(savings)")
    }
}

public struct BundleCategoryBadgeView: View {
    public let tag: String
    public init(tag: String) { self.tag = tag }
    public var body: some View { Text(tag).font(.caption).foregroundStyle(.secondary) }
}

public struct FilterChipButton: View {
    public let title: String
    public let isSelected: Bool
    public let count: Int?
    public let action: () -> Void
    public init(title: String, isSelected: Bool, count: Int? = nil, action: @escaping () -> Void) {
        self.title = title; self.isSelected = isSelected; self.count = count; self.action = action
    }
    public var body: some View {
        Button(action: action) {
            HStack(spacing: 4) { Text(title); if let count { Text("\(count)").foregroundStyle(.secondary) } }
                .font(.subheadline)
                .foregroundStyle(isSelected ? Color.white : Color.primary)
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(isSelected ? RLColor.rlBlue : Color(uiColor: .tertiarySystemFill), in: Capsule())
        }
        .buttonStyle(.plain)
    }
}


