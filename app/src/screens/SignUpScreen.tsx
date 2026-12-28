import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useAuthStore } from "../store/authStore";
import { Button, ErrorText } from "../components/primitives";
import { LogoTile } from "../components/Logo";
import { HIT, colors, font, radii, space, type } from "../theme";

export function SignUpScreen({ onNavigateSignIn }: { onNavigateSignIn: () => void }) {
  const signUp = useAuthStore((s) => s.signUp);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"PATIENT" | "CLINICIAN">("PATIENT");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setError(null);
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim() || undefined, role);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign up failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: 24, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <LogoTile size={40} />
        <Text style={type.label}>Peptide RX</Text>
      </View>
      <Text style={{ fontFamily: font.numeral, fontSize: 38, color: colors.ink, letterSpacing: -0.5 }}>
        Create account
      </Text>
      <Text style={[type.bodySm, { marginBottom: 8 }]}>
        A tracking tool for your own stack. Not medical advice.
      </Text>
      <TextInput
        placeholder="Name (optional)"
        placeholderTextColor={colors.ink3}
        value={name}
        onChangeText={setName}
        style={inputStyle}
      />
      <TextInput
        placeholder="Email"
        placeholderTextColor={colors.ink3}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={inputStyle}
      />
      <TextInput
        placeholder="Password (min 8 characters)"
        placeholderTextColor={colors.ink3}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={inputStyle}
      />

      {/*
        WHICH APP THIS ACCOUNT GETS.

        Asked here rather than inferred later, because the two sides are
        different products: a provider has no stack, no check-ins and no
        food log, and sending one through a survey that asks their body
        weight is the first thing the app would say to them.

        It grants nothing. A provider account can read exactly what a brand
        new patient account can -- nothing -- until a patient creates a
        grant, picks its categories and hands over a code. Someone who
        picks the wrong one here gets different tabs and an empty list, so
        the honest control is a plain choice rather than a verification
        flow this product has no business running.
      */}
      <View style={{ gap: 6, marginTop: space.xs }}>
        <Text style={type.label}>I AM</Text>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <RoleChoice
            label="Tracking my own"
            detail="The full app"
            on={role === "PATIENT"}
            onPress={() => setRole("PATIENT")}
          />
          <RoleChoice
            label="A provider"
            detail="Invited to view"
            on={role === "CLINICIAN"}
            onPress={() => setRole("CLINICIAN")}
          />
        </View>
      </View>

      <ErrorText>{error}</ErrorText>
      <Button
        label="Create account"
        loadingLabel="Creating…"
        onPress={handleSubmit}
        loading={loading}
        style={{ marginTop: space.sm }}
      />
      <Pressable
        onPress={onNavigateSignIn}
        accessibilityRole="button"
        accessibilityLabel="Go to sign in"
        style={({ pressed }) => ({
          minHeight: HIT,
          alignItems: "center",
          justifyContent: "center",
          marginTop: space.xs,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Text style={type.body}>
          Already have an account?{" "}
          <Text style={{ fontFamily: font.bold, color: colors.signalInk }}>Sign in</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const inputStyle = {
  backgroundColor: colors.panel,
  borderWidth: 1,
  borderColor: colors.edge,
  borderRadius: radii.md,
  padding: 16,
  fontFamily: font.regular,
  fontSize: 15,
  color: colors.ink,
};

/*
  A two-up choice, not a switch and not a dropdown. Both options have to
  be readable at once: the person reading this does not yet know the app
  has two sides, so an unexpanded control showing only the default would
  never be opened.

  The border and the weight carry the selection, with the tint only
  repeating it -- the rule the whole app follows, because amber and red
  measure 2.2 dE apart under deuteranopia and nothing here may be legible
  by colour alone.
*/
function RoleChoice({
  label, detail, on, onPress,
}: {
  label: string;
  detail: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label}. ${detail}`}
      style={({ pressed }) => ({
        flex: 1,
        borderWidth: on ? 1.5 : 1,
        borderColor: on ? colors.signalInk : colors.hairline,
        backgroundColor: on ? colors.signalFaint : colors.panel,
        borderRadius: radii.md,
        paddingVertical: 10,
        paddingHorizontal: 12,
        minHeight: 56,
        justifyContent: "center",
        gap: 1,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text
        style={{
          fontFamily: on ? font.bold : font.medium,
          fontSize: 14,
          color: on ? colors.signalInk : colors.ink,
        }}
      >
        {label}
      </Text>
      <Text style={{ fontFamily: font.regular, fontSize: 13, color: colors.ink3 }}>{detail}</Text>
    </Pressable>
  );
}
