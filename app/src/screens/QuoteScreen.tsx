/*
The beat between the survey and the tour.

Its whole job is to mark a boundary: the questions are over, the app starts
now. So it is the one screen in the product that is allowed to be slow —
everything arrives over about two seconds, in order, and nothing else is on
screen competing for attention.

The faded ground is a single radial wash of the signal green at very low
alpha, drawn rather than imported, so it belongs to the same world as the
icons instead of looking like stock art dropped in.
*/
import { useWindowDimensions, View, Text, Pressable } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Rise, DUR } from "../components/motion";
import { radii, colors, font, space, type } from "../theme";

export function QuoteScreen({ onContinue }: { onContinue: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const washSize = Math.max(width, height) * 1.1;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* The wash sits behind everything and is never interactive. */}
      <View
        pointerEvents="none"
        style={{ position: "absolute", top: -washSize * 0.25, left: (width - washSize) / 2 }}
      >
        <Svg width={washSize} height={washSize}>
          <Defs>
            <RadialGradient id="wash" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.signalInk} stopOpacity={0.14} />
              <Stop offset="55%" stopColor={colors.signalInk} stopOpacity={0.04} />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={washSize / 2} cy={washSize / 2} r={washSize / 2} fill="url(#wash)" />
        </Svg>
      </View>

      <View
        style={{
          flex: 1,
          justifyContent: "center",
          paddingHorizontal: space.xxl,
          paddingBottom: insets.bottom + space.section,
          gap: space.xxl,
        }}
      >
        <Rise delay={250} duration={DUR.slow} distance={18}>
          <Text
            style={{
              fontFamily: font.numeral,
              fontSize: 32,
              lineHeight: 42,
              color: colors.ink,
              letterSpacing: -0.3,
            }}
          >
            "A journey of a thousand miles begins with a single step."
          </Text>
        </Rise>

        <Rise delay={1100} duration={DUR.slow}>
          <Text style={[type.label, { color: colors.signalInk }]}>Lao Tzu</Text>
        </Rise>

        {/*
          Not the app's standard filled button.

          Everywhere else a solid teal button means "this is the action",
          competing with whatever else is on screen. Here there is nothing
          to compete with: the screen is a quote and one way forward. A
          filled slab under it reads as a form control bolted to a poster,
          so the button steps back to an outline and lets the type carry
          the page.
        */}
        <Rise delay={1750} duration={DUR.enter} style={{ marginTop: space.lg }}>
          <Pressable
            onPress={onContinue}
            accessibilityRole="button"
            style={({ pressed }) => ({
              alignSelf: "flex-start",
              minHeight: 52,
              paddingHorizontal: 30,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: colors.edge,
              backgroundColor: pressed ? colors.signalFaint : "transparent",
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <Text
              style={{
                fontFamily: font.medium,
                fontSize: 15,
                letterSpacing: 1.1,
                textTransform: "uppercase",
                color: colors.signalInk,
              }}
            >
              I'm ready
            </Text>
          </Pressable>
        </Rise>
      </View>
    </View>
  );
}
