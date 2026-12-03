export function obtenerMensajeErrorAuth(error: unknown): string {
  const authError = error as { code?: string; message?: string } | null;
  const code = authError?.code?.toLowerCase() ?? '';
  const message = authError?.message?.toLowerCase() ?? '';

  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials')
  ) {
    return 'El correo o la contraseña no son correctos.';
  }
  if (
    code === 'email_not_confirmed' ||
    message.includes('email not confirmed')
  ) {
    return 'Tu correo aún no está verificado. Revisa tu bandeja de entrada.';
  }
  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already been registered')
  ) {
    return 'Ya existe una cuenta registrada con ese correo.';
  }
  if (
    code === 'weak_password' ||
    message.includes('password should be at least')
  ) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  if (code === 'invalid_email' || message.includes('invalid email')) {
    return 'Ingresa un correo electrónico válido.';
  }
  if (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('connection')
  ) {
    return 'No se pudo conectar. Verifica tu conexión a internet e inténtalo de nuevo.';
  }
  return 'No se pudo completar la solicitud. Inténtalo de nuevo.';
}
