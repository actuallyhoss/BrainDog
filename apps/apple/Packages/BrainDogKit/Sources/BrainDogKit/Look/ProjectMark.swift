#if canImport(UIKit)
import UIKit

/// A project's mark as the web's `ProjectPic` draws it, for a row UIKit draws (the iPad sidebar's pins): a rounded square
/// in the project's colour slot's tint, the corner a little over a quarter of the side, and on it the glyph its mark names
/// at seven tenths of the side, or its letter at a little over half, in the slot's ink. Any other slot is slate.
///
/// AN IMAGE THAT KEEPS ITS OWN COLOURS (`alwaysOriginal`), drawn for one appearance, so the sidebar's tint never takes
/// it over: the web's pins keep their colours on the row in front too.
///
/// A GLYPH THE APP DOES NOT HOLD (`Glyph.marks`: its own and the icon set's, not the library's) wears the letter, as the
/// web's does until the library's shard arrives.
@MainActor
public enum ProjectMark {
    /// The mark at `side` points in the middle of a `canvas`, the box a sidebar row gives its glyph.
    public static func image(glyph: String?, letter: String?, slot: String?, dark: Bool, side: CGFloat = 20, canvas: CGFloat = 24) -> UIImage {
        let key = [glyph ?? "", letter ?? "", slot ?? "", dark ? "d" : "l", "\(side)", "\(canvas)"].joined(separator: "|")
        if let kept = drawn[key] { return kept }
        let traits = UITraitCollection(userInterfaceStyle: dark ? .dark : .light)
        let (ink, tint) = colours(slot)
        let format = UIGraphicsImageRendererFormat(for: traits)
        let image = UIGraphicsImageRenderer(size: CGSize(width: canvas, height: canvas), format: format).image { _ in
            let square = CGRect(x: (canvas - side) / 2, y: (canvas - side) / 2, width: side, height: side)
            tint.resolvedColor(with: traits).setFill()
            UIBezierPath(roundedRect: square, cornerRadius: max(5, side * 0.28)).fill()
            let colour = ink.resolvedColor(with: traits)
            if let glyph = glyph.flatMap({ Glyph.marks[$0] }).flatMap({ UIImage(named: $0, in: .module, compatibleWith: traits) }) {
                let edge = side * 0.7
                glyph.withTintColor(colour, renderingMode: .alwaysOriginal)
                    .draw(in: CGRect(x: square.midX - edge / 2, y: square.midY - edge / 2, width: edge, height: edge))
            } else {
                let words = NSAttributedString(string: shown(letter), attributes: [.font: face(side * 0.55), .foregroundColor: colour])
                let size = words.size()
                words.draw(at: CGPoint(x: square.midX - size.width / 2, y: square.midY - size.height / 2))
            }
        }.withRenderingMode(.alwaysOriginal)
        drawn[key] = image
        return image
    }

    private static var drawn: [String: UIImage] = [:]

    /// The letter as the web writes it: the first, in capitals, or a dot where there is none.
    private static func shown(_ letter: String?) -> String {
        let first = (letter ?? "").trimmingCharacters(in: .whitespaces).first.map { String($0).uppercased() } ?? ""
        return first.isEmpty ? "·" : first
    }

    /// The family at 600, the web's letter, at a fixed size: the mark is a glyph, it does not grow with the text.
    private static func face(_ size: CGFloat) -> UIFont {
        let descriptor = UIFontDescriptor(fontAttributes: [
            .family: Typeface.family,
            .traits: [UIFontDescriptor.TraitKey.weight: UIFont.Weight.semibold],
        ])
        let font = UIFont(descriptor: descriptor, size: size)
        return font.familyName == Typeface.family ? font : .systemFont(ofSize: size, weight: .semibold)
    }

    /// The slot's ink and tint, as `.pic[data-slot]` takes them.
    private static func colours(_ slot: String?) -> (ink: UIColor, tint: UIColor) {
        switch slot {
        case "blue": (PlatformPalette.catBlue, PlatformPalette.catBlueTint)
        case "violet": (PlatformPalette.catViolet, PlatformPalette.catVioletTint)
        case "pink": (PlatformPalette.catPink, PlatformPalette.catPinkTint)
        case "teal": (PlatformPalette.catTeal, PlatformPalette.catTealTint)
        case "sky": (PlatformPalette.catSky, PlatformPalette.catSkyTint)
        case "yellow": (PlatformPalette.catYellow, PlatformPalette.catYellowTint)
        case "lime": (PlatformPalette.catLime, PlatformPalette.catLimeTint)
        default: (PlatformPalette.catSlate, PlatformPalette.catSlateTint)
        }
    }
}
#endif
