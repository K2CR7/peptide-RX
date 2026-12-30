/*
A BARCODE, read by the camera. Phones only: the Add food sheet does not
offer it on the web, where camera barcode reading is not dependable.

Fires once. A camera reports the same code many times a second, and each
report would be a lookup against a service that allows about fifteen a
minute.
*/
import { useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Button } from "./primitives";
import { colors, font, radii, space, type } from "../theme";

export function BarcodeScanner({
  onScanned, onCancel,
}: {
  onScanned: (code: string) => void;
  onCancel: () => void;
}) {
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);

  if (!permission) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  if (!permission.granted) {
    return (
      <View style={{ flex: 1, padding: space.xl, justifyContent: "center", gap: space.lg, backgroundColor: colors.bg }}>
        <Text style={type.heading}>Camera access</Text>
        <Text style={type.body}>Scanning reads the barcode on the package. Nothing is recorded.</Text>
        <Button label="Allow camera" onPress={request} />
        <Button label="Cancel" variant="quiet" onPress={onCancel} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          done.current = true;
          onScanned(data);
        }}
      />
      <View
        pointerEvents="none"
        style={{ position: "absolute", top: "35%", left: "12%", right: "12%", height: 140, borderRadius: radii.sheet, borderWidth: 2, borderColor: "rgba(255,255,255,0.85)" }}
      />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: space.screen, alignItems: "center" }}>
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 48,
            paddingHorizontal: space.xl,
            justifyContent: "center",
            borderRadius: 24,
            backgroundColor: pressed ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.9)",
          })}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: colors.ink }}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}
