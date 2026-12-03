import { QRCodeSVG } from 'qrcode.react';
import { StyleSheet, View } from 'react-native';

type QRCodeViewProps = {
  value: string;
  foregroundColor: string;
  backgroundColor: string;
};

export default function QRCodeView({
  value,
  foregroundColor,
  backgroundColor,
}: QRCodeViewProps) {
  return (
    <View style={[styles.container, { backgroundColor }]}>
      <QRCodeSVG
        value={value}
        size={224}
        level="M"
        includeMargin
        fgColor={foregroundColor}
        bgColor={backgroundColor}
        title="Código QR de Liga Hondubet"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    marginTop: 16,
    padding: 8,
  },
});
