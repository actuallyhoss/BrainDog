import ActivityKit
import BrainDogKit
import SwiftUI
import WidgetKit

/// The iPhone's Live Activity for a message he sent a session (3 Dec, `SessionActivity` in BrainDogKit): Sent, Delivered,
/// Read and Answered with their times, on the Lock Screen and in the Dynamic Island. An extension of its own, so the
/// widgets' bundle is left as it is. Drawn plain, as the Agents screens draw the same steps (`TrackLine.svelte`): a dot
/// filled green once a step happened, the next one ringed, the session's name from what the app kept, the times in the
/// app's own face as secondary text, with digits of one width so they line up. A tap opens the session's conversation.
@main
struct BrainDogActivity: WidgetBundle {
    init() {
        Typeface.register()
    }

    var body: some Widget {
        MessageActivity()
    }
}

struct MessageActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SessionActivity.self) { context in
            LockScreen(attributes: context.attributes, steps: context.state)
                .activityBackgroundTint(Color.clear)
                .activitySystemActionForegroundColor(Palette.ink)
                .widgetURL(context.attributes.opens)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Name(text: context.attributes.name)
                        .padding(.leading, 6)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Latest(steps: context.state)
                        .padding(.trailing, 6)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Track(steps: context.state, onDark: true)
                        .padding(.horizontal, 6)
                        .padding(.top, 4)
                }
            } compactLeading: {
                Dots(steps: context.state)
                    .padding(.leading, 2)
            } compactTrailing: {
                Text(context.state.state.said)
                    .font(Typeface.caption)
                    .foregroundStyle(.white)
            } minimal: {
                Dot(on: context.state.state == .answered, next: context.state.state != .answered, onDark: true)
            }
            .widgetURL(context.attributes.opens)
            .keylineTint(Palette.good)
        }
    }
}

// MARK: - the parts

/// What the Lock Screen shows: the session's name and the time of the latest step, then the four steps.
///
/// ITS OWN BACKGROUND, NOT THE SYSTEM'S TINT: the Lock Screen resolves a tint in the phone's appearance but can draw the
/// content in the other one, which put near-white words on a white card in light mode (seen on the simulator, 3 Dec).
/// Drawn here, the card and its words always come from the same palette.
private struct LockScreen: View {
    let attributes: SessionActivity
    let steps: SessionActivity.Steps

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Name(text: attributes.name)
                Spacer(minLength: 8)
                Latest(steps: steps)
            }
            Track(steps: steps, onDark: false)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.tile)
    }
}

private struct Name: View {
    let text: String

    var body: some View {
        Text(text)
            .font(Typeface.heading)
            .lineLimit(1)
            .foregroundStyle(Palette.ink)
    }
}

/// The step it reached, with its time: "Read 9:42".
private struct Latest: View {
    let steps: SessionActivity.Steps

    var body: some View {
        HStack(spacing: 4) {
            Text(steps.state.said)
            if let at = steps.at(steps.state) {
                Text(at, format: .dateTime.hour().minute())
            }
        }
        .font(Typeface.meta)
        .monospacedDigit()
        .foregroundStyle(Palette.ink3)
    }
}

/// Sent, Delivered, Read, Answered in a row: each dot filled once it happened, with its time under it; the next ringed.
private struct Track: View {
    let steps: SessionActivity.Steps
    let onDark: Bool

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            ForEach(Array(SessionActivity.Step.allCases.enumerated()), id: \.element) { place, step in
                let on = steps.reached(step)
                let next = !on && place > 0 && steps.reached(SessionActivity.Step.allCases[place - 1])
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Dot(on: on, next: next, onDark: onDark)
                        Text(step.said)
                            .font(Typeface.caption)
                            .foregroundStyle(on ? (onDark ? Color.white : Palette.ink) : Palette.ink3)
                            .lineLimit(1)
                            .fixedSize()
                    }
                    Group {
                        if on, let at = steps.at(step) {
                            Text(at, format: .dateTime.hour().minute())
                        } else {
                            Text(" ")
                        }
                    }
                    .font(Typeface.meta)
                    .monospacedDigit()
                    .foregroundStyle(Palette.ink3)
                    .padding(.leading, 13)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

/// The four steps as dots, for the Dynamic Island's left.
private struct Dots: View {
    let steps: SessionActivity.Steps

    var body: some View {
        HStack(spacing: 3) {
            ForEach(SessionActivity.Step.allCases, id: \.self) { step in
                Dot(on: steps.reached(step), next: false, onDark: true)
            }
        }
    }
}

/// One step: filled green once it happened, ringed in blue while it is the next, an empty ring after that.
private struct Dot: View {
    let on: Bool
    let next: Bool
    let onDark: Bool

    var body: some View {
        Circle()
            .strokeBorder(on ? Palette.good : next ? Palette.info : (onDark ? Color.white.opacity(0.35) : Palette.ruleStrong), lineWidth: 1.5)
            .background(Circle().fill(on ? Palette.good : .clear))
            .frame(width: 7, height: 7)
    }
}
