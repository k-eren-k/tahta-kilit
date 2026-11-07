export const errors = {
  invalid_credentials: 'Kullanıcı adı veya parola hatalı.',
  too_many_attempts: 'Çok fazla hatalı deneme. Lütfen biraz bekleyip tekrar deneyin.',
  unauthorized: 'Oturum geçersiz. Lütfen yeniden giriş yapın.',
  forbidden: 'Bu işlem için yetkiniz yok.',
  not_found: 'Kayıt bulunamadı.',
  validation: 'Gönderilen bilgiler geçersiz.',
  board_gone: 'Bu tahta sistemden silinmiş.',
  clock_skew: 'Saat farkı çok büyük.',
  replay: 'Tekrarlanan istek reddedildi.',
  bad_signature: 'İstek imzası geçersiz.',
  conflict: 'Bu kayıt zaten var.',
  pairing_invalid: 'Eşleştirme kodu geçersiz veya süresi dolmuş.',
  board_offline: 'Tahta çevrimdışı görünüyor.',
  code_wrong: 'Şifre yanlış.',
  code_blocked: 'Çok fazla hatalı deneme, lütfen bekleyin.',
  weak_password: 'Parola en az 8 karakter olmalıdır.',
  too_long: 'İstek çok büyük.',
  server_error: 'Beklenmeyen bir hata oluştu.',
};

export const defaults = {
  schoolName: 'Okul',
  adminName: 'Okul Yöneticisi',
};

errors.password_change_required = 'Devam etmeden önce parolanızı değiştirmelisiniz.';
