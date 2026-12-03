import { Alert, Platform } from 'react-native';

export interface ConfirmationOptions {
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export function showUserMessage(title: string, message: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(`${title}\n\n${message}`);
    } else {
      console.error(`${title}: ${message}`);
    }
    return;
  }

  Alert.alert(title, message);
}

export function confirmUserAction(
  title: string,
  message: string,
  options: ConfirmationOptions = {},
): Promise<boolean> {
  const {
    confirmLabel = 'Continuar',
    cancelLabel = 'Cancelar',
    destructive = false,
  } = options;

  if (Platform.OS === 'web') {
    return Promise.resolve(
      typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`),
    );
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (confirmed: boolean) => {
      if (settled) return;
      settled = true;
      resolve(confirmed);
    };

    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: 'cancel', onPress: () => finish(false) },
        {
          text: confirmLabel,
          style: destructive ? 'destructive' : 'default',
          onPress: () => finish(true),
        },
      ],
      { cancelable: true, onDismiss: () => finish(false) },
    );
  });
}
