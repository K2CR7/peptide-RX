/*
Glass, as a button.

THE NATIVE ANSWER TO A WEB COMPONENT. The reference for this was a shadcn
"liquid glass" button: Tailwind classes, a CSS backdrop-filter pointed at an
SVG feTurbulence/feDisplacementMap filter, and Radix's Slot. None of that
exists here. React Native has no className, no DOM to hang a filter on, and
no backdrop-filter at all; the component would have half-rendered in the dev
browser and drawn nothing on a phone.

So the look is BUILT rather than filtered, out of the four things that
actually make a pane of glass read as one:

  a translucent fill, so what is behind it shows through
  a bright hairline on the top edge, where a lit pane catches the light
  a darker lip on the bottom edge, where it casts into itself
  a wide soft shadow, which is what lifts it off the surface below

On web it additionally takes the real backdrop blur, because that is one
CSS property react-native-web passes straight through and the browser is
what gets demoed. React Native's style types do not know the property,
hence the cast. It is dropped on native, where the four layers above carry
it on their own.

PRESSING IT. The pane sinks: it scales down two percent and its shadow
collapses, which is the whole gesture. No bounce and no ripple -- this
button writes a medical record, and a control that springs back at you
reads as a toy. 120ms, the same tap duration the rest of the app uses.
*/
import { useRef } from "react";
import { Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import type { ViewStyle } from "react-native";
import { colors, font, radii } from "../theme";

const WEB_BLUR = Platform.OS === "web"
  ? ({ backdropFilter: "blur(10px) saturate(160%)" } as unknown as ViewStyle)
  : null;

export function GlassButton({
  label,
  onPress,
  accessibilityLabel,
  tint = colors.signal,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  /** The colour the pane is made of. Translucent over whatever is behind. */
  tint?: string;
}) {
  const press = useRef(new Animated.Value(0)).current;

  const to = (v: number) =>
    Animated.timing(press, {
      toValue: v,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(1)}
      onPressOut={() => to(0)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Animated.View
        style={[
          {
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: 16,
            borderRadius: radii.md,
            backgroundColor: tint,
            borderWidth: 1,
            // The lit edge and the lip. Per-side colours are the cheapest
            // way to fake a curved surface without a gradient library.
            borderColor: "rgba(255,255,255,0.22)",
            borderTopColor: "rgba(255,255,255,0.65)",
            borderBottomColor: "rgba(0,0,0,0.16)",
            shadowColor: colors.ink,
            shadowOffset: { width: 0, height: 4 },
            overflow: "hidden",
          },
          WEB_BLUR,
          {
            opacity: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.92] }),
            shadowOpacity: press.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.08] }),
            shadowRadius: press.interpolate({ inputRange: [0, 1], outputRange: [10, 3] }),
            transform: [
              { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] }) },
            ],
          },
        ]}
      >
        {/*
          The highlight. A real pane is brighter across its top half, and
          without this the button is a flat rounded rectangle that happens
          to be see-through. Not a gradient -- one soft band at low alpha
          does the same job with no dependency, and it is behind the label
          rather than over it so nothing washes the text out.
        */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            height: "55%",
            backgroundColor: "rgba(255,255,255,0.3)",
          }}
        />
        <Text
          style={{
            fontFamily: font.bold,
            fontSize: 14,
            color: colors.ink,
            letterSpacing: 0.2,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
